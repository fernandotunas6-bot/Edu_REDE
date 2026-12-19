-- Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).
--
-- O emblema da escola, à parte do logotipo (pedido do dono a 6/12: «permita que possa ser alterado»). É a imagem
-- quadrada dos espaços pequenos: o menu do painel, a entrada da app, o favicon quando não há outro e o ícone da app
-- do telemóvel, que a compilação vai buscar aqui (scripts/icones-da-app.mjs). Sem emblema, conta o logotipo e, sem
-- os dois, o de omissão: o escudo com o símbolo da Educação Adventista (app/web/public/logo-icon.svg).
--
-- Como o logotipo e o favicon: `emblema` é o ficheiro carregado no painel (balde «media»,
-- site_settings/<id>/<ficheiro>) e `emblema_url` o endereço, carregado ou escrito. Quem pode mexer é quem já mexe
-- nas outras imagens (as regras da tabela não mudam).
--
-- Reverter: alter table public.site_settings drop column emblema_url, drop column emblema.

alter table public.site_settings
  add column if not exists emblema_url text default '',
  add column if not exists emblema text default '';

comment on column public.site_settings.emblema_url is
  'O emblema da escola (imagem quadrada): menu do painel, entrada da app, favicon de recurso e ícone da app do telemóvel.';
comment on column public.site_settings.emblema is
  'O ficheiro do emblema carregado no painel (balde media, site_settings/<id>/).';
