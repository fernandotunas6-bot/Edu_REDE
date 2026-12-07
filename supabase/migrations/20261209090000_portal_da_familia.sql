-- Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).

-- Fase C (docs/GESTAO-ESCOLAR.md §16): o portal da família em «A minha escola», como o PowerSchool.
--
--   * escola_portal(p_aluno): o que o aluno e o encarregado vêem de uma vez: a turma e o director de turma, os
--     professores de cada disciplina, a assiduidade (por disciplina e falta a falta, com os pedidos de justificação),
--     o percurso dos anos anteriores e se o encarregado recebe os avisos da escola.
--   * Os pedidos de justificação: o encarregado explica uma falta; o director de turma (ou a secretaria, ou a área
--     pedagógica) aceita, e a falta fica justificada com esse texto, ou recusa, a dizer porquê. Quem tem de responder e
--     quem pediu recebem a notícia no sino do site.
--   * escola_os_meus_avisos(p_recebe): o encarregado liga ou desliga os avisos da escola (propinas, notas, faltas).
--   * O aviso das faltas (20261206150000_escola_avisos) passa a levar ao separador das faltas, onde se pede a
--     justificação.

-- ---------------------------------------------------------------------------------------------------------------
-- 1. Os pedidos de justificação: um por falta
-- ---------------------------------------------------------------------------------------------------------------
create table if not exists public.escola_justificacoes (
  aula_id uuid not null,
  matricula_id uuid not null,
  texto text not null check (length(btrim(texto)) between 3 and 300),
  estado text not null default 'pendente' check (estado in ('pendente', 'aceite', 'recusada')),
  pedido_por uuid references public.profiles (id) on delete set null,
  pedido_em timestamptz not null default now(),
  resposta text not null default '' check (length(resposta) <= 300),
  respondido_por uuid references public.profiles (id) on delete set null,
  respondido_em timestamptz,
  primary key (aula_id, matricula_id),
  foreign key (aula_id, matricula_id) references public.presencas (aula_id, matricula_id) on delete cascade
);
comment on table public.escola_justificacoes is
  'Os pedidos de justificação de faltas, do encarregado ao director de turma. Escrevem-se só por escola_pedir_justificacao e escola_responder_justificacao.';
create index if not exists escola_justificacoes_matricula_idx on public.escola_justificacoes (matricula_id);
create index if not exists escola_justificacoes_pendentes_idx on public.escola_justificacoes (pedido_em) where estado = 'pendente';
create index if not exists escola_justificacoes_pedido_por_idx on public.escola_justificacoes (pedido_por);
create index if not exists escola_justificacoes_respondido_por_idx on public.escola_justificacoes (respondido_por);

alter table public.escola_justificacoes enable row level security;
drop policy if exists escola_justificacoes_ler on public.escola_justificacoes;
-- Quem vê a presença vê o pedido: a equipa, os professores da turma, o aluno e o encarregado.
create policy escola_justificacoes_ler on public.escola_justificacoes for select to authenticated
  using (private.escola_matricula_visivel(matricula_id));
revoke all on table public.escola_justificacoes from public, anon, authenticated;
grant select on public.escola_justificacoes to authenticated;
grant select on public.escola_justificacoes to service_role;

-- Uma falta justificada por outro caminho (a secretaria em escola_justificar_falta, o KanGest) dá o pedido por aceite;
-- se a falta deixar de o ser (o professor corrigiu a presença), o pedido deixa de fazer sentido e sai.
create or replace function private.escola_justificacoes_da_presenca()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.estado = old.estado or new.estado = 'falta' then return null; end if;
  if new.estado = 'falta_justificada' then
    update public.escola_justificacoes
    set estado = 'aceite', respondido_por = coalesce(respondido_por, auth.uid()), respondido_em = coalesce(respondido_em, now())
    where aula_id = new.aula_id and matricula_id = new.matricula_id and estado = 'pendente';
  else
    delete from public.escola_justificacoes
    where aula_id = new.aula_id and matricula_id = new.matricula_id and estado = 'pendente';
  end if;
  return null;
