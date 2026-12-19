-- Comunicados da escola, com confirmação de leitura.
--
--   public.comunicados           título, texto, para quem (a escola toda, a equipa, as famílias ou uma
--                                turma), importante (fica em destaque)
--   public.comunicado_leituras   quem leu e quando (uma linha por pessoa e comunicado)
--
-- Quem envia:
--   qualquer destino     `enviar_comunicados`
--   a sua turma          quem lecciona na turma ou a dirige (private.lecciona_turma)
-- Quem lê:
--   escola               todos os membros activos
--   equipa               a equipa activa
--   famílias             as famílias e a equipa
--   turma                quem lecciona ou dirige a turma e as famílias dos alunos com matrícula activa nela
--   e sempre o autor e quem tem `enviar_comunicados`
-- Quem muda e apaga: o autor (enquanto ainda puder enviar para esse destino) e a direcção.
-- As leituras: cada pessoa marca as suas, só de comunicados que pode ler; vêem-nas a própria pessoa, o
-- autor e quem tem `enviar_comunicados`.
--
-- Reverter: drop table public.comunicado_leituras, public.comunicados; drop function
-- private.pode_enviar_comunicado(uuid, text, uuid), private.ve_comunicado(uuid), private.ve_comunicado_linha(uuid, text, uuid, uuid),
-- private.familia_na_turma(uuid, uuid),
-- private.e_familia_da_escola(uuid), private.comunicados_guarda().

create table if not exists public.comunicados (
  id uuid primary key default gen_random_uuid(),
  escola_id uuid not null references public.escolas (id) on delete cascade,
  titulo text not null check (length(btrim(titulo)) between 3 and 120),
  corpo text not null check (length(btrim(corpo)) between 1 and 5000),
  destino text not null check (destino in ('escola', 'equipa', 'familias', 'turma')),
  turma_id uuid,
  importante boolean not null default false,
  autor uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (turma_id, escola_id) references public.turmas (id, escola_id) on delete cascade,
  check ((destino = 'turma') = (turma_id is not null)),
  unique (id, escola_id)
);
create index if not exists comunicados_escola_idx on public.comunicados (escola_id, created_at desc);
create index if not exists comunicados_turma_idx on public.comunicados (turma_id, escola_id) where turma_id is not null;
create index if not exists comunicados_autor_idx on public.comunicados (autor);

create table if not exists public.comunicado_leituras (
  comunicado_id uuid not null,
  escola_id uuid not null,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  lido_em timestamptz not null default now(),
  primary key (comunicado_id, user_id),
  foreign key (comunicado_id, escola_id) references public.comunicados (id, escola_id) on delete cascade
);
create index if not exists comunicado_leituras_escola_idx on public.comunicado_leituras (escola_id);
create index if not exists comunicado_leituras_comunicado_idx on public.comunicado_leituras (comunicado_id, escola_id);
create index if not exists comunicado_leituras_user_idx on public.comunicado_leituras (user_id);

-- 1. Quem envia e quem lê ------------------------------------------------------------------------------

