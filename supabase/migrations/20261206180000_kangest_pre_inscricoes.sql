-- Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).

-- As pré-inscrições do site no KanGest Escola (docs/GESTAO-ESCOLAR.md §8 e §9).
--
-- Com um KanGest a mandar na escola, os alunos nascem lá (é lá que nascem as propinas). As pré-inscrições que chegam
-- pelo site seguem para ele nas novidades de cada sincronização, como as encomendas seguem para a loja
-- (docs/KANGEST-SINCRONIZACAO.md §7): só o que mudou desde o cursor, por (updated, id), também as apagadas (para a
-- cópia do KanGest não guardar dados de menores que o site já não tem). A secretaria matricula lá a partir da
-- pré-inscrição; o aluno chega ao site na volta seguinte com o número dela, e a pré-inscrição fica «Já é aluno».

-- ---------------------------------------------------------------------------------------------------------------
-- 1. As apagadas: só o id e quando (para a cópia do KanGest as tirar também)
-- ---------------------------------------------------------------------------------------------------------------
create table if not exists private.escola_pre_inscricoes_apagadas (
  id uuid primary key,
  apagada_em timestamptz not null default now()
);
create index if not exists escola_pre_inscricoes_apagadas_em_idx on private.escola_pre_inscricoes_apagadas (apagada_em, id);

create or replace function private.escola_pre_inscricao_apagada()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into private.escola_pre_inscricoes_apagadas (id) values (old.id)
  on conflict (id) do update set apagada_em = now();
  return null;
end $$;
drop trigger if exists escola_pre_inscricao_apagada on public.escola_pre_inscricoes;
create trigger escola_pre_inscricao_apagada after delete on public.escola_pre_inscricoes
  for each row execute function private.escola_pre_inscricao_apagada();

