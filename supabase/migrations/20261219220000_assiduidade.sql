-- Assiduidade: a chamada de cada aula e as justificações.
--
--   public.faltas     uma falta (ou atraso) de um aluno numa aula: a disciplina na turma, o dia e o
--                     tempo lectivo. Só se gravam as ausências: quem não tem linha esteve presente.
--                     A família pede a justificação (texto); quem acompanha a turma aceita ou recusa.
--
-- Quem vê:
--   a escola inteira         `ver_pautas`, `gerir_turmas` ou `gerir_alunos` (a secretaria trata das
--                            justificações) e a direcção
--   o professor              as faltas da sua disciplina; o director de turma, as da turma
--   a família                as do seu aluno, logo que marcadas
-- Quem marca e tira:         `gerir_assiduidade` e lecciona aquela disciplina naquela turma, ou a
--                            direcção; só a alunos com matrícula activa na turma, e não no futuro
-- Justificar:
--   public.pedir_justificacao(falta, texto)   a família do aluno, enquanto não estiver decidida
--   public.decidir_justificacao(falta, aceite, nota)
--                                              o director de turma, `gerir_alunos` ou a direcção
-- A coluna `estado` (por_justificar, pedida, justificada, recusada) só muda por estas funções:
-- um gatilho recusa a mudança directa a quem não é o servidor.
--
-- Reverter: drop table public.faltas; drop function public.pedir_justificacao(uuid, text),
-- public.decidir_justificacao(uuid, boolean, text), public.resumo_de_faltas(uuid, uuid),
-- private.trata_justificacoes(uuid, uuid), private.ve_faltas_da_escola(uuid), private.faltas_guarda().

create table if not exists public.faltas (
  id uuid primary key default gen_random_uuid(),
  escola_id uuid not null,
  aluno_id uuid not null,
  turma_disciplina_id uuid not null,
  data date not null,
  tempo int not null default 1 check (tempo between 1 and 12),
  tipo text not null default 'falta' check (tipo in ('falta', 'atraso')),
  estado text not null default 'por_justificar' check (estado in ('por_justificar', 'pedida', 'justificada', 'recusada')),
  justificacao text check (justificacao is null or length(justificacao) <= 500),
  nota_da_escola text check (nota_da_escola is null or length(nota_da_escola) <= 300),
  registada_por uuid references auth.users (id) on delete set null,
  decidida_por uuid references auth.users (id) on delete set null,
  decidida_em timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (aluno_id, escola_id) references public.alunos (id, escola_id) on delete cascade,
  foreign key (turma_disciplina_id, escola_id) references public.turma_disciplinas (id, escola_id) on delete cascade,
  unique (turma_disciplina_id, aluno_id, data, tempo)
);
create index if not exists faltas_escola_idx on public.faltas (escola_id, data desc);
create index if not exists faltas_aluno_idx on public.faltas (aluno_id, escola_id);
create index if not exists faltas_leccionacao_idx on public.faltas (turma_disciplina_id, escola_id, data);
create index if not exists faltas_registada_por_idx on public.faltas (registada_por);
create index if not exists faltas_decidida_por_idx on public.faltas (decidida_por);
create index if not exists faltas_pedidas_idx on public.faltas (escola_id) where estado = 'pedida';

-- 1. Quem vê e quem trata ------------------------------------------------------------------------------