create or replace function private.e_familia_da_escola(p_escola uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select auth.uid() is not null and exists (
    select 1 from public.escola_membros m
    join public.escolas e on e.id = m.escola_id
    where m.escola_id = p_escola and m.user_id = auth.uid() and m.activo and e.activa and m.papel in ('encarregado', 'aluno')
  );
$$;

-- Família de um aluno com matrícula activa na turma.
create or replace function private.familia_na_turma(p_turma uuid, p_escola uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.matriculas m
    where m.turma_id = p_turma and m.escola_id = p_escola and m.estado = 'activa'
      and private.e_familia_do_aluno(m.aluno_id, p_escola)
  );
$$;

create or replace function private.pode_enviar_comunicado(p_escola uuid, p_destino text, p_turma uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.pode_na_escola(p_escola, 'enviar_comunicados')
      or (p_destino = 'turma' and p_turma is not null and private.lecciona_turma(p_turma, p_escola));
$$;

-- Avalia a linha pelas suas colunas: a política de leitura não volta a consultar a tabela (no INSERT …
-- RETURNING a linha nova ainda não é visível a uma consulta feita dentro da mesma instrução).
create or replace function private.ve_comunicado_linha(p_escola uuid, p_destino text, p_turma uuid, p_autor uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select (p_autor = auth.uid() and private.e_membro_da_escola(p_escola))
      or private.pode_na_escola(p_escola, 'enviar_comunicados')
      or (p_destino = 'escola' and private.e_membro_da_escola(p_escola))
      or (p_destino in ('equipa', 'familias') and private.e_equipa_activa(p_escola))
      or (p_destino = 'familias' and private.e_familia_da_escola(p_escola))
      or (p_destino = 'turma' and (private.lecciona_turma(p_turma, p_escola) or private.familia_na_turma(p_turma, p_escola)));
$$;

create or replace function private.ve_comunicado(p_comunicado uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.comunicados c
    where c.id = p_comunicado and private.ve_comunicado_linha(c.escola_id, c.destino, c.turma_id, c.autor)
  );
$$;

do $$
declare f text;
begin
  foreach f in array array['private.e_familia_da_escola(uuid)', 'private.familia_na_turma(uuid, uuid)',
                           'private.pode_enviar_comunicado(uuid, text, uuid)', 'private.ve_comunicado(uuid)',
                           'private.ve_comunicado_linha(uuid, text, uuid, uuid)'] loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated, service_role', f);
  end loop;
end $$;

-- 2. O autor é quem envia; a escola e o autor não mudam --------------------------------------------------

create or replace function private.comunicados_guarda()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if auth.uid() is not null then
      new.autor := auth.uid();
    end if;
  elsif new.autor is distinct from old.autor or new.escola_id <> old.escola_id then
    raise exception 'O autor e a escola de um comunicado não mudam' using errcode = '42501';
  end if;
  return new;
end;
$$;
revoke all on function private.comunicados_guarda() from public, anon, authenticated;

drop trigger if exists comunicados_guarda on public.comunicados;
create trigger comunicados_guarda before insert or update on public.comunicados
  for each row execute function private.comunicados_guarda();
drop trigger if exists comunicados_touch on public.comunicados;
create trigger comunicados_touch before update on public.comunicados
  for each row execute function private.touch_updated_at();

-- 3. Acesso e políticas --------------------------------------------------------------------------------

revoke all on public.comunicados, public.comunicado_leituras from anon, authenticated;
grant select, insert, update, delete on public.comunicados to authenticated;
grant select, insert on public.comunicado_leituras to authenticated;
grant all on public.comunicados, public.comunicado_leituras to service_role;
alter table public.comunicados enable row level security;
alter table public.comunicado_leituras enable row level security;

drop policy if exists comunicados_ver on public.comunicados;
create policy comunicados_ver on public.comunicados for select to authenticated
  using (private.ve_comunicado_linha(escola_id, destino, turma_id, autor));
drop policy if exists comunicados_enviar on public.comunicados;
create policy comunicados_enviar on public.comunicados for insert to authenticated
  with check (private.pode_enviar_comunicado(escola_id, destino, turma_id));
drop policy if exists comunicados_mudar on public.comunicados;
create policy comunicados_mudar on public.comunicados for update to authenticated
  using ((autor = auth.uid() and private.pode_enviar_comunicado(escola_id, destino, turma_id)) or private.e_direccao(escola_id))
  with check ((autor = auth.uid() and private.pode_enviar_comunicado(escola_id, destino, turma_id)) or private.e_direccao(escola_id));
drop policy if exists comunicados_apagar on public.comunicados;
create policy comunicados_apagar on public.comunicados for delete to authenticated
  using ((autor = auth.uid() and private.pode_enviar_comunicado(escola_id, destino, turma_id)) or private.e_direccao(escola_id));

drop policy if exists comunicado_leituras_ver on public.comunicado_leituras;
create policy comunicado_leituras_ver on public.comunicado_leituras for select to authenticated
  using (
    user_id = auth.uid()
    or private.pode_na_escola(escola_id, 'enviar_comunicados')
    or exists (select 1 from public.comunicados c where c.id = comunicado_id and c.autor = auth.uid())
  );
drop policy if exists comunicado_leituras_marcar on public.comunicado_leituras;
create policy comunicado_leituras_marcar on public.comunicado_leituras for insert to authenticated
  with check (user_id = auth.uid() and private.ve_comunicado(comunicado_id));

-- 5. Tempo real ----------------------------------------------------------------------------------------
-- Os comunicados novos chegam ao ecrã sem recarregar. O Realtime do Supabase aplica a política de
-- leitura (comunicados_ver) a cada cliente, por isso cada pessoa só recebe o que já podia ler.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime'
                     and schemaname = 'public' and tablename = 'comunicados') then
    alter publication supabase_realtime add table public.comunicados;
  end if;
end $$;
