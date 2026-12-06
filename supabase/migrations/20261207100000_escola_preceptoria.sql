-- Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).

-- A Preceptoria: os alunos por igreja, com o registo das igrejas (campos, distritos, igrejas e pastores) lá dentro.
--
--   * permissão nova «escola_preceptoria» (o preceptor ou a preceptora): vê os alunos (só o nome, o processo, a turma e
--     a igreja, sem a ficha toda), escolhe a igreja de cada um e gere o registo das igrejas;
--   * o registo das igrejas passa a ser lido também pela escola (preceptoria, secretaria, direcção). As permissões da
--     colportagem ficam na base de dados enquanto as funções dela lá estiverem, mas já não se dão no site;
--   * cada aluno tem uma igreja do registo (igreja_id) ou, se não está no registo, o nome dela (igreja_outra);
--   * a secretaria e a direcção também vêem e mudam a igreja dos alunos, e lêem o registo;
--   * a igreja muda-se no site mesmo nos alunos do KanGest: não é um campo que o KanGest guarde.
--
-- Reverter: alter table public.alunos drop column igreja_id, drop column igreja_outra; drop das funções
-- public.escola_preceptoria_alunos e public.escola_aluno_igreja e de private.can_edit_church_registry;
-- permission_keys() volta à versão de 20261205100000, can_read_church_registry() à de 20261202230000,
-- assert_church_registry() e as regras das tabelas do registo às de 20261107100000.

-- ---------------------------------------------------------------------------------------------------------------
-- 0. A permissão nova
-- ---------------------------------------------------------------------------------------------------------------
create or replace function private.permission_keys()
returns text[]
language sql
immutable
set search_path = ''
as $$
  select array['manage_catalog','manage_orders','manage_settings','manage_users','manage_payments',
               'confirm_payments','view_reports','manage_marketing','manage_church_registry','manage_colporteurs',
               'manage_production','manage_staff','manage_finance','edit_reports','manage_store_stock',
               'view_store_dashboard','kangest_caixa','kangest_gestor','colportagem_missao',
               'escola_secretaria','escola_tesouraria','escola_pedagogico','escola_direccao','escola_preceptoria'];
$$;

-- ---------------------------------------------------------------------------------------------------------------
-- 1. O registo das igrejas: a preceptoria lê e escreve; a secretaria e a direcção lêem
-- ---------------------------------------------------------------------------------------------------------------
create or replace function private.can_read_church_registry()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.has_permission('manage_church_registry') or private.has_permission('manage_colporteurs')
      or private.has_permission('colportagem_missao')
      or private.escola_tem(array['escola_preceptoria', 'escola_secretaria', 'escola_direccao']);
$$;

create or replace function private.can_edit_church_registry()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.has_permission('manage_church_registry') or private.has_permission('escola_preceptoria');
$$;
revoke all on function private.can_edit_church_registry() from public, anon;
grant execute on function private.can_edit_church_registry() to authenticated, service_role;

create or replace function private.assert_church_registry()
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not (auth.role() = 'service_role' or private.can_edit_church_registry()) then
    raise exception 'Sem permissão para gerir o registo das igrejas.' using errcode = '42501';
  end if;
end;
$$;

do $$
declare t text;
begin
  foreach t in array array['church_fields', 'church_districts', 'pastors', 'pastor_assignments', 'churches'] loop
    execute format('drop policy if exists %I on public.%I', t || ': registo cria', t);
    execute format('create policy %I on public.%I for insert to authenticated with check ((select private.can_edit_church_registry()))', t || ': registo cria', t);
    execute format('drop policy if exists %I on public.%I', t || ': registo edita', t);
    execute format('create policy %I on public.%I for update to authenticated using ((select private.can_edit_church_registry())) with check ((select private.can_edit_church_registry()))', t || ': registo edita', t);
    execute format('drop policy if exists %I on public.%I', t || ': registo apaga', t);
    execute format('create policy %I on public.%I for delete to authenticated using ((select private.can_edit_church_registry()))', t || ': registo apaga', t);
  end loop;
