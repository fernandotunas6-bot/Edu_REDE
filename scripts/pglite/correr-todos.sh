#!/bin/bash
# Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).
#
# Corre todos os ensaios PGlite (scripts/pglite/*.mjs) com as migrações reais e diz quantos falharam. Cada ensaio
# acaba com uma linha «<nome>: N certos, 0 falhados» (ou «N ok, 0 falhas»); o de um que falhe mostra as últimas linhas.
# Leva uns 10 a 15 minutos (o demonstracao.mjs, sozinho, uns 40 segundos).
#
#   npm i --prefix /tmp/pglite @electric-sql/pglite@0.2.17        # uma vez (não é dependência do projecto)
#   PGLITE_MODULE=/tmp/pglite/node_modules/@electric-sql/pglite/dist/index.js bash scripts/pglite/correr-todos.sh
#
# A última linha é «PGLITE FALHAS: N».
set -u
cd "$(dirname "$0")/../.."
if [ -z "${PGLITE_MODULE:-}" ]; then
  echo "Falta PGLITE_MODULE (ver o cabeçalho deste ficheiro)." >&2
  exit 2
fi
falhas=0
for f in scripts/pglite/*.mjs; do
  case "$f" in */base.mjs) continue;; esac
  if ! out=$(timeout 900 node "$f" supabase/migrations 2>&1); then
    falhas=$((falhas+1)); echo "### FALHOU $f"; echo "$out" | tail -15
  else
    echo "$out" | tail -1
  fi
done
echo "PGLITE FALHAS: $falhas"
[ "$falhas" -eq 0 ]
