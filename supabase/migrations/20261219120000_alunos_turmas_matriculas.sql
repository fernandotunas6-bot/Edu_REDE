-- O primeiro módulo escolar: anos lectivos, turmas, alunos, encarregados e matrículas.
--
-- Tudo tem dono: cada tabela leva `escola_id` (migração escolas_multi_tenant). Além da RLS, as
-- ligações entre tabelas usam chaves estrangeiras compostas com `escola_id`, para que nem um
-- erro do site nem uma função do servidor consiga matricular um aluno de uma escola numa turma de
-- outra: a base de dados recusa a linha.
--
--   public.anos_lectivos     «2026/2027», com início, fim e qual é o corrente (um por escola)
--   public.turmas            de um ano lectivo: nome, classe, turno, sala, director de turma
--   public.alunos            a ficha do aluno; `user_id` é a conta do próprio aluno, se tiver
--   public.aluno_encarregados os encarregados de cada aluno; `user_id` é a conta do encarregado
--   public.matriculas        o aluno numa turma de um ano lectivo (uma activa por ano)
--
-- Quem vê e quem muda (private.pode_na_escola):
--   anos lectivos e turmas   vêem todos os membros da escola; mudam com `gerir_turmas`
--   alunos e encarregados    vê a equipa com trabalho com alunos (`private.ve_alunos_da_escola`), o
--                            próprio aluno e os seus encarregados; mudam com `gerir_alunos`
--   matrículas               vêem os mesmos dos alunos; mudam com `gerir_turmas`
-- A família só vê enquanto for membro activo da escola (uma escola desactivada fecha-se também
-- aos encarregados).
--
-- Reverter: drop table public.matriculas, public.aluno_encarregados, public.alunos, public.turmas,
-- public.anos_lectivos; drop das funções private.ve_alunos_da_escola e private.e_familia_do_aluno.

-- 1. Anos lectivos ------------------------------------------------------------------------------------

create table if not exists public.anos_lectivos (
  id uuid primary key default gen_random_uuid(),
  escola_id uuid not null references public.escolas (id) on delete cascade,
  nome text not null check (nome ~ '^[0-9]{4}(/[0-9]{4})?$'),
  inicio date not null,
  fim date not null,
  corrente boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (fim > inicio),
  unique (escola_id, nome),
  unique (id, escola_id)
);
create unique index if not exists anos_lectivos_um_corrente on public.anos_lectivos (escola_id) where corrente;

-- 2. Turmas -------------------------------------------------------------------------------------------

create table if not exists public.turmas (
  id uuid primary key default gen_random_uuid(),
  escola_id uuid not null references public.escolas (id) on delete cascade,
  ano_lectivo_id uuid not null,
  nome text not null check (length(btrim(nome)) between 1 and 40),
  classe text not null check (length(btrim(classe)) between 1 and 30),
  turno text not null default 'manha' check (turno in ('manha', 'tarde', 'noite')),
  sala text check (sala is null or length(sala) <= 40),
  capacidade int check (capacidade is null or capacidade between 1 and 200),
  director_turma uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (ano_lectivo_id, escola_id) references public.anos_lectivos (id, escola_id) on delete cascade,
  unique (ano_lectivo_id, nome),
  unique (id, escola_id),
  unique (id, ano_lectivo_id)
);
create index if not exists turmas_escola_idx on public.turmas (escola_id);
create index if not exists turmas_ano_escola_idx on public.turmas (ano_lectivo_id, escola_id);
create index if not exists turmas_director_idx on public.turmas (director_turma);

-- 3. Alunos e encarregados ----------------------------------------------------------------------------

create table if not exists public.alunos (
  id uuid primary key default gen_random_uuid(),
  escola_id uuid not null references public.escolas (id) on delete cascade,
  numero text check (numero is null or length(numero) <= 30),
  nome text not null check (length(btrim(nome)) between 2 and 160),
  data_nascimento date check (data_nascimento is null or data_nascimento > date '1900-01-01'),
  genero text check (genero is null or genero in ('F', 'M')),
  documento text check (documento is null or length(documento) <= 30),
  morada text check (morada is null or length(morada) <= 240),
  telefone text check (telefone is null or length(telefone) <= 40),
  user_id uuid references auth.users (id) on delete set null,
  activo boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (escola_id, numero),
  unique (id, escola_id)
);
create index if not exists alunos_escola_idx on public.alunos (escola_id, nome);
create index if not exists alunos_user_idx on public.alunos (user_id) where user_id is not null;

