# Passagem de trabalho — Edu_REDE (Gestão Escolar)

Estado a **19 de Dezembro de 2026**. Ponto de partida para o próximo agente ou pessoa que continue este projecto. O
documento de fundo é o [GESTAO-ESCOLAR.md](GESTAO-ESCOLAR.md) (23 secções; a tabela das fases está no §7). O
[HANDOFF.md](HANDOFF.md) é a passagem antiga da Livraria, de onde este repositório veio.

## 1. Onde está o trabalho

- **Repositório:** `fernandotunas6-bot/Edu_REDE`, ramo **`claude/gestao-escolar`** (tudo o que está abaixo vive aí e não
  está no `main`). O dono não pediu pull request nem merge: não os abrir sem pedido. Trabalhar no mesmo ramo, ou num
  ramo novo a partir dele.
- **Origem:** uma cópia do sistema da Livraria Editora Adventista (o remoto `livraria`), que o dono mandou adaptar à
  gestão escolar «mantendo tudo, só o backend e a lógica». O design e a estrutura do site ficaram; o conteúdo, a base de
  dados e a lógica passaram a ser de uma escola. O KanGest (o programa de secretaria, em Tauri) passou a **KanGest
  Escola**.
- **A escola de referência:** o **Colégio Adventista do Huambo** (logotipo, cores azul #083d87, azul-marinho #052757,
  amarelo #f9b61e e laranja #f68b1f, fotografias). Nome, logotipo e contactos são configuráveis no painel; nada está
  escrito no código (§6, ponto 8).
- **Demonstração no ar:** **https://edu-rede-demonstracao.valentinocanguele.workers.dev** (§12). Na barra «Demonstração ·
  ver como», no canto: visitante, encarregada (Joana Kiala), professora (Marta Chissola) ou **Administração** (Helena
  Sacatepe, papel `admin`), que abre o painel de gestão escolar sobre uma escola inteira de exemplo (558 alunos, o ano
  anterior fechado com as regras angolanas), numa base de dados verdadeira que corre no navegador.
- **Supabase de produção:** ainda **não confirmado**. O dono escolheu um projecto Supabase novo para a escola
  (`supabase/config.toml`: `project_id = "edu-rede-escola"`), mas nesta sessão não se viu se já foi criado, nem se as
  migrações foram aplicadas. O §6 diz os passos todos para pôr a escola no ar. Sem ele, tudo se vê na demonstração.

## 2. O que o dono pediu e o estado

Por ordem, com o que ficou feito (cada coisa tem a sua secção no GESTAO-ESCOLAR.md e testes):

| Pedido | Estado |
|---|---|
| Copiar a Livraria para um repositório de escola (Edu_REDE) e separá-lo da infraestrutura da Livraria | feito (§6) |
| Base de dados escolar, painel, «A minha escola», KanGest como secretaria e tesouraria | feito (§2–§5, §8) |
| Nome, logotipo e contactos configuráveis; o logotipo da Educação Adventista; «KanGest Escola» | feito |
| Oferta formativa e pré-inscrições no site; avisos aos encarregados; loja da escola (uniformes, material, comestíveis) | feito (§9–§11) |
| Publicar uma demonstração com link | feito (§12) |
| Site de colégio com referência aos grandes sistemas: Fase A (tirar a livraria do site), B (site de colégio), C (portal da família, como o PowerSchool) | feito (§14–§16) |
| As igrejas ficam, para os alunos por igreja, no módulo da Preceptoria | feito (§13) |
| Logotipo, cores (azul, amarelo, laranja) e fotografias do colégio em todo o sistema | feito |
| Cursos do ensino médio (CRUD), todas as configurações, o painel de gestão com todos os módulos e a ligação ao KanGest | feito (§17, §21) |
| Gestão académica completa (disciplinas, matrículas, cargas horárias, professores, salas, turmas) e o motor de avaliação | feito (§18–§20) |
| O painel da administração na demonstração, com dados reais de exemplo (turmas, alunos, notas, pagamentos, pautas com as regras angolanas, mais de 400 alunos) e um utilizador administrador | feito (§12) |
| Exportações (Excel e CSV) e impressões no painel da escola | feito (GESTAO-ESCOLAR.md §22) |
| **O KanGest Escola para usar e descarregar do site** | **o código está pronto; falta o dono** (as definições do GitHub, do Supabase e da Cloudflare, e juntar ao main): [KANGEST-ESCOLA-PUBLICAR.md](KANGEST-ESCOLA-PUBLICAR.md) |
| O KanGest com as cores do site | feito (GESTAO-ESCOLAR.md §6, «As cores do site») |
| **Fase D:** sala de aula, como o Google Classroom (trabalhos de casa, materiais, entregas) | **feito** (ver 3.3 e GESTAO-ESCOLAR §23) |
| **Fase E:** comunicação, como o ClassDojo (mensagens e avisos da turma) | **por fazer** (ver 3.4) |
| **Tirar o resto da Livraria** (fica a loja da escola simples) | **feito** no site e no painel (ver 3.5: os dois cortes); fica o código adormecido das edições digitais |
| **KanGest Escola sem a loja** (fica a tesouraria) | **feito** (ver 3.5 e GESTAO-ESCOLAR §8): no modo escola, sem POS, stock nem loja online; com a **caixa da escola** (quem pagou a matrícula, o que falta receber, «Receber») |
| **Biblioteca escolar** e **secretaria virtual** | **por fazer** (ver 3.5) |
| **Acabamento visual premium e rapidez** | **por fazer** (ver 3.5) |

Depois das exportações (3.1, feito), o dono pediu «Colocar e configurar o KanGest de gestão escolar para ser usado e
baixado no site». O código já estava pronto; o que falta é do dono e está em
[KANGEST-ESCOLA-PUBLICAR.md](KANGEST-ESCOLA-PUBLICAR.md). O dono escolheu: juntar ao `main` por pull request (o PR #6,
que o dono junta depois de rever os segredos), o endereço `https://edu-rede.pages.dev` e gerar a chave das
actualizações no seu computador. A licença do KanGest só é gratuita para o NIF da Livraria: a escola tem 30 dias de
experiência e depois precisa de uma licença do autor (não se mexe em `licenca.rs`). O 3.2 (as cores do site) está
feito; a seguir, o 3.3.

## 3. O que falta, com por onde começar

### 3.1 Exportações (Excel e CSV) e impressões no painel da escola — feito

Feito: ver GESTAO-ESCOLAR.md §22 (o botão «Exportar» em Alunos, Matrículas, Turmas, Pautas, Cargas horárias, Horário
da turma, Caixa do dia e Devedores; `lib/escolaExportar.js` e `components/escola/Exportar.jsx`).

### 3.2 O KanGest Escola com as cores do site — feito

Feito: o jogo «As cores do site» em *Configurações → Aparência* (GESTAO-ESCOLAR.md §6). O site manda as cores em cada
volta da sincronização (`cores_do_site`), o KanGest guarda-as (`site.cores`) e muda sozinho quando o site mudar. Não
precisou de rota nem de migração novas: as cores vêm das configurações do site (`getSettings`), por isso o teste é o
`kangestSinc.test.ts` (e não um ensaio PGlite), mais o `cargo test aparencia` e o `tsc`. O pedido original fica abaixo.

O KanGest já tem jogos de cores (`app/kangest-sistema/src/lib/cores.ts`: `PALETAS`, o de origem é o «educacao», com o
azul e o amarelo do colégio; a lista tem de ser igual à de `src-tauri/src/services/aparencia.rs`). Escolhem-se em
Configurações › Aparência (`AparenciaConfig.tsx`, `EscolherCores.tsx`), e há cores à medida (`Cores.marca`,
`Cores.destaque`). O site guarda as dele em `site_settings.primary_color`, `highlight_color` e `pwa_theme_color` (ver
a migração `20261208100000_logotipo_e_cores_do_colegio`; vazias, valem as do logotipo, `app/web/src/lib/brand.js`).

O que se pede: um jogo «As cores do site», que o KanGest recebe na sincronização com o site (o KanGest já sincroniza a
escola, §8) e aplica, mudando sozinho quando o site mudar. O dono pode continuar a escolher outro jogo. Testes: `cargo
test` do serviço de aparência, `tsc` e o ensaio PGlite da rota que dá as cores ao posto.

### 3.3 Fase D — a sala de aula (como o Google Classroom) — feito

Feito: ver GESTAO-ESCOLAR.md §23. Em «A minha escola», o separador **Sala de aula** (o primeiro do professor em cada
turma, o segundo do aluno): trabalhos com prazo e nota, materiais e avisos, com anexos; as entregas (rascunho, entregue,
com atraso, anular), a correcção com nota e comentário e o «refazer»; o alerta e o cartão «Trabalhos por entregar» no
Resumo; o sino quando sai ou é corrigido um trabalho; e o aviso «Trabalho por entregar» (§10) quando passa o prazo.

Decisões tomadas por omissão (o dono pode mudar): a nota do trabalho **fica fora das notas oficiais** (MAC, NPP, NPT);
os ficheiros vão para um bucket **privado** novo, `sala-de-aula` (não o `media`, que é público: são trabalhos de
alunos), com ligações assinadas; publicam o professor da disciplina, a área pedagógica e a direcção. O KanGest não tem
sala de aula (é da secretaria e da tesouraria).

### 3.4 Fase E — comunicação (como o ClassDojo)

Também sem desenho: **mensagens** entre a escola, o director de turma e os encarregados, e **avisos da turma** (um
mural por turma). Os avisos aos encarregados (§10) já têm os canais (SMS, email, push) e as preferências de cada
encarregado (`recebe_avisos`); a caixa de mensagens segura que vem da Livraria (`secureInboxApi.js`) pode servir de base.

### 3.5 O pedido de 19/12: tirar a Livraria, ambientes académicos, visual premium

O dono pediu: «caprichar nos detalhes visuais de forma premium, removendo tudo sobre loja e livraria, adicionando
ambientes académicos, buscando funções existentes, tornar rápido e dinâmico». As decisões do dono:

- **A loja da escola fica**, simples (uniformes, material escolar, comestíveis); sai o resto da Livraria.
- **Ambientes académicos, os quatro:** a sala de aula (Fase D, 3.3), a comunicação da turma (Fase E, 3.4), a
  **biblioteca escolar** (acervo, pesquisa, empréstimos e devoluções; aproveitar o que der do catálogo) e a
  **secretaria virtual** (declarações, certificados, 2.ª via do cartão, com o pedido acompanhado).
- **No KanGest Escola sai a loja** (a loja online e a venda de produtos); fica a tesouraria (propinas e recibos). Não
  se mexe em `licenca.rs`.

**1.º corte, feito:**

- **Do painel saíram:** a disponibilidade nas lojas, os materiais e livros digitais (PDF), a produção da Editora, o
  acompanhamento e as equipas das encomendas, o Painel de Gestão das vendas (também `gestao.<domínio>` e `/gestao`, que
  levam ao `/admin`), os relatórios de vendas por loja, o de todos os campus e as imagens dos vídeos. Com eles foram o
  `src/painel-vendas/` (menos o `exportar.js`, das exportações da escola), o `src/components/gestao/` e o
  `scripts/relatorios/`.
- **Os grupos do menu:** «Loja da escola» (produtos, slider, publicidade), «Encomendas» (encomendas, pagamentos,
  campus), «Relatórios» (documentos do KanGest, caixa, entradas e saídas).
- **As permissões** `manage_store_stock`, `manage_production`, `view_store_dashboard` e `edit_reports` passaram a
  `CHAVES_RETIRADAS` (`lib/permissions.js`): o servidor ainda as conhece, mas o painel já não as mostra nem dá.
- **O Início:** sem as vendas de hoje nem a produção; os avisos das finanças são só os salários
  (`lib/editoraAttention.js`).
- **Do site saíram** `/sugestoes` e `/para-si` (levam a `/shop`) e `/materiais` (leva a `/`). A página das lojas
  ficou: é a dos **campus**, em `/campus` (o `/lojas` leva lá), com os textos da escola; no painel, «Campus».
- O `d3` e o `d3-transition` ficaram no `app/web/package.json` sem uso: o `npm uninstall` mexia noutras partes do
  `package-lock.json` (o `@capacitor`), por isso ficou para quando se actualizarem as dependências.

**2.º corte, feito:**

- **Os tipos de produto** (`lib/productTypes.js`): saíram as bíblias e hinários, as lições e revistas e a música. O
  `livro` ficou, como «Manual escolar / Livro de leitura» (com o autor, o ISBN e as edições, que servem aos manuais);
  ficam também o produto da escola, o uniforme, o material escolar, o didáctico, o comestível, o vestuário e os
  Desbravadores. Um tipo que não se conhece mostra-se como «Produto da escola».
- **A base de dados** (`20261219090000_tipo_de_produto_da_escola`, ensaio `scripts/pglite/tipo-de-produto-da-escola.mjs`):
  um produto sem tipo é um produto da escola; nenhum produto ganha editora por omissão (o manual fica com a língua
  «Português»); **o catálogo da Livraria que as migrações antigas trazem (294 produtos: os livros da Editora, as
  bíblias, os hinários, as lições, os artigos da igreja e dos Desbravadores, o catálogo do KiGest) fica inactivo**, sem
  se apagar (as encomendas, o stock e a produção apontam para ele; o painel pode reactivar um a um); e nenhum produto
  ou variante fica com edição digital. A base continua a aceitar os tipos antigos, para o histórico.
- **A edição digital saiu** de onde se via: a «Biblioteca» da conta (as ligações `?tab=biblioteca` e `?tab=pdfs` abrem
  as encomendas), «A minha biblioteca» no menu, os PDFs na ficha do produto, a edição digital no formulário do produto
  (gravar um produto antigo tira-a), a secção dos termos e a ligação na página da encomenda. Foram com ela o
  `components/downloads/`, o `lib/digitalLibrary.js`, o `lib/downloads.js` e o `lib/downloadsApi.js`.
- **Os termos** falam da loja da escola (uniformes, material, manuais, comestíveis; os comestíveis não se devolvem,
  salvo estragados ou fora do prazo). O ficheiro «Os meus dados» deixou de ter «livraria» no nome. O que restava do
  painel de vendas (`painel-vendas/*.html` e `.css`) saiu; os endereços antigos levam ao `/admin`.
- **Os testes de ponta a ponta** compram produtos da escola (o manual de Matemática, a bata do colégio, o caderno de
  desenho) em vez dos livros da Livraria.

**KanGest Escola sem a loja, feito:** no modo escola o menu, a pesquisa, o assistente e o painel deixam de oferecer o
POS, o stock, a loja online e os documentos de mercadoria, e o POS e a loja online não abrem. O dono perguntou a seguir
(19/12) «onde está o POS, colocar listas para gerir e pagar, ver quem pagou matrículas»: o botão principal passou a
**«Abrir caixa»**, a **caixa da escola** (Escola → Caixa), com cada aluno, a matrícula paga ou por pagar, as propinas
em dívida, o total a receber e «Receber» (o recibo ao encarregado). Pormenores em GESTAO-ESCOLAR §8. O servidor do
KanGest continua a sincronizar a loja do site (`sinc/loja.rs`): só deixa de se ver.

**Fica para uma limpeza à parte:** o código das edições digitais no carrinho, no checkout, no `lib/digitalEditions.js`,
na Edge Function (`digitalBooks.ts`) e na base (`private.item_digital`) ficou adormecido: nenhum produto pode voltar a
ser digital, por isso não aparece a ninguém. Sai com os seus testes (e o `e2e/app-ios.spec.js`, que prova a regra da
App Store para as edições digitais). As chaves do `localStorage` com «livraria» no nome ficam: mudá-las apagava as
preferências guardadas de quem já usa o site.

### 3.6 Pontas soltas conhecidas

- **A demonstração tem a data de 7/12/2026:** as aulas dos «últimos dias», as dívidas e os avisos envelhecem.
  Republicar (`app/web/demo/publicar.sh`, com `PGLITE_MODULE`) gera a escola de novo com a data desse dia.
- Na escola de exemplo há notas do 2.º trimestre já lançadas, embora pelas datas do ano lectivo ele só comece a 5 de
  Janeiro: mudar em `app/web/demo/escola/dados.sql`, se incomodar.
- Na demonstração, a Preceptoria da administração lê os alunos da base do navegador e as igrejas da loja falsa: as
  igrejas dos alunos não batem certo.
- O painel da administração ainda mostra os módulos herdados da Livraria (Catálogo, Editora, Vendas…). A Fase A tirou-os
  do site, não do painel. O dono pediu «mantendo tudo»: perguntar antes de os tirar.

## 4. Como verificar (antes de cada commit)

Em `app/web`:

```bash
npx eslint src e2e playwright.config.js demo                                      # 0 problemas
npx vitest run                                                                     # 2625 testes
CHROMIUM_PATH=/opt/pw-browsers/chromium npx playwright test --trace off --reporter=line   # 105 passam, 1 saltado
```

Os ensaios da base de dados (as migrações reais no PGlite, 75 ensaios em `scripts/pglite/`):

```bash
npm i --prefix /tmp/pglite @electric-sql/pglite@0.2.17                            # uma vez; não é dependência
PGLITE_MODULE=/tmp/pglite/node_modules/@electric-sql/pglite/dist/index.js bash scripts/pglite/correr-todos.sh
# um só: PGLITE_MODULE=… node scripts/pglite/<nome>.mjs supabase/migrations
```

Os ficheiros sem uso (não juntar nenhum aos 28 herdados):

```bash
cd app/web && node ../../scripts/ficheiros-sem-uso.mjs $PWD src/main.jsx | grep '^src/' | sort > /tmp/soltos.txt
comm -13 ../../scripts/ficheiros-sem-uso.base.txt /tmp/soltos.txt                 # deve sair vazio
```

O KanGest Escola (em `app/kangest-sistema`): `npx tsc --noEmit` e, em `src-tauri`, `cargo clippy --all-targets -- -D
warnings` e `cargo test --lib`.

A Edge Function (em `supabase/functions/app`): `deno check --node-modules-dir=auto index.ts`. Cuidado: o `deno check`
reescreve o `deno.lock` (aqui e na raiz) e as ligações de `node_modules/.bin` da raiz, que passam a apontar para
`node_modules/.deno/…` (o Playwright deixa então de correr, com «did not expect test.describe()»). Depois dele:
`git checkout -- deno.lock` nas duas pastas, e voltar a apontar as ligações que mudaram para `../<pacote>/…`.

Publicar a demonstração (docs/GESTAO-ESCOLAR.md §12): `PGLITE_MODULE=… CLOUDFLARE_ACCOUNT_ID=… bash
app/web/demo/publicar.sh`. O ID da conta vê-se no painel da Cloudflare ou em `GET /client/v4/accounts`.

## 5. Convenções

- **Português** em tudo: textos do site, mensagens de erro (as da base de dados, `raise exception`, já vêm em português
  e os ecrãs mostram-nas), comentários, commits e a conversa com o dono. Com a grafia que o projecto usa («actual»,
  «direcção», «projecto», «lectivo»).
- **Linguagem neutra** quando não se sabe quem é a pessoa («a pessoa», «quem pagou»); as frases com o nome da escola
  vão sem artigo de género (o nome é configurável).
- **Cabeçalho dos ficheiros novos:** `// Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista,
  de Valentino Canguele).` (`--` no SQL). Os cabeçalhos de direitos de autor do Valentino Canguele nos ficheiros
  herdados ficam como estão.
- **Não mexer na lógica das licenças do KanGest** (`src-tauri/src/services/licenca.rs`, `NIFS_DA_LIVRARIA`…).
- **Dados de exemplo inventados:** nomes inventados, emails em `@demonstracao.invalid`, nunca dados de pessoas reais.
- **Cada funcionalidade** leva a migração com as regras RLS e as funções `escola_*` (que conferem a permissão e fazem
  tudo numa transacção), um ensaio PGlite (`scripts/pglite/<nome>.mjs`, com `check` e `raises`), testes vitest dos
  ecrãs, e2e quando há um fluxo novo (a escola falsa dos testes é `app/web/e2e/escolaFalsa.js`), o KanGest quando a
  secretaria também o faz lá, e uma secção no GESTAO-ESCOLAR.md com a linha na tabela do §7.
- **Commits** em português, a dizer o quê e porquê. Push só para o ramo de trabalho. Sem pull request, merge ou
  publicação fora da demonstração sem o dono pedir.

## 6. Mapa do código da escola

- **Base de dados:** `supabase/migrations/20261205100000_gestao_escolar.sql` (a base: anos, classes, disciplinas,
  turmas, alunos, encarregados, matrículas, cobranças, pagamentos, notas, aulas, faltas) e as que se seguem até
  `20261214090000_estado_da_escola.sql`: KanGest da escola, pré-inscrições, avisos, recibos, app, loja, preceptoria, site
  do colégio, portal da família, cursos, motor de avaliação, gestão académica e estado.
- **Site (React, `app/web/src`):** `lib/escolaApi.js` (tudo o que o painel lê e escreve), `lib/motorDeAvaliacao.js`,
  `lib/escola.js`, `lib/escolaPublica.js`, `lib/siteDaEscola.js`, `lib/preceptoria.js`; o painel em
  `components/admin/escola/` (uma vista por ficheiro, `EscolaTab.jsx` junta-as, a lista está em `lib/adminSections.js`);
  «A minha escola» e o portal em `components/escola/` e `pages/EscolaPage.jsx`; o site do colégio em
  `pages/NoticiasPage.jsx`, `CalendarioPage.jsx`, `OfertaFormativaPage.jsx`, `PreInscricaoPage.jsx`.
- **Edge Function:** `supabase/functions/app/index.ts` (a pré-inscrição pública, as rotas do KanGest).
- **KanGest Escola:** `app/kangest-sistema` (React e TypeScript em `src`, Rust em `src-tauri`), versão 1.4.14; a
  ligação ao site no GESTAO-ESCOLAR.md §8 e §19; o workflow em `.github/workflows/kangest-escola.yml`.
- **Testes:** `scripts/pglite/*.mjs` (a base de dados), os `*.test.jsx` ao lado de cada ecrã, `app/web/e2e/escola.spec.js`
  e `site-da-escola.spec.js` (com a escola falsa `e2e/escolaFalsa.js`).
- **Demonstração:** `app/web/demo/`: `ligar.js` (a barra e as contas de exemplo), `escola/` (a escola de exemplo no
  navegador: `dados.sql`, `instantaneo.js`, `base.js`, `postgrest.js`), `publicar.sh`, `worker.mjs`,
  `lista-do-worker.txt`; o ensaio e a geração em `scripts/pglite/demonstracao.mjs`.