end $$;

-- ---------------------------------------------------------------------------------------------------------------
-- 2. A igreja de cada aluno
-- ---------------------------------------------------------------------------------------------------------------
alter table public.alunos
  add column if not exists igreja_id uuid references public.churches (id) on delete set null,
  add column if not exists igreja_outra text not null default '' check (length(igreja_outra) <= 120);
alter table public.alunos drop constraint if exists alunos_uma_igreja;
alter table public.alunos add constraint alunos_uma_igreja check (igreja_id is null or igreja_outra = '');
create index if not exists alunos_igreja_idx on public.alunos (igreja_id) where igreja_id is not null;
comment on column public.alunos.igreja_id is 'A igreja do aluno, do registo das igrejas (Preceptoria).';
comment on column public.alunos.igreja_outra is 'A igreja do aluno quando não está no registo (o nome, como a família o diz).';

-- ---------------------------------------------------------------------------------------------------------------
-- 3. Os alunos da Preceptoria e mudar a igreja de um aluno
-- ---------------------------------------------------------------------------------------------------------------
-- Os alunos com a turma do ano activo e a igreja: só o que a Preceptoria precisa, sem a ficha toda (saúde, contactos…).
create or replace function public.escola_preceptoria_alunos()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.escola_exigir(array['escola_preceptoria', 'escola_secretaria', 'escola_direccao']);
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', a.id, 'numero_processo', a.numero_processo, 'nome', a.nome, 'sexo', a.sexo, 'estado', a.estado,
      'escola_id', a.escola_id, 'igreja_id', a.igreja_id, 'igreja_outra', a.igreja_outra,
      'turma', case when t.id is null then null
                    else jsonb_build_object('id', t.id, 'nome', t.nome, 'turno', t.turno, 'classe', c.nome, 'ordem', c.ordem) end
    ) order by lower(a.nome), a.numero_processo)
    from public.alunos a
    left join lateral (
      select m.turma_id
        from public.matriculas m
        join public.anos_lectivos al on al.id = m.ano_lectivo_id and al.activo
       where m.aluno_id = a.id and m.estado <> 'anulada'
       limit 1
    ) m on true
    left join public.turmas t on t.id = m.turma_id
    left join public.classes c on c.id = t.classe_id
  ), '[]'::jsonb);
end $$;
revoke all on function public.escola_preceptoria_alunos() from public, anon;
grant execute on function public.escola_preceptoria_alunos() to authenticated, service_role;

-- A igreja de um aluno: uma do registo (p_igreja), o nome de outra (p_outra), ou nenhuma (as duas vazias).
create or replace function public.escola_aluno_igreja(p_aluno uuid, p_igreja uuid default null, p_outra text default '')
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_outra text := btrim(coalesce(p_outra, ''));
  r public.alunos;
begin
  perform private.escola_exigir(array['escola_preceptoria', 'escola_secretaria', 'escola_direccao']);
  if p_igreja is not null then
    if not exists (select 1 from public.churches where id = p_igreja) then
      raise exception 'Esta igreja não está no registo.' using errcode = 'P0002';
    end if;
    v_outra := '';
  end if;
  if length(v_outra) > 120 then
    raise exception 'O nome da igreja vai até 120 letras.' using errcode = '22001';
  end if;
  update public.alunos set igreja_id = p_igreja, igreja_outra = v_outra where id = p_aluno returning * into r;
  if not found then
    raise exception 'Aluno não encontrado.' using errcode = 'P0002';
  end if;
  return jsonb_build_object('id', r.id, 'igreja_id', r.igreja_id, 'igreja_outra', r.igreja_outra);
end $$;
revoke all on function public.escola_aluno_igreja(uuid, uuid, text) from public, anon;
grant execute on function public.escola_aluno_igreja(uuid, uuid, text) to authenticated, service_role;
