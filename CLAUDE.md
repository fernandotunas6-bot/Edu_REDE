# REDE — instruções para o Claude

O REDE é um sistema de **gestão escolar multi-tenant** feito a partir da cópia completa do sistema
da Livraria Adventista. Muito código, nomes e documentos ainda são da Livraria; a conversão para
escolas faz-se módulo a módulo.

- Escreve em português de Portugal, como o resto do repositório.
- Para corrigir ou melhorar código, usa o subagente **`programador-rede`**
  (`.claude/agents/programador-rede.md`): tem as regras do multi-tenant, as migrações e a
  verificação completa.
- O que tem de passar antes de um merge está em `.github/workflows/ci.yml`: `npm run lint`,
  `npm test`, `npm run build`, `npm run test:e2e`, `deno check` da Edge Function `app`, os cenários
  PGlite (`scripts/pglite/*.mjs`) e as migrações a aplicar do zero.
- Regra de ouro: os dados de uma escola nunca chegam a outra. O isolamento é feito pela RLS na base
  de dados, com a escola derivada da sessão e nunca de um valor enviado pelo cliente.
- Não apliques migrações nem faças deploy em produção sem pedido explícito.
- Estado e decisões do projecto: `docs/HANDOFF.md`; arquitectura: `docs/ARQUITETURA.md`.