create table if not exists public.aluno_encarregados (
  id uuid primary key default gen_random_uuid(),
  escola_id uuid not null,
  aluno_id uuid not null,
  nome text not null check (length(btrim(nome)) between 2 and 160),
  parentesco text check (parentesco is null or length(parentesco) <= 40),
  telefone text check (telefone is null or length(telefone) <= 40),
  email text check (email is null or (length(email) <= 160 and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$')),
  user_id uuid references auth.users (id) on delete set null,
  principal boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (aluno_id, escola_id) references public.alunos (id, escola_id) on delete cascade
);
create index if not exists aluno_encarregados_aluno_idx on public.aluno_encarregados (aluno_id, escola_id);
create index if not exists aluno_encarregados_escola_idx on public.aluno_encarregados (escola_id);
create index if not exists aluno_encarregados_user_idx on public.aluno_encarregados (user_id) where user_id is not null;
create unique index if not exists aluno_encarregados_um_principal on public.aluno_encarregados (aluno_id) where principal;

-- 4. Matrículas ---------------------------------------------------------------------------------------

create table if not exists public.matriculas (
  id uuid primary key default gen_random_uuid(),
  escola_id uuid not null,
  aluno_id uuid not null,
  turma_id uuid not null,
  ano_lectivo_id uuid not null,
  estado text not null default 'activa' check (estado in ('activa', 'transferida', 'anulada', 'concluida')),
  data date not null default current_date,
  numero_na_turma int check (numero_na_turma is null or numero_na_turma between 1 and 200),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (aluno_id, escola_id) references public.alunos (id, escola_id) on delete cascade,
  foreign key (turma_id, escola_id) references public.turmas (id, escola_id) on delete cascade,
  -- A turma tem de ser do ano lectivo da matrícula.
  foreign key (turma_id, ano_lectivo_id) references public.turmas (id, ano_lectivo_id)
);
create unique index if not exists matriculas_uma_activa_por_ano on public.matriculas (aluno_id, ano_lectivo_id) where estado = 'activa';
create unique index if not exists matriculas_numero_na_turma on public.matriculas (turma_id, numero_na_turma)
  where estado = 'activa' and numero_na_turma is not null;
create index if not exists matriculas_escola_idx on public.matriculas (escola_id);
create index if not exists matriculas_aluno_idx on public.matriculas (aluno_id, escola_id);
create index if not exists matriculas_turma_idx on public.matriculas (turma_id, escola_id);
create index if not exists matriculas_turma_ano_idx on public.matriculas (turma_id, ano_lectivo_id);

-- 5. Quem vê os alunos ----------------------------------------------------------------------------------

-- A equipa que trabalha com alunos. Os módulos de notas e assiduidade vão estreitar os professores às
-- suas turmas; por agora, quem tem uma destas permissões vê os alunos da escola.
create or replace function private.ve_alunos_da_escola(p_escola uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.pode_na_escola(p_escola, 'gerir_alunos')
      or private.pode_na_escola(p_escola, 'gerir_turmas')
      or private.pode_na_escola(p_escola, 'lancar_notas')
      or private.pode_na_escola(p_escola, 'ver_pautas')
      or private.pode_na_escola(p_escola, 'gerir_assiduidade')
      or private.pode_na_escola(p_escola, 'gerir_propinas');
$$;

-- O próprio aluno ou um encarregado seu, enquanto for membro activo da escola.
create or replace function private.e_familia_do_aluno(p_aluno uuid, p_escola uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select auth.uid() is not null
     and private.e_membro_da_escola(p_escola)
     and (
       exists (select 1 from public.alunos a where a.id = p_aluno and a.escola_id = p_escola and a.user_id = auth.uid())
       or exists (select 1 from public.aluno_encarregados e
                  where e.aluno_id = p_aluno and e.escola_id = p_escola and e.user_id = auth.uid())
     );
$$;

revoke all on function private.ve_alunos_da_escola(uuid) from public, anon;
revoke all on function private.e_familia_do_aluno(uuid, uuid) from public, anon;
grant execute on function private.ve_alunos_da_escola(uuid) to authenticated, service_role;
grant execute on function private.e_familia_do_aluno(uuid, uuid) to authenticated, service_role;

-- 6. Datas de alteração -------------------------------------------------------------------------------

do $$
declare t text;
begin
  foreach t in array array['anos_lectivos', 'turmas', 'alunos', 'aluno_encarregados', 'matriculas'] loop
    execute format('drop trigger if exists %I on public.%I', t || '_touch', t);
    execute format('create trigger %I before update on public.%I for each row execute function private.touch_updated_at()', t || '_touch', t);
  end loop;
end $$;

-- 7. Acesso e políticas -------------------------------------------------------------------------------

revoke all on public.anos_lectivos, public.turmas, public.alunos, public.aluno_encarregados, public.matriculas from anon, authenticated;
grant select, insert, update, delete on public.anos_lectivos, public.turmas, public.alunos, public.aluno_encarregados, public.matriculas to authenticated;
grant all on public.anos_lectivos, public.turmas, public.alunos, public.aluno_encarregados, public.matriculas to service_role;

alter table public.anos_lectivos enable row level security;
alter table public.turmas enable row level security;
alter table public.alunos enable row level security;
alter table public.aluno_encarregados enable row level security;
alter table public.matriculas enable row level security;

-- Anos lectivos e turmas
drop policy if exists anos_lectivos_ver on public.anos_lectivos;
create policy anos_lectivos_ver on public.anos_lectivos for select to authenticated
  using (private.e_membro_da_escola(escola_id));
drop policy if exists anos_lectivos_gerir on public.anos_lectivos;
create policy anos_lectivos_gerir on public.anos_lectivos for all to authenticated
  using (private.pode_na_escola(escola_id, 'gerir_turmas'))
  with check (private.pode_na_escola(escola_id, 'gerir_turmas'));

drop policy if exists turmas_ver on public.turmas;
create policy turmas_ver on public.turmas for select to authenticated
  using (private.e_membro_da_escola(escola_id));
drop policy if exists turmas_gerir on public.turmas;
create policy turmas_gerir on public.turmas for all to authenticated
  using (private.pode_na_escola(escola_id, 'gerir_turmas'))
  with check (private.pode_na_escola(escola_id, 'gerir_turmas'));

-- Alunos
drop policy if exists alunos_ver on public.alunos;
create policy alunos_ver on public.alunos for select to authenticated
  using (private.ve_alunos_da_escola(escola_id) or private.e_familia_do_aluno(id, escola_id));
drop policy if exists alunos_gerir on public.alunos;
create policy alunos_gerir on public.alunos for all to authenticated
  using (private.pode_na_escola(escola_id, 'gerir_alunos'))
  with check (private.pode_na_escola(escola_id, 'gerir_alunos'));

-- Encarregados
drop policy if exists aluno_encarregados_ver on public.aluno_encarregados;
create policy aluno_encarregados_ver on public.aluno_encarregados for select to authenticated
  using (private.ve_alunos_da_escola(escola_id) or private.e_familia_do_aluno(aluno_id, escola_id));
drop policy if exists aluno_encarregados_gerir on public.aluno_encarregados;
create policy aluno_encarregados_gerir on public.aluno_encarregados for all to authenticated
  using (private.pode_na_escola(escola_id, 'gerir_alunos'))
  with check (private.pode_na_escola(escola_id, 'gerir_alunos'));

-- Matrículas
drop policy if exists matriculas_ver on public.matriculas;
create policy matriculas_ver on public.matriculas for select to authenticated
  using (private.ve_alunos_da_escola(escola_id) or private.e_familia_do_aluno(aluno_id, escola_id));
drop policy if exists matriculas_gerir on public.matriculas;
create policy matriculas_gerir on public.matriculas for all to authenticated
  using (private.pode_na_escola(escola_id, 'gerir_turmas'))
  with check (private.pode_na_escola(escola_id, 'gerir_turmas'));
