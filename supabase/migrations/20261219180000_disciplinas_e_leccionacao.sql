-- Disciplinas, quem lecciona o quê em cada turma, e os professores estreitados às suas turmas.
--
--   public.disciplinas          as disciplinas da escola (Matemática, Língua Portuguesa…)
--   public.turma_disciplinas    a disciplina numa turma, com o professor que a lecciona e a carga
--                               horária semanal. Uma linha por turma e disciplina.
--   public.professores_da_escola(escola)
--                               a lista de quem pode leccionar (papel professor ou direcção), com
--                               nome e email, a quem tem `gerir_turmas`; aos outros, nenhuma linha
--
-- Quem vê e quem muda:
--   disciplinas e leccionação   vêem todos os membros da escola; mudam com `gerir_turmas`
--
-- Os professores passam a ver só os alunos das suas turmas. Até aqui, `lancar_notas` e
-- `gerir_assiduidade` abriam os alunos da escola inteira (migração alunos_turmas_matriculas). Agora:
--   - a escola inteira:   `gerir_alunos`, `gerir_turmas`, `ver_pautas`, `gerir_propinas`
--   - as suas turmas:     quem lecciona uma disciplina na turma ou é o director de turma
--                         (private.lecciona_turma), membro activo da equipa e com a sessão
--                         em aal2 se tiver MFA
-- Um professor vê os alunos com matrícula activa nas suas turmas, as matrículas dessas turmas e os
-- encarregados desses alunos (o director de turma fala com eles).
--
-- O professor e o director de turma têm de ser membros activos da equipa da mesma escola: um
-- gatilho recusa outra pessoa, mesmo ao servidor. Sem isto, a direcção de A podia «atribuir» uma
-- turma a alguém de B; não lhe abria nada (a pertença também é exigida ao ler), mas ficava um dado
-- falso.
--
-- Reverter: drop table public.turma_disciplinas, public.disciplinas; drop function
-- public.professores_da_escola(uuid), private.lecciona_turma(uuid, uuid),
-- private.lecciona_aluno(uuid, uuid), private.so_equipa_da_escola(); repor a definição anterior de
-- private.ve_alunos_da_escola e as políticas alunos_ver, aluno_encarregados_ver e matriculas_ver;
-- drop trigger turmas_director_da_escola on public.turmas.

-- 1. Disciplinas --------------------------------------------------------------------------------------

create table if not exists public.disciplinas (
  id uuid primary key default gen_random_uuid(),
  escola_id uuid not null references public.escolas (id) on delete cascade,
  nome text not null check (length(btrim(nome)) between 2 and 80),
  sigla text check (sigla is null or length(btrim(sigla)) between 1 and 10),
  activa boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, escola_id)
);
create unique index if not exists disciplinas_nome_unico on public.disciplinas (escola_id, lower(btrim(nome)));

-- 2. A disciplina na turma ----------------------------------------------------------------------------

create table if not exists public.turma_disciplinas (
  id uuid primary key default gen_random_uuid(),
  escola_id uuid not null,
  turma_id uuid not null,
  disciplina_id uuid not null,
  professor_id uuid references auth.users (id) on delete set null,
  carga_horaria int check (carga_horaria is null or carga_horaria between 1 and 40),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (turma_id, escola_id) references public.turmas (id, escola_id) on delete cascade,
  foreign key (disciplina_id, escola_id) references public.disciplinas (id, escola_id) on delete cascade,
  unique (turma_id, disciplina_id),
  unique (id, escola_id)
);
create index if not exists turma_disciplinas_escola_idx on public.turma_disciplinas (escola_id);
create index if not exists turma_disciplinas_turma_idx on public.turma_disciplinas (turma_id, escola_id);
create index if not exists turma_disciplinas_disciplina_idx on public.turma_disciplinas (disciplina_id, escola_id);
create index if not exists turma_disciplinas_professor_idx on public.turma_disciplinas (professor_id) where professor_id is not null;

-- 3. Só a equipa da própria escola lecciona ou dirige a turma -----------------------------------------

create or replace function private.so_equipa_da_escola()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  -- to_jsonb: em PL/pgSQL, `new.professor_id` falha na tabela que não tem a coluna, mesmo num ramo
  -- do case que não corre.
  v_pessoa uuid := (to_jsonb(new) ->> case when tg_table_name = 'turmas' then 'director_turma' else 'professor_id' end)::uuid;
begin
  if v_pessoa is null then
    return new;
  end if;
  if not exists (
    select 1 from public.escola_membros m
    where m.escola_id = new.escola_id and m.user_id = v_pessoa and m.activo
      and m.papel in ('direccao', 'secretaria', 'tesouraria', 'professor')
  ) then
    raise exception 'Essa pessoa não é da equipa desta escola' using errcode = '23514';
  end if;
  return new;
end;
$$;
revoke all on function private.so_equipa_da_escola() from public, anon, authenticated;

drop trigger if exists turma_disciplinas_professor_da_escola on public.turma_disciplinas;
create trigger turma_disciplinas_professor_da_escola
  before insert or update of professor_id, escola_id on public.turma_disciplinas
  for each row execute function private.so_equipa_da_escola();

drop trigger if exists turmas_director_da_escola on public.turmas;
create trigger turmas_director_da_escola
  before insert or update of director_turma, escola_id on public.turmas
  for each row execute function private.so_equipa_da_escola();

-- 4. Quem lecciona ------------------------------------------------------------------------------------

