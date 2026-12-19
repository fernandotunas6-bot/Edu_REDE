-- Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).

-- A sala de aula (Fase D, docs/GESTAO-ESCOLAR.md §21, como o Google Classroom), em «A minha escola»:
--   * o professor da disciplina publica na turma trabalhos (com prazo e, se quiser, pontos), materiais e avisos, com
--     ficheiros e ligações;
--   * o aluno (ou o encarregado, nos mais pequenos) escreve a resposta, junta ficheiros e entrega; até ser corrigido
--     pode voltar atrás e entregar de novo;
--   * o professor vê quem entregou, corrige, dá a nota do trabalho e comenta, ou pede para refazer.
-- A nota de um trabalho fica aqui: não entra nas notas oficiais (MAC, NPP, NPT), que continuam a ser lançadas à parte.
-- Os ficheiros vão para o bucket privado `sala-de-aula`: <turma>/professor/… (os do professor, lê a turma) e
-- <turma>/alunos/<aluno>/… (os do aluno, lêem o próprio, os encarregados, os professores da turma e a equipa).
-- O sino do site avisa a turma de cada publicação nova e o aluno de cada correcção; o trabalho que passou do prazo
-- sem entrega vai aos encarregados pelos avisos da escola (§10), uma vez, se a escola os tiver ligados.

-- ---------------------------------------------------------------------------------------------------------------
-- 1. As publicações e as entregas
-- ---------------------------------------------------------------------------------------------------------------
create table if not exists public.sala_publicacoes (
  id uuid primary key default gen_random_uuid(),
  turma_id uuid not null references public.turmas (id) on delete cascade,
  disciplina_id uuid not null references public.disciplinas (id) on delete restrict,
  professor_id uuid references public.professores (id) on delete set null,
  tipo text not null check (tipo in ('trabalho', 'material', 'aviso')),
  titulo text not null check (length(btrim(titulo)) between 1 and 160),
  texto text not null default '' check (length(texto) <= 8000),
  anexos jsonb not null default '[]'::jsonb check (jsonb_typeof(anexos) = 'array' and jsonb_array_length(anexos) <= 10),
  prazo timestamptz,
  pontos smallint check (pontos between 1 and 100),
  fixada boolean not null default false,
  arquivada boolean not null default false,
  criado timestamptz not null default now(),
  actualizado timestamptz not null default now(),
  constraint sala_publicacoes_prazo_so_nos_trabalhos check (tipo = 'trabalho' or (prazo is null and pontos is null))
);
comment on table public.sala_publicacoes is
  'A sala de aula: trabalhos, materiais e avisos do professor a uma turma, numa disciplina. Escreve-se com escola_sala_publicar.';
comment on column public.sala_publicacoes.pontos is 'A cotação do trabalho (de 1 a 100); vazio: o trabalho não tem nota.';
comment on column public.sala_publicacoes.anexos is
  'Até 10: {nome, caminho, tamanho, tipo} (um ficheiro do bucket sala-de-aula) ou {nome, url} (uma ligação).';
create index if not exists sala_publicacoes_turma_idx on public.sala_publicacoes (turma_id, criado desc);
create index if not exists sala_publicacoes_prazo_idx on public.sala_publicacoes (prazo) where tipo = 'trabalho' and not arquivada;
create index if not exists sala_publicacoes_disciplina_idx on public.sala_publicacoes (disciplina_id);
create index if not exists sala_publicacoes_professor_idx on public.sala_publicacoes (professor_id);

create table if not exists public.sala_entregas (
  id uuid primary key default gen_random_uuid(),
  publicacao_id uuid not null references public.sala_publicacoes (id) on delete cascade,
  matricula_id uuid not null references public.matriculas (id) on delete cascade,
  aluno_id uuid not null references public.alunos (id) on delete cascade,
  texto text not null default '' check (length(texto) <= 8000),
  anexos jsonb not null default '[]'::jsonb check (jsonb_typeof(anexos) = 'array' and jsonb_array_length(anexos) <= 10),
  entregue_em timestamptz,
  nota numeric(5, 1) check (nota >= 0),
  comentario text not null default '' check (length(comentario) <= 2000),
  corrigido_em timestamptz,
  corrigido_por uuid references public.professores (id) on delete set null,
  refazer boolean not null default false,
  criado timestamptz not null default now(),
  actualizado timestamptz not null default now(),
  unique (publicacao_id, matricula_id)
);
comment on table public.sala_entregas is
  'A resposta de cada aluno a um trabalho: rascunho (entregue_em vazio), entregue, corrigida (corrigido_em) ou a refazer.';
comment on column public.sala_entregas.nota is 'A nota do trabalho (até aos pontos da publicação). Não é uma nota oficial.';
create index if not exists sala_entregas_matricula_idx on public.sala_entregas (matricula_id);
create index if not exists sala_entregas_aluno_idx on public.sala_entregas (aluno_id);
create index if not exists sala_entregas_corrigido_por_idx on public.sala_entregas (corrigido_por);

