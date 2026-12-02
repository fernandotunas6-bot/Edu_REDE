-- Os prazos de entrega e das devoluções que o site promete ao cliente, na configuração (2026-12-03).
--
-- Até aqui estavam escritos à mão em quatro sítios (as perguntas frequentes, a página Envios e devoluções, o checkout
-- e o assistente): «5 a 7 dias úteis em Luanda» e «expressa em 24 a 48 horas em Luanda», e a livraria não tem loja
-- em Luanda. Agora o site diz «nas cidades com loja (Huambo, Catumbela e Lubango)», com as cidades tiradas das lojas
-- activas, e os prazos vêm daqui (Configurações → Envio). Vazios (null), valem os de sempre:
-- 5 a 7 dias úteis, 7 a 14 dias úteis, 24 a 48 horas e 30 dias para devolver (app/web/src/lib/informacaoDaLoja.js).
--
-- Reverter: alter table public.site_settings drop column shipping_days_local, shipping_days_other,
-- shipping_days_express, returns_days.

alter table public.site_settings
  add column if not exists shipping_days_local text check (shipping_days_local is null or char_length(shipping_days_local) <= 60),
  add column if not exists shipping_days_other text check (shipping_days_other is null or char_length(shipping_days_other) <= 60),
  add column if not exists shipping_days_express text check (shipping_days_express is null or char_length(shipping_days_express) <= 60),
  add column if not exists returns_days integer check (returns_days is null or returns_days between 0 and 365);

comment on column public.site_settings.shipping_days_local is 'Prazo da entrega ao domicílio nas cidades com loja (texto, por exemplo «1 a 3 dias úteis»); vazio = 5 a 7 dias úteis.';
comment on column public.site_settings.shipping_days_other is 'Prazo da entrega nas outras províncias; vazio = 7 a 14 dias úteis.';
comment on column public.site_settings.shipping_days_express is 'Prazo da entrega expressa, nas cidades com loja; vazio = 24 a 48 horas.';
comment on column public.site_settings.returns_days is 'Dias para devolver um livro impresso, a contar da entrega; vazio = 30.';
