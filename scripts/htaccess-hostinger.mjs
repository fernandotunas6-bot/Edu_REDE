// REDE — publicação no alojamento partilhado do Hostinger (rede.portal-siga.com).
//
// O site foi feito para o Cloudflare Pages, que lê `_headers` e `_redirects`. O Hostinger é
// LiteSpeed/Apache e ignora esses ficheiros: sem isto, a app ia para o ar sem CSP, sem HSTS e
// sem o regresso ao index.html das rotas da SPA (cada recarregamento em /escola dava 404).
//
// Este passo lê os dois ficheiros já no build (com o CSP restrito ao projecto Supabase pelo
// csp-supabase.mjs) e escreve os `.htaccess` equivalentes:
//   - na raiz: HTTPS obrigatório, cabeçalhos de `/*`, regras de ficheiros da raiz,
//     redirecionamentos e o fallback da SPA;
//   - em cada pasta com regras próprias (`/assets/*`, `/downloads/*.json`…): um `.htaccess`
//     com os cabeçalhos dela. O Apache aplica o da pasta por cima do da raiz.
//
// Uso: node scripts/htaccess-hostinger.mjs dist/app/web
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

/** Lê o formato `_headers` do Cloudflare: [{ padrao, cabecalhos: [[nome, valor]] }]. */
export function lerHeaders(texto) {
  const regras = [];
  let actual = null;
  for (const linha of String(texto).split('\n')) {
    if (!linha.trim() || linha.trim().startsWith('#')) continue;
    if (!/^\s/.test(linha)) {
      actual = { padrao: linha.trim(), cabecalhos: [] };
      regras.push(actual);
      continue;
    }
    if (!actual) continue;
    const i = linha.indexOf(':');
    if (i < 0) continue;
    actual.cabecalhos.push([linha.slice(0, i).trim(), linha.slice(i + 1).trim()]);
  }
  return regras;
}

/** Lê o formato `_redirects`: [{ origem, destino, codigo }]. */
export function lerRedirects(texto) {
  const out = [];
  for (const linha of String(texto).split('\n')) {
    const t = linha.trim();
    if (!t || t.startsWith('#')) continue;
    const [origem, destino, codigo = '302'] = t.split(/\s+/);
    if (origem && destino) out.push({ origem, destino, codigo: Number(codigo) });
  }
  return out;
}

const aspas = (v) => `"${String(v).replaceAll('\\', '\\\\').replaceAll('"', '\\"')}"`;
const regexLiteral = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Divide um padrão em pasta e selector de ficheiros:
 *   /*            → { pasta: '',        selector: null }        (todos)
 *   /assets/*     → { pasta: 'assets',  selector: null }
 *   /sw.js        → { pasta: '',        selector: 'sw.js' }
 *   /downloads/*.apk → { pasta: 'downloads', selector: '*.apk' }
 * Devolve null para padrões que não sabemos traduzir com segurança (ignorados com aviso).
 */
export function dividirPadrao(padrao) {
  if (!padrao.startsWith('/') || padrao.includes('..')) return null;
  const partes = padrao.slice(1).split('/');
  const ultimo = partes.pop();
  if (partes.some((p) => !p || p.includes('*') || p.includes(':'))) return null;
  const pasta = partes.join('/');
  if (ultimo === '*') return { pasta, selector: null };
  if (/^[A-Za-z0-9._-]+$/.test(ultimo)) return { pasta, selector: ultimo };
  if (/^\*\.[A-Za-z0-9]+$/.test(ultimo)) return { pasta, selector: ultimo };
  return null;
}

function linhasCabecalhos(cabecalhos, indent = '') {
  return cabecalhos.map(([nome, valor]) =>
    // `Header set Content-Type` nem sempre vence o tipo que o servidor já escolheu; ForceType sim.
    nome.toLowerCase() === 'content-type'
      ? `${indent}ForceType ${aspas(valor)}`
      : `${indent}Header always set ${nome} ${aspas(valor)}`,
  );
}

function bloco(selector, cabecalhos) {
  if (!selector) return linhasCabecalhos(cabecalhos);
  if (selector.startsWith('*.')) {
    return [`<FilesMatch "\\.${regexLiteral(selector.slice(2))}$">`, ...linhasCabecalhos(cabecalhos, '  '), '</FilesMatch>'];
  }
  return [`<Files ${aspas(selector)}>`, ...linhasCabecalhos(cabecalhos, '  '), '</Files>'];
}

