#!/usr/bin/env bash
# REDE — publica a app em https://rede.portal-siga.com (alojamento partilhado do Hostinger).
#
#   npm run deploy:rede              → build verificado + pacote dist/rede-hostinger.zip
#   npm run deploy:rede -- --enviar  → também envia com a CLI do Hostinger (`hostinger up`)
#
# O subdomínio já existe no Hostinger (pasta public_html/rede do site portal-siga.com).
# O Hostinger é LiteSpeed/Apache: não lê `_headers` nem `_redirects`, por isso o build leva os
# `.htaccess` gerados por scripts/htaccess-hostinger.mjs (CSP, HSTS, HTTPS e fallback da SPA).
#
# Requisitos:
#   - app/web/.env com VITE_SUPABASE_URL e VITE_SUPABASE_PUBLISHABLE_KEY do projecto SGA.
#     Recusa o projecto da Livraria: os dados das escolas nunca vão para a base da loja.
#   - As migrações do REDE aplicadas ao SGA (supabase/migrations), senão a app abre sem tabelas.
#   - Para --enviar: `hostinger auth login` feito nesta máquina.
set -euo pipefail

SITE_URL="${SITE_URL:-https://rede.portal-siga.com}"
DOMINIO="${HOSTINGER_DOMINIO:-rede.portal-siga.com}"
REF_LIVRARIA="bggqkjjqbjhbjsckzopj"
PASTA="dist/app/web"
PACOTE="dist/rede-hostinger.zip"

fail() { echo "✘ $*" >&2; exit 1; }

cd "$(git rev-parse --show-toplevel)"

[ -z "$(git status --porcelain --untracked-files=no)" ] || fail "Há alterações por commitar."

url="$(grep -E '^VITE_SUPABASE_URL=' app/web/.env 2>/dev/null | head -1 | cut -d= -f2- | tr -d '"'"'"' ')" || true
grep -q '^VITE_SUPABASE_PUBLISHABLE_KEY=.' app/web/.env 2>/dev/null || fail "app/web/.env sem VITE_SUPABASE_PUBLISHABLE_KEY."
case "$url" in
  https://*.supabase.co|https://*.supabase.co/) ;;
  *) fail "app/web/.env: VITE_SUPABASE_URL tem de ser https://<ref>.supabase.co do SGA (está «$url»)." ;;
esac
case "$url" in *"$REF_LIVRARIA"*) fail "app/web/.env aponta para a base da Livraria. Use o projecto SGA." ;; esac

echo "→ verificação e build de $(git rev-parse --short HEAD)"
node scripts/verificar-segredos.mjs
npm run lint --silent
npm test --silent
npm run build --silent
node scripts/verificar-segredos.mjs --pasta "$PASTA"

grep -q "$REF_LIVRARIA" -r "$PASTA" && fail "O build ainda contém o projecto da Livraria."

node scripts/htaccess-hostinger.mjs "$PASTA"
rm -f "$PASTA/_headers" "$PASTA/_redirects"

rm -f "$PACOTE"
(cd "$PASTA" && zip -qr "../../$(basename "$PACOTE")" . -x '*.map')
echo "✔ Pacote: $PACOTE (extrair em public_html/rede)"

if [ "${1:-}" = "--enviar" ]; then
  command -v hostinger >/dev/null || [ -x "$HOME/.local/bin/hostinger" ] || fail "CLI do Hostinger não instalada."
  HOSTINGER="$(command -v hostinger || echo "$HOME/.local/bin/hostinger")"
  echo "→ a enviar para $DOMINIO"
  "$HOSTINGER" up "$PASTA" --domain "$DOMINIO" --yes --format json
  for p in / /escola /login; do
    code="$(curl -s -o /dev/null -w '%{http_code}' "$SITE_URL$p")"
    [ "$code" = "200" ] || fail "$SITE_URL$p respondeu $code."
  done
  curl -sI "$SITE_URL/" | grep -qi '^content-security-policy:' || fail "$SITE_URL não envia o CSP: o .htaccess não foi lido."
  echo "✔ Publicado: $SITE_URL"
fi