alter table public.sala_publicacoes enable row level security;
alter table public.sala_entregas enable row level security;

-- Quem vê a entrega: o aluno e os encarregados, os professores da turma e a equipa da escola.
create or replace function private.sala_ve_entrega(p_publicacao uuid, p_aluno uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.escola_equipa()
      or private.escola_aluno_meu(p_aluno)
      or exists (select 1 from public.sala_publicacoes p where p.id = p_publicacao and private.escola_professor_da_turma(p.turma_id));
$$;
revoke all on function private.sala_ve_entrega(uuid, uuid) from public, anon;
grant execute on function private.sala_ve_entrega(uuid, uuid) to authenticated, service_role;

drop policy if exists sala_publicacoes_ler on public.sala_publicacoes;
create policy sala_publicacoes_ler on public.sala_publicacoes for select to authenticated
  using ((select private.escola_turma_visivel(turma_id)));
drop policy if exists sala_entregas_ler on public.sala_entregas;
create policy sala_entregas_ler on public.sala_entregas for select to authenticated
  using ((select private.sala_ve_entrega(publicacao_id, aluno_id)));

-- Escreve-se só pelas funções escola_sala_* (que verificam quem e o quê).
revoke all on table public.sala_publicacoes, public.sala_entregas from anon, authenticated;
grant select on table public.sala_publicacoes, public.sala_entregas to authenticated;

-- ---------------------------------------------------------------------------------------------------------------
-- 2. Os ficheiros: o bucket privado sala-de-aula
-- ---------------------------------------------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('sala-de-aula', 'sala-de-aula', false, 26214400, array[
  'application/pdf', 'text/plain',
  'image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/heic',
  'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-powerpoint', 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'application/vnd.oasis.opendocument.text', 'application/vnd.oasis.opendocument.spreadsheet',
  'application/vnd.oasis.opendocument.presentation',
  'audio/mpeg', 'audio/mp4', 'audio/ogg', 'audio/wav', 'video/mp4'])
on conflict (id) do update set
  public = false,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- Um texto que é um uuid, ou null (para não rebentar com pastas mal escritas).
create or replace function private.sala_uuid(p text)
returns uuid
language sql
immutable
set search_path = ''
as $$
  select case when p ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then p::uuid end;
$$;

-- <turma>/professor/<ficheiro>: o professor da turma ou a área pedagógica.
-- <turma>/alunos/<aluno>/<ficheiro>: o aluno ou o encarregado, enquanto o aluno está matriculado na turma.
create or replace function private.sala_pode_escrever_ficheiro(p_name text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  with f as (
    select storage.foldername(p_name) as pastas,
           private.sala_uuid((storage.foldername(p_name))[1]) as turma,
           private.sala_uuid((storage.foldername(p_name))[3]) as aluno
  )
  select coalesce(case
    when f.turma is null then false
    when f.pastas[2] = 'professor' and cardinality(f.pastas) = 2 then
      private.escola_professor_da_turma(f.turma) or private.escola_tem(array['escola_pedagogico', 'escola_direccao'])
    when f.pastas[2] = 'alunos' and cardinality(f.pastas) = 3 and f.aluno is not null then
      private.escola_aluno_meu(f.aluno)
      and exists (select 1 from public.matriculas m where m.turma_id = f.turma and m.aluno_id = f.aluno and m.estado = 'activa')
    else false
  end, false)
  from f;
$$;
revoke all on function private.sala_pode_escrever_ficheiro(text) from public, anon;
grant execute on function private.sala_pode_escrever_ficheiro(text) to authenticated, service_role;

create or replace function private.sala_pode_ler_ficheiro(p_name text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  with f as (
    select storage.foldername(p_name) as pastas,
           private.sala_uuid((storage.foldername(p_name))[1]) as turma,
           private.sala_uuid((storage.foldername(p_name))[3]) as aluno
  )
  select coalesce(case
    when f.turma is null then false
    when f.pastas[2] = 'professor' then private.escola_turma_visivel(f.turma)
    when f.pastas[2] = 'alunos' and f.aluno is not null then
      private.escola_aluno_meu(f.aluno) or private.escola_professor_da_turma(f.turma) or private.escola_equipa()
    else false
  end, false)
  from f;
$$;
revoke all on function private.sala_pode_ler_ficheiro(text) from public, anon;
grant execute on function private.sala_pode_ler_ficheiro(text) to authenticated, service_role;

drop policy if exists "sala-de-aula: lê a turma" on storage.objects;
create policy "sala-de-aula: lê a turma" on storage.objects for select to authenticated
  using (bucket_id = 'sala-de-aula' and (select private.sala_pode_ler_ficheiro(name)));
drop policy if exists "sala-de-aula: envia o professor ou o aluno" on storage.objects;
create policy "sala-de-aula: envia o professor ou o aluno" on storage.objects for insert to authenticated
  with check (bucket_id = 'sala-de-aula' and (select private.sala_pode_escrever_ficheiro(name)));
drop policy if exists "sala-de-aula: apaga o professor ou o aluno" on storage.objects;
create policy "sala-de-aula: apaga o professor ou o aluno" on storage.objects for delete to authenticated
  using (bucket_id = 'sala-de-aula' and (select private.sala_pode_escrever_ficheiro(name)));

-- Os anexos como se guardam: cada um é um ficheiro da pasta certa (p_pasta) ou uma ligação http(s).
create or replace function private.sala_anexos(p jsonb, p_pasta text)
returns jsonb
language plpgsql
immutable
set search_path = ''
as $$
declare
  v jsonb := '[]'::jsonb;
  e jsonb;
  v_nome text;
  v_caminho text;
  v_url text;
begin
  if p is null or jsonb_typeof(p) = 'null' then return v; end if;
  if jsonb_typeof(p) <> 'array' then
    raise exception 'Os anexos não estão bem escritos.' using errcode = '22023';
  end if;
  if jsonb_array_length(p) > 10 then
    raise exception 'São no máximo 10 anexos.' using errcode = '22023';
  end if;
  for e in select x from jsonb_array_elements(p) as t (x) loop
    if jsonb_typeof(e) <> 'object' then
      raise exception 'Os anexos não estão bem escritos.' using errcode = '22023';
    end if;
    v_nome := left(btrim(coalesce(e ->> 'nome', '')), 200);
    v_caminho := btrim(coalesce(e ->> 'caminho', ''));
    v_url := btrim(coalesce(e ->> 'url', ''));
    if v_caminho <> '' then
      if left(v_caminho, length(p_pasta)) <> p_pasta or position('/' in substr(v_caminho, length(p_pasta) + 1)) > 0
         or length(v_caminho) > 400 or v_caminho ~ '\.\.' then
        raise exception 'Este ficheiro não é desta turma.' using errcode = '42501';
      end if;
      v := v || jsonb_build_array(jsonb_build_object(
        'nome', coalesce(nullif(v_nome, ''), substr(v_caminho, length(p_pasta) + 1)),
        'caminho', v_caminho,
        'tamanho', case when coalesce(e ->> 'tamanho', '') ~ '^\d{1,12}$' then (e ->> 'tamanho')::bigint else 0 end,
        'tipo', left(coalesce(e ->> 'tipo', ''), 120)));
    elsif v_url ~* '^https?://[^\s/]+\.[^\s]*$' and length(v_url) <= 1000 then
      v := v || jsonb_build_array(jsonb_build_object('nome', coalesce(nullif(v_nome, ''), v_url), 'url', v_url));
    else
      raise exception 'Cada anexo é um ficheiro enviado ou uma ligação (http:// ou https://).' using errcode = '22023';
    end if;
  end loop;
  return v;
end $$;

-- ---------------------------------------------------------------------------------------------------------------
-- 3. O sino: a publicação nova à turma toda, a correcção ao aluno (e aos encarregados)
-- ---------------------------------------------------------------------------------------------------------------
create or replace function private.sala_sino(p_aluno uuid, p_titulo text, p_texto text)
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_n int;
begin
  insert into public.customer_notifications (customer_id, kind, title, body, href, dispatched_at)
  select distinct c.profile_id, 'escola', left(p_titulo, 120), left(p_texto, 500),
         '/escola?aluno=' || p_aluno || '&aba=sala', now()
  from (
    select a.profile_id from public.alunos a where a.id = p_aluno and a.profile_id is not null
    union
    select e.profile_id from public.aluno_encarregados ae join public.encarregados e on e.id = ae.encarregado_id
    where ae.aluno_id = p_aluno and e.profile_id is not null and e.recebe_avisos
  ) c;
  get diagnostics v_n = row_count;
  return v_n;
end $$;
revoke all on function private.sala_sino(uuid, text, text) from public, anon, authenticated;

create or replace function private.sala_avisar_publicacao(p_publicacao uuid)
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  v record;
  v_n int := 0;
  r record;
begin
  select p.tipo, p.titulo, p.prazo, p.turma_id, d.nome as disciplina into v
  from public.sala_publicacoes p join public.disciplinas d on d.id = p.disciplina_id where p.id = p_publicacao;
  if v.tipo is null then return 0; end if;
  for r in
    select m.aluno_id from public.matriculas m join public.alunos a on a.id = m.aluno_id
    where m.turma_id = v.turma_id and m.estado = 'activa' and a.estado = 'activo'
  loop
    v_n := v_n + private.sala_sino(r.aluno_id,
      case v.tipo when 'trabalho' then 'Trabalho novo' when 'material' then 'Material novo' else 'Aviso' end || ' · ' || v.disciplina,
      v.titulo || case when v.prazo is not null
        then ' · entregar até ' || to_char(v.prazo at time zone 'Africa/Luanda', 'DD/MM HH24:MI') else '' end);
  end loop;
  return v_n;
end $$;
revoke all on function private.sala_avisar_publicacao(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------------------------------------------
-- 4. O professor publica, arquiva e apaga
-- ---------------------------------------------------------------------------------------------------------------
-- Quem publica na turma, nesta disciplina: o professor da atribuição ou a área pedagógica.
create or replace function private.sala_pode_publicar(p_turma uuid, p_disciplina uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.escola_da_disciplina(p_turma, p_disciplina)
      or private.escola_tem(array['escola_pedagogico', 'escola_direccao']);
$$;
revoke all on function private.sala_pode_publicar(uuid, uuid) from public, anon;
grant execute on function private.sala_pode_publicar(uuid, uuid) to authenticated, service_role;

-- Publica (p_id vazio) ou altera uma publicação. Devolve o id.
create or replace function public.escola_sala_publicar(
  p_id uuid, p_turma uuid, p_disciplina uuid, p_tipo text, p_titulo text, p_texto text default '',
  p_anexos jsonb default '[]'::jsonb, p_prazo timestamptz default null, p_pontos int default null,
  p_fixada boolean default false
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_pub public.sala_publicacoes%rowtype;
  v_id uuid;
  v_titulo text := btrim(coalesce(p_titulo, ''));
  v_texto text := btrim(coalesce(p_texto, ''));
  v_anexos jsonb;
  v_maior numeric;
begin
  if p_id is not null then
    select * into v_pub from public.sala_publicacoes where id = p_id for update;
    if not found then
      raise exception 'Esta publicação já não existe.' using errcode = 'P0002';
    end if;
    -- uma publicação não muda de turma nem de disciplina
    p_turma := v_pub.turma_id;
    p_disciplina := v_pub.disciplina_id;
  end if;
  if p_turma is null or p_disciplina is null or not private.sala_pode_publicar(p_turma, p_disciplina) then
    raise exception 'Só o professor desta disciplina nesta turma publica aqui.' using errcode = '42501';
  end if;
  if not exists (select 1 from private.escola_disciplinas_da_turma(p_turma) d where d.disciplina_id = p_disciplina) then
    raise exception 'Esta disciplina não é desta turma.' using errcode = '22023';
  end if;
  if p_tipo is null or p_tipo not in ('trabalho', 'material', 'aviso') then
    raise exception 'Escolha se é um trabalho, um material ou um aviso.' using errcode = '22023';
  end if;
  if v_titulo = '' then
    raise exception 'Escreva o título.' using errcode = '22023';
  end if;
  if length(v_titulo) > 160 then
    raise exception 'O título tem no máximo 160 caracteres.' using errcode = '22023';
  end if;
  if length(v_texto) > 8000 then
    raise exception 'O texto tem no máximo 8000 caracteres.' using errcode = '22023';
  end if;
  if p_tipo <> 'trabalho' then
    p_prazo := null;
    p_pontos := null;
  end if;
  if p_pontos is not null and (p_pontos < 1 or p_pontos > 100) then
    raise exception 'Os pontos do trabalho vão de 1 a 100.' using errcode = '22023';
  end if;
  v_anexos := private.sala_anexos(p_anexos, p_turma || '/professor/');

  if p_id is null then
    if p_prazo is not null and p_prazo < now() then
      raise exception 'O prazo já passou: escolha uma data futura.' using errcode = '22023';
    end if;
    insert into public.sala_publicacoes (turma_id, disciplina_id, professor_id, tipo, titulo, texto, anexos, prazo, pontos, fixada)
    values (p_turma, p_disciplina, private.escola_professor(), p_tipo, v_titulo, v_texto, v_anexos, p_prazo, p_pontos,
            coalesce(p_fixada, false))
    returning id into v_id;
    perform private.sala_avisar_publicacao(v_id);
    return v_id;
  end if;

  if v_pub.tipo = 'trabalho' and p_tipo <> 'trabalho'
     and exists (select 1 from public.sala_entregas e where e.publicacao_id = p_id and (e.entregue_em is not null or e.corrigido_em is not null)) then
    raise exception 'Este trabalho já tem entregas: não pode passar a %.', p_tipo using errcode = '23503';
  end if;
  select max(e.nota) into v_maior from public.sala_entregas e where e.publicacao_id = p_id;
  if v_maior is not null and (p_pontos is null or v_maior > p_pontos) then
    raise exception 'Já há notas até %: os pontos não podem ficar abaixo disso.', v_maior using errcode = '23514';
  end if;
  update public.sala_publicacoes set
    tipo = p_tipo, titulo = v_titulo, texto = v_texto, anexos = v_anexos, prazo = p_prazo, pontos = p_pontos,
    fixada = coalesce(p_fixada, false), professor_id = coalesce(professor_id, private.escola_professor()), actualizado = now()
  where id = p_id;
  return p_id;
end $$;

-- Arquiva (sai da lista principal; as notas ficam) ou volta a pôr na sala.
create or replace function public.escola_sala_arquivar(p_id uuid, p_arquivada boolean default true)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_pub public.sala_publicacoes%rowtype;
begin
  select * into v_pub from public.sala_publicacoes where id = p_id;
  if not found then
    raise exception 'Esta publicação já não existe.' using errcode = 'P0002';
  end if;
  if not private.sala_pode_publicar(v_pub.turma_id, v_pub.disciplina_id) then
    raise exception 'Só o professor desta disciplina nesta turma mexe nesta publicação.' using errcode = '42501';
  end if;
  update public.sala_publicacoes set arquivada = coalesce(p_arquivada, true), actualizado = now() where id = p_id;
end $$;

-- Apaga uma publicação sem entregas (com entregas, arquiva-se). Devolve os ficheiros do professor a tirar do Storage.
create or replace function public.escola_sala_apagar(p_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_pub public.sala_publicacoes%rowtype;
begin
  select * into v_pub from public.sala_publicacoes where id = p_id for update;
  if not found then
    raise exception 'Esta publicação já não existe.' using errcode = 'P0002';
  end if;
  if not private.sala_pode_publicar(v_pub.turma_id, v_pub.disciplina_id) then
    raise exception 'Só o professor desta disciplina nesta turma mexe nesta publicação.' using errcode = '42501';
  end if;
  if exists (select 1 from public.sala_entregas e where e.publicacao_id = p_id and (e.entregue_em is not null or e.corrigido_em is not null)) then
    raise exception 'Este trabalho já tem entregas: arquive-o em vez de o apagar.' using errcode = '23503';
  end if;
  delete from public.sala_publicacoes where id = p_id;
  return coalesce((select jsonb_agg(a ->> 'caminho') from jsonb_array_elements(v_pub.anexos) a where a ? 'caminho'), '[]'::jsonb);
end $$;

-- ---------------------------------------------------------------------------------------------------------------
-- 5. O aluno entrega; o professor corrige
-- ---------------------------------------------------------------------------------------------------------------
-- A entrega como o aluno, o encarregado e o professor a vêem.
create or replace function private.sala_entrega_json(e public.sala_entregas, p_prazo timestamptz)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select case when e.id is null then null else jsonb_build_object(
    'id', e.id, 'matricula_id', e.matricula_id, 'aluno_id', e.aluno_id, 'texto', e.texto, 'anexos', e.anexos,
    'entregue_em', e.entregue_em, 'nota', e.nota, 'comentario', e.comentario, 'corrigido_em', e.corrigido_em,
    'refazer', e.refazer, 'actualizado', e.actualizado,
    'atrasada', e.entregue_em is not null and p_prazo is not null and e.entregue_em > p_prazo,
    'estado', case
      when e.corrigido_em is not null then 'corrigido'
      when e.entregue_em is not null then 'entregue'
      when e.refazer then 'refazer'
      else 'rascunho'
    end) end;
$$;

-- Guarda a resposta (p_entregar falso: fica em rascunho, ou volta a rascunho se já estava entregue) ou entrega-a.
create or replace function public.escola_sala_entregar(
  p_publicacao uuid, p_aluno uuid, p_texto text default '', p_anexos jsonb default '[]'::jsonb, p_entregar boolean default true
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_pub public.sala_publicacoes%rowtype;
  v_matricula uuid;
  v_ent public.sala_entregas%rowtype;
  v_texto text := btrim(coalesce(p_texto, ''));
  v_anexos jsonb;
begin
  select * into v_pub from public.sala_publicacoes where id = p_publicacao;
  if not found then
    raise exception 'Este trabalho já não existe.' using errcode = 'P0002';
  end if;
  if not private.escola_aluno_meu(p_aluno) then
    raise exception 'Só o aluno ou o encarregado entrega este trabalho.' using errcode = '42501';
  end if;
  if v_pub.tipo <> 'trabalho' then
    raise exception 'Isto não é um trabalho: não tem entrega.' using errcode = '22023';
  end if;
  if v_pub.arquivada then
    raise exception 'Este trabalho foi arquivado: já não recebe entregas.' using errcode = '22023';
  end if;
  select m.id into v_matricula from public.matriculas m
  where m.aluno_id = p_aluno and m.turma_id = v_pub.turma_id and m.estado = 'activa';
  if v_matricula is null then
    raise exception 'O aluno já não está matriculado nesta turma.' using errcode = '42501';
  end if;
  if length(v_texto) > 8000 then
    raise exception 'A resposta tem no máximo 8000 caracteres.' using errcode = '22023';
  end if;
  v_anexos := private.sala_anexos(p_anexos, v_pub.turma_id || '/alunos/' || p_aluno || '/');
  if coalesce(p_entregar, true) and v_texto = '' and jsonb_array_length(v_anexos) = 0 then
    raise exception 'Escreva a resposta ou junte um ficheiro antes de entregar.' using errcode = '22023';
  end if;

  select * into v_ent from public.sala_entregas where publicacao_id = p_publicacao and matricula_id = v_matricula for update;
  if found and v_ent.corrigido_em is not null then
    raise exception 'Este trabalho já foi corrigido: fale com o professor para o refazer.' using errcode = '23514';
  end if;
  insert into public.sala_entregas as e (publicacao_id, matricula_id, aluno_id, texto, anexos, entregue_em, refazer)
  values (p_publicacao, v_matricula, p_aluno, v_texto, v_anexos,
          case when coalesce(p_entregar, true) then now() end, false)
  on conflict (publicacao_id, matricula_id) do update set
    texto = excluded.texto,
    anexos = excluded.anexos,
    entregue_em = excluded.entregue_em,
    refazer = case when coalesce(p_entregar, true) then false else e.refazer end,
    actualizado = now()
  returning * into v_ent;
  return private.sala_entrega_json(v_ent, v_pub.prazo);
end $$;

-- Corrige (nota até aos pontos, comentário) ou pede para refazer. Serve também o trabalho entregue em papel.
create or replace function public.escola_sala_corrigir(
  p_publicacao uuid, p_matricula uuid, p_nota numeric default null, p_comentario text default '', p_refazer boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_pub public.sala_publicacoes%rowtype;
  v_mat record;
  v_ent public.sala_entregas%rowtype;
  v_comentario text := btrim(coalesce(p_comentario, ''));
  v_nota numeric := round(p_nota, 1);
  v_disciplina text;
begin
  select * into v_pub from public.sala_publicacoes where id = p_publicacao;
  if not found then
    raise exception 'Este trabalho já não existe.' using errcode = 'P0002';
  end if;
  if not private.sala_pode_publicar(v_pub.turma_id, v_pub.disciplina_id) then
    raise exception 'Só o professor desta disciplina nesta turma corrige este trabalho.' using errcode = '42501';
  end if;
  if v_pub.tipo <> 'trabalho' then
    raise exception 'Isto não é um trabalho: não se corrige.' using errcode = '22023';
  end if;
  select m.id, m.aluno_id into v_mat from public.matriculas m
  where m.id = p_matricula and m.turma_id = v_pub.turma_id and m.estado <> 'anulada';
  if v_mat.id is null then
    raise exception 'Este aluno não é desta turma.' using errcode = '22023';
  end if;
  if length(v_comentario) > 2000 then
    raise exception 'O comentário tem no máximo 2000 caracteres.' using errcode = '22023';
  end if;

  if coalesce(p_refazer, false) then
    if v_comentario = '' then
      raise exception 'Diga ao aluno o que há a refazer.' using errcode = '22023';
    end if;
    insert into public.sala_entregas as e (publicacao_id, matricula_id, aluno_id, comentario, refazer)
    values (p_publicacao, v_mat.id, v_mat.aluno_id, v_comentario, true)
    on conflict (publicacao_id, matricula_id) do update set
      entregue_em = null, nota = null, corrigido_em = null, corrigido_por = private.escola_professor(),
      comentario = excluded.comentario, refazer = true, actualizado = now()
    returning * into v_ent;
  else
    if v_pub.pontos is null and v_nota is not null then
      raise exception 'Este trabalho não tem pontos: corrija só com o comentário.' using errcode = '22023';
    end if;
    if v_pub.pontos is not null and (v_nota is null or v_nota < 0 or v_nota > v_pub.pontos) then
      raise exception 'A nota vai de 0 a %.', v_pub.pontos using errcode = '22023';
    end if;
    insert into public.sala_entregas as e (publicacao_id, matricula_id, aluno_id, nota, comentario, corrigido_em, corrigido_por)
    values (p_publicacao, v_mat.id, v_mat.aluno_id, v_nota, v_comentario, now(), private.escola_professor())
    on conflict (publicacao_id, matricula_id) do update set
      nota = excluded.nota, comentario = excluded.comentario, corrigido_em = now(),
      corrigido_por = excluded.corrigido_por, refazer = false, actualizado = now()
    returning * into v_ent;
  end if;

  select d.nome into v_disciplina from public.disciplinas d where d.id = v_pub.disciplina_id;
  perform private.sala_sino(v_mat.aluno_id,
    case when v_ent.refazer then 'Trabalho a refazer' else 'Trabalho corrigido' end || ' · ' || v_disciplina,
    v_pub.titulo || case
      when v_ent.refazer then ': ' || v_comentario
      when v_ent.nota is not null then ' · ' || replace(trim_scale(v_ent.nota)::text, '.', ',') || ' em ' || v_pub.pontos
      else '' end);
  return private.sala_entrega_json(v_ent, v_pub.prazo);
end $$;

-- ---------------------------------------------------------------------------------------------------------------
-- 6. Ler a sala
-- ---------------------------------------------------------------------------------------------------------------
-- A sala da turma: as publicações (fixadas primeiro, depois as mais recentes) com a disciplina e o professor. Com
-- p_aluno (o aluno ou o encarregado), cada trabalho traz a entrega desse aluno; ao professor e à equipa, as contas.
create or replace function public.escola_sala(p_turma uuid, p_aluno uuid default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_matricula uuid;
  v_ve_contas boolean;
begin
  if p_turma is null or not private.escola_turma_visivel(p_turma) then
    raise exception 'Sem acesso a esta turma.' using errcode = '42501';
  end if;
  if p_aluno is not null then
    if not (private.escola_aluno_meu(p_aluno) or private.escola_professor_da_turma(p_turma) or private.escola_equipa()) then
      raise exception 'Sem acesso a este aluno.' using errcode = '42501';
    end if;
    select m.id into v_matricula from public.matriculas m
    where m.aluno_id = p_aluno and m.turma_id = p_turma and m.estado <> 'anulada'
    order by (m.estado = 'activa') desc limit 1;
  end if;
  v_ve_contas := private.escola_professor_da_turma(p_turma) or private.escola_equipa();

  return jsonb_build_object(
    'turma_id', p_turma,
    'pode_publicar', coalesce((select jsonb_agg(d.disciplina_id) from private.escola_disciplinas_da_turma(p_turma) d
                               where private.sala_pode_publicar(p_turma, d.disciplina_id)), '[]'::jsonb),
    'alunos', case when v_ve_contas then
      (select count(*) from public.matriculas m where m.turma_id = p_turma and m.estado = 'activa')::int end,
    'publicacoes', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', p.id, 'tipo', p.tipo, 'titulo', p.titulo, 'texto', p.texto, 'anexos', p.anexos, 'prazo', p.prazo,
        'pontos', p.pontos, 'fixada', p.fixada, 'arquivada', p.arquivada, 'criado', p.criado, 'actualizado', p.actualizado,
        'disciplina_id', p.disciplina_id, 'disciplina', d.nome, 'professor', pr.nome,
        'entrega', case when v_matricula is not null and p.tipo = 'trabalho' then
          (select private.sala_entrega_json(e, p.prazo) from public.sala_entregas e
            where e.publicacao_id = p.id and e.matricula_id = v_matricula) end,
        'contas', case when v_ve_contas and p.tipo = 'trabalho' then (
          select jsonb_build_object(
            'entregues', count(*) filter (where e.entregue_em is not null or e.corrigido_em is not null),
            'por_corrigir', count(*) filter (where e.entregue_em is not null and e.corrigido_em is null),
            'corrigidas', count(*) filter (where e.corrigido_em is not null),
            'atrasadas', count(*) filter (where e.entregue_em > p.prazo))
          from public.sala_entregas e join public.matriculas m on m.id = e.matricula_id and m.estado = 'activa'
          where e.publicacao_id = p.id) end
      ) order by p.fixada desc, p.criado desc)
      from public.sala_publicacoes p
      join public.disciplinas d on d.id = p.disciplina_id
      left join public.professores pr on pr.id = p.professor_id
      where p.turma_id = p_turma
    ), '[]'::jsonb)
  );
end $$;

-- As entregas de um trabalho, aluno a aluno (os da turma, mesmo os que não entregaram), para o professor corrigir.
create or replace function public.escola_sala_entregas(p_publicacao uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_pub public.sala_publicacoes%rowtype;
begin
  select * into v_pub from public.sala_publicacoes where id = p_publicacao;
  if not found then
    raise exception 'Este trabalho já não existe.' using errcode = 'P0002';
  end if;
  if not (private.escola_professor_da_turma(v_pub.turma_id) or private.escola_equipa()) then
    raise exception 'Só os professores da turma vêem as entregas.' using errcode = '42501';
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'matricula_id', m.id, 'aluno_id', a.id, 'nome', a.nome, 'numero_processo', a.numero_processo,
      'entrega', private.sala_entrega_json(e, v_pub.prazo)
    ) order by a.nome)
    from public.matriculas m
    join public.alunos a on a.id = m.aluno_id
    left join public.sala_entregas e on e.publicacao_id = p_publicacao and e.matricula_id = m.id
    where m.turma_id = v_pub.turma_id and (m.estado = 'activa' or e.id is not null) and m.estado <> 'anulada'
  ), '[]'::jsonb);
end $$;

-- Os trabalhos por entregar de um aluno (para o resumo do portal): os que ainda estão no prazo e os atrasados.
create or replace function public.escola_sala_pendentes(p_aluno uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not (private.escola_aluno_meu(p_aluno) or private.escola_equipa()) then
    raise exception 'Sem acesso a este aluno.' using errcode = '42501';
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', p.id, 'titulo', p.titulo, 'disciplina', d.nome, 'prazo', p.prazo, 'pontos', p.pontos,
      'atrasado', p.prazo is not null and p.prazo < now(), 'refazer', coalesce(e.refazer, false)
    ) order by p.prazo nulls last, p.criado)
    from public.matriculas m
    join public.sala_publicacoes p on p.turma_id = m.turma_id and p.tipo = 'trabalho' and not p.arquivada
    join public.disciplinas d on d.id = p.disciplina_id
    left join public.sala_entregas e on e.publicacao_id = p.id and e.matricula_id = m.id
    where m.aluno_id = p_aluno and m.estado = 'activa'
      and (e.id is null or (e.entregue_em is null and e.corrigido_em is null))
      and (p.prazo is null or p.prazo > now() - interval '30 days')
  ), '[]'::jsonb);
