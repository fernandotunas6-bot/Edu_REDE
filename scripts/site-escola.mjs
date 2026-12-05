// O build do site da escola (VITE_SITE_MODO, ver app/web/src/lib/modoSite.js).
//
// O `index.html`, o manifesto da app, o `robots.txt` e o `sitemap.xml` do repositório são os
// da livraria. No modo escola, este plugin do Vite troca-os no build: o nome, a descrição e o
// ícone da escola, sem o endereço nem a imagem de partilha da livraria. No modo loja não faz
// nada, e o build fica exactamente como era.
//
// O endereço do site (canonical, og:url, sitemap) vem de VITE_SITE_URL. Sem ele, essas
// etiquetas saem do HTML em vez de apontarem para o domínio da livraria. Enquanto o conteúdo
// for de exemplo (`"exemplo": true` em src/conteudo/escola.json), as páginas levam `noindex`.

import fs from 'node:fs';
import path from 'node:path';

const ENTIDADES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ENTIDADES[c]);

/** As páginas públicas do site da escola, para o sitemap. */
export const PAGINAS_DA_ESCOLA = ['/', '/cursos', '/noticias', '/horarios', '/transportes', '/calendario', '/matriculas', '/contactos'];

/** `https://exemplo.ao/` → `https://exemplo.ao`; um valor que não é http(s) dá ''. */
export function urlDoSite(valor) {
  const v = String(valor ?? '').trim();
  if (!/^https?:\/\/[^\s/]+/i.test(v)) return '';
  return v.replace(/\/+$/, '');
}

/** Troca exactamente uma ocorrência; rebenta se a etiqueta não estiver lá uma única vez. */
function trocar(html, padrao, novo, rotulo) {
  const encontrados = html.match(new RegExp(padrao.source, 'g'));
  if (!encontrados || encontrados.length !== 1) {
    throw new Error(`site-escola: ${rotulo} encontrada ${encontrados ? encontrados.length : 0} vezes no index.html`);
  }
  return html.replace(padrao, novo);
}

/**
 * O `index.html` da escola, a partir do da livraria.
 * @param {string} html
 * @param {{ nome: string, nomeCurto?: string, descricao: string, url?: string, exemplo?: boolean }} escola
 */
export function htmlDaEscola(html, { nome, nomeCurto, descricao, url = '', exemplo = false }) {
  const n = esc(nome);
  const d = esc(descricao);
  const u = urlDoSite(url);
  let out = html;
  out = trocar(out, /<title>[^<]*<\/title>/, `<title>${n}</title>`, '<title>');
  out = trocar(out, /<meta name="description" content="[^"]*" \/>/, `<meta name="description" content="${d}" />${exemplo ? '\n\t\t<meta name="robots" content="noindex" />' : ''}`, 'description');
  out = trocar(out, /<meta name="apple-mobile-web-app-title" content="[^"]*" \/>/, `<meta name="apple-mobile-web-app-title" content="${esc(nomeCurto || nome)}" />`, 'apple-mobile-web-app-title');
  out = trocar(out, /<link rel="icon" type="image\/svg\+xml" href="[^"]*" \/>/, '<link rel="icon" type="image/svg+xml" href="/escola/icone.svg" />', 'icon');
  out = trocar(out, /<link rel="apple-touch-icon" href="[^"]*" \/>/, '<link rel="apple-touch-icon" href="/escola/icone-192.png" />', 'apple-touch-icon');
  out = trocar(out, /<link rel="canonical" href="[^"]*" \/>/, u ? `<link rel="canonical" href="${esc(u)}/" />` : '', 'canonical');
  out = trocar(out, /<meta property="og:site_name" content="[^"]*" \/>/, `<meta property="og:site_name" content="${n}" />`, 'og:site_name');
  out = trocar(out, /<meta property="og:title" content="[^"]*" \/>/, `<meta property="og:title" content="${n}" />`, 'og:title');
  out = trocar(out, /<meta property="og:description" content="[^"]*" \/>/, `<meta property="og:description" content="${d}" />`, 'og:description');
  out = trocar(out, /<meta property="og:url" content="[^"]*" \/>/, u ? `<meta property="og:url" content="${esc(u)}/" />` : '', 'og:url');
  // A imagem de partilha é a da livraria: sai, e o cartão de partilha fica no formato pequeno.
  out = trocar(out, /\s*<meta property="og:image" content="[^"]*" \/>/, '', 'og:image');
  out = trocar(out, /\s*<meta property="og:image:width" content="[^"]*" \/>/, '', 'og:image:width');
  out = trocar(out, /\s*<meta property="og:image:height" content="[^"]*" \/>/, '', 'og:image:height');
  out = trocar(out, /\s*<meta property="og:image:alt" content="[^"]*" \/>/, '', 'og:image:alt');
  out = trocar(out, /\s*<meta name="twitter:image" content="[^"]*" \/>/, '', 'twitter:image');
  out = trocar(out, /<meta name="twitter:card" content="[^"]*" \/>/, '<meta name="twitter:card" content="summary" />', 'twitter:card');
  out = trocar(out, /<meta name="twitter:title" content="[^"]*" \/>/, `<meta name="twitter:title" content="${n}" />`, 'twitter:title');
  out = trocar(out, /<meta name="twitter:description" content="[^"]*" \/>/, `<meta name="twitter:description" content="${d}" />`, 'twitter:description');
  const ld = u
    ? `<script type="application/ld+json">${JSON.stringify({
      '@context': 'https://schema.org',
      '@type': 'School',
      name: nome,
      url: `${u}/`,
      logo: `${u}/escola/icone-512.png`,
    }).replace(/</g, '\\u003c')}</script>`
    : '';
  out = trocar(out, /<script type="application\/ld\+json">[\s\S]*?<\/script>/, ld, 'application/ld+json');
  // O esqueleto de arranque: o nome da escola, sem o emblema da livraria.
  out = trocar(
    out,
    /<div class="arranque-barra"><img [^>]*><span>[^<]*<\/span><\/div>/,
    `<div class="arranque-barra"><span>${n}</span></div>`,
    'arranque',
  );
  return out;
}