/** Gera { 'caminho/.htaccess': texto } a partir do texto de `_headers` e de `_redirects`. */
export function gerarHtaccess(headersTexto, redirectsTexto, { avisar = () => {} } = {}) {
  const porPasta = new Map();
  const juntar = (pasta, linhas) => {
    if (!porPasta.has(pasta)) porPasta.set(pasta, []);
    porPasta.get(pasta).push(...linhas);
  };

  for (const regra of lerHeaders(headersTexto)) {
    const d = dividirPadrao(regra.padrao);
    if (!d) {
      avisar(`padrão de _headers não traduzido: ${regra.padrao}`);
      continue;
    }
    juntar(d.pasta, ['', `# ${regra.padrao}`, ...bloco(d.selector, regra.cabecalhos)]);
  }

  const redireccoes = [];
  let spa = false;
  for (const r of lerRedirects(redirectsTexto)) {
    if (r.origem === '/*' && r.destino === '/index.html' && r.codigo === 200) {
      spa = true;
      continue;
    }
    if (r.origem.includes('*') || !r.origem.startsWith('/') || ![301, 302, 307, 308].includes(r.codigo)) {
      avisar(`redireccionamento não traduzido: ${r.origem} ${r.destino} ${r.codigo}`);
      continue;
    }
    redireccoes.push(`RewriteRule ^${regexLiteral(r.origem.slice(1))}$ ${r.destino} [R=${r.codigo},L]`);
  }

  const cabecalho = '# Gerado por scripts/htaccess-hostinger.mjs a partir de _headers e _redirects. Não editar à mão.';
  const raiz = [
    cabecalho,
    'Options -Indexes',
    'DirectoryIndex index.html',
    '',
    '<IfModule mod_rewrite.c>',
    'RewriteEngine On',
    // HTTPS sempre. O cabeçalho X-Forwarded-Proto cobre o caso de o proxy terminar o TLS.
    'RewriteCond %{HTTPS} !=on',
    'RewriteCond %{HTTP:X-Forwarded-Proto} !https',
    'RewriteRule ^ https://%{HTTP_HOST}%{REQUEST_URI} [R=301,L]',
    // Os ficheiros de configuração do build nunca se servem.
    'RewriteRule (^|/)_(headers|redirects)$ - [R=404,L]',
    ...redireccoes,
    ...(spa
      ? [
          // Um asset em falta dá 404 a sério: servir o index.html no lugar de um .js parte a
          // página com um erro de tipo MIME difícil de perceber.
          'RewriteRule ^assets/ - [L]',
          'RewriteCond %{REQUEST_FILENAME} !-f',
          'RewriteCond %{REQUEST_FILENAME} !-d',
          'RewriteRule ^ index.html [L]',
        ]
      : []),
    '</IfModule>',
    '',
    '<IfModule mod_headers.c>',
    ...(porPasta.get('') || []).map((l) => (l ? `  ${l}` : l)),
    '</IfModule>',
    '',
  ];

  const ficheiros = { '.htaccess': raiz.join('\n') };
  for (const [pasta, linhas] of porPasta) {
    if (!pasta) continue;
    ficheiros[`${pasta}/.htaccess`] = [cabecalho, '<IfModule mod_headers.c>', ...linhas.map((l) => (l ? `  ${l}` : l)), '</IfModule>', ''].join('\n');
  }
  return ficheiros;
}

/**
 * Escreve os `.htaccess` na pasta do build. Devolve a lista de ficheiros escritos. Uma pasta
 * com regras mas que este build não tem (os descarregamentos da Livraria, por exemplo) fica de
 * fora: não se criam pastas vazias só para o `.htaccess`.
 */
export function escreverHtaccess(pastaBuild, opcoes = {}) {
  const ler = (n) => {
    const f = path.join(pastaBuild, n);
    return fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : '';
  };
  const ficheiros = gerarHtaccess(ler('_headers'), ler('_redirects'), opcoes);
  const escritos = [];
  for (const [rel, texto] of Object.entries(ficheiros)) {
    const destino = path.join(pastaBuild, rel);
    if (!fs.existsSync(path.dirname(destino))) continue;
    fs.writeFileSync(destino, texto);
    escritos.push(rel);
  }
  return escritos;
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const pasta = process.argv[2];
  if (!pasta || !fs.existsSync(path.join(pasta, 'index.html'))) {
    console.error('Uso: node scripts/htaccess-hostinger.mjs <pasta do build com index.html>');
    process.exit(1);
  }
  const escritos = escreverHtaccess(pasta, { avisar: (m) => console.warn(`aviso: ${m}`) });
  console.log(`.htaccess escritos: ${escritos.join(', ')}`);
}
