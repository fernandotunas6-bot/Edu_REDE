-- Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).

-- O site do colégio (Fase B, docs/GESTAO-ESCOLAR.md §15): as notícias da escola e o calendário escolar.
--
-- · escola_noticias: as notícias, os comunicados, os eventos e as conquistas da escola, com um endereço próprio
--   (/noticias/<slug>). Só as publicadas (e já com a data de publicação chegada) se vêem no site.
-- · escola_eventos: o calendário (feriados, férias, provas, reuniões de pais, actividades). O site junta-lhes o
--   início e o fim de cada ano lectivo e de cada trimestre, que já estão na base (anos_lectivos, trimestres).
--
-- Escrevem a direcção, a secretaria e quem gere a publicidade («Marketing»). O site lê pelas funções públicas
-- escola_noticias_publicas, escola_noticia e escola_calendario_publico, que só devolvem o que é público.

-- Quem escreve no site da escola ----------------------------------------------------------------------------
create or replace function private.escola_pode_o_site()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.has_permission('manage_marketing') or private.escola_tem(array['escola_direccao', 'escola_secretaria']);
$$;
revoke all on function private.escola_pode_o_site() from public;
-- Também ao anon: as políticas de leitura chamam-na (para quem não tem sessão, devolve sempre falso).
grant execute on function private.escola_pode_o_site() to anon, authenticated, service_role;

-- As notícias -----------------------------------------------------------------------------------------------
create table if not exists public.escola_noticias (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  titulo text not null,
  resumo text not null default '',
  corpo text not null default '',
  imagem text not null default '',
  categoria text not null default 'noticia',
  destaque boolean not null default false,
  publicada boolean not null default false,
  publicada_em timestamptz,
  autor_id uuid references public.profiles (id) on delete set null default auth.uid(),
  created timestamptz not null default now(),
  updated timestamptz not null default now(),
  constraint escola_noticias_slug check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 80),
  constraint escola_noticias_titulo check (char_length(btrim(titulo)) between 3 and 160),
  constraint escola_noticias_resumo check (char_length(resumo) <= 300),
  constraint escola_noticias_corpo check (char_length(corpo) <= 20000),
  -- Uma imagem do próprio site (/images/…) ou https, como as dos anúncios.
  constraint escola_noticias_imagem check (imagem = '' or (char_length(imagem) <= 500 and (imagem ~ '^/[^/]' or imagem ~* '^https://[^\s<>"''@]+$'))),
  constraint escola_noticias_categoria check (categoria in ('noticia', 'comunicado', 'evento', 'conquista'))
);
comment on table public.escola_noticias is
  'As notícias do site da escola (/noticias). Publicada e com publicada_em já passada: o público vê-a.';
create index if not exists escola_noticias_publicadas on public.escola_noticias (publicada_em desc) where publicada;
create index if not exists escola_noticias_autor on public.escola_noticias (autor_id);

create or replace function private.escola_noticias_antes()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.titulo := btrim(new.titulo);
  new.resumo := btrim(new.resumo);
  -- Publicar sem data é publicar agora; a data escolhida (no futuro) agenda a publicação.
  if new.publicada and new.publicada_em is null then
    new.publicada_em := now();
  end if;
  new.updated := now();
  return new;
end;
$$;
revoke all on function private.escola_noticias_antes() from public, anon, authenticated;
drop trigger if exists escola_noticias_antes on public.escola_noticias;
create trigger escola_noticias_antes before insert or update on public.escola_noticias
  for each row execute function private.escola_noticias_antes();

