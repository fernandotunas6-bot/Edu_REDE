-- Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).
--
-- Os cursos do ensino médio e as regras de avaliação do site no KanGest Escola, e o curso das turmas do KanGest no site
-- (docs/GESTAO-ESCOLAR.md §8 e §19):
--
-- - Nas novidades do posto que manda na escola segue um fluxo novo, `academico`: a fotografia inteira dos cursos (o
--   nome, a sigla, o tipo, a classe final, a coordenação, as vagas, se está activo, a ordem) e das classes com as
--   regras de avaliação (private.escola_regras_json), só quando mudou alguma coisa: o cursor é a versão (o md5 da
--   fotografia). O KanGest guarda os cursos para as turmas do II ciclo e faz as pautas com as regras do site.
-- - Cada turma do KanGest pode trazer o `curso` (o nome ou a sigla): o site liga-a ao curso dele com esse nome (ou
--   sigla). Um curso que o site não tem deixa a turma sem curso.

-- ---------------------------------------------------------------------------------------------------------------
-- 1. O curso pelo nome ou pela sigla
-- ---------------------------------------------------------------------------------------------------------------
create or replace function private.escola_curso_do_texto(p text)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select cu.id from public.cursos cu
   where nullif(btrim(coalesce(p, '')), '') is not null
     and (lower(cu.nome) = lower(btrim(regexp_replace(p, '\s+', ' ', 'g'))) or (cu.sigla <> '' and upper(cu.sigla) = upper(btrim(p))))
   order by (lower(cu.nome) = lower(btrim(regexp_replace(p, '\s+', ' ', 'g')))) desc, cu.activo desc
   limit 1;
$$;
revoke all on function private.escola_curso_do_texto(text) from public, anon, authenticated;

-- ---------------------------------------------------------------------------------------------------------------
-- 2. A fotografia académica: os cursos e as regras de cada classe
-- ---------------------------------------------------------------------------------------------------------------
create or replace function private.escola_academico_json()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'cursos', coalesce((
      select jsonb_agg(jsonb_build_object(
        'nome', cu.nome, 'sigla', cu.sigla, 'tipo', cu.tipo, 'classe_final', cu.classe_final,
        'coordenacao', coalesce(p.nome, ''), 'vagas', cu.vagas, 'activo', cu.activo, 'ordem', cu.ordem
      ) order by cu.ordem, cu.nome)
      from public.cursos cu left join public.professores p on p.id = cu.coordenador_id
    ), '[]'::jsonb),
    'classes', coalesce((
      select jsonb_agg(jsonb_build_object('nome', c.nome, 'ordem', c.ordem, 'ciclo', c.ciclo,
                                          'regras', private.escola_regras_json(c.id)) order by c.ordem)
      from public.classes c
    ), '[]'::jsonb)
  );
$$;
revoke all on function private.escola_academico_json() from public, anon, authenticated;

-- ---------------------------------------------------------------------------------------------------------------
-- 3. As novidades da escola com o fluxo académico
-- ---------------------------------------------------------------------------------------------------------------
-- p_cursores: { pre_inscricoes, pedagogico, academico: { versao } }. O académico vai inteiro (uma fotografia, numa
-- lista de um), ou vazio quando o KanGest já tem esta versão.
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
  v_acad jsonb;
  v_versao text;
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

  -- os cursos e as regras de avaliação: a fotografia inteira, só quando mudou (o cursor é a versão)
  v_acad := private.escola_academico_json();
  v_versao := md5(v_acad::text);

  return jsonb_build_object(
    'pre_inscricoes', v_lista,
    'pedagogico', v_ped,
    'academico', case when coalesce(p_cursores #>> '{academico,versao}', '') = v_versao then '[]'::jsonb
                      else jsonb_build_array(v_acad || jsonb_build_object('versao', v_versao)) end,
    'cursores', jsonb_build_object(
      'pre_inscricoes', coalesce(v_ultima, p_cursores -> 'pre_inscricoes', '{}'::jsonb),
      'pedagogico', coalesce(v_ped_ultima, p_cursores -> 'pedagogico', '{}'::jsonb),
      'academico', jsonb_build_object('versao', v_versao)),
    'mais', jsonb_build_object(
      'pre_inscricoes', jsonb_array_length(v_lista) = v_limite,
      'pedagogico', jsonb_array_length(v_ped) = v_ped_limite,
      'academico', false));
end $$;
revoke all on function public.kangest_escola_novidades(uuid, jsonb, integer) from public, anon, authenticated;
grant execute on function public.kangest_escola_novidades(uuid, jsonb, integer) to service_role;

-- ---------------------------------------------------------------------------------------------------------------
-- 4. A recepção: o curso de cada turma
-- ---------------------------------------------------------------------------------------------------------------
create or replace function public.kangest_escola_do_posto(p_posto uuid, p_itens jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  i jsonb;
  v_out jsonb := '[]'::jsonb;
  v_lote jsonb := '[]'::jsonb;
  v_r jsonb;
begin
  if not exists (select 1 from public.kangest_postos p where p.id = p_posto and p.manda_escola and p.estado = 'activo') then
    raise exception 'Este KanGest não manda na escola (painel → Configurações → KanGest → Postos).';
  end if;
  perform set_config('edu.kangest', 'on', true);
  for i in select value from jsonb_array_elements(coalesce(p_itens, '[]'::jsonb)) limit 200 loop
    if i ->> 'tipo' = 'recibo' then
      if jsonb_array_length(v_lote) > 0 then
        v_out := v_out || private.kangest_escola_do_posto_registos(p_posto, v_lote);
        v_lote := '[]'::jsonb;
      end if;
      begin
        v_r := private.kangest_escola_recibo(p_posto, i);
      exception when others then
        v_r := jsonb_build_object('estado', 'erro', 'erro', left(sqlerrm, 300));
      end;
      v_out := v_out || jsonb_build_array(jsonb_build_object('tipo', 'recibo', 'id', i -> 'id') || v_r);
    else
      v_lote := v_lote || jsonb_build_array(i);
    end if;
  end loop;
  if jsonb_array_length(v_lote) > 0 then
    v_out := v_out || private.kangest_escola_do_posto_registos(p_posto, v_lote);
  end if;
  -- o curso de cada turma (o II ciclo): pelo nome ou pela sigla dos cursos do site; sem curso, ou um que o site não
  -- tem, a turma fica sem curso
  for i in select value from jsonb_array_elements(coalesce(p_itens, '[]'::jsonb)) limit 200 loop
    if i ->> 'tipo' = 'turma' and jsonb_typeof(i -> 'id') = 'number' and i ? 'curso' then
      update public.turmas t set curso_id = private.escola_curso_do_texto(i ->> 'curso')
       where t.kangest_posto = p_posto and t.kangest_id = (i ->> 'id')::bigint
         and t.curso_id is distinct from private.escola_curso_do_texto(i ->> 'curso');
    end if;
  end loop;
  return v_out;
end $$;
revoke all on function public.kangest_escola_do_posto(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.kangest_escola_do_posto(uuid, jsonb) to service_role;
