-- Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).
--
-- Os cursos do ensino médio (o II ciclo do ensino secundário), por inteiro (docs/GESTAO-ESCOLAR.md §17):
--
-- - Cada curso diz o tipo (o ensino geral, da 10.ª à 12.ª classe; o técnico-profissional e a formação de professores,
--   até à 13.ª), até que classe vai, a coordenação, as vagas da 10.ª classe em cada ano e, para o site, a descrição e
--   as saídas. A ordem é a da oferta formativa.
-- - A área pedagógica cria-os, muda-os e apaga-os (`escola_apagar_curso`): um curso com turmas não se apaga (as turmas
--   e o percurso dos alunos ficam; desactiva-se), nem com pré-inscrições por tratar. O plano curricular dele sai com ele.
-- - O painel vê, de cada curso, as turmas e os alunos do ano, as disciplinas no plano e as pré-inscrições por tratar
--   (`escola_cursos_resumo`).
-- - A oferta formativa do site (`escola_oferta_publica`) passa a mostrar o tipo, as classes, a descrição, as saídas e
--   as vagas de cada curso activo, pela ordem escolhida.

-- ---------------------------------------------------------------------------------------------------------------
-- 1. Os campos novos
-- ---------------------------------------------------------------------------------------------------------------
alter table public.cursos
  add column if not exists tipo text not null default 'geral' check (tipo in ('geral', 'tecnico', 'magisterio')),
  add column if not exists classe_final smallint not null default 12 check (classe_final in (12, 13)),
  add column if not exists descricao text not null default '' check (length(descricao) <= 2000),
  add column if not exists saidas text not null default '' check (length(saidas) <= 1000),
  add column if not exists vagas smallint check (vagas between 1 and 2000),
  add column if not exists coordenador_id uuid references public.professores (id) on delete set null,
  add column if not exists ordem smallint not null default 0 check (ordem between 0 and 99),
  add column if not exists created timestamptz not null default now(),
  add column if not exists updated timestamptz not null default now();

comment on column public.cursos.tipo is
  'geral (ensino secundário geral, 10.ª à 12.ª), tecnico (técnico-profissional) ou magisterio (formação de professores), estes até à 13.ª.';
comment on column public.cursos.classe_final is 'A última classe do curso: a 12.ª ou a 13.ª.';
comment on column public.cursos.vagas is 'As vagas da 10.ª classe em cada ano (vazio: sem número).';

create index if not exists cursos_coordenador_idx on public.cursos (coordenador_id);

-- O nome sem espaços a mais; o `updated` acompanha cada mudança.
create or replace function private.escola_curso_arrumar()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.nome := btrim(regexp_replace(new.nome, '\s+', ' ', 'g'));
  new.sigla := upper(btrim(new.sigla));
  new.descricao := btrim(new.descricao);
  new.saidas := btrim(new.saidas);
  new.updated := now();
  return new;
end $$;
revoke all on function private.escola_curso_arrumar() from public, anon, authenticated;

drop trigger if exists cursos_arrumar on public.cursos;
create trigger cursos_arrumar before insert or update on public.cursos
  for each row execute function private.escola_curso_arrumar();

-- ---------------------------------------------------------------------------------------------------------------
-- 2. Apagar um curso, com segurança
-- ---------------------------------------------------------------------------------------------------------------
create or replace function public.escola_apagar_curso(p_curso uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_nome text;
  v_turmas int;
  v_pendentes int;
  v_plano int;
begin
  perform private.escola_exigir(array['escola_pedagogico']);
  select nome into v_nome from public.cursos where id = p_curso for update;
  if v_nome is null then raise exception 'Curso não encontrado.'; end if;

  select count(*) into v_turmas from public.turmas where curso_id = p_curso;
  if v_turmas > 0 then
    raise exception 'O curso % tem % turma(s): não se apaga, para não perder as turmas e o percurso dos alunos. Desactive-o.',
      v_nome, v_turmas;
  end if;
  select count(*) into v_pendentes from public.escola_pre_inscricoes
  where curso_id = p_curso and estado in ('pendente', 'contactada', 'aceite');
  if v_pendentes > 0 then
    raise exception 'O curso % tem % pré-inscrição(ões) por tratar: trate-as primeiro (ou desactive o curso).', v_nome, v_pendentes;
  end if;

  select count(*) into v_plano from public.plano_curricular where curso_id = p_curso;
  delete from public.cursos where id = p_curso;   -- o plano do curso sai com ele (on delete cascade)
  return jsonb_build_object('curso', v_nome, 'disciplinas_do_plano', v_plano);
end $$;
revoke all on function public.escola_apagar_curso(uuid) from public, anon;
grant execute on function public.escola_apagar_curso(uuid) to authenticated, service_role;

-- ---------------------------------------------------------------------------------------------------------------
-- 3. O resumo de cada curso, para o painel
-- ---------------------------------------------------------------------------------------------------------------
create or replace function public.escola_cursos_resumo(p_ano uuid default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_ano uuid := coalesce(p_ano, (select id from public.anos_lectivos where activo limit 1));
begin
  perform private.escola_exigir(array['escola_secretaria', 'escola_pedagogico', 'escola_direccao']);
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'curso_id', cu.id,
      'turmas', (select count(*) from public.turmas t where t.curso_id = cu.id and t.ano_lectivo_id = v_ano),
      'turmas_todas', (select count(*) from public.turmas t where t.curso_id = cu.id),
      'alunos', (select count(*) from public.matriculas m join public.turmas t on t.id = m.turma_id
                 where t.curso_id = cu.id and t.ano_lectivo_id = v_ano and m.estado = 'activa'),
      'disciplinas', (select count(*) from public.plano_curricular p where p.curso_id = cu.id),
      'pre_inscricoes', (select count(*) from public.escola_pre_inscricoes x
                         where x.curso_id = cu.id and x.estado in ('pendente', 'contactada', 'aceite'))
    ) order by cu.ordem, cu.nome)
    from public.cursos cu
  ), '[]'::jsonb);
