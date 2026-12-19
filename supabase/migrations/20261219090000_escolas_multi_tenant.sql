-- A base do multi-tenant do REDE: as escolas, quem pertence a cada uma e o que lá pode fazer.
--
-- Até aqui o sistema era de uma só organização (a Livraria): as permissões viviam em
-- `public.profiles.permissions` e valiam para tudo. Numa rede de escolas isso não serve: ser da
-- direcção de uma escola não pode dar nada noutra. Esta migração cria o modelo dos tenants, que
-- os módulos escolares (alunos, turmas, notas, propinas, assiduidade) vão usar:
--
--   public.escolas          o tenant. Cada linha de dados escolares vai ter `escola_id` a apontar aqui.
--   public.escola_membros   a pertença: uma pessoa (auth.users) numa escola, com um papel e as
--                           permissões dessa escola. A mesma pessoa pode ter vários papéis na mesma
--                           escola (professora e encarregada, por exemplo) e estar em várias escolas.
--
-- Funções de pertença (o único sítio onde se decide o acesso; as políticas só as chamam):
--
--   private.e_membro_da_escola(escola)     pertence, com um papel activo, a uma escola activa
--   private.e_direccao(escola)             é da direcção dessa escola
--   private.pode_na_escola(escola, chave)  tem a permissão `chave` nessa escola
--   private.permissoes_contidas(escola, p) todas as permissões ligadas em `p` são suas (para que
--                                          ninguém dê a outro o que não tem)
--
-- Regras:
--   * A escola vem sempre da sessão: as funções olham para `auth.uid()` e para as suas linhas em
--     `escola_membros`. Um `escola_id` enviado pelo cliente é só um filtro; se não for de uma escola
--     da pessoa, a RLS devolve zero linhas ou recusa a escrita.
--   * A direcção tem todas as permissões da sua escola. Os outros papéis só as que estiverem
--     ligadas (booleano JSON `true`, como em `private.has_permission`). Encarregados e alunos não
--     recebem permissões de gestão: o que vão ver decide-se pela ligação aos alunos, nos módulos.
--   * O administrador da plataforma (`profiles.role = 'admin'`, `private.is_admin()`) cria escolas e
--     pode tudo em todas — é a equipa que gere a rede, não alguém de uma escola.
--   * Quem tem um factor MFA verificado só ganha permissões na escola com a sessão em aal2
--     (`private.mfa_da_escola()`). Não se usa `private.mfa_satisfied()`, porque esse aplica também o
--     prazo da política da equipa da plataforma (`staff_mfa_policy`): ligado, fechava as escolas a
--     todos os professores sem MFA. Tornar o MFA obrigatório nas escolas é uma decisão à parte.
--   * Uma escola desactivada fecha-se a todos os seus membros; só o administrador a continua a ver.
--
-- As permissões antigas em `profiles.permissions` continuam para o painel herdado da Livraria;
-- os módulos escolares usam só `private.pode_na_escola`.
--
-- Reverter: drop table public.escola_membros, public.escolas; drop function das private.* abaixo e
-- de public.minhas_escolas().

-- 1. As permissões que existem numa escola ------------------------------------------------------------
-- Uma lista fechada: uma chave mal escrita num formulário não pode ficar gravada a parecer que dá
-- acesso. A mesma lista está no site, em app/web/src/lib/permissoesEscola.js.

create or replace function private.chaves_permissoes_escola()
returns text[]
language sql
immutable
set search_path = ''
as $$
  select array[
    'gerir_escola',         -- os dados da escola (nome, contactos, logótipo)
    'gerir_membros',        -- quem pertence à escola e com que papel
    'gerir_alunos',         -- fichas dos alunos e dos encarregados
    'gerir_turmas',         -- anos lectivos, turmas, disciplinas, matrículas
    'lancar_notas',         -- lançar e corrigir notas
    'ver_pautas',           -- ver as pautas de todas as turmas
    'gerir_assiduidade',    -- faltas e justificações
    'gerir_propinas',       -- tabela de propinas, emolumentos e facturas
    'confirmar_pagamentos', -- confirmar, rejeitar e anular pagamentos
    'ver_financas',         -- relatórios de caixa e dívidas
    'enviar_comunicados'    -- avisos e mensagens às famílias
  ]::text[];
$$;

create or replace function private.permissoes_escola_validas(p jsonb)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select jsonb_typeof(p) = 'object'
     and not exists (
       select 1 from jsonb_each(p) e
       where e.key <> all (private.chaves_permissoes_escola())
          or jsonb_typeof(e.value) <> 'boolean'
     );
$$;

revoke all on function private.chaves_permissoes_escola() from public, anon;
revoke all on function private.permissoes_escola_validas(jsonb) from public, anon;
grant execute on function private.chaves_permissoes_escola() to authenticated, service_role;
grant execute on function private.permissoes_escola_validas(jsonb) to authenticated, service_role;

-- 2. As tabelas ---------------------------------------------------------------------------------------