/** O manifesto da app instalável com o nome e o ícone da escola. */
export function manifestoDaEscola(manifesto, { nome, nomeCurto, descricao }) {
  return {
    ...manifesto,
    name: nome,
    short_name: nomeCurto || nome,
    description: descricao,
    icons: [
      { src: '/escola/icone.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' },
      { src: '/escola/icone-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/escola/icone-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
    ],
    // Os atalhos e as capturas do manifesto da livraria levam à loja.
    shortcuts: undefined,
    screenshots: undefined,
  };
}

export function robotsDaEscola({ nome, url = '' }) {
  const u = urlDoSite(url);
  return [
    `# ${nome}`,
    'User-agent: *',
    'Allow: /',
    '',
    '# Áreas sem valor para pesquisa: painel, conta e entrada.',
    'Disallow: /admin',
    'Disallow: /profile',
    'Disallow: /login',
    'Disallow: /forgot-password',
    'Disallow: /reset-password',
    'Disallow: /kangest/',
    ...(u ? ['', `Sitemap: ${u}/sitemap.xml`] : []),
    '',
  ].join('\n');
}

export function sitemapDaEscola({ url, paginas = PAGINAS_DA_ESCOLA }) {
  const u = urlDoSite(url);
  if (!u) return '';
  const linhas = paginas.map((p) => `  <url><loc>${esc(`${u}${p === '/' ? '/' : p}`)}</loc></url>`);
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${linhas.join('\n')}\n</urlset>\n`;
}

/**
 * Plugin do Vite. `modo` é o valor de VITE_SITE_MODO; tudo o que não é 'loja' é o site da escola
 * (a mesma regra de lib/modoSite.js). `escola` é o conteúdo de src/conteudo/escola.json.
 */
export function siteDaEscolaPlugin({ modo, url, escola }) {
  const ativo = String(modo ?? '').trim().toLowerCase() !== 'loja';
  const dados = {
    nome: escola.nomeCompleto,
    nomeCurto: escola.nome,
    descricao: `${escola.lema} ${escola.descricao}`.trim(),
    url,
    exemplo: escola.exemplo === true,
  };
  let outDir = '';
  return {
    name: 'site-da-escola',
    configResolved(config) {
      outDir = path.resolve(config.root, config.build.outDir);
    },
    transformIndexHtml: {
      order: 'pre',
      handler(html) {
        return ativo ? htmlDaEscola(html, dados) : html;
      },
    },
    closeBundle() {
      if (!ativo || !outDir || !fs.existsSync(outDir)) return;
      const manifestoPath = path.join(outDir, 'manifest.webmanifest');
      if (fs.existsSync(manifestoPath)) {
        const manifesto = JSON.parse(fs.readFileSync(manifestoPath, 'utf8'));
        fs.writeFileSync(manifestoPath, `${JSON.stringify(manifestoDaEscola(manifesto, dados), null, 2)}\n`);
      }
      fs.writeFileSync(path.join(outDir, 'robots.txt'), robotsDaEscola(dados));
      const sitemap = sitemapDaEscola(dados);
      const sitemapPath = path.join(outDir, 'sitemap.xml');
      if (sitemap) fs.writeFileSync(sitemapPath, sitemap);
      else fs.rmSync(sitemapPath, { force: true });
    },
  };
}