end $$;
drop trigger if exists escola_justificacoes_da_presenca on public.presencas;
create trigger escola_justificacoes_da_presenca after update of estado on public.presencas
  for each row execute function private.escola_justificacoes_da_presenca();

-- ---------------------------------------------------------------------------------------------------------------
-- 2. Pedir e responder
-- ---------------------------------------------------------------------------------------------------------------

-- O encarregado pede a justificação de uma falta do seu educando (pode reescrever o pedido enquanto não tem resposta,
-- e pedir outra vez depois de recusado). O director de turma recebe a notícia no sino.
create or replace function public.escola_pedir_justificacao(p_aula uuid, p_matricula uuid, p_texto text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_aluno uuid;
  v_nome text;
  v_estado text;
  v_turma uuid;
  v_data date;
  v_disc text;
  v_texto text := btrim(coalesce(p_texto, ''));
begin
  select m.aluno_id, a.nome into v_aluno, v_nome
  from public.matriculas m join public.alunos a on a.id = m.aluno_id
  where m.id = p_matricula;
  if auth.uid() is null or v_aluno is null or not exists (
    select 1 from public.aluno_encarregados ae join public.encarregados e on e.id = ae.encarregado_id
    where ae.aluno_id = v_aluno and e.profile_id = auth.uid()
  ) then
    raise exception 'Só o encarregado de educação do aluno pede a justificação de uma falta.' using errcode = '42501';
  end if;
  select p.estado, au.turma_id, au.data, d.nome into v_estado, v_turma, v_data, v_disc
  from public.presencas p
  join public.aulas au on au.id = p.aula_id
  join public.disciplinas d on d.id = au.disciplina_id
  where p.aula_id = p_aula and p.matricula_id = p_matricula;
  if v_estado is null then raise exception 'O aluno não tem esta aula.'; end if;
  if v_estado <> 'falta' then raise exception 'Só uma falta por justificar se pode justificar.'; end if;
  if length(v_texto) < 3 then raise exception 'Escreva o motivo da falta.'; end if;
  if length(v_texto) > 300 then raise exception 'O motivo vai até 300 caracteres.'; end if;

  insert into public.escola_justificacoes (aula_id, matricula_id, texto, pedido_por)
  values (p_aula, p_matricula, v_texto, auth.uid())
  on conflict (aula_id, matricula_id) do update
    set texto = excluded.texto, estado = 'pendente', pedido_por = excluded.pedido_por, pedido_em = now(),
        resposta = '', respondido_por = null, respondido_em = null;

  insert into public.customer_notifications (customer_id, kind, title, body, href, dispatched_at)
  select pr.profile_id, 'escola', left('Pedido de justificação · ' || private.escola_nome_curto(v_nome), 120),
    left(v_nome || ' faltou a ' || v_disc || ' no dia ' || to_char(v_data, 'DD/MM/YYYY') || '. Motivo: ' || v_texto, 500),
    '/escola?turma=' || v_turma || '&aba=faltas', now()
  from public.turmas t
  join public.professores pr on pr.id = t.director_id
  where t.id = v_turma and pr.activo and pr.profile_id is not null;

  return jsonb_build_object('estado', 'pendente');
end $$;

-- A resposta: a secretaria, a área pedagógica ou o director de turma (quem já justifica faltas). Aceite, a falta fica
-- justificada com o texto do pedido; recusada, diz-se porquê. Quem pediu recebe a notícia no sino.
create or replace function public.escola_responder_justificacao(p_aula uuid, p_matricula uuid, p_aceitar boolean, p_resposta text default '')
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_j public.escola_justificacoes%rowtype;
  v_turma uuid;
  v_data date;
  v_disc text;
  v_aluno uuid;
  v_nome text;
  v_resposta text := btrim(coalesce(p_resposta, ''));
begin
  select au.turma_id, au.data, d.nome into v_turma, v_data, v_disc
  from public.aulas au join public.disciplinas d on d.id = au.disciplina_id
  where au.id = p_aula;
  if v_turma is null then raise exception 'Aula não encontrada.'; end if;
  if not (private.escola_tem(array['escola_secretaria','escola_pedagogico']) or private.escola_director_da_turma(v_turma)) then
    raise exception 'Sem permissão: só a secretaria, a área pedagógica ou o director de turma.' using errcode = '42501';
  end if;
  select * into v_j from public.escola_justificacoes where aula_id = p_aula and matricula_id = p_matricula for update;
  if not found then raise exception 'Não há pedido de justificação para esta falta.'; end if;
  if v_j.estado <> 'pendente' then raise exception 'Este pedido já teve resposta.'; end if;
  if p_aceitar is null then raise exception 'Diga se aceita ou recusa o pedido.'; end if;
  if not p_aceitar and length(v_resposta) < 3 then raise exception 'Diga porque recusa a justificação.'; end if;
  if length(v_resposta) > 300 then raise exception 'A resposta vai até 300 caracteres.'; end if;

  if p_aceitar then
    update public.presencas set estado = 'falta_justificada', justificacao = v_j.texto
    where aula_id = p_aula and matricula_id = p_matricula and estado = 'falta';
  end if;
  update public.escola_justificacoes
  set estado = case when p_aceitar then 'aceite' else 'recusada' end, resposta = v_resposta,
      respondido_por = auth.uid(), respondido_em = now()
  where aula_id = p_aula and matricula_id = p_matricula;

  select m.aluno_id, a.nome into v_aluno, v_nome
  from public.matriculas m join public.alunos a on a.id = m.aluno_id where m.id = p_matricula;
  if v_j.pedido_por is not null then
    insert into public.customer_notifications (customer_id, kind, title, body, href, dispatched_at)
    values (v_j.pedido_por, 'escola',
      left(case when p_aceitar then 'Falta justificada · ' else 'Justificação recusada · ' end || private.escola_nome_curto(v_nome), 120),
      left('A falta de ' || v_nome || ' a ' || v_disc || ' no dia ' || to_char(v_data, 'DD/MM/YYYY')
        || case when p_aceitar then ' ficou justificada.' else ' não foi justificada: ' || v_resposta end, 500),
      '/escola?aluno=' || v_aluno || '&aba=faltas', now());
  end if;
  return jsonb_build_object('estado', case when p_aceitar then 'aceite' else 'recusada' end);
end $$;

-- ---------------------------------------------------------------------------------------------------------------
-- 3. Os avisos: o encarregado decide
-- ---------------------------------------------------------------------------------------------------------------
create or replace function public.escola_os_meus_avisos(p_recebe boolean)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then raise exception 'Entre na sua conta.' using errcode = '42501'; end if;
  if p_recebe is null then raise exception 'Diga se quer receber os avisos.'; end if;
  update public.encarregados set recebe_avisos = p_recebe where profile_id = auth.uid();
  if not found then
    raise exception 'Esta conta não é de um encarregado de educação.' using errcode = '42501';
  end if;
  return p_recebe;
end $$;

-- ---------------------------------------------------------------------------------------------------------------
-- 4. O portal: tudo de um aluno, de uma vez
-- ---------------------------------------------------------------------------------------------------------------
create or replace function public.escola_portal(p_aluno uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_aluno public.alunos%rowtype;
  v_mat record;
begin
  if not (private.escola_aluno_meu(p_aluno) or private.escola_tem(array['escola_secretaria','escola_pedagogico','escola_direccao'])) then
    raise exception 'Sem permissão para ver este aluno.' using errcode = '42501';
  end if;
  select * into v_aluno from public.alunos where id = p_aluno;
  if not found then raise exception 'Aluno não encontrado.'; end if;

  -- A matrícula deste ano (a do ano activo; sem ela, a mais recente), como em escola_minha_area.
  select m.id, m.turma_id, m.estado, t.nome as turma, t.turno, t.sala, c.nome as classe, cu.nome as curso,
         y.nome as ano, y.activo as ano_activo, pr.nome as director
  into v_mat
  from public.matriculas m
  join public.turmas t on t.id = m.turma_id
  join public.classes c on c.id = t.classe_id
  join public.anos_lectivos y on y.id = m.ano_lectivo_id
  left join public.cursos cu on cu.id = t.curso_id
  left join public.professores pr on pr.id = t.director_id
  where m.aluno_id = p_aluno and m.estado <> 'anulada'
  order by y.activo desc, y.inicio desc
  limit 1;

  return jsonb_build_object(
    'aluno', jsonb_build_object('id', v_aluno.id, 'nome', v_aluno.nome, 'numero_processo', v_aluno.numero_processo,
      'estado', v_aluno.estado),
    'matricula', case when v_mat.id is null then null else jsonb_build_object(
      'id', v_mat.id, 'turma_id', v_mat.turma_id, 'estado', v_mat.estado, 'classe', v_mat.classe, 'turma', v_mat.turma,
      'turno', v_mat.turno, 'sala', v_mat.sala, 'curso', v_mat.curso, 'ano', v_mat.ano, 'ano_activo', v_mat.ano_activo,
      'director', v_mat.director) end,
    'professores', case when v_mat.id is null then '[]'::jsonb else coalesce((
      select jsonb_agg(jsonb_build_object('disciplina', d.disciplina, 'professor', pr.nome) order by d.ordem, d.disciplina)
      from private.escola_disciplinas_da_turma(v_mat.turma_id) d
      left join public.atribuicoes a on a.turma_id = v_mat.turma_id and a.disciplina_id = d.disciplina_id
      left join public.professores pr on pr.id = a.professor_id
    ), '[]'::jsonb) end,
    'assiduidade', case when v_mat.id is null then null else (
      select jsonb_build_object(
        'aulas', count(*),
        'faltas', count(*) filter (where p.estado = 'falta'),
        'justificadas', count(*) filter (where p.estado = 'falta_justificada'),
        'atrasos', count(*) filter (where p.estado = 'atraso'),
        'por_disciplina', coalesce((
          select jsonb_agg(s.linha order by s.disciplina) from (
            select d.nome as disciplina, jsonb_build_object('disciplina', d.nome, 'aulas', count(*),
              'faltas', count(*) filter (where p2.estado = 'falta'),
              'justificadas', count(*) filter (where p2.estado = 'falta_justificada'),
              'atrasos', count(*) filter (where p2.estado = 'atraso')) as linha
            from public.presencas p2
            join public.aulas au2 on au2.id = p2.aula_id
            join public.disciplinas d on d.id = au2.disciplina_id
            where p2.matricula_id = v_mat.id
            group by d.nome
          ) s
        ), '[]'::jsonb),
        -- As faltas e os atrasos, um a um (os 200 mais recentes), com o pedido de justificação, se houver.
        'registos', coalesce((
          select jsonb_agg(r.linha order by r.data desc, r.tempo desc) from (
            select au3.data, au3.tempo, jsonb_build_object('aula_id', au3.id, 'data', au3.data, 'tempo', au3.tempo,
              'disciplina', d3.nome, 'estado', p3.estado, 'justificacao', p3.justificacao,
              'pedido', case when j.aula_id is null then null else jsonb_build_object('texto', j.texto, 'estado', j.estado,
                'resposta', j.resposta, 'pedido_em', j.pedido_em, 'respondido_em', j.respondido_em) end) as linha
            from public.presencas p3
            join public.aulas au3 on au3.id = p3.aula_id
            join public.disciplinas d3 on d3.id = au3.disciplina_id
            left join public.escola_justificacoes j on j.aula_id = p3.aula_id and j.matricula_id = p3.matricula_id
            where p3.matricula_id = v_mat.id and p3.estado <> 'presente'
            order by au3.data desc, au3.tempo desc
            limit 200
          ) r
        ), '[]'::jsonb))
      from public.presencas p where p.matricula_id = v_mat.id
    ) end,
    -- O percurso: cada ano, com o resultado (o gravado no fecho do ano; antes disso, o dos trimestres publicados).
    'percurso', coalesce((
      select jsonb_agg(jsonb_build_object('matricula_id', m.id, 'ano', y.nome, 'classe', c.nome, 'turma', t.nome,
        'estado', m.estado, 'actual', m.id = v_mat.id,
        'resultado', private.escola_resultado(m.id, true)
          || case when m.resultado is not null then jsonb_build_object('situacao', m.resultado) else '{}'::jsonb end
      ) order by y.inicio desc)
      from public.matriculas m
      join public.turmas t on t.id = m.turma_id
      join public.classes c on c.id = t.classe_id
      join public.anos_lectivos y on y.id = m.ano_lectivo_id
      where m.aluno_id = p_aluno and m.estado <> 'anulada'
    ), '[]'::jsonb),
    -- Só para o encarregado: se recebe os avisos da escola.
    'avisos', (
      select case when count(*) = 0 then null else jsonb_build_object('recebe', bool_and(e.recebe_avisos)) end
      from public.aluno_encarregados ae join public.encarregados e on e.id = ae.encarregado_id
      where ae.aluno_id = p_aluno and e.profile_id = auth.uid()
    )
  );
end $$;

-- ---------------------------------------------------------------------------------------------------------------
-- 5. O aviso das faltas leva ao separador das faltas, onde se pede a justificação
-- ---------------------------------------------------------------------------------------------------------------
create or replace function private.escola_gerar_avisos_faltas(p_dia date)
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_cfg public.escola_configuracoes%rowtype;
  v_n int := 0;
  r record;
begin
  select * into v_cfg from public.escola_configuracoes where id;
  if not coalesce(v_cfg.avisos_faltas, false) or p_dia is null then return 0; end if;
  for r in
    select m.aluno_id, a.nome, au.data, count(*)::int as n, string_agg(distinct d.nome, ', ' order by d.nome) as disciplinas
    from public.presencas p
    join public.aulas au on au.id = p.aula_id
    join public.matriculas m on m.id = p.matricula_id
    join public.alunos a on a.id = m.aluno_id
    join public.disciplinas d on d.id = au.disciplina_id
    where p.estado = 'falta' and au.data between p_dia - 2 and p_dia and m.estado = 'activa' and a.estado = 'activo'
    group by m.aluno_id, a.nome, au.data
    order by au.data
  loop
    v_n := v_n + private.escola_escrever_aviso('faltas', 'faltas:' || r.aluno_id || ':' || r.data, r.aluno_id, false,
      case when r.n = 1 then 'Falta' else 'Faltas' end || ' · ' || private.escola_nome_curto(r.nome),
      r.nome || ' faltou a ' || r.n || case when r.n = 1 then ' aula' else ' aulas' end || ' no dia '
        || to_char(r.data, 'DD/MM/YYYY') || ': ' || r.disciplinas
        || '. Se houve motivo, peça a justificação em «A minha escola».',
      '/escola?aluno=' || r.aluno_id || '&aba=faltas');
  end loop;
  return v_n;
end $$;

-- ---------------------------------------------------------------------------------------------------------------
-- 6. Quem chama as funções
-- ---------------------------------------------------------------------------------------------------------------
revoke all on function private.escola_justificacoes_da_presenca() from public, anon, authenticated;
revoke all on function private.escola_gerar_avisos_faltas(date) from public, anon, authenticated;
revoke all on function
  public.escola_pedir_justificacao(uuid, uuid, text), public.escola_responder_justificacao(uuid, uuid, boolean, text),
  public.escola_os_meus_avisos(boolean), public.escola_portal(uuid)
  from public, anon;
grant execute on function
  public.escola_pedir_justificacao(uuid, uuid, text), public.escola_responder_justificacao(uuid, uuid, boolean, text),
  public.escola_os_meus_avisos(boolean), public.escola_portal(uuid)
  to authenticated, service_role;