create or replace function private.ve_faltas_da_escola(p_escola uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.ve_pautas_da_escola(p_escola) or private.pode_na_escola(p_escola, 'gerir_alunos');
$$;

-- Decide justificações: o director de turma da turma da falta, `gerir_alunos` ou a direcção.
create or replace function private.trata_justificacoes(p_leccionacao uuid, p_escola uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.e_direccao(p_escola)
      or private.pode_na_escola(p_escola, 'gerir_alunos')
      or (private.e_equipa_activa(p_escola) and exists (
            select 1 from public.turma_disciplinas td
            join public.turmas t on t.id = td.turma_id and t.escola_id = td.escola_id
            where td.id = p_leccionacao and td.escola_id = p_escola and t.director_turma = auth.uid()));
$$;

-- Marca: `gerir_assiduidade` e lecciona a disciplina, ou a direcção.
create or replace function private.pode_marcar_faltas(p_leccionacao uuid, p_escola uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.e_direccao(p_escola)
      or (private.pode_na_escola(p_escola, 'gerir_assiduidade') and private.lecciona_disciplina(p_leccionacao, p_escola));
$$;

do $$
declare f text;
begin
  foreach f in array array['private.ve_faltas_da_escola(uuid)', 'private.trata_justificacoes(uuid, uuid)', 'private.pode_marcar_faltas(uuid, uuid)'] loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated, service_role', f);
  end loop;
end $$;

-- 2. Integridade ---------------------------------------------------------------------------------------

create or replace function private.faltas_guarda()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_turma uuid;
begin
  if tg_op = 'INSERT' then
    select td.turma_id into v_turma from public.turma_disciplinas td
    where td.id = new.turma_disciplina_id and td.escola_id = new.escola_id;
    if not exists (
      select 1 from public.matriculas m
      where m.aluno_id = new.aluno_id and m.escola_id = new.escola_id and m.turma_id = v_turma and m.estado = 'activa'
    ) then
      raise exception 'O aluno não está matriculado nesta turma' using errcode = '23514';
    end if;
    if new.data > current_date then
      raise exception 'Não se marcam faltas no futuro' using errcode = '23514';
    end if;
    new.registada_por := coalesce(auth.uid(), new.registada_por);
    if auth.uid() is not null then
      new.estado := 'por_justificar';
      new.justificacao := null;
      new.nota_da_escola := null;
      new.decidida_por := null;
      new.decidida_em := null;
    end if;
    return new;
  end if;

  -- UPDATE: quem não é o servidor só muda o tipo (falta ↔ atraso); a justificação vai pelas funções,
  -- que marcam a transacção.
  if auth.uid() is not null and coalesce(current_setting('rede.justificacao', true), '') <> 'sim' then
    if new.aluno_id <> old.aluno_id or new.turma_disciplina_id <> old.turma_disciplina_id or new.escola_id <> old.escola_id
       or new.data <> old.data or new.tempo <> old.tempo or new.estado <> old.estado
       or new.justificacao is distinct from old.justificacao or new.nota_da_escola is distinct from old.nota_da_escola
       or new.decidida_por is distinct from old.decidida_por or new.decidida_em is distinct from old.decidida_em
       or new.registada_por is distinct from old.registada_por then
      raise exception 'Numa falta marcada só se muda o tipo; a justificação tem o seu caminho' using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;
revoke all on function private.faltas_guarda() from public, anon, authenticated;

drop trigger if exists faltas_guarda on public.faltas;
create trigger faltas_guarda before insert or update on public.faltas
  for each row execute function private.faltas_guarda();
drop trigger if exists faltas_touch on public.faltas;
create trigger faltas_touch before update on public.faltas
  for each row execute function private.touch_updated_at();

-- 3. Justificações -------------------------------------------------------------------------------------

create or replace function public.pedir_justificacao(p_falta uuid, p_texto text)
returns public.faltas
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.faltas;
  v_texto text := btrim(coalesce(p_texto, ''));
begin
  select * into v from public.faltas f where f.id = p_falta;
  if v.id is null or not private.e_familia_do_aluno(v.aluno_id, v.escola_id) then
    raise exception 'Falta não encontrada' using errcode = 'P0002';
  end if;
  if v.estado in ('justificada', 'recusada') then
    raise exception 'Esta falta já foi decidida pela escola' using errcode = '23514';
  end if;
  if length(v_texto) < 5 or length(v_texto) > 500 then
    raise exception 'Escreva o motivo (5 a 500 letras)' using errcode = '23514';
  end if;
  perform set_config('rede.justificacao', 'sim', true);
  update public.faltas set estado = 'pedida', justificacao = v_texto where id = p_falta returning * into v;
  perform set_config('rede.justificacao', '', true);
  return v;
end;
$$;

create or replace function public.decidir_justificacao(p_falta uuid, p_aceite boolean, p_nota text default null)
returns public.faltas
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.faltas;
begin
  select * into v from public.faltas f where f.id = p_falta;
  if v.id is null or not private.trata_justificacoes(v.turma_disciplina_id, v.escola_id) then
    raise exception 'Falta não encontrada' using errcode = 'P0002';
  end if;
  if p_nota is not null and length(p_nota) > 300 then
    raise exception 'A nota tem no máximo 300 letras' using errcode = '23514';
  end if;
  perform set_config('rede.justificacao', 'sim', true);
  update public.faltas
     set estado = case when p_aceite then 'justificada' else 'recusada' end,
         nota_da_escola = nullif(btrim(coalesce(p_nota, '')), ''),
         decidida_por = auth.uid(), decidida_em = now()
   where id = p_falta
  returning * into v;
  perform set_config('rede.justificacao', '', true);
  return v;
end;
$$;

-- O resumo de um aluno: faltas, atrasos e justificadas por disciplina (só o que a pessoa pode ver:
-- security invoker, a RLS de faltas aplica-se).
create or replace function public.resumo_de_faltas(p_escola uuid, p_aluno uuid)
returns table (turma_disciplina_id uuid, faltas bigint, atrasos bigint, justificadas bigint, por_justificar bigint)
language sql
stable
security invoker
set search_path = ''
as $$
  select f.turma_disciplina_id,
         count(*) filter (where f.tipo = 'falta'),
         count(*) filter (where f.tipo = 'atraso'),
         count(*) filter (where f.estado = 'justificada'),
         count(*) filter (where f.estado in ('por_justificar', 'pedida', 'recusada'))
  from public.faltas f
  where f.escola_id = p_escola and f.aluno_id = p_aluno
  group by f.turma_disciplina_id;
$$;

revoke all on function public.pedir_justificacao(uuid, text) from public, anon;
revoke all on function public.decidir_justificacao(uuid, boolean, text) from public, anon;
revoke all on function public.resumo_de_faltas(uuid, uuid) from public, anon;
grant execute on function public.pedir_justificacao(uuid, text) to authenticated, service_role;
grant execute on function public.decidir_justificacao(uuid, boolean, text) to authenticated, service_role;
grant execute on function public.resumo_de_faltas(uuid, uuid) to authenticated, service_role;

-- 4. Acesso e políticas --------------------------------------------------------------------------------

revoke all on public.faltas from anon, authenticated;
grant select, insert, update, delete on public.faltas to authenticated;
grant all on public.faltas to service_role;
alter table public.faltas enable row level security;

drop policy if exists faltas_ver on public.faltas;
create policy faltas_ver on public.faltas for select to authenticated
  using (
    private.ve_faltas_da_escola(escola_id)
    or private.acompanha_leccionacao(turma_disciplina_id, escola_id)
    or private.e_familia_do_aluno(aluno_id, escola_id)
  );
drop policy if exists faltas_marcar on public.faltas;
create policy faltas_marcar on public.faltas for insert to authenticated
  with check (private.pode_marcar_faltas(turma_disciplina_id, escola_id));
drop policy if exists faltas_mudar on public.faltas;
create policy faltas_mudar on public.faltas for update to authenticated
  using (private.pode_marcar_faltas(turma_disciplina_id, escola_id))
  with check (private.pode_marcar_faltas(turma_disciplina_id, escola_id));
-- Tirar uma falta marcada por engano: só enquanto ninguém a justificou.
drop policy if exists faltas_tirar on public.faltas;
create policy faltas_tirar on public.faltas for delete to authenticated
  using (private.pode_marcar_faltas(turma_disciplina_id, escola_id) and estado = 'por_justificar');