-- O calendário ----------------------------------------------------------------------------------------------
create table if not exists public.escola_eventos (
  id uuid primary key default gen_random_uuid(),
  titulo text not null,
  descricao text not null default '',
  tipo text not null default 'evento',
  inicio date not null,
  fim date,
  hora text not null default '',
  local text not null default '',
  publico boolean not null default true,
  created timestamptz not null default now(),
  updated timestamptz not null default now(),
  constraint escola_eventos_titulo check (char_length(btrim(titulo)) between 3 and 120),
  constraint escola_eventos_descricao check (char_length(descricao) <= 600),
  constraint escola_eventos_tipo check (tipo in ('evento', 'feriado', 'ferias', 'exame', 'reuniao', 'actividade')),
  -- Sem fim, é de um só dia.
  constraint escola_eventos_datas check (fim is null or fim >= inicio),
  constraint escola_eventos_hora check (hora = '' or hora ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  constraint escola_eventos_local check (char_length(local) <= 120)
);
comment on table public.escola_eventos is
  'O calendário escolar (/calendario): feriados, férias, provas, reuniões e actividades. Público: aparece no site.';
create index if not exists escola_eventos_datas on public.escola_eventos (inicio, fim);

create or replace function private.escola_eventos_antes()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.titulo := btrim(new.titulo);
  new.local := btrim(new.local);
  if new.fim = new.inicio then
    new.fim := null;
  end if;
  new.updated := now();
  return new;
end;
$$;
revoke all on function private.escola_eventos_antes() from public, anon, authenticated;
drop trigger if exists escola_eventos_antes on public.escola_eventos;
create trigger escola_eventos_antes before insert or update on public.escola_eventos
  for each row execute function private.escola_eventos_antes();

-- RLS: o público lê o que é público; quem gere o site faz tudo ---------------------------------------------
alter table public.escola_noticias enable row level security;
alter table public.escola_eventos enable row level security;

drop policy if exists escola_noticias_ler on public.escola_noticias;
create policy escola_noticias_ler on public.escola_noticias for select to anon, authenticated
  using ((publicada and publicada_em <= now()) or (select private.escola_pode_o_site()));
drop policy if exists escola_noticias_criar on public.escola_noticias;
create policy escola_noticias_criar on public.escola_noticias for insert to authenticated
  with check ((select private.escola_pode_o_site()));
drop policy if exists escola_noticias_mudar on public.escola_noticias;
create policy escola_noticias_mudar on public.escola_noticias for update to authenticated
  using ((select private.escola_pode_o_site())) with check ((select private.escola_pode_o_site()));
drop policy if exists escola_noticias_apagar on public.escola_noticias;
create policy escola_noticias_apagar on public.escola_noticias for delete to authenticated
  using ((select private.escola_pode_o_site()));

drop policy if exists escola_eventos_ler on public.escola_eventos;
create policy escola_eventos_ler on public.escola_eventos for select to anon, authenticated
  using (publico or (select private.escola_pode_o_site()));
drop policy if exists escola_eventos_criar on public.escola_eventos;
create policy escola_eventos_criar on public.escola_eventos for insert to authenticated
  with check ((select private.escola_pode_o_site()));
drop policy if exists escola_eventos_mudar on public.escola_eventos;
create policy escola_eventos_mudar on public.escola_eventos for update to authenticated
  using ((select private.escola_pode_o_site())) with check ((select private.escola_pode_o_site()));
drop policy if exists escola_eventos_apagar on public.escola_eventos;
create policy escola_eventos_apagar on public.escola_eventos for delete to authenticated
  using ((select private.escola_pode_o_site()));

revoke all on table public.escola_noticias, public.escola_eventos from public, anon, authenticated;
grant select on public.escola_noticias, public.escola_eventos to anon, authenticated;
-- Só as colunas do conteúdo: a autoria e as datas de controlo não se escrevem à mão.
grant insert (slug, titulo, resumo, corpo, imagem, categoria, destaque, publicada, publicada_em),
  update (slug, titulo, resumo, corpo, imagem, categoria, destaque, publicada, publicada_em)
  on public.escola_noticias to authenticated;
grant insert (titulo, descricao, tipo, inicio, fim, hora, local, publico),
  update (titulo, descricao, tipo, inicio, fim, hora, local, publico)
  on public.escola_eventos to authenticated;
grant delete on public.escola_noticias, public.escola_eventos to authenticated;
grant all on public.escola_noticias, public.escola_eventos to service_role;

-- As leituras do site ---------------------------------------------------------------------------------------

-- As notícias publicadas, das mais recentes para as mais antigas: `p_antes` pede a página seguinte (a data da
-- última que se viu) e `p_categoria` filtra.
create or replace function public.escola_noticias_publicas(p_limite integer default 12, p_antes timestamptz default null,
  p_categoria text default null)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', n.id, 'slug', n.slug, 'titulo', n.titulo, 'resumo', n.resumo, 'imagem', n.imagem,
    'categoria', n.categoria, 'destaque', n.destaque, 'publicada_em', n.publicada_em
  ) order by n.publicada_em desc, n.id), '[]'::jsonb)
  from (
    select * from public.escola_noticias n
    where n.publicada and n.publicada_em <= now()
      and (p_antes is null or n.publicada_em < p_antes)
      and (nullif(p_categoria, '') is null or n.categoria = p_categoria)
    order by n.publicada_em desc, n.id
    limit least(greatest(coalesce(p_limite, 12), 1), 50)
  ) n;
$$;

-- Uma notícia publicada, com o texto todo e as três mais recentes para «Mais notícias»; null se não existe ou
-- ainda não foi publicada.
create or replace function public.escola_noticia(p_slug text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'id', n.id, 'slug', n.slug, 'titulo', n.titulo, 'resumo', n.resumo, 'corpo', n.corpo, 'imagem', n.imagem,
    'categoria', n.categoria, 'destaque', n.destaque, 'publicada_em', n.publicada_em, 'actualizada_em', n.updated,
    'mais', coalesce((
      select jsonb_agg(jsonb_build_object('slug', o.slug, 'titulo', o.titulo, 'imagem', o.imagem, 'categoria', o.categoria,
        'publicada_em', o.publicada_em) order by o.publicada_em desc)
      from (
        select * from public.escola_noticias o
        where o.publicada and o.publicada_em <= now() and o.id <> n.id
        order by o.publicada_em desc limit 3
      ) o
    ), '[]'::jsonb)
  )
  from public.escola_noticias n
  where n.slug = lower(btrim(p_slug)) and n.publicada and n.publicada_em <= now();