-- ---------------------------------------------------------------------------------------------------------------
-- 2. As novidades da escola para o posto que manda nela
-- ---------------------------------------------------------------------------------------------------------------
-- p_cursores: { "pre_inscricoes": { "em": "...", "id": "..." } } (vazio na primeira vez: vêm todas). Devolve
-- { pre_inscricoes: [...], cursores: { pre_inscricoes }, mais: { pre_inscricoes } }. Um posto que não manda na escola
-- não recebe nenhuma (null).
create or replace function public.kangest_escola_novidades(p_posto uuid, p_cursores jsonb, p_limite integer default 200)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_limite integer := least(greatest(coalesce(p_limite, 200), 1), 500);
  v_em timestamptz := nullif(p_cursores #>> '{pre_inscricoes,em}', '')::timestamptz;
  v_id text := coalesce(p_cursores #>> '{pre_inscricoes,id}', '');
  v_lista jsonb;
  v_ultima jsonb;
begin
  if not exists (select 1 from public.kangest_postos p where p.id = p_posto and p.estado = 'activo') then
    raise exception 'Posto desconhecido ou revogado.' using errcode = '42501';
  end if;
  if not exists (select 1 from public.kangest_postos p where p.id = p_posto and p.manda_escola) then
    return null;
  end if;

  with todas as (
    select pi.id::text as id, pi.updated as em, false as apagada, pi.id as pid
      from public.escola_pre_inscricoes pi
    union all
    select a.id::text, a.apagada_em, true, null::uuid
      from private.escola_pre_inscricoes_apagadas a
  ),
  sel as (
    select t.* from todas t
     where v_em is null or (t.em, t.id) > (v_em, v_id)
     order by t.em, t.id
     limit v_limite
  )
  select coalesce(jsonb_agg(
           case when s.apagada then jsonb_build_object('id', s.id, 'apagada', true, 'actualizada_em', s.em)
           else jsonb_build_object(
             'id', s.id, 'numero', pi.numero, 'estado', pi.estado, 'criada_em', pi.created, 'actualizada_em', pi.updated,
             'ano', y.nome, 'classe', c.nome, 'classe_ordem', c.ordem, 'curso', cu.nome, 'campus', st.name, 'tipo', pi.tipo,
             'aluno_nome', pi.aluno_nome, 'data_nascimento', pi.data_nascimento, 'sexo', pi.sexo,
             'escola_anterior', pi.escola_anterior, 'necessidades_especiais', pi.necessidades_especiais,
             'encarregado_nome', pi.encarregado_nome, 'encarregado_telefone', pi.encarregado_telefone,
             'encarregado_email', pi.encarregado_email, 'parentesco', pi.parentesco, 'observacoes', pi.observacoes,
             'nota_interna', pi.nota_interna, 'aluno_processo', al.numero_processo)
           end
           order by s.em, s.id), '[]'::jsonb),
         (array_agg(jsonb_build_object('em', s.em, 'id', s.id) order by s.em desc, s.id desc))[1]
    into v_lista, v_ultima
    from sel s
    left join public.escola_pre_inscricoes pi on pi.id = s.pid
    left join public.anos_lectivos y on y.id = pi.ano_lectivo_id
    left join public.classes c on c.id = pi.classe_id
    left join public.cursos cu on cu.id = pi.curso_id
    left join public.physical_stores st on st.id = pi.escola_id
    left join public.alunos al on al.id = pi.aluno_id;

  return jsonb_build_object(
    'pre_inscricoes', v_lista,
    'cursores', jsonb_build_object('pre_inscricoes', coalesce(v_ultima, p_cursores -> 'pre_inscricoes', '{}'::jsonb)),
    'mais', jsonb_build_object('pre_inscricoes', jsonb_array_length(v_lista) = v_limite));
end $$;
revoke all on function public.kangest_escola_novidades(uuid, jsonb, integer) from public, anon, authenticated;
grant execute on function public.kangest_escola_novidades(uuid, jsonb, integer) to service_role;

-- ---------------------------------------------------------------------------------------------------------------
-- 3. O aluno do KanGest que veio de uma pré-inscrição: a pré-inscrição fica «Já é aluno»
-- ---------------------------------------------------------------------------------------------------------------
-- p_itens: [{ "id": <id do aluno no KanGest>, "pre_inscricao": "PI-2026-00001" }], dos alunos que o site acabou de
-- receber deste posto. Uma pré-inscrição já ligada a outro aluno não muda. Devolve quantas mudaram.
create or replace function public.kangest_escola_pre_inscricoes_convertidas(p_posto uuid, p_itens jsonb)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  i jsonb;
  v_aluno uuid;
  v_n integer := 0;
  v_um integer;
begin
  if not exists (select 1 from public.kangest_postos p where p.id = p_posto and p.manda_escola and p.estado = 'activo') then
    raise exception 'Este KanGest não manda na escola (painel → Configurações → KanGest → Postos).';
  end if;
  for i in select value from jsonb_array_elements(coalesce(p_itens, '[]'::jsonb)) limit 200 loop
    continue when jsonb_typeof(i -> 'id') <> 'number' or coalesce(i ->> 'pre_inscricao', '') !~ '^PI-[0-9]{4}-[0-9]{5}$';
    select a.id into v_aluno from public.alunos a where a.kangest_posto = p_posto and a.kangest_id = (i ->> 'id')::bigint;
    continue when v_aluno is null;
    update public.escola_pre_inscricoes
       set estado = 'convertida', aluno_id = v_aluno, tratado_em = now(), updated = now()
     where numero = i ->> 'pre_inscricao'
       and (aluno_id is null or aluno_id = v_aluno)
       and (estado <> 'convertida' or aluno_id is null);
    get diagnostics v_um = row_count;
    if v_um > 0 then
      v_n := v_n + v_um;
      perform private.audit_write('escola_pre_inscricoes', i ->> 'pre_inscricao', 'update',
        'Pré-inscrição ' || (i ->> 'pre_inscricao') || ' passou a aluno no KanGest', jsonb_build_object('aluno_id', v_aluno), false);
    end if;
  end loop;
  return v_n;
end $$;
revoke all on function public.kangest_escola_pre_inscricoes_convertidas(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.kangest_escola_pre_inscricoes_convertidas(uuid, jsonb) to service_role;
revoke all on function private.escola_pre_inscricao_apagada() from public, anon, authenticated;

-- ---------------------------------------------------------------------------------------------------------------
-- 4. Em tempo real: uma pré-inscrição nova, mudada ou apagada acorda o posto que manda na escola
-- ---------------------------------------------------------------------------------------------------------------
-- O mesmo sinal das encomendas (docs/KANGEST-SINCRONIZACAO.md §9): «novidades», sem dados, no tópico do posto. O posto
-- vai logo buscá-las pelo canal assinado e cifrado; sem o sinal, chegam na volta seguinte (2 minutos).
create or replace function private.kangest_sinal_da_escola()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  p record;
begin
  for p in
    select k.topico from public.kangest_postos k
     where k.estado = 'activo' and k.manda_escola and k.topico is not null
  loop
    perform private.realtime_signal('kangest:' || p.topico, 'novidades', '{}'::jsonb, false);
  end loop;
  return null;
end;
$$;
revoke all on function private.kangest_sinal_da_escola() from public, anon, authenticated;
drop trigger if exists escola_pre_inscricoes_kangest_sinal on public.escola_pre_inscricoes;
create trigger escola_pre_inscricoes_kangest_sinal
  after insert or update or delete on public.escola_pre_inscricoes
  for each statement execute function private.kangest_sinal_da_escola();
