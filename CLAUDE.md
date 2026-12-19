# Edu_REDE — instruções para quem continua

Sistema de gestão escolar (site, painel, «A minha escola» e o programa KanGest Escola), adaptado do sistema da
Livraria Editora Adventista. O trabalho está no ramo `claude/gestao-escolar`.

**Antes de começar, ler:**

1. [docs/PASSAGEM-EDU-REDE.md](docs/PASSAGEM-EDU-REDE.md): o estado, o que o dono pediu, o que falta (o KanGest Escola no site
   depende do dono, em docs/KANGEST-ESCOLA-PUBLICAR.md; a Livraria já saiu do site e do painel; o seguinte é tirar a loja do KanGest Escola e os ambientes académicos, no 3.5), como verificar e
   as convenções.
2. [docs/GESTAO-ESCOLAR.md](docs/GESTAO-ESCOLAR.md): a gestão escolar por inteiro (a tabela das fases está no §7, a
   demonstração no §12).

**O essencial:**

- Tudo em **português** (com a grafia do projecto: «actual», «direcção», «lectivo»), também a conversa com o dono e
  os commits. Linguagem neutra quanto ao género quando não se sabe quem é a pessoa.
- Ficheiros novos começam por `// Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de
  Valentino Canguele).` (`--` no SQL). Os cabeçalhos de direitos de autor herdados e a lógica das licenças do KanGest
  não se mexem.
- Cada funcionalidade: migração com RLS e funções `escola_*`, ensaio PGlite em `scripts/pglite/`, testes vitest, e2e
  quando há um fluxo novo, e a secção no GESTAO-ESCOLAR.md.
- Verificar antes de cada commit (em `app/web`): `npx eslint src e2e playwright.config.js demo`, `npx vitest run`,
  `CHROMIUM_PATH=/opt/pw-browsers/chromium npx playwright test --trace off --reporter=line`; e os ensaios da base com
  `PGLITE_MODULE=… bash scripts/pglite/correr-todos.sh` (instruções no ficheiro).
- Sem pull request, merge ou publicação (fora da demonstração) sem o dono pedir.