-- A pessoa da sessão lecciona uma disciplina nesta turma, ou é o director de turma; e é membro
-- activo da equipa de uma escola activa, com a sessão em aal2 se tiver MFA.
create or replace function private.lecciona_turma(p_turma uuid, p_escola uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select auth.uid() is not null
     and private.mfa_da_escola()
     and exists (
       select 1
       from public.escola_membros m
       join public.escolas e on e.id = m.escola_id
       where m.escola_id = p_escola and m.user_id = auth.uid() and m.activo and e.activa
         and m.papel in ('direccao', 'secretaria', 'tesouraria', 'professor')
     )
     and (
       exists (select 1 from public.turma_disciplinas td
               where td.turma_id = p_turma and td.escola_id = p_escola and td.professor_id = auth.uid())
       or exists (select 1 from public.turmas t
                  where t.id = p_turma and t.escola_id = p_escola and t.director_turma = auth.uid())
     );
$$;

-- O aluno tem matrícula activa numa turma que a pessoa da sessão lecciona.
create or replace function private.lecciona_aluno(p_aluno uuid, p_escola uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.matriculas m
    where m.aluno_id = p_aluno and m.escola_id = p_escola and m.estado = 'activa'
      and private.lecciona_turma(m.turma_id, p_escola)
  );
$$;

-- A escola inteira: só as permissões de quem trabalha com todos os alunos.
create or replace function private.ve_alunos_da_escola(p_escola uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.pode_na_escola(p_escola, 'gerir_alunos')
      or private.pode_na_escola(p_escola, 'gerir_turmas')
      or private.pode_na_escola(p_escola, 'ver_pautas')
      or private.pode_na_escola(p_escola, 'gerir_propinas');
$$;

revoke all on function private.lecciona_turma(uuid, uuid) from public, anon;
revoke all on function private.lecciona_aluno(uuid, uuid) from public, anon;
grant execute on function private.lecciona_turma(uuid, uuid) to authenticated, service_role;
grant execute on function private.lecciona_aluno(uuid, uuid) to authenticated, service_role;

-- 5. A lista de quem pode leccionar -------------------------------------------------------------------

create or replace function public.professores_da_escola(p_escola uuid)
returns table (user_id uuid, nome text, email text, papel text)
language sql
stable
security definer
set search_path = ''
as $$
  select distinct on (m.user_id)
         m.user_id, coalesce(nullif(btrim(p.name), ''), u.email, '') as nome, coalesce(u.email, p.email, '') as email, m.papel
  from public.escola_membros m
  left join public.profiles p on p.id = m.user_id
  left join auth.users u on u.id = m.user_id
  where m.escola_id = p_escola and m.activo and m.papel in ('professor', 'direccao')
    and private.pode_na_escola(p_escola, 'gerir_turmas')
  order by m.user_id, array_position(array['professor', 'direccao'], m.papel);
$$;
revoke all on function public.professores_da_escola(uuid) from public, anon;
grant execute on function public.professores_da_escola(uuid) to authenticated, service_role;

-- 6. Datas de alteração, acesso e políticas -----------------------------------------------------------

do $$
declare t text;
begin
  foreach t in array array['disciplinas', 'turma_disciplinas'] loop
    execute format('drop trigger if exists %I on public.%I', t || '_touch', t);
    execute format('create trigger %I before update on public.%I for each row execute function private.touch_updated_at()', t || '_touch', t);
  end loop;
end $$;

revoke all on public.disciplinas, public.turma_disciplinas from anon, authenticated;
grant select, insert, update, delete on public.disciplinas, public.turma_disciplinas to authenticated;
grant all on public.disciplinas, public.turma_disciplinas to service_role;

alter table public.disciplinas enable row level security;
alter table public.turma_disciplinas enable row level security;

drop policy if exists disciplinas_ver on public.disciplinas;
create policy disciplinas_ver on public.disciplinas for select to authenticated
  using (private.e_membro_da_escola(escola_id));
drop policy if exists disciplinas_gerir on public.disciplinas;
create policy disciplinas_gerir on public.disciplinas for all to authenticated
  using (private.pode_na_escola(escola_id, 'gerir_turmas'))
  with check (private.pode_na_escola(escola_id, 'gerir_turmas'));

drop policy if exists turma_disciplinas_ver on public.turma_disciplinas;
create policy turma_disciplinas_ver on public.turma_disciplinas for select to authenticated
  using (private.e_membro_da_escola(escola_id));
drop policy if exists turma_disciplinas_gerir on public.turma_disciplinas;
create policy turma_disciplinas_gerir on public.turma_disciplinas for all to authenticated
  using (private.pode_na_escola(escola_id, 'gerir_turmas'))
  with check (private.pode_na_escola(escola_id, 'gerir_turmas'));

-- Os professores, às suas turmas.
drop policy if exists alunos_ver on public.alunos;
create policy alunos_ver on public.alunos for select to authenticated
  using (private.ve_alunos_da_escola(escola_id) or private.lecciona_aluno(id, escola_id) or private.e_familia_do_aluno(id, escola_id));

drop policy if exists aluno_encarregados_ver on public.aluno_encarregados;
create policy aluno_encarregados_ver on public.aluno_encarregados for select to authenticated
  using (private.ve_alunos_da_escola(escola_id) or private.lecciona_aluno(aluno_id, escola_id) or private.e_familia_do_aluno(aluno_id, escola_id));

drop policy if exists matriculas_ver on public.matriculas;
create policy matriculas_ver on public.matriculas for select to authenticated
  using (private.ve_alunos_da_escola(escola_id) or private.lecciona_turma(turma_id, escola_id) or private.e_familia_do_aluno(aluno_id, escola_id));
