# Site da escola

O site público tem dois modos, escolhidos no build pela variável `VITE_SITE_MODO`
(`app/web/src/lib/modoSite.js`):

| Modo | Valor | O que o público vê |
| --- | --- | --- |
| Escola (por omissão) | vazio ou `escola` | Início, Cursos, Notícias, Horários, Transportes, Calendário, Matrículas e Contactos |
| Livraria | `loja` | O catálogo, o carrinho, o checkout e o resto da loja, como antes |

O desenho é o mesmo nos dois: o cabeçalho, o rodapé, a faixa azul da marca, os cartões e a barra
de baixo do telemóvel. No modo escola:

- o cabeçalho fica sem a pesquisa do catálogo, sem o carrinho e sem «Rastrear encomenda», e o
  menu leva às secções da escola (`NAV_ESCOLA` em `src/lib/escola.js`);
- o logótipo é o capelo com o nome da escola, e os títulos dos separadores levam o nome da escola;
- a barra do telemóvel tem Início, Cursos, Notícias, Horários e Transportes;
- os endereços da loja (`/shop`, `/product/…`, `/track`, `/colecoes`, `/lojas`, colportagem…)
  voltam ao início; `/contact` vai para `/contactos`;
- o assistente, a publicidade, a colportagem e a actividade de leitura não aparecem;
- a conta (`/profile`) fica sem as encomendas, a lista de desejos e a biblioteca;
- o build troca no `index.html`, no manifesto, no `robots.txt` e no `sitemap.xml` o nome, a
  descrição e o ícone da livraria pelos da escola (`scripts/site-escola.mjs`).

O código da loja não foi apagado: continua no repositório, no painel e no modo `loja`.

## Mudar o conteúdo

O conteúdo vive em ficheiros JSON, em `app/web/src/conteudo/`:

| Ficheiro | Página |
| --- | --- |
| `escola.json` | Nome, lema, ano lectivo, contactos e horário da secretaria (início, contactos, rodapé) |
| `cursos.json` | Níveis e cursos (`/cursos`, `/cursos/:id`) |
| `noticias.json` | Notícias (`/noticias`, `/noticias/:id`) |
| `horarios.json` | Tempos de cada turno e outros serviços (`/horarios`) |
| `transportes.json` | Rotas, paragens, inscrição e regras (`/transportes`) |
| `calendario.json` | Trimestres, provas, férias, datas marcadas e feriados (`/calendario`) |
| `matriculas.json` | Passos, documentos, valores e perguntas (`/matriculas`) |

**Todo o conteúdo actual é de exemplo.** Enquanto um ficheiro tiver `"exemplo": true`, as páginas
que o usam mostram o aviso «Conteúdo de exemplo», e com o `escola.json` de exemplo o site sai com
`noindex` (os motores de busca não o guardam). Para publicar a informação verdadeira: mudar o JSON
e tirar o `"exemplo": true`. Os contactos vazios aparecem como «Por definir».

A política de privacidade e os termos da livraria não servem à escola: no modo escola,
`/privacidade` e `/termos` dizem que estão em preparação até a escola dar os seus.

`src/lib/escola.test.js` confere os ficheiros (datas, horas, ids, níveis dos cursos): um erro no
JSON falha o `npm test` antes de chegar ao site.

## Publicar

No `deploy-cloudflare.yml`, o build usa `vars.VITE_SITE_MODO` (por omissão `escola`) e
`vars.SITE_URL` (o endereço do site, para o canonical e o sitemap). Os passos da livraria — SEO do
catálogo e ligações aos apps — só correm com `VITE_SITE_MODO=loja`.

> Atenção: um projecto Cloudflare que deva continuar a servir a livraria precisa de
> `VITE_SITE_MODO=loja` nas variáveis do repositório; sem ela, publica o site da escola.

## Testes

- `npm test` corre os testes da loja no modo loja (`vitest.config.js`); os da escola pedem o modo
  escola com `vi.mock('@/lib/modoSite')` (`src/pages/escola/escola.test.jsx`,
  `src/components/escola/MobileBottomNavEscola.test.jsx`).
- `npm run test:e2e` constrói também o site da escola (porta 4175) e corre `e2e/escola.spec.js`.
