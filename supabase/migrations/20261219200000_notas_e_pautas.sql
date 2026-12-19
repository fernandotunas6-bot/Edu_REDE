-- Notas e pautas: períodos do ano lectivo, avaliações de cada disciplina na turma e as notas dos
-- alunos, com o histórico de cada alteração.
--
--   public.periodos         os períodos (trimestres) de um ano lectivo; `fechado` trava as notas
--   public.avaliacoes       uma prova, um trabalho ou uma oral de uma disciplina numa turma
--                           (turma_disciplinas) num período: nome, tipo, peso e escala (10, 20 ou 100).
--                           `publicada` mostra-a, com as notas, às famílias.
--   public.notas            a nota de um aluno numa avaliação (uma por aluno e avaliação)
--   public.notas_historico  cada mudança ou remoção de uma nota: valor antigo, novo, quem e quando.
--                           Só escrito pelo gatilho; ninguém o muda.
--
-- Quem vê:
--   períodos                todos os membros da escola
--   avaliações e notas      a escola inteira com `ver_pautas` ou `gerir_turmas` (e a direcção);
--                           o professor da disciplina na turma; o director de turma (todas as
--                           disciplinas da sua turma); a família, só das avaliações publicadas e só
--                           do seu aluno
--   histórico               os mesmos da equipa, nunca a família
-- Quem lança:
--   avaliações e notas      quem tem `lancar_notas` e lecciona aquela disciplina naquela turma, ou a
--                           direcção. Com o período fechado ninguém lança, muda ou apaga (só o
--                           servidor); a direcção reabre o período (`gerir_turmas`).
--   períodos                `gerir_turmas`
--
-- O servidor também fica preso às regras de integridade: chaves compostas com `escola_id`, o
-- período tem de ser do ano lectivo da turma, a nota não passa a escala, e só leva nota quem esteve
-- matriculado naquela turma.
--
-- Reverter: drop table public.notas_historico, public.notas, public.avaliacoes, public.periodos e as
-- funções private.ve_pautas_da_escola, private.acompanha_leccionacao, private.lecciona_disciplina,
-- private.pode_lancar_notas, private.familia_na_leccionacao, private.leccionacao_da_avaliacao,
-- private.avaliacoes_guarda, private.notas_guarda, private.notas_regista.

-- 1. Períodos -----------------------------------------------------------------------------------------

create table if not exists public.periodos (
  id uuid primary key default gen_random_uuid(),
  escola_id uuid not null,
  ano_lectivo_id uuid not null,
  nome text not null check (length(btrim(nome)) between 2 and 40),
  ordem int not null check (ordem between 1 and 6),
  inicio date,
  fim date,
  fechado boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (ano_lectivo_id, escola_id) references public.anos_lectivos (id, escola_id) on delete cascade,
  check (inicio is null or fim is null or fim > inicio),
  unique (ano_lectivo_id, ordem),
  unique (id, escola_id)
);
create index if not exists periodos_escola_idx on public.periodos (escola_id);
create index if not exists periodos_ano_escola_idx on public.periodos (ano_lectivo_id, escola_id);

-- 2. Avaliações ---------------------------------------------------------------------------------------

create table if not exists public.avaliacoes (
  id uuid primary key default gen_random_uuid(),
  escola_id uuid not null,
  turma_disciplina_id uuid not null,
  periodo_id uuid not null,
  nome text not null check (length(btrim(nome)) between 2 and 80),
  tipo text not null default 'teste' check (tipo in ('teste', 'trabalho', 'oral', 'exame', 'outro')),
  peso numeric(4, 2) not null default 1 check (peso > 0 and peso <= 10),
  escala int not null default 20 check (escala in (10, 20, 100)),
  data date,
  publicada boolean not null default false,
  criada_por uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (turma_disciplina_id, escola_id) references public.turma_disciplinas (id, escola_id) on delete cascade,
  foreign key (periodo_id, escola_id) references public.periodos (id, escola_id) on delete cascade,
  unique (id, escola_id)
);
create index if not exists avaliacoes_escola_idx on public.avaliacoes (escola_id);
create index if not exists avaliacoes_leccionacao_idx on public.avaliacoes (turma_disciplina_id, escola_id);
create index if not exists avaliacoes_periodo_idx on public.avaliacoes (periodo_id, escola_id);
create index if not exists avaliacoes_criada_por_idx on public.avaliacoes (criada_por);

-- 3. Notas e histórico --------------------------------------------------------------------------------

