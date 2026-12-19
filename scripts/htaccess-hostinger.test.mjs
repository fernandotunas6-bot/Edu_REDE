// REDE — testes do .htaccess para o Hostinger.
import { describe, expect, it } from 'vitest';
import { readFileSync, mkdtempSync, mkdirSync, writeFileSync, existsSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { dividirPadrao, escreverHtaccess, gerarHtaccess, lerHeaders, lerRedirects } from './htaccess-hostinger.mjs';
import { tightenSupabaseCsp } from './csp-supabase.mjs';

const headers = readFileSync(path.resolve(__dirname, '../app/web/public/_headers'), 'utf8');
const redirects = readFileSync(path.resolve(__dirname, '../app/web/public/_redirects'), 'utf8');

describe('lerHeaders / lerRedirects', () => {
  it('lê regras e cabeçalhos, sem os comentários', () => {
    const r = lerHeaders('# x\n/*\n  A: 1\n  # nota\n  B: c: d\n/sw.js\n  Cache-Control: no-cache\n');
    expect(r).toEqual([
      { padrao: '/*', cabecalhos: [['A', '1'], ['B', 'c: d']] },
      { padrao: '/sw.js', cabecalhos: [['Cache-Control', 'no-cache']] },
    ]);
    expect(lerRedirects('# c\n/a /b 301\n/* /index.html 200\n')).toEqual([
      { origem: '/a', destino: '/b', codigo: 301 },
      { origem: '/*', destino: '/index.html', codigo: 200 },
    ]);
  });

  it('divide os padrões em pasta e selector, e recusa os estranhos', () => {
    expect(dividirPadrao('/*')).toEqual({ pasta: '', selector: null });
    expect(dividirPadrao('/assets/*')).toEqual({ pasta: 'assets', selector: null });
    expect(dividirPadrao('/index.html')).toEqual({ pasta: '', selector: 'index.html' });
    expect(dividirPadrao('/downloads/*.apk')).toEqual({ pasta: 'downloads', selector: '*.apk' });
    for (const mau of ['sem-barra', '/../x', '/a/*/b', '/:id', '/a*b.js']) expect(dividirPadrao(mau), mau).toBeNull();
  });
});

describe('gerarHtaccess com os ficheiros reais', () => {
  const csp = tightenSupabaseCsp(headers, 'https://exemplo.supabase.co');
  const avisos = [];
  const out = gerarHtaccess(csp, redirects, { avisar: (m) => avisos.push(m) });
  const raiz = out['.htaccess'];

  it('obriga a HTTPS e faz o fallback da SPA sem engolir assets em falta', () => {
    expect(raiz).toContain('RewriteRule ^ https://%{HTTP_HOST}%{REQUEST_URI} [R=301,L]');
    expect(raiz).toContain('RewriteRule ^assets/ - [L]');
    expect(raiz).toMatch(/RewriteCond %\{REQUEST_FILENAME\} !-f\nRewriteCond %\{REQUEST_FILENAME\} !-d\nRewriteRule \^ index\.html \[L\]/);
    expect(raiz.indexOf('https://%{HTTP_HOST}')).toBeLessThan(raiz.indexOf('index.html [L]'));
  });

  it('leva o CSP já restrito ao projecto e os outros cabeçalhos de segurança', () => {
    const linha = raiz.split('\n').find((l) => l.includes('Content-Security-Policy'));
    expect(linha).toMatch(/^  Header always set Content-Security-Policy "default-src 'self';/);
    expect(linha).toContain("connect-src 'self' https://exemplo.supabase.co wss://exemplo.supabase.co");
    expect(linha).not.toContain('*.supabase.co');
    for (const h of ['Strict-Transport-Security', 'X-Frame-Options', 'X-Content-Type-Options', 'Referrer-Policy', 'Permissions-Policy']) {
      expect(raiz).toContain(`Header always set ${h} "`);
    }
  });

  it('as regras de ficheiros da raiz ficam em <Files>, as de pastas no .htaccess delas', () => {
    expect(raiz).toMatch(/<Files "index\.html">\n {4}Header always set Cache-Control "no-cache"\n {2}<\/Files>/);
    expect(raiz).toMatch(/<Files "version\.json">\n {4}Header always set Cache-Control "no-store"/);
    expect(out['assets/.htaccess']).toContain('Header always set Cache-Control "public, max-age=31536000, immutable"');
    expect(out['downloads/.htaccess']).toContain('<FilesMatch "\\.apk$">');
    expect(out['downloads/.htaccess']).toContain('ForceType "application/vnd.android.package-archive"');
  });

  it('escapa as aspas dos valores', () => {
    expect(out['downloads/.htaccess']).toContain('Content-Disposition "attachment; filename=\\"livraria-adventista.apk\\""');
  });

  it('traduz os redireccionamentos e não serve os ficheiros de configuração', () => {
    expect(raiz).toContain('RewriteRule ^downloads/livraria-adventista\\.apk$ /app [R=302,L]');
    expect(raiz).toContain('RewriteRule (^|/)_(headers|redirects)$ - [R=404,L]');
    expect(avisos).toEqual([]);
  });

  it('avisa e salta o que não sabe traduzir', () => {
    const a = [];
    const o = gerarHtaccess('/livros/:id\n  X: 1\n', '/velho/* /novo 301\n', { avisar: (m) => a.push(m) });
    expect(a).toHaveLength(2);
    expect(o['.htaccess']).not.toContain('X "1"');
    expect(o['.htaccess']).not.toContain('index.html [L]');
  });
});

describe('escreverHtaccess', () => {
  it('escreve os ficheiros na pasta do build, só nas pastas que existem', () => {
    const d = mkdtempSync(path.join(os.tmpdir(), 'htaccess-'));
    mkdirSync(path.join(d, 'assets'));
    writeFileSync(path.join(d, '_headers'), headers);
    writeFileSync(path.join(d, '_redirects'), redirects);
    const escritos = escreverHtaccess(d);
    expect(escritos).toContain('.htaccess');
    expect(escritos).toContain('assets/.htaccess');
    expect(escritos).not.toContain('downloads/.htaccess');
    expect(existsSync(path.join(d, 'downloads'))).toBe(false);
    for (const f of escritos) expect(existsSync(path.join(d, f))).toBe(true);
  });
});
