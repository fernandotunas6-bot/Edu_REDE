# As imagens e o logotipo do site da escola

## O logotipo

O logotipo de omissão é o do **Colégio Adventista do Huambo**, que a escola enviou a 6/12. É um disco: o anel
azul-marinho, o «A» com as faixas amarelas e as ilhas, e o nome à volta. O disco tem fundo branco próprio, por isso
serve nos fundos claros e nos escuros.

O original está em `scripts/imagens/logotipo-do-colegio.png`: o disco recortado da fotografia enviada, com o fundo
transparente, a 1024 px. `python3 scripts/logotipo-do-colegio.py` faz a partir dele:

| Ficheiro (`app/web/public/`) | O que é | Onde aparece |
|---|---|---|
| `logo-colegio.png` | o logotipo, 512 px | cabeçalho, rodapé, entrada, painel, documentos, emails |
| `logo-icon.png` | o emblema, 512 px: o mesmo disco **sem as letras** à volta, que num ícone pequeno não se leem | favicon, menu do painel, assistente, ícones da app do telemóvel |
| `favicon.ico` | o emblema a 16, 32 e 48 px | separador do navegador |
| `icons/icon-192.png`, `icons/icon-512.png` | o logotipo, fundo transparente | ícone da app instalada a partir do site |
| `icons/maskable-192.png`, `icons/maskable-512.png`, `icons/apple-touch-icon.png` | o logotipo sobre o amarelo e o laranja, com margem | ícone do Android (que corta os cantos) e do iPhone |
| `og-image.png` | 1200×630, o logotipo e o nome no azul-marinho | partilhas no WhatsApp, Facebook e X |

Os ícones da app do telemóvel saem do emblema com `node scripts/icones-da-app.mjs` (docs/APPS.md).

A escola troca o logotipo e o emblema no painel (*Configurações → Imagens*), sem mexer nos ficheiros.

## As cores

Medidas no logotipo e usadas em todo o sistema (site, painel, recibos, emails, app e KanGest Escola):

| Cor | Código | Onde |
|---|---|---|
| Azul-marinho | `#052757` | o anel e o «A»: cabeçalho, rodapé, faixas escuras, barra do telemóvel |
| Azul | `#083d87` | o mesmo tom, mais claro: botões, ligações, preços, gráficos |
| Amarelo | `#f9b61e` | as faixas e as ilhas: destaques sobre o azul-marinho |
| Laranja | `#f68b1f` | a sombra das faixas e o fundo do original: vai com o amarelo no degradê `faixa-do-logotipo` (os filetes do cabeçalho e do rodapé, os botões de chamada dos diapositivos) |

O azul, o azul-marinho e o amarelo mudam-se no painel (*Configurações → Marca*); o laranja vai sempre com o amarelo.

## As fotografias

São fotografias **do próprio colégio**, que a escola enviou a 6/12. Substituíram as de bancos de imagens que lá estavam
antes.

| Fotografia original | Usada em |
|---|---|
| O edifício, com o letreiro «Educação Adventista — Complexo Escolar Adventista do 7.º Dia, Huambo» | `slide-escola.webp` (diapositivo das matrículas), `login-fundo.webp` (fundo da entrada), `sobre-topo.webp`, `opcoes/banner-edificio`, `opcoes/sobre-lateral-edificio` |
| A carrinha da escola, com os alunos a entrar | `slide-transporte.webp` (diapositivo «A minha escola»), `sobre-escola.webp`, `noticia-transporte.webp`, `opcoes/banner-transporte`, `opcoes/login-transporte` |
| Os alunos de bata na visita ao Centro Médico Adventista | `slide-uniformes.webp` (diapositivo da loja), `loja-banner.webp`, `noticia-centro-medico.webp`, `opcoes/login-uniformes`, `opcoes/sobre-topo-uniformes` |
| O cartaz «Regresso às aulas — Boas-vindas!» (início a 07/09/2026) | `noticia-regresso.webp` |
| O cartaz «Matrículas abertas 2025-2026» (da página da escola no Facebook, 24/06/2025) | `noticia-matriculas.webp` |

As de `noticia-*.webp` servem às notícias de exemplo da demonstração e estão na galeria do painel (tipo `noticia`),
para se escolherem ao escrever uma notícia no «Site da escola». Os dois cartazes vão inteiros, sobre um fundo
desfocado deles próprios, para caberem no formato das notícias sem se cortar o texto.

**As fotografias de alunos precisam da autorização dos encarregados.** Antes de pôr mais, confirme que a escola a tem
(por escrito) para cada aluno que se reconheça.

## Como se fizeram

Cortadas das fotografias enviadas para os tamanhos do site (WebP, qualidade 80), sem as ampliar mais de 1,25×. Quando a
fotografia não chega ao tamanho, a imagem fica do tamanho que ela dá (o site estica-a com `object-cover`):

- diapositivos: 1920×1080;
- banner da loja: 2560×729 (a fotografia tem 2048 px de largura);
- fundo da entrada: 1200×1600;
- Sobre: 1920×1000 no topo e 1200×1000 ao lado;
- notícias: 1200×800.

Depois de trocar um diapositivo, `python3 scripts/imagens/variantes.py` refaz as versões de 960 e 1280 px para os
telemóveis. As miniaturas da galeria do painel ficam em `opcoes/mini/`: até 480 px, e 360×480 nos fundos da entrada. A
lista da galeria é `opcoes/galeria.json`.