end $$;

-- ---------------------------------------------------------------------------------------------------------------
-- 7. O trabalho que passou do prazo sem entrega: aviso aos encarregados (uma vez por aluno e trabalho)
-- ---------------------------------------------------------------------------------------------------------------
alter table public.escola_configuracoes
  add column if not exists avisos_trabalhos boolean not null default true;
comment on column public.escola_configuracoes.avisos_trabalhos is
  'Avisar os encarregados quando um trabalho da sala de aula passa do prazo sem entrega.';
select private.check_list_add('public.escola_avisos', 'escola_avisos_tipo_check', 'tipo', array['trabalho_em_atraso']);

create or replace function private.escola_gerar_avisos_trabalhos(p_agora timestamptz)
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_n int := 0;
  r record;
begin
  if not coalesce((select c.avisos_trabalhos from public.escola_configuracoes c where c.id), false) or p_agora is null then
    return 0;
  end if;
  for r in
    select p.id, p.titulo, p.prazo, d.nome as disciplina, m.aluno_id, a.nome
    from public.sala_publicacoes p
    join public.disciplinas d on d.id = p.disciplina_id
    join public.matriculas m on m.turma_id = p.turma_id and m.estado = 'activa'
    join public.alunos a on a.id = m.aluno_id and a.estado = 'activo'
    left join public.sala_entregas e on e.publicacao_id = p.id and e.matricula_id = m.id
    where p.tipo = 'trabalho' and not p.arquivada
      and p.prazo between p_agora - interval '2 days' and p_agora
      -- quem se matriculou depois do prazo não tinha de o entregar
      and m.data <= (p.prazo at time zone 'Africa/Luanda')::date
      and (e.id is null or (e.entregue_em is null and e.corrigido_em is null))
    order by p.prazo
  loop
    v_n := v_n + private.escola_escrever_aviso('trabalho_em_atraso', 'trabalho:' || r.id || ':' || r.aluno_id, r.aluno_id, false,
      'Trabalho por entregar · ' || private.escola_nome_curto(r.nome),
      r.nome || ' ainda não entregou o trabalho «' || left(r.titulo, 120) || '» de ' || r.disciplina || ', que era para '
        || to_char(r.prazo at time zone 'Africa/Luanda', 'DD/MM/YYYY "às" HH24:MI') || '. Pode entregá-lo na sala de aula, em «A minha escola».',
      '/escola?aluno=' || r.aluno_id || '&aba=sala');
  end loop;
  return v_n;
