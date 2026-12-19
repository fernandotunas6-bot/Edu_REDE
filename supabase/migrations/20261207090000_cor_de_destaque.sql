-- Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).

-- As cores do logotipo da Educação Adventista em todo o sistema (pedido do dono a 6/12: «usa cores do logotipo dentro do
-- sistema»): o azul (Pantone 295, #00447c) como cor principal, o azul-marinho (#0c3265) como cor do tema e o dourado
-- (Pantone 1235, #fdbb30) como cor de destaque sobre os fundos escuros. Continuam configuráveis em Configurações → Marca.
--
-- A cor de destaque é nova (a Livraria usava um ciano fixo no código). Vazia, o site usa o dourado do logotipo.

alter table public.site_settings add column if not exists highlight_color text not null default '';

alter table public.site_settings drop constraint if exists site_settings_highlight_color_check;
alter table public.site_settings add constraint site_settings_highlight_color_check
  check (highlight_color = '' or highlight_color ~* '^#([0-9a-f]{3}|[0-9a-f]{6})$');

comment on column public.site_settings.highlight_color is
  'A cor de destaque sobre os fundos escuros (menu activo, ícones do rodapé). Vazia: o dourado do logotipo, #fdbb30.';

-- As definições que ainda tenham as cores da Livraria (o turquesa e o petróleo) passam às do logotipo. As que alguém
-- escolheu ficam.
update public.site_settings set primary_color = '#00447c' where lower(coalesce(primary_color, '')) in ('', '#0ea5c9', '#1b365d');
update public.site_settings set pwa_theme_color = '#0c3265' where lower(coalesce(pwa_theme_color, '')) in ('', '#0c4a6e');
