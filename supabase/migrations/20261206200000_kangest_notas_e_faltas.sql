-- Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).

-- As notas, os exames e as faltas do site no KanGest Escola (docs/GESTAO-ESCOLAR.md §8).
--
-- Com um KanGest a mandar na escola, os professores continuam a lançar no site as notas (MAC, NPP e NPT), os exames e
-- as faltas (o livro de ponto). Para a secretaria imprimir lá as pautas, os boletins e o mapa de aproveitamento, o site
-- manda-os ao KanGest nas novidades de cada sincronização, no fluxo `pedagogico`: por matrícula (só as que vieram desse
-- KanGest), a fotografia completa das notas, dos exames e das faltas, sempre que alguma mudou. Uma fotografia completa
-- leva também o que se apagou, e mandá-la duas vezes não estraga nada.
--
-- As faltas vão por disciplina e dia, com os tempos lectivos (o site marca-as por tempo). Um atraso não é falta. Sem
-- sinal em tempo real (uma pauta gravada seriam dezenas): chegam na volta seguinte, de 2 em 2 minutos.

-- ---------------------------------------------------------------------------------------------------------------
-- 1. As matrículas cujas notas, exames ou faltas mudaram
-- ---------------------------------------------------------------------------------------------------------------
create table if not exists private.escola_pedagogico_mudou (
  matricula_id uuid primary key references public.matriculas (id) on delete cascade,
  em timestamptz not null default now()
);
create index if not exists escola_pedagogico_mudou_em_idx on private.escola_pedagogico_mudou (em, matricula_id);

