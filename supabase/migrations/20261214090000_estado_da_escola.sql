-- Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).

-- O estado da escola num olhar (docs/GESTAO-ESCOLAR.md §21): o que está configurado e o que falta em cada módulo da
-- gestão escolar (o ano lectivo, os trimestres, as definições, a oferta, o plano curricular, os cursos, os preços, as
-- salas, os professores, as turmas, os horários, as matrículas, as pré-inscrições e os avisos) e a ligação ao KanGest
-- (os postos, a última sincronização e o último erro). A tabela dos postos só o servidor a lê: daqui sai só o que a
-- equipa da escola precisa de ver.
create or replace function public.escola_estado(p_ano uuid default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_ano public.anos_lectivos;
  v_cfg public.escola_configuracoes;
  v_out jsonb;
begin
  perform private.escola_exigir(array['escola_secretaria', 'escola_tesouraria', 'escola_pedagogico', 'escola_direccao']);
  -- o ano pedido, ou o activo
  select a.* into v_ano from public.anos_lectivos a
  where (p_ano is not null and a.id = p_ano) or (p_ano is null and a.activo)
  limit 1;
  select c.* into v_cfg from public.escola_configuracoes c limit 1;

  with t as (
    select t.*, c.nome as classe_nome,
           (select count(*) from public.matriculas m where m.turma_id = t.id and m.estado = 'activa')::int as alunos
    from public.turmas t
    join public.classes c on c.id = t.classe_id
    where t.ano_lectivo_id = v_ano.id
  ),
  linhas as (
    select t.id as turma_id, dt.disciplina_id, a.professor_id
    from t
    cross join lateral private.escola_disciplinas_da_turma(t.id) dt
    left join public.atribuicoes a on a.turma_id = t.id and a.disciplina_id = dt.disciplina_id
  )
  select jsonb_build_object(
    'ano', case when v_ano.id is null then null else jsonb_build_object(
      'id', v_ano.id, 'nome', v_ano.nome, 'inicio', v_ano.inicio, 'fim', v_ano.fim, 'activo', v_ano.activo) end,
    'anos', (select count(*) from public.anos_lectivos),
    'trimestres', jsonb_build_object(
      'total', (select count(*) from public.trimestres tr where tr.ano_lectivo_id = v_ano.id),
      'com_datas', (select count(*) from public.trimestres tr where tr.ano_lectivo_id = v_ano.id and tr.inicio is not null and tr.fim is not null),
      'fechados', (select count(*) from public.trimestres tr where tr.ano_lectivo_id = v_ano.id and tr.estado = 'fechado'),
      'publicados', (select count(*) from public.trimestres tr where tr.ano_lectivo_id = v_ano.id and tr.notas_publicadas)),
    'configuracao', jsonb_build_object(
      'nome_da_escola', v_cfg.nome_da_escola, 'dia_de_vencimento', v_cfg.dia_de_vencimento,
      'multa_percentagem', v_cfg.multa_percentagem, 'multa_tolerancia_dias', v_cfg.multa_tolerancia_dias,
      'peso_exame', v_cfg.peso_exame,
      'avisos_propinas', v_cfg.avisos_propinas, 'avisos_notas', v_cfg.avisos_notas,
      'avisos_faltas', v_cfg.avisos_faltas, 'avisos_sms', v_cfg.avisos_sms),
    'classes', jsonb_build_object(
      'total', (select count(*) from public.classes),
      'na_oferta', (select count(*) from public.classes c where c.na_oferta),
      'ii_ciclo_na_oferta', (select count(*) from public.classes c where c.na_oferta and c.ciclo = 'ii_ciclo')),
    'plano', jsonb_build_object(
      'disciplinas_activas', (select count(*) from public.disciplinas d where d.activa),
      'classes_sem_plano', coalesce((
        select jsonb_agg(c.nome order by c.ordem) from public.classes c
        where c.na_oferta and not exists (select 1 from public.plano_curricular p where p.classe_id = c.id)), '[]'::jsonb)),
    'cursos', jsonb_build_object(
      'activos', (select count(*) from public.cursos cu where cu.activo),
      'sem_plano', coalesce((
        select jsonb_agg(cu.nome order by cu.ordem, cu.nome) from public.cursos cu
        where cu.activo and not exists (select 1 from public.plano_curricular p where p.curso_id = cu.id)), '[]'::jsonb)),
    -- sem a tabela de preços da classe, a matrícula é recusada (escola_matricular)
    'precos', jsonb_build_object(
      'classes_sem_preco', coalesce((
        select jsonb_agg(distinct t.classe_nome) from t
        where not exists (select 1 from public.precos pr where pr.ano_lectivo_id = v_ano.id and pr.classe_id = t.classe_id)), '[]'::jsonb)),
    'salas', jsonb_build_object(
      'activas', (select count(*) from public.salas s where s.activa),
      'lugares', coalesce((select sum(s.capacidade) from public.salas s where s.activa), 0)),
    'professores', jsonb_build_object(
      'activos', (select count(*) from public.professores p where p.activo),
      'com_conta', (select count(*) from public.professores p where p.activo and p.profile_id is not null),
      'acima_do_maximo', (
        select count(*) from public.professores p
        where p.activo and p.carga_maxima > 0
          and p.carga_maxima < (
            select coalesce(sum(pc.carga_semanal), 0) from linhas l
            join t on t.id = l.turma_id
            cross join lateral (
              select x.carga_semanal from public.plano_curricular x
              where x.classe_id = t.classe_id and x.disciplina_id = l.disciplina_id and (x.curso_id is null or x.curso_id = t.curso_id)
              order by x.curso_id nulls last limit 1) pc
            where l.professor_id = p.id))),
    'turmas', jsonb_build_object(
      'total', (select count(*) from t),
      'alunos', coalesce((select sum(t.alunos) from t), 0),
      'lugares', coalesce((select sum(t.capacidade) from t), 0),
      'cheias', (select count(*) from t where t.alunos >= t.capacidade),
      'sem_director', (select count(*) from t where t.director_id is null),
      'sem_sala', (select count(*) from t where btrim(coalesce(t.sala, '')) = ''),
      'sem_horario', (select count(*) from t where not exists (select 1 from public.horarios h where h.turma_id = t.id)),
      'disciplinas_sem_professor', (select count(*) from linhas l where l.professor_id is null)),
    'alunos', jsonb_build_object(
      'activos', (select count(*) from public.alunos a where a.estado = 'activo'),
      'matriculas', (select count(*) from public.matriculas m where m.ano_lectivo_id = v_ano.id and m.estado = 'activa'),
      'sem_matricula', (
        select count(*) from public.alunos a
        where a.estado = 'activo' and v_ano.id is not null
          and not exists (select 1 from public.matriculas m where m.aluno_id = a.id and m.ano_lectivo_id = v_ano.id and m.estado <> 'anulada')),
      'sem_encarregado', (
        select count(*) from public.alunos a
        where a.estado = 'activo' and not exists (select 1 from public.aluno_encarregados ae where ae.aluno_id = a.id))),
    'pre_inscricoes', jsonb_build_object(
      'pendentes', (select count(*) from public.escola_pre_inscricoes p where p.estado = 'pendente')),
    'kangest', jsonb_build_object(
      'manda', exists (select 1 from public.kangest_postos k where k.manda_escola and k.estado = 'activo'),
      'postos', coalesce((
        select jsonb_agg(jsonb_build_object(
          'nome', k.nome, 'estado', k.estado, 'manda_escola', k.manda_escola, 'campus', coalesce(ps.name, ''),
          'ultima_sinc', k.ultima_sinc, 'ultimo_erro', k.ultimo_erro, 'versao_programa', k.versao_programa)
          order by k.manda_escola desc, k.nome)
        from public.kangest_postos k
        left join public.physical_stores ps on ps.id = k.store_id
        where k.estado <> 'revogado'), '[]'::jsonb))
  ) into v_out;
  return v_out;
end $$;
revoke all on function public.escola_estado(uuid) from public, anon;
grant execute on function public.escola_estado(uuid) to authenticated;
comment on function public.escola_estado(uuid) is
  'O estado da escola num olhar: o que está configurado e o que falta em cada módulo, e a ligação ao KanGest (docs/GESTAO-ESCOLAR.md §21).';