end $$;
revoke all on function public.escola_cursos_resumo(uuid) from public, anon;
grant execute on function public.escola_cursos_resumo(uuid) to authenticated, service_role;

-- ---------------------------------------------------------------------------------------------------------------
-- 4. A oferta formativa do site, com os cursos por inteiro
-- ---------------------------------------------------------------------------------------------------------------
create or replace function public.escola_oferta_publica()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with cfg as (
    select c.nome_da_escola, c.pre_inscricoes_abertas, c.pre_inscricoes_texto, c.oferta_mostrar_precos,
           private.escola_ano_das_pre_inscricoes() as ano_id
    from public.escola_configuracoes c where c.id
  ),
  ano as (select a.id, a.nome, a.inicio, a.fim from public.anos_lectivos a join cfg on a.id = cfg.ano_id),
  oferta as (select c.* from public.classes c where c.na_oferta)
  select jsonb_build_object(
    'escola', (select nome_da_escola from cfg),
    'pre_inscricoes', jsonb_build_object(
      'abertas', coalesce((select pre_inscricoes_abertas from cfg), false),
      'texto', coalesce((select pre_inscricoes_texto from cfg), ''),
      'ano', (select to_jsonb(ano) from ano)
    ),
    'classes', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', c.id, 'nome', c.nome, 'ordem', c.ordem, 'ciclo', c.ciclo, 'nota_maxima', c.nota_maxima,
        'plano', coalesce((
          select jsonb_agg(jsonb_build_object(
            'curso_id', p.curso_id, 'disciplina', d.nome, 'sigla', d.sigla, 'carga_semanal', p.carga_semanal,
            'com_exame', p.com_exame
          ) order by p.ordem, d.nome)
          from public.plano_curricular p
          join public.disciplinas d on d.id = p.disciplina_id and d.activa
          left join public.cursos cu on cu.id = p.curso_id
          where p.classe_id = c.id and (p.curso_id is null or (cu.activo and c.ordem <= cu.classe_final))
        ), '[]'::jsonb)
      ) order by c.ordem)
      from oferta c
    ), '[]'::jsonb),
    'cursos', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', cu.id, 'nome', cu.nome, 'sigla', cu.sigla, 'tipo', cu.tipo, 'classe_final', cu.classe_final,
        'descricao', cu.descricao, 'saidas', cu.saidas, 'vagas', cu.vagas
      ) order by cu.ordem, cu.nome)
      from public.cursos cu where cu.activo
    ), '[]'::jsonb),
    'campus', coalesce((
      select jsonb_agg(jsonb_build_object('id', s.id, 'nome', s.name, 'provincia', s.province) order by s.sort_order, s.name)
      from public.physical_stores s where s.active
    ), '[]'::jsonb),
    'precos', case when coalesce((select oferta_mostrar_precos from cfg), false) then coalesce((
      select jsonb_agg(jsonb_build_object(
        'classe_id', pr.classe_id, 'propina', pr.propina, 'taxa_matricula', pr.taxa_matricula,
        'taxa_confirmacao', pr.taxa_confirmacao))
      from public.precos pr join ano on ano.id = pr.ano_lectivo_id join oferta c on c.id = pr.classe_id
    ), '[]'::jsonb) else '[]'::jsonb end
  );
$$;
revoke all on function public.escola_oferta_publica() from public;
grant execute on function public.escola_oferta_publica() to anon, authenticated, service_role;