create table if not exists public.notas (
  id uuid primary key default gen_random_uuid(),
  escola_id uuid not null,
  avaliacao_id uuid not null,
  aluno_id uuid not null,
  valor numeric(5, 2) check (valor is null or valor >= 0),
  falta boolean not null default false,
  observacao text check (observacao is null or length(observacao) <= 240),
  lancada_por uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (avaliacao_id, escola_id) references public.avaliacoes (id, escola_id) on delete cascade,
  foreign key (aluno_id, escola_id) references public.alunos (id, escola_id) on delete cascade,
  -- Ou tem valor, ou o aluno faltou à prova.
  check (valor is not null or falta),
  unique (avaliacao_id, aluno_id)
);
create index if not exists notas_escola_idx on public.notas (escola_id);
create index if not exists notas_avaliacao_idx on public.notas (avaliacao_id, escola_id);
create index if not exists notas_aluno_idx on public.notas (aluno_id, escola_id);
create index if not exists notas_lancada_por_idx on public.notas (lancada_por);

create table if not exists public.notas_historico (
  id bigint generated always as identity primary key,
  escola_id uuid not null references public.escolas (id) on delete cascade,
  nota_id uuid not null,
  avaliacao_id uuid not null,
  aluno_id uuid not null,
  valor_antigo numeric(5, 2),
  valor_novo numeric(5, 2),
  falta_antiga boolean,
  falta_nova boolean,
  accao text not null check (accao in ('mudou', 'apagou')),
  mudado_por uuid references auth.users (id) on delete set null,
  mudado_em timestamptz not null default now()
);
create index if not exists notas_historico_escola_idx on public.notas_historico (escola_id);
create index if not exists notas_historico_avaliacao_idx on public.notas_historico (avaliacao_id);
create index if not exists notas_historico_mudado_por_idx on public.notas_historico (mudado_por);

-- 4. Quem vê e quem lança -----------------------------------------------------------------------------

