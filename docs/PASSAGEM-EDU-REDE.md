# Passagem de trabalho — Edu_REDE (Gestão Escolar)

Estado a **7 de Dezembro de 2026**. Ponto de partida para o próximo agente ou pessoa que continue este projecto. O
documento de fundo é o [GESTAO-ESCOLAR.md](GESTAO-ESCOLAR.md) (21 secções; a tabela das fases está no §7). O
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
| **Exportações e impressões** no painel da escola | **por fazer — o seguinte** (ver 3.1) |
| **O KanGest com as cores do site** | **por fazer** (ver 3.2) |
| **Fase D:** sala de aula, como o Google Classroom (trabalhos de casa, materiais, entregas) | **por fazer** (ver 3.3) |
| **Fase E:** comunicação, como o ClassDojo (mensagens e avisos da turma) | **por fazer** (ver 3.4) |

O último pedido do dono, antes desta passagem, foi «Sim, continua» depois do painel da administração na demonstração:
o próximo passo é o 3.1.

## 3. O que falta, com por onde começar

### 3.1 Exportações (Excel e CSV) e impressões no painel da escola

O dono pediu «impressões, exportações» junto com os dados de exemplo. Hoje imprimem-se o **recibo** (talão de 80 mm,
também em PDF: Tesouraria › Receber, `TesourariaPanel.jsx`), a **pauta** (`components/escola/Pauta.jsx`, «Imprimir
pauta») e o **boletim** (`components/escola/Boletim.jsx`). Não há nenhuma exportação para Excel ou CSV na escola.

O que se espera (nas vistas de `app/web/src/components/admin/escola/`):

- **Alunos** (`AlunosPanel.jsx`): a lista filtrada, com o processo, a turma, o encarregado e o telefone.
- **Matrículas** (`MatriculasPanel.jsx`): as do ano, com o tipo, a data, o desconto e o resultado.
- **Turmas** (`TurmasPanel.jsx`): a lista de alunos de cada turma (para a chamada), em Excel e impressa.
- **Pautas** (`NotasPanel.jsx`): a pauta do trimestre e a final em Excel, além de impressas.
- **Tesouraria** (`TesourariaPanel.jsx`): os devedores e a caixa do dia, em Excel e impressos.
- **Cargas horárias** e **horários** das turmas, impressos.

O que já há para reutilizar, sem bibliotecas novas:

- `app/web/src/painel-vendas/exportar.js`: `toCsv`, `buildXlsx` (um .xlsx escrito à mão, ZIP sem compressão, várias
  folhas), `printReport` e `imprimirJanela`.
- `app/web/src/lib/orderExport.js`: `csvSafeText`. Um texto começado por `= + - @` vira texto e não fórmula no Excel
  (os nomes e as moradas vêm de pessoas).

Faz sentido um `src/lib/escolaExportar.js` com as linhas de cada lista (funções puras, com testes vitest) e um botão
«Exportar» comum (`escolaUi.jsx` tem os componentes partilhados da escola). A impressão deve levar o cabeçalho com o
logotipo e o nome da escola, como a pauta e o recibo já fazem. Na demonstração, tudo isto se vê com os 558 alunos de
exemplo.

### 3.2 O KanGest Escola com as cores do site

O KanGest já tem jogos de cores (`app/kangest-sistema/src/lib/cores.ts`: `PALETAS`, o de origem é o «educacao», com o
azul e o amarelo do colégio; a lista tem de ser igual à de `src-tauri/src/services/aparencia.rs`). Escolhem-se em
Configurações › Aparência (`AparenciaConfig.tsx`, `EscolherCores.tsx`), e há cores à medida (`Cores.marca`,
`Cores.destaque`). O site guarda as dele em `site_settings.primary_color`, `highlight_color` e `pwa_theme_color` (ver
a migração `20261208100000_logotipo_e_cores_do_colegio`; vazias, valem as do logotipo, `app/web/src/lib/brand.js`).

O que se pede: um jogo «As cores do site», que o KanGest recebe na sincronização com o site (o KanGest já sincroniza a
escola, §8) e aplica, mudando sozinho quando o site mudar. O dono pode continuar a escolher outro jogo. Testes: `cargo
test` do serviço de aparência, `tsc` e o ensaio PGlite da rota que dá as cores ao posto.

### 3.3 Fase D — a sala de aula (como o Google Classroom)

Ainda sem desenho. O dono quer: os professores publicam **trabalhos de casa** e **materiais** por turma e disciplina,
os alunos **entregam** e o professor **corrige e dá nota**, tudo em «A minha escola» (o portal da família, §16, já tem
o aluno, a turma e os professores). Por omissão: tabelas novas numa migração `escola_sala_de_aula`, com RLS (o
professor da atribuição escreve, os alunos da turma e os encarregados lêem), ficheiros no Storage (o bucket `media`,
como as outras secções), avisos aos encarregados (§10) quando um trabalho sai ou passa do prazo, e a nota do trabalho
fora das notas oficiais (MAC/NPP/NPT), a menos que o dono diga outra coisa.

### 3.4 Fase E — comunicação (como o ClassDojo)

Também sem desenho: **mensagens** entre a escola, o director de turma e os encarregados, e **avisos da turma** (um
mural por turma). Os avisos aos encarregados (§10) já têm os canais (SMS, email, push) e as preferências de cada
encarregado (`recebe_avisos`); a caixa de mensagens segura que vem da Livraria (`secureInboxApi.js`) pode servir de base.

### 3.5 Pontas soltas conhecidas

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
npx vitest run                                                                     # 2848 testes
CHROMIUM_PATH=/opt/pw-browsers/chromium npx playwright test --trace off --reporter=line   # 133 passam, 3 saltados
```

Os ensaios da base de dados (as migrações reais no PGlite, 73 ensaios em `scripts/pglite/`):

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
