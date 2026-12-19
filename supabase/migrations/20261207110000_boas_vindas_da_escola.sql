-- Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).

-- A faixa de boas-vindas do cabeçalho, para quem não entrou: deixa de falar de envios (a loja da Livraria) e passa às
-- matrículas e pré-inscrições, com a ligação «Saber mais» para /pre-inscricao (Header.jsx). Só muda os textos que a
-- Livraria trazia; um texto que a escola escreveu fica.
--
-- Reverter: nada a desfazer na estrutura; o texto antigo volta a escrever-se nas Configurações › Cabeçalho.

update public.site_settings
   set header_welcome_guest = 'Matrículas e pré-inscrições'
 where header_welcome_guest in (
   'Envio em todo o país · Compre sem conta',
   'Envio em todo o país · Crie a sua conta para acompanhar encomendas'
 );
