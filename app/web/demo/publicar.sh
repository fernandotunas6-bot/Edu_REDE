#!/bin/bash
# Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).
#
# Publica a demonstração (docs/GESTAO-ESCOLAR.md §12) no Cloudflare Worker «edu-rede-demonstracao»:
#   https://edu-rede-demonstracao.valentinocanguele.workers.dev
#
#   1. gera a escola de exemplo (scripts/pglite/demonstracao.mjs: corre o ensaio e escreve demo/escola/gerado/);
#   2. faz o build da demonstração (dist/demo);
#   3. prepara o worker (demo/worker.mjs, só com os ficheiros de demo/lista-do-worker.txt);
#   4. envia-o (PUT na API da Cloudflare).
#
#   PGLITE_MODULE=/tmp/pglite/node_modules/@electric-sql/pglite/dist/index.js \
#   CLOUDFLARE_ACCOUNT_ID=… [CLOUDFLARE_API_TOKEN=…] bash app/web/demo/publicar.sh
#
# O ID da conta vê-se no painel da Cloudflare (ou: curl https://api.cloudflare.com/client/v4/accounts). Sem
# CLOUDFLARE_API_TOKEN, o pedido vai sem chave: serve onde um proxy a põe (as sessões do Claude com a Cloudflare ligada).
# Sem PGLITE_MODULE, usa a escola de exemplo que já estiver em demo/escola/gerado/. O worker comprimido tem de ficar
# abaixo dos 10 MB da Cloudflare (hoje uns 8 MB).
set -euo pipefail
WEB="$(cd "$(dirname "$0")/.." && pwd)"
RAIZ="$(cd "$WEB/../.." && pwd)"
: "${CLOUDFLARE_ACCOUNT_ID:?Falta CLOUDFLARE_ACCOUNT_ID (ver o cabeçalho deste ficheiro).}"

if [ -n "${PGLITE_MODULE:-}" ]; then
  echo "== 1. A escola de exemplo"
  (cd "$RAIZ" && node scripts/pglite/demonstracao.mjs supabase/migrations app/web/demo/escola/gerado | tail -3)
fi

echo "== 2. O build"
(cd "$WEB" && VITE_SUPABASE_URL=https://supabase.e2e.invalid VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_demonstracao \
  npx vite build --config demo/vite.config.js > /dev/null)

echo "== 3. O worker"
SAIDA="$(mktemp -d)"
(cd "$WEB" && node demo/worker.mjs "$RAIZ/dist/demo" "$SAIDA" demo/lista-do-worker.txt)
echo "comprimido: $(tar czf - -C "$SAIDA" . | wc -c) bytes"

echo "== 4. O envio"
CHAVE=()
if [ -n "${CLOUDFLARE_API_TOKEN:-}" ]; then CHAVE=(-H "Authorization: Bearer $CLOUDFLARE_API_TOKEN"); fi
curl -sS -X PUT "https://api.cloudflare.com/client/v4/accounts/$CLOUDFLARE_ACCOUNT_ID/workers/scripts/edu-rede-demonstracao" \
  ${CHAVE[@]+"${CHAVE[@]}"} -K "$SAIDA/formulario.txt" \
  | node -e 'let s="";process.stdin.on("data",(d)=>{s+=d}).on("end",()=>{const r=JSON.parse(s);console.log(r.success?"publicada":"FALHOU",JSON.stringify(r.errors||[]));process.exit(r.success?0:1)})'
