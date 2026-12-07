-- Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).

-- O logotipo e as cores do Colégio Adventista do Huambo (pedido do dono a 6/12: «trocar o logotipo por este e usar também
-- estas cores amarelo, azul, laranja do jeito que está o logotipo»).
--
-- As cores medidas no logotipo: o azul-marinho do anel e do «A» (#052757, a cor do tema), um azul do mesmo tom mais claro
-- para os botões e as ligações (#083d87, a cor principal) e o amarelo das faixas (#f9b61e, a cor de destaque). O laranja
-- da sombra das faixas (#f68b1f) vai com o amarelo no degradê do site e não se configura.
--
-- Só passam as definições que ainda têm os valores de omissão anteriores (as cores e o nome «Colégio Adventista», o lema,
-- a morada de Luanda e os logotipos de omissão antigos, que já não existem no site): o que a escola escolheu fica.

update public.site_settings set primary_color = '#083d87'
 where lower(btrim(coalesce(primary_color, ''))) in ('', '#00447c');
update public.site_settings set pwa_theme_color = '#052757'
 where lower(btrim(coalesce(pwa_theme_color, ''))) in ('', '#0c3265');
-- vazia, a cor de destaque é a do logotipo (app/web/src/lib/brand.js): o dourado de antes volta a vazio
update public.site_settings set highlight_color = ''
 where lower(btrim(highlight_color)) = '#fdbb30';
comment on column public.site_settings.highlight_color is
  'A cor de destaque sobre os fundos escuros (menu activo, ícones do rodapé). Vazia: o amarelo do logotipo, #f9b61e.';

-- Um nome, lema ou morada vazios ficam vazios: o site já mostra os de omissão (app/web/src/lib/brand.js).
update public.site_settings set site_name = 'Colégio Adventista do Huambo'
 where btrim(coalesce(site_name, '')) = 'Colégio Adventista';
update public.site_settings set tagline = 'Educação Adventista, rumo à excelência'
 where btrim(coalesce(tagline, '')) = 'Educação que edifica e transforma';
update public.site_settings set contact_address = 'Rua Bié (Igreja Central Adventista), Huambo, Angola'
 where btrim(coalesce(contact_address, '')) = 'Luanda, Angola';

-- Os logotipos de omissão antigos (a assinatura da Educação Adventista, a da Livraria e o escudo) saíram do site: quem
-- ainda os tiver gravados passa a «sem logotipo», e aparece o do colégio.
update public.site_settings set logo_url = ''
 where btrim(coalesce(logo_url, '')) in ('/logo.svg', '/logo-light.svg', '/logo.png', '/logo-light.png', '/logo-compact.svg',
   '/logo-compact-light.svg', '/logo-icon.svg', '/logo-icon-light.svg', '/logo-educacao-adventista.png',
   '/logo-educacao-adventista-claro.png');
update public.site_settings set emblema_url = ''
 where btrim(coalesce(emblema_url, '')) in ('/logo-icon.svg', '/logo-icon-light.svg', '/favicon.svg');
update public.site_settings set favicon_url = ''
 where btrim(coalesce(favicon_url, '')) in ('/favicon.svg', '/logo-icon.svg', '/logo-icon-light.svg');

-- O nome nos documentos da escola (recibos, boletins, declarações).
alter table public.escola_configuracoes alter column nome_da_escola set default 'Colégio Adventista do Huambo';
update public.escola_configuracoes set nome_da_escola = 'Colégio Adventista do Huambo'
 where btrim(nome_da_escola) = 'Colégio Adventista';