-- As pautas da escola inteira.
create or replace function private.ve_pautas_da_escola(p_escola uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.pode_na_escola(p_escola, 'ver_pautas') or private.pode_na_escola(p_escola, 'gerir_turmas');
$$;

-- Membro activo da equipa, numa escola activa, com a sessão em aal2 se tiver MFA.
create or replace function private.e_equipa_activa(p_escola uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select auth.uid() is not null and private.mfa_da_escola() and exists (
    select 1
    from public.escola_membros m
    join public.escolas e on e.id = m.escola_id
    where m.escola_id = p_escola and m.user_id = auth.uid() and m.activo and e.activa
      and m.papel in ('direccao', 'secretaria', 'tesouraria', 'professor')
  );
$$;

-- A pessoa da sessão lecciona esta disciplina nesta turma.
create or replace function private.lecciona_disciplina(p_leccionacao uuid, p_escola uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.e_equipa_activa(p_escola) and exists (
    select 1 from public.turma_disciplinas td
    where td.id = p_leccionacao and td.escola_id = p_escola and td.professor_id = auth.uid()
  );
$$;

-- Lecciona esta disciplina na turma, ou dirige a turma.
create or replace function private.acompanha_leccionacao(p_leccionacao uuid, p_escola uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.e_equipa_activa(p_escola) and exists (
    select 1 from public.turma_disciplinas td
    join public.turmas t on t.id = td.turma_id and t.escola_id = td.escola_id
    where td.id = p_leccionacao and td.escola_id = p_escola
      and (td.professor_id = auth.uid() or t.director_turma = auth.uid())
  );
$$;

-- Lança notas: `lancar_notas` e lecciona a disciplina, ou é a direcção.
create or replace function private.pode_lancar_notas(p_leccionacao uuid, p_escola uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.e_direccao(p_escola)
      or (private.pode_na_escola(p_escola, 'lancar_notas') and private.lecciona_disciplina(p_leccionacao, p_escola));
$$;

-- Há um aluno da família da sessão matriculado na turma desta disciplina.
create or replace function private.familia_na_leccionacao(p_leccionacao uuid, p_escola uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.turma_disciplinas td
    join public.matriculas m on m.turma_id = td.turma_id and m.escola_id = td.escola_id
    where td.id = p_leccionacao and td.escola_id = p_escola
      and m.estado in ('activa', 'concluida')
      and private.e_familia_do_aluno(m.aluno_id, p_escola)
  );
$$;

-- A disciplina na turma de uma avaliação, e se está publicada (sem passar pela RLS de avaliacoes).
create or replace function private.leccionacao_da_avaliacao(p_avaliacao uuid)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select a.turma_disciplina_id from public.avaliacoes a where a.id = p_avaliacao;
$$;

create or replace function private.avaliacao_publicada(p_avaliacao uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select a.publicada from public.avaliacoes a where a.id = p_avaliacao), false);
$$;

do $$
declare f text;
begin
  foreach f in array array[
    'private.ve_pautas_da_escola(uuid)', 'private.e_equipa_activa(uuid)', 'private.lecciona_disciplina(uuid, uuid)',
    'private.acompanha_leccionacao(uuid, uuid)', 'private.pode_lancar_notas(uuid, uuid)',
    'private.familia_na_leccionacao(uuid, uuid)', 'private.leccionacao_da_avaliacao(uuid)', 'private.avaliacao_publicada(uuid)'
  ] loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated, service_role', f);
  end loop;
end $$;

-- 5. Integridade --------------------------------------------------------------------------------------

-- Avaliação: a disciplina na turma é desta escola, o período é do ano lectivo da turma e não está
-- fechado (para quem não é o servidor nem a administração). Uma avaliação com notas não desaparece
-- em cascata (tirar a disciplina da turma, apagar o período): apaga-se ela própria primeiro, e isso
-- fica no histórico de cada nota.
create or replace function private.avaliacoes_guarda()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_linha public.avaliacoes := case when tg_op = 'DELETE' then old else new end;
  v_fechado boolean;
begin
  if tg_op <> 'DELETE' then
    if not exists (
      select 1 from public.turma_disciplinas td
      join public.turmas t on t.id = td.turma_id and t.escola_id = td.escola_id
      join public.periodos p on p.id = new.periodo_id and p.escola_id = td.escola_id
      where td.id = new.turma_disciplina_id and td.escola_id = new.escola_id and p.ano_lectivo_id = t.ano_lectivo_id
    ) then
      raise exception 'O período e a disciplina têm de ser desta escola e do mesmo ano lectivo' using errcode = '23514';
    end if;
    if tg_op = 'INSERT' then
      new.criada_por := coalesce(new.criada_por, auth.uid());
    end if;
  end if;
  if auth.uid() is not null and not private.is_admin() then
    if tg_op = 'DELETE' and pg_trigger_depth() > 1 and exists (select 1 from public.notas n where n.avaliacao_id = old.id) then
      raise exception 'Há notas lançadas: apague primeiro as avaliações' using errcode = '42501';
    end if;
    select p.fechado into v_fechado from public.periodos p where p.id = v_linha.periodo_id;
    if v_fechado or (tg_op = 'UPDATE' and exists (select 1 from public.periodos p where p.id = old.periodo_id and p.fechado)) then
      raise exception 'O período está fechado: as avaliações já não mudam' using errcode = '42501';
    end if;
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end;
$$;

-- Nota: não passa a escala; o aluno esteve matriculado na turma; período aberto; regista quem lançou.
create or replace function private.notas_guarda()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_av uuid := case when tg_op = 'DELETE' then old.avaliacao_id else new.avaliacao_id end;
  v_escala int;
  v_turma uuid;
  v_fechado boolean;
begin
  select a.escala, td.turma_id, p.fechado into v_escala, v_turma, v_fechado
  from public.avaliacoes a
  join public.turma_disciplinas td on td.id = a.turma_disciplina_id
  join public.periodos p on p.id = a.periodo_id
  where a.id = v_av;

  if auth.uid() is not null and v_fechado and not private.is_admin() then
    raise exception 'O período está fechado: as notas já não mudam' using errcode = '42501';
  end if;
  if tg_op = 'DELETE' then
    return old;
  end if;
  if tg_op = 'UPDATE' and (new.avaliacao_id <> old.avaliacao_id or new.aluno_id <> old.aluno_id or new.escola_id <> old.escola_id) then
    raise exception 'Uma nota não muda de aluno nem de avaliação' using errcode = '23514';
  end if;
  if new.valor is not null and new.valor > v_escala then
    raise exception 'A nota passa a escala da avaliação (%)', v_escala using errcode = '23514';
  end if;
  if tg_op = 'INSERT' and not exists (
    select 1 from public.matriculas m
    where m.aluno_id = new.aluno_id and m.escola_id = new.escola_id and m.turma_id = v_turma
      and m.estado in ('activa', 'concluida', 'transferida')
  ) then
    raise exception 'O aluno não está matriculado nesta turma' using errcode = '23514';
  end if;
  if new.falta then
    new.valor := null;
  end if;
  new.lancada_por := coalesce(auth.uid(), new.lancada_por);
  return new;
end;
$$;

-- O histórico: cada mudança de valor ou remoção.
create or replace function private.notas_regista()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and new.valor is not distinct from old.valor and new.falta = old.falta then
    return new;
  end if;
  -- A escola a ser apagada (cascata da administração): não há onde registar.
  if not exists (select 1 from public.escolas e where e.id = old.escola_id) then
    return old;
  end if;
  insert into public.notas_historico (escola_id, nota_id, avaliacao_id, aluno_id, valor_antigo, valor_novo,
                                      falta_antiga, falta_nova, accao, mudado_por)
  values (old.escola_id, old.id, old.avaliacao_id, old.aluno_id, old.valor,
          case when tg_op = 'UPDATE' then new.valor end, old.falta, case when tg_op = 'UPDATE' then new.falta end,
          case when tg_op = 'UPDATE' then 'mudou' else 'apagou' end, auth.uid());
  return case when tg_op = 'UPDATE' then new else old end;
end;
$$;

revoke all on function private.avaliacoes_guarda() from public, anon, authenticated;
revoke all on function private.notas_guarda() from public, anon, authenticated;
revoke all on function private.notas_regista() from public, anon, authenticated;

drop trigger if exists avaliacoes_guarda on public.avaliacoes;
create trigger avaliacoes_guarda before insert or update or delete on public.avaliacoes
  for each row execute function private.avaliacoes_guarda();
drop trigger if exists notas_guarda on public.notas;
create trigger notas_guarda before insert or update or delete on public.notas
  for each row execute function private.notas_guarda();
drop trigger if exists notas_regista on public.notas;
create trigger notas_regista after update or delete on public.notas
  for each row execute function private.notas_regista();

do $$
declare t text;
begin
  foreach t in array array['periodos', 'avaliacoes', 'notas'] loop
    execute format('drop trigger if exists %I on public.%I', t || '_touch', t);
    execute format('create trigger %I before update on public.%I for each row execute function private.touch_updated_at()', t || '_touch', t);
  end loop;
end $$;

-- 6. Acesso e políticas -------------------------------------------------------------------------------

revoke all on public.periodos, public.avaliacoes, public.notas, public.notas_historico from anon, authenticated;
grant select, insert, update, delete on public.periodos, public.avaliacoes, public.notas to authenticated;
grant select on public.notas_historico to authenticated;
grant all on public.periodos, public.avaliacoes, public.notas, public.notas_historico to service_role;

alter table public.periodos enable row level security;
alter table public.avaliacoes enable row level security;
alter table public.notas enable row level security;
alter table public.notas_historico enable row level security;

drop policy if exists periodos_ver on public.periodos;
create policy periodos_ver on public.periodos for select to authenticated
  using (private.e_membro_da_escola(escola_id));
drop policy if exists periodos_gerir on public.periodos;
create policy periodos_gerir on public.periodos for all to authenticated
  using (private.pode_na_escola(escola_id, 'gerir_turmas'))
  with check (private.pode_na_escola(escola_id, 'gerir_turmas'));

drop policy if exists avaliacoes_ver on public.avaliacoes;
create policy avaliacoes_ver on public.avaliacoes for select to authenticated
  using (
    private.ve_pautas_da_escola(escola_id)
    or private.acompanha_leccionacao(turma_disciplina_id, escola_id)
    or (publicada and private.familia_na_leccionacao(turma_disciplina_id, escola_id))
  );
drop policy if exists avaliacoes_gerir on public.avaliacoes;
create policy avaliacoes_gerir on public.avaliacoes for all to authenticated
  using (private.pode_lancar_notas(turma_disciplina_id, escola_id))
  with check (private.pode_lancar_notas(turma_disciplina_id, escola_id));

drop policy if exists notas_ver on public.notas;
create policy notas_ver on public.notas for select to authenticated
  using (
    private.ve_pautas_da_escola(escola_id)
    or private.acompanha_leccionacao(private.leccionacao_da_avaliacao(avaliacao_id), escola_id)
    or (private.avaliacao_publicada(avaliacao_id) and private.e_familia_do_aluno(aluno_id, escola_id))
  );
drop policy if exists notas_gerir on public.notas;
create policy notas_gerir on public.notas for all to authenticated
  using (private.pode_lancar_notas(private.leccionacao_da_avaliacao(avaliacao_id), escola_id))
  with check (private.pode_lancar_notas(private.leccionacao_da_avaliacao(avaliacao_id), escola_id));

drop policy if exists notas_historico_ver on public.notas_historico;
create policy notas_historico_ver on public.notas_historico for select to authenticated
  using (
    private.ve_pautas_da_escola(escola_id)
    or private.acompanha_leccionacao(private.leccionacao_da_avaliacao(avaliacao_id), escola_id)
  );