$$;

-- O calendário de `p_de` a `p_ate` (por omissão, de hoje, em Angola, a 90 dias): os eventos públicos que tocam o
-- período, e o início e o fim de cada ano lectivo e de cada trimestre que lá caem (tipo «escola»).
create or replace function public.escola_calendario_publico(p_de date default null, p_ate date default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_de date := coalesce(p_de, (now() at time zone 'Africa/Luanda')::date);
  v_ate date := coalesce(p_ate, coalesce(p_de, (now() at time zone 'Africa/Luanda')::date) + 90);
begin
  if v_ate < v_de then
    raise exception 'O fim do período tem de ser depois do início.';
  end if;
  if v_ate - v_de > 400 then
    raise exception 'O calendário vê-se no máximo um ano de cada vez.';
  end if;
  return coalesce((
    select jsonb_agg(e order by e->>'inicio', e->>'hora', e->>'titulo')
    from (
      select jsonb_build_object('id', ev.id::text, 'titulo', ev.titulo, 'descricao', ev.descricao, 'tipo', ev.tipo,
        'inicio', ev.inicio, 'fim', ev.fim, 'hora', ev.hora, 'local', ev.local, 'origem', 'evento') as e
      from public.escola_eventos ev
      where ev.publico and ev.inicio <= v_ate and coalesce(ev.fim, ev.inicio) >= v_de
      union all
      select jsonb_build_object('id', 'ano-' || x.marca || '-' || a.id, 'titulo', x.titulo || ' ' || a.nome, 'descricao', '',
        'tipo', 'escola', 'inicio', x.dia, 'fim', null, 'hora', '', 'local', '', 'origem', 'ano')
      from public.anos_lectivos a
      cross join lateral (values ('inicio', 'Início do ano lectivo', a.inicio), ('fim', 'Fim do ano lectivo', a.fim)) as x (marca, titulo, dia)
      where x.dia between v_de and v_ate
      union all
      select jsonb_build_object('id', 'trimestre-' || x.marca || '-' || t.id,
        'titulo', x.titulo || ' do ' || t.numero || '.º trimestre (' || a.nome || ')', 'descricao', '',
        'tipo', 'escola', 'inicio', x.dia, 'fim', null, 'hora', '', 'local', '', 'origem', 'trimestre')
      from public.trimestres t
      join public.anos_lectivos a on a.id = t.ano_lectivo_id
      cross join lateral (values ('inicio', 'Início', t.inicio), ('fim', 'Fim', t.fim)) as x (marca, titulo, dia)
      where x.dia is not null and x.dia between v_de and v_ate
    ) s
  ), '[]'::jsonb);
end;
$$;

revoke all on function public.escola_noticias_publicas(integer, timestamptz, text), public.escola_noticia(text),
  public.escola_calendario_publico(date, date) from public;
grant execute on function public.escola_noticias_publicas(integer, timestamptz, text), public.escola_noticia(text),
  public.escola_calendario_publico(date, date) to anon, authenticated, service_role;

-- As imagens das notícias: a pasta «escola_site» do balde media -------------------------------------------
create or replace function private.can_write_media(p_name text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select case (storage.foldername(p_name))[1]
    when 'stock_books' then private.has_permission('manage_catalog')
    when 'book_collections' then private.has_permission('manage_catalog')
    when 'hero_slides' then private.has_permission('manage_catalog')
    when 'site_settings' then private.has_permission('manage_settings')
    when 'physical_stores' then private.has_permission('manage_settings')
    when 'payment_methods' then private.has_permission('manage_payments')
    when 'biblioteca' then private.can_manage_video_images()
    -- As fotografias dos colportores: a equipa da colportagem, ou o próprio na sua pasta.
    when 'colporteurs' then private.can_manage_colporteurs()
                         or exists (select 1 from public.colporteurs c
                                     where c.id::text = (storage.foldername(p_name))[2]
                                       and c.profile_id = (select auth.uid()))
    -- As imagens da publicidade.
    when 'anuncios' then private.can_manage_anuncios()
    -- As imagens das notícias da escola.
    when 'escola_site' then private.escola_pode_o_site()
    -- Avatares: o próprio, ou quem gere utilizadores.
    when 'users' then (storage.foldername(p_name))[2] = (select auth.uid())::text
                      or private.has_permission('manage_users')
    else private.is_admin()
  end;
$$;
revoke all on function private.can_write_media(text) from public;
grant execute on function private.can_write_media(text) to authenticated, service_role;