end $$;
revoke all on function private.escola_gerar_avisos_trabalhos(timestamptz) from public, anon, authenticated;

-- «Preparar já» no painel ganha os trabalhos.
create or replace function public.escola_gerar_avisos(p_tipo text)
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_hoje date := (now() at time zone 'Africa/Luanda')::date;
begin
  perform private.escola_exigir(array['escola_direccao']);
  if p_tipo = 'propinas' then return private.escola_gerar_avisos_propinas(v_hoje); end if;
  if p_tipo = 'faltas' then return private.escola_gerar_avisos_faltas(v_hoje); end if;
  if p_tipo = 'trabalhos' then return private.escola_gerar_avisos_trabalhos(now()); end if;
  raise exception 'Tipo de aviso inválido.';
end $$;
grant execute on function public.escola_gerar_avisos(text) to authenticated;

-- De hora a hora, aos 47 minutos (o aviso sai pouco depois do prazo, e a chave não deixa repetir).
select cron.schedule('escola-avisos-trabalhos', '47 * * * *',
  $$select private.escola_gerar_avisos_trabalhos(now())$$);

-- ---------------------------------------------------------------------------------------------------------------
-- 8. Quem chama o quê
-- ---------------------------------------------------------------------------------------------------------------
revoke all on function public.escola_sala_publicar(uuid, uuid, uuid, text, text, text, jsonb, timestamptz, int, boolean),
  public.escola_sala_arquivar(uuid, boolean), public.escola_sala_apagar(uuid),
  public.escola_sala_entregar(uuid, uuid, text, jsonb, boolean),
  public.escola_sala_corrigir(uuid, uuid, numeric, text, boolean),
  public.escola_sala(uuid, uuid), public.escola_sala_entregas(uuid), public.escola_sala_pendentes(uuid)
  from public, anon;
grant execute on function public.escola_sala_publicar(uuid, uuid, uuid, text, text, text, jsonb, timestamptz, int, boolean),
  public.escola_sala_arquivar(uuid, boolean), public.escola_sala_apagar(uuid),
  public.escola_sala_entregar(uuid, uuid, text, jsonb, boolean),
  public.escola_sala_corrigir(uuid, uuid, numeric, text, boolean),
  public.escola_sala(uuid, uuid), public.escola_sala_entregas(uuid), public.escola_sala_pendentes(uuid)
  to authenticated;
revoke all on function private.sala_anexos(jsonb, text), private.sala_entrega_json(public.sala_entregas, timestamptz),
  private.sala_uuid(text) from public, anon, authenticated;