create table if not exists public.escolas (
  id uuid primary key default gen_random_uuid(),
  nome text not null check (length(btrim(nome)) between 2 and 160),
  slug text not null unique check (length(slug) <= 60 and slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  nif text check (nif is null or nif ~ '^[0-9A-Z]{6,20}$'),
  provincia text check (provincia is null or length(provincia) <= 60),
  municipio text check (municipio is null or length(municipio) <= 80),
  morada text check (morada is null or length(morada) <= 240),
  telefone text check (telefone is null or length(telefone) <= 40),
  email text check (email is null or (length(email) <= 160 and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$')),
  logo_url text check (logo_url is null or (length(logo_url) <= 500 and logo_url ~ '^https://')),
  activa boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.escolas is
  'Os tenants do REDE. Cada linha de dados escolares tem escola_id a apontar aqui; o acesso decide-se em private.e_membro_da_escola / private.pode_na_escola.';

create table if not exists public.escola_membros (
  id uuid primary key default gen_random_uuid(),
  escola_id uuid not null references public.escolas (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  papel text not null check (papel in ('direccao', 'secretaria', 'tesouraria', 'professor', 'encarregado', 'aluno')),
  permissoes jsonb not null default '{}'::jsonb check (private.permissoes_escola_validas(permissoes)),
  activo boolean not null default true,
  criado_por uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (escola_id, user_id, papel),
  -- Encarregados e alunos não geram nada na escola: o acesso deles vem da ligação aos alunos.
  constraint escola_membros_familias_sem_permissoes
    check (papel not in ('encarregado', 'aluno') or permissoes = '{}'::jsonb)
);

create index if not exists escola_membros_user_idx on public.escola_membros (user_id) where activo;
create index if not exists escola_membros_escola_idx on public.escola_membros (escola_id);
create index if not exists escola_membros_criado_por_idx on public.escola_membros (criado_por);

comment on table public.escola_membros is
  'A pertença de uma pessoa a uma escola: papel e permissões dessa escola. A direcção tem todas; os outros papéis só as ligadas.';

-- 3. As funções de pertença ---------------------------------------------------------------------------

-- Sessão aal2, ou conta sem factor MFA verificado.
create or replace function private.mfa_da_escola()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select auth.jwt() ->> 'aal'), '') = 'aal2'
      or not exists (
        select 1 from auth.mfa_factors f
        where f.user_id = (select auth.uid()) and f.status = 'verified'
      );
$$;
revoke all on function private.mfa_da_escola() from public, anon, authenticated;

create or replace function private.e_membro_da_escola(p_escola uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.is_admin() or exists (
    select 1
    from public.escola_membros m
    join public.escolas e on e.id = m.escola_id
    where m.escola_id = p_escola and m.user_id = auth.uid() and m.activo and e.activa
  );
$$;

create or replace function private.e_direccao(p_escola uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.is_admin() or (
    private.mfa_da_escola() and exists (
      select 1
      from public.escola_membros m
      join public.escolas e on e.id = m.escola_id
      where m.escola_id = p_escola and m.user_id = auth.uid() and m.activo and e.activa
        and m.papel = 'direccao'
    )
  );
$$;

create or replace function private.pode_na_escola(p_escola uuid, p_chave text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.is_admin() or (
    p_chave = any (private.chaves_permissoes_escola())
    and private.mfa_da_escola()
    and exists (
      select 1
      from public.escola_membros m
      join public.escolas e on e.id = m.escola_id
      where m.escola_id = p_escola and m.user_id = auth.uid() and m.activo and e.activa
        and (m.papel = 'direccao' or (m.permissoes -> p_chave) = 'true'::jsonb)
    )
  );
$$;

create or replace function private.permissoes_contidas(p_escola uuid, p jsonb)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select not exists (
    select 1 from jsonb_each(coalesce(p, '{}'::jsonb)) e
    where e.value = 'true'::jsonb and not private.pode_na_escola(p_escola, e.key)
  );
$$;

comment on function private.pode_na_escola(uuid, text) is
  'Administrador da plataforma: tudo. Direcção activa de uma escola activa: todas as chaves dessa escola. Outros papéis: só as chaves com o booleano JSON true. Exige aal2 quando a conta tem MFA.';

revoke all on function private.e_membro_da_escola(uuid) from public, anon;
revoke all on function private.e_direccao(uuid) from public, anon;
revoke all on function private.pode_na_escola(uuid, text) from public, anon;
revoke all on function private.permissoes_contidas(uuid, jsonb) from public, anon;
grant execute on function private.e_membro_da_escola(uuid) to authenticated, service_role;
grant execute on function private.e_direccao(uuid) to authenticated, service_role;
grant execute on function private.pode_na_escola(uuid, text) to authenticated, service_role;
grant execute on function private.permissoes_contidas(uuid, jsonb) to authenticated, service_role;

-- 4. Guardas: o que só o administrador muda, e o que nunca muda ---------------------------------------
-- Sem sessão (`auth.uid()` nulo) é o servidor (migrações, service role): passa.

create or replace function private.escolas_guarda()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is not null and not private.is_admin()
     and (new.activa is distinct from old.activa or new.slug is distinct from old.slug) then
    raise exception 'Só a administração da rede activa, desactiva ou muda o endereço de uma escola'
      using errcode = '42501';
  end if;
  return new;
end;
$$;

create or replace function private.escola_membros_guarda()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.escola_id is distinct from old.escola_id or new.user_id is distinct from old.user_id then
    raise exception 'A escola e a pessoa de uma pertença não mudam: crie uma nova'
      using errcode = '42501';
  end if;
  return new;
end;
$$;

revoke all on function private.escolas_guarda() from public, anon, authenticated;
revoke all on function private.escola_membros_guarda() from public, anon, authenticated;

drop trigger if exists escolas_guarda on public.escolas;
create trigger escolas_guarda before update on public.escolas
  for each row execute function private.escolas_guarda();
drop trigger if exists escolas_touch on public.escolas;
create trigger escolas_touch before update on public.escolas
  for each row execute function private.touch_updated_at();

drop trigger if exists escola_membros_guarda on public.escola_membros;
create trigger escola_membros_guarda before update on public.escola_membros
  for each row execute function private.escola_membros_guarda();
drop trigger if exists escola_membros_touch on public.escola_membros;
create trigger escola_membros_touch before update on public.escola_membros
  for each row execute function private.touch_updated_at();

-- 5. Acesso: só utilizadores com sessão, e a RLS decide o resto ----------------------------------------

revoke all on public.escolas, public.escola_membros from anon, authenticated;
grant select, insert, update, delete on public.escolas, public.escola_membros to authenticated;
grant all on public.escolas, public.escola_membros to service_role;

alter table public.escolas enable row level security;
alter table public.escola_membros enable row level security;

drop policy if exists escolas_ver on public.escolas;
create policy escolas_ver on public.escolas
  for select to authenticated
  using (private.e_membro_da_escola(id));

drop policy if exists escolas_criar on public.escolas;
create policy escolas_criar on public.escolas
  for insert to authenticated
  with check (private.is_admin());

drop policy if exists escolas_editar on public.escolas;
create policy escolas_editar on public.escolas
  for update to authenticated
  using (private.pode_na_escola(id, 'gerir_escola'))
  with check (private.pode_na_escola(id, 'gerir_escola'));

drop policy if exists escolas_apagar on public.escolas;
create policy escolas_apagar on public.escolas
  for delete to authenticated
  using (private.is_admin());

-- Cada pessoa vê as suas pertenças; quem gere os membros vê os da sua escola.
drop policy if exists escola_membros_ver on public.escola_membros;
create policy escola_membros_ver on public.escola_membros
  for select to authenticated
  using (user_id = auth.uid() or private.pode_na_escola(escola_id, 'gerir_membros'));

-- Quem gere os membros não toca na direcção nem dá permissões que não tem; a direcção pode tudo.
drop policy if exists escola_membros_criar on public.escola_membros;
create policy escola_membros_criar on public.escola_membros
  for insert to authenticated
  with check (
    private.pode_na_escola(escola_id, 'gerir_membros')
    and (private.e_direccao(escola_id) or (papel <> 'direccao' and private.permissoes_contidas(escola_id, permissoes)))
  );

drop policy if exists escola_membros_editar on public.escola_membros;
create policy escola_membros_editar on public.escola_membros
  for update to authenticated
  using (
    private.pode_na_escola(escola_id, 'gerir_membros')
    and (private.e_direccao(escola_id) or papel <> 'direccao')
  )
  with check (
    private.pode_na_escola(escola_id, 'gerir_membros')
    and (private.e_direccao(escola_id) or (papel <> 'direccao' and private.permissoes_contidas(escola_id, permissoes)))
  );

drop policy if exists escola_membros_apagar on public.escola_membros;
create policy escola_membros_apagar on public.escola_membros
  for delete to authenticated
  using (
    private.pode_na_escola(escola_id, 'gerir_membros')
    and (private.e_direccao(escola_id) or papel <> 'direccao')
  );

-- 6. As minhas escolas: o que o site usa para escolher a escola da sessão -----------------------------
-- Corre como quem chama (security invoker): a RLS é a mesma das tabelas. As permissões devolvidas
-- servem só para o site mostrar ou esconder; quem decide é sempre private.pode_na_escola.

create or replace function public.minhas_escolas()
returns table (id uuid, nome text, slug text, logo_url text, papeis text[], permissoes text[])
language sql
stable
security invoker
set search_path = ''
as $$
  select e.id, e.nome, e.slug, e.logo_url,
         array_agg(distinct m.papel order by m.papel) as papeis,
         case when bool_or(m.papel = 'direccao') then private.chaves_permissoes_escola()
              else coalesce(array(
                select distinct k.key from public.escola_membros m2, jsonb_each(m2.permissoes) k
                where m2.escola_id = e.id and m2.user_id = auth.uid() and m2.activo and k.value = 'true'::jsonb
                order by k.key
              ), '{}') end as permissoes
  from public.escola_membros m
  join public.escolas e on e.id = m.escola_id
  where m.user_id = auth.uid() and m.activo and e.activa
  group by e.id, e.nome, e.slug, e.logo_url
  order by e.nome;
$$;

revoke all on function public.minhas_escolas() from public, anon;
grant execute on function public.minhas_escolas() to authenticated, service_role;