-- Só as matrículas que vieram de um KanGest (as outras não têm para onde ir).
create or replace function private.escola_marcar_pedagogico(p_matricula uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into private.escola_pedagogico_mudou (matricula_id, em)
  select m.id, now() from public.matriculas m where m.id = p_matricula and m.kangest_id is not null
  on conflict (matricula_id) do update set em = now();
$$;

create or replace function private.escola_pedagogico_mudou_gatilho()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op in ('INSERT', 'UPDATE') then
    perform private.escola_marcar_pedagogico(new.matricula_id);
  end if;
  if tg_op = 'DELETE' or (tg_op = 'UPDATE' and old.matricula_id is distinct from new.matricula_id) then
    perform private.escola_marcar_pedagogico(old.matricula_id);
  end if;
  return null;
end $$;

drop trigger if exists notas_kangest_pedagogico on public.notas;
create trigger notas_kangest_pedagogico after insert or update or delete on public.notas
  for each row execute function private.escola_pedagogico_mudou_gatilho();
drop trigger if exists exames_kangest_pedagogico on public.exames;
create trigger exames_kangest_pedagogico after insert or update or delete on public.exames
  for each row execute function private.escola_pedagogico_mudou_gatilho();
-- Nas presenças, só o que é ou foi falta: o livro de ponto grava um «presente» por aluno em cada aula, e isso não muda
-- nada no KanGest.
create or replace function private.escola_pedagogico_das_presencas()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op in ('INSERT', 'UPDATE') and new.estado in ('falta', 'falta_justificada')
     and (tg_op = 'INSERT' or old.estado is distinct from new.estado or old.justificacao is distinct from new.justificacao
          or old.matricula_id is distinct from new.matricula_id or old.aula_id is distinct from new.aula_id) then
    perform private.escola_marcar_pedagogico(new.matricula_id);
  end if;
  if tg_op in ('UPDATE', 'DELETE') and old.estado in ('falta', 'falta_justificada')
     and (tg_op = 'DELETE' or old.estado is distinct from new.estado or old.matricula_id is distinct from new.matricula_id
          or old.aula_id is distinct from new.aula_id) then
    perform private.escola_marcar_pedagogico(old.matricula_id);
  end if;
  return null;
end $$;
drop trigger if exists presencas_kangest_pedagogico on public.presencas;
create trigger presencas_kangest_pedagogico after insert or update or delete on public.presencas
  for each row execute function private.escola_pedagogico_das_presencas();

-- Uma aula que muda de dia ou de disciplina muda as faltas de quem faltou a ela.
create or replace function private.escola_pedagogico_da_aula()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.escola_marcar_pedagogico(p.matricula_id)
     from public.presencas p
    where p.aula_id = new.id and p.estado in ('falta', 'falta_justificada');
  return null;
end $$;
drop trigger if exists aulas_kangest_pedagogico on public.aulas;
create trigger aulas_kangest_pedagogico after update of data, disciplina_id on public.aulas
  for each row when (old.data is distinct from new.data or old.disciplina_id is distinct from new.disciplina_id)
  execute function private.escola_pedagogico_da_aula();

-- Uma matrícula que passa a ser de um KanGest (ou de outro) leva o que já tinha.
create or replace function private.escola_pedagogico_da_matricula()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.kangest_id is not null and (
       exists (select 1 from public.notas n where n.matricula_id = new.id)
    or exists (select 1 from public.exames e where e.matricula_id = new.id)
    or exists (select 1 from public.presencas p where p.matricula_id = new.id and p.estado in ('falta', 'falta_justificada'))) then
    perform private.escola_marcar_pedagogico(new.id);
  end if;
  return null;
end $$;
drop trigger if exists matriculas_kangest_pedagogico on public.matriculas;
create trigger matriculas_kangest_pedagogico after update of kangest_id, kangest_posto on public.matriculas
  for each row when (old.kangest_id is distinct from new.kangest_id or old.kangest_posto is distinct from new.kangest_posto)
  execute function private.escola_pedagogico_da_matricula();

-- O que já havia antes desta migração
insert into private.escola_pedagogico_mudou (matricula_id)
select m.id from public.matriculas m
 where m.kangest_id is not null
   and (exists (select 1 from public.notas n where n.matricula_id = m.id)
     or exists (select 1 from public.exames e where e.matricula_id = m.id)
     or exists (select 1 from public.presencas p where p.matricula_id = m.id and p.estado in ('falta', 'falta_justificada')))
on conflict (matricula_id) do nothing;

revoke all on function private.escola_marcar_pedagogico(uuid) from public, anon, authenticated;
revoke all on function private.escola_pedagogico_mudou_gatilho() from public, anon, authenticated;
revoke all on function private.escola_pedagogico_das_presencas() from public, anon, authenticated;
revoke all on function private.escola_pedagogico_da_aula() from public, anon, authenticated;
revoke all on function private.escola_pedagogico_da_matricula() from public, anon, authenticated;

-- ---------------------------------------------------------------------------------------------------------------
-- 2. A fotografia de uma matrícula, como o KanGest a recebe
-- ---------------------------------------------------------------------------------------------------------------
-- { matricula: <id no KanGest>, disciplinas: [{nome, sigla, com_exame, nuclear}], notas: [{disciplina, trimestre, mac,
-- npp, npt}], exames: [{disciplina, nota}], faltas: [{disciplina, data, tipo, tempos, motivo}] }. As disciplinas vão pelo
-- nome (o KanGest procura-as pelo nome, e depois pela sigla), com o exame e a «nuclear» do plano da classe da turma.
create or replace function private.escola_pedagogico_da_matricula_json(p_matricula uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with m as (
    select m.id, m.kangest_id, t.classe_id, t.curso_id
      from public.matriculas m join public.turmas t on t.id = m.turma_id
     where m.id = p_matricula
  ),
  faltas as (
    select d.nome as disciplina, a.data,
           case when bool_or(p.estado = 'falta') then 'INJUSTIFICADA' else 'JUSTIFICADA' end as tipo,
           count(*)::int as tempos,
           coalesce(left(string_agg(distinct nullif(btrim(p.justificacao), ''), '; '), 300), '') as motivo
      from public.presencas p
      join public.aulas a on a.id = p.aula_id
      join public.disciplinas d on d.id = a.disciplina_id
     where p.matricula_id = p_matricula and p.estado in ('falta', 'falta_justificada')
     group by d.nome, a.data
  ),
  usadas as (
    select n.disciplina_id from public.notas n where n.matricula_id = p_matricula
    union select e.disciplina_id from public.exames e where e.matricula_id = p_matricula
    union select a.disciplina_id from public.presencas p join public.aulas a on a.id = p.aula_id
           where p.matricula_id = p_matricula and p.estado in ('falta', 'falta_justificada')
  )
  select jsonb_build_object(
    'matricula', m.kangest_id,
    'disciplinas', coalesce((
      select jsonb_agg(jsonb_build_object('nome', d.nome, 'sigla', d.sigla,
                                          'com_exame', coalesce(pc.com_exame, false), 'nuclear', coalesce(pc.nuclear, false))
                       order by d.nome)
        from usadas u join public.disciplinas d on d.id = u.disciplina_id
        left join lateral (
          select pc.com_exame, pc.nuclear from public.plano_curricular pc
           where pc.classe_id = m.classe_id and pc.disciplina_id = d.id and (pc.curso_id is null or pc.curso_id = m.curso_id)
           order by pc.curso_id nulls last limit 1
        ) pc on true), '[]'::jsonb),
    'notas', coalesce((
      select jsonb_agg(jsonb_build_object('disciplina', d.nome, 'trimestre', n.trimestre, 'mac', n.mac, 'npp', n.npp, 'npt', n.npt)
                       order by d.nome, n.trimestre)
        from public.notas n join public.disciplinas d on d.id = n.disciplina_id
       where n.matricula_id = p_matricula and (n.mac is not null or n.npp is not null or n.npt is not null)), '[]'::jsonb),
    'exames', coalesce((
      select jsonb_agg(jsonb_build_object('disciplina', d.nome, 'nota', e.nota) order by d.nome)
        from public.exames e join public.disciplinas d on d.id = e.disciplina_id
       where e.matricula_id = p_matricula), '[]'::jsonb),
    'faltas', coalesce((
      select jsonb_agg(jsonb_build_object('disciplina', f.disciplina, 'data', f.data, 'tipo', f.tipo, 'tempos', f.tempos, 'motivo', f.motivo)
                       order by f.data, f.disciplina)
        from faltas f), '[]'::jsonb))
  from m;
$$;
revoke all on function private.escola_pedagogico_da_matricula_json(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------------------------------------------
-- 3. As novidades da escola: as pré-inscrições (20261206180000) e agora o fluxo pedagógico
-- ---------------------------------------------------------------------------------------------------------------
-- p_cursores: { "pre_inscricoes": { "em", "id" }, "pedagogico": { "em", "id" } } (vazios na primeira vez: vem tudo).
-- Devolve { pre_inscricoes, pedagogico, cursores: { pre_inscricoes, pedagogico }, mais: { … } }. O pedagógico vai em
-- páginas de 100 matrículas no máximo (cada uma leva tudo o que tem). Um posto que não manda na escola não recebe nada.
create or replace function public.kangest_escola_novidades(p_posto uuid, p_cursores jsonb, p_limite integer default 200)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_limite integer := least(greatest(coalesce(p_limite, 200), 1), 500);
  v_ped_limite integer := least(greatest(coalesce(p_limite, 200), 1), 100);
  v_em timestamptz := nullif(p_cursores #>> '{pre_inscricoes,em}', '')::timestamptz;
  v_id text := coalesce(p_cursores #>> '{pre_inscricoes,id}', '');
  v_ped_em timestamptz := nullif(p_cursores #>> '{pedagogico,em}', '')::timestamptz;
  v_ped_id text := coalesce(p_cursores #>> '{pedagogico,id}', '');
  v_lista jsonb;
  v_ultima jsonb;
  v_ped jsonb;
  v_ped_ultima jsonb;
begin
  if not exists (select 1 from public.kangest_postos p where p.id = p_posto and p.estado = 'activo') then
    raise exception 'Posto desconhecido ou revogado.' using errcode = '42501';
  end if;
  if not exists (select 1 from public.kangest_postos p where p.id = p_posto and p.manda_escola) then
    return null;
  end if;

  -- as pré-inscrições (e as apagadas, só com o id)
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

  -- as notas, os exames e as faltas das matrículas deste posto que mudaram
  with sel as (
    select mu.matricula_id, mu.em, mu.matricula_id::text as id
      from private.escola_pedagogico_mudou mu
      join public.matriculas m on m.id = mu.matricula_id
     where m.kangest_posto = p_posto and m.kangest_id is not null
       and (v_ped_em is null or (mu.em, mu.matricula_id::text) > (v_ped_em, v_ped_id))
     order by mu.em, mu.matricula_id::text
     limit v_ped_limite
  )
  select coalesce(jsonb_agg(private.escola_pedagogico_da_matricula_json(s.matricula_id) order by s.em, s.id), '[]'::jsonb),
         (array_agg(jsonb_build_object('em', s.em, 'id', s.id) order by s.em desc, s.id desc))[1]
    into v_ped, v_ped_ultima
    from sel s;

  return jsonb_build_object(
    'pre_inscricoes', v_lista,
    'pedagogico', v_ped,
    'cursores', jsonb_build_object(
      'pre_inscricoes', coalesce(v_ultima, p_cursores -> 'pre_inscricoes', '{}'::jsonb),
      'pedagogico', coalesce(v_ped_ultima, p_cursores -> 'pedagogico', '{}'::jsonb)),
    'mais', jsonb_build_object(
      'pre_inscricoes', jsonb_array_length(v_lista) = v_limite,
      'pedagogico', jsonb_array_length(v_ped) = v_ped_limite));
end $$;
revoke all on function public.kangest_escola_novidades(uuid, jsonb, integer) from public, anon, authenticated;
grant execute on function public.kangest_escola_novidades(uuid, jsonb, integer) to service_role;
