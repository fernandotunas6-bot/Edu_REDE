// Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).

// Os ícones da app do telemóvel e das fichas das lojas, a partir do logótipo da escola (docs/APPS.md):
//
//   node scripts/icones-da-app.mjs [--logo caminho.svg|.png|https://…] [--nome "Colégio Adventista do Lubango"] [--cor "#052757"]
//   VITE_SUPABASE_URL=https://… node scripts/icones-da-app.mjs --emblema-do-site   (escreve o endereço do emblema, ou nada)
//
// Sem --logo, o emblema de omissão do site (app/web/public/logo-icon.png: o disco do logotipo do colégio sem as letras
// à volta, que num ícone não se leem; scripts/logotipo-do-colegio.py). O ícone vai dentro da app compilada: os
// workflows «App Android» e «App iOS» perguntam ao site pelo emblema do painel (Configurações →
// Imagens → Emblema; --emblema-do-site) e, se houver, desenham os ícones com ele antes de compilar.
// Também se pode correr à mão com outro logótipo e guardar as imagens no repositório. Escreve:
//  · Android: mipmap-*/ic_launcher(.png, _round.png, _foreground.png) e os drawable*/splash.png;
//  · iOS: AppIcon (1024 × 1024, sem transparência, como a App Store exige) e o Splash (2732 × 2732);
//  · Play Store: icon.png (512 × 512) e featureGraphic.png (1024 × 500, com o nome; NOME_DA_ESCOLA
//    ou --nome, por omissão «Colégio Adventista do Huambo»);
//  · www/logo.svg, o do ecrã «Sem ligação» (um PNG vai lá dentro, como imagem).
// Desenha com o Chromium do Playwright (PLAYWRIGHT_MODULE, ou o `playwright` do repositório; CHROMIUM_PATH
// para usar um Chromium já instalado).

import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { Buffer } from 'node:buffer';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { NOME_PADRAO } from './app-da-escola.mjs';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const APP = path.join(RAIZ, 'app/mobile');
const LOGO_PADRAO = path.join(RAIZ, 'app/web/public/logo-icon.png');

const DENSIDADES = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };
/** O ecrã de arranque do Android: o tamanho de cada pasta (ao alto; deitado troca-se). */
const SPLASH = { mdpi: [320, 480], hdpi: [480, 800], xhdpi: [720, 1280], xxhdpi: [960, 1600], xxxhdpi: [1280, 1920] };

/**
 * As imagens a desenhar: o ficheiro, o tamanho, a forma e quanto do lado menor o logótipo ocupa.
 * `fundo: null` deixa transparente (a camada da frente do ícone adaptável do Android).
 */
export function imagens() {
  const lista = [];
  for (const [d, k] of Object.entries(DENSIDADES)) {
    const lado = Math.round(48 * k);
    lista.push({ ficheiro: `android/app/src/main/res/mipmap-${d}/ic_launcher.png`, largura: lado, altura: lado, forma: 'quadrado', escala: 0.76 });
    lista.push({ ficheiro: `android/app/src/main/res/mipmap-${d}/ic_launcher_round.png`, largura: lado, altura: lado, forma: 'circulo', escala: 0.7 });
    // 108 dp, dos quais só os 66 do meio aparecem sempre (a máscara do Android corta o resto)
    const frente = Math.round(108 * k);
    lista.push({ ficheiro: `android/app/src/main/res/mipmap-${d}/ic_launcher_foreground.png`, largura: frente, altura: frente, forma: 'transparente', escala: 0.5 });
    const [l, a] = SPLASH[d];
    lista.push({ ficheiro: `android/app/src/main/res/drawable-port-${d}/splash.png`, largura: l, altura: a, forma: 'quadrado', escala: 0.32 });
    lista.push({ ficheiro: `android/app/src/main/res/drawable-land-${d}/splash.png`, largura: a, altura: l, forma: 'quadrado', escala: 0.32 });
  }
  lista.push({ ficheiro: 'android/app/src/main/res/drawable/splash.png', largura: 480, altura: 320, forma: 'quadrado', escala: 0.32 });
  lista.push({ ficheiro: 'ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png', largura: 1024, altura: 1024, forma: 'quadrado', escala: 0.76 });
  for (const f of ['splash-2732x2732.png', 'splash-2732x2732-1.png', 'splash-2732x2732-2.png']) {
    lista.push({ ficheiro: `ios/App/App/Assets.xcassets/Splash.imageset/${f}`, largura: 2732, altura: 2732, forma: 'quadrado', escala: 0.22 });
  }
  lista.push({ ficheiro: 'fastlane/metadata/android/pt-PT/images/icon.png', largura: 512, altura: 512, forma: 'quadrado', escala: 0.76 });
  lista.push({ ficheiro: 'fastlane/metadata/android/pt-PT/images/featureGraphic.png', largura: 1024, altura: 500, forma: 'destaque', escala: 0.62 });
  return lista;
}

const escapar = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** A página que se fotografa para uma imagem. */
export function pagina(img, { logo, nome, cor }) {
  const menor = Math.min(img.largura, img.altura);
  const lado = Math.round(menor * img.escala);
  const fundo = {
    quadrado: '#ffffff',
    circulo: 'transparent',
    transparente: 'transparent',
    destaque: `linear-gradient(120deg, ${cor} 0%, #052757 100%)`,
  }[img.forma];
  const disco = img.forma === 'circulo'
    ? `<div style="position:absolute;inset:0;border-radius:50%;background:#ffffff"></div>`
    : '';
  const corpo = img.forma === 'destaque'
    ? `<div style="display:flex;align-items:center;gap:${Math.round(img.altura * 0.08)}px;padding:0 ${Math.round(img.largura * 0.07)}px;height:100%">
         <div style="flex:none;width:${lado}px;height:${lado}px;border-radius:${Math.round(lado * 0.22)}px;background:#ffffff;display:grid;place-items:center">
           <img src="${logo}" style="width:78%;height:78%;object-fit:contain">
         </div>
         <div style="color:#ffffff;font:700 ${Math.round(img.altura * 0.1)}px/1.15 'Segoe UI',Roboto,Arial,sans-serif;letter-spacing:.01em">${escapar(nome)}</div>
       </div>`
    : `<img src="${logo}" style="position:absolute;left:${(img.largura - lado) / 2}px;top:${(img.altura - lado) / 2}px;width:${lado}px;height:${lado}px;object-fit:contain">`;
  return `<!doctype html><html><head><meta charset="utf-8"><style>
    html,body{margin:0;width:${img.largura}px;height:${img.altura}px;overflow:hidden;background:${fundo}}
    body{position:relative}
  </style></head><body>${disco}${corpo}</body></html>`;
}

function argumentos(argv) {
  const ler = (nome, omissao) => {
    const i = argv.indexOf(nome);
    return i >= 0 && argv[i + 1] ? argv[i + 1] : omissao;
  };
  const logo = ler('--logo', LOGO_PADRAO);
  return {
    logo: /^https:\/\//i.test(logo) ? logo : path.resolve(logo),
    nome: ler('--nome', process.env.NOME_DA_ESCOLA || NOME_PADRAO).trim() || NOME_PADRAO,
    cor: ler('--cor', '#052757'),
  };
}

const TIPOS = { '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp' };
/** O maior emblema que se aceita do site (o painel já recusa imagens maiores). */
export const MAX_BYTES = 5 * 1024 * 1024;

/** O emblema das definições públicas do site (GET /settings), só se for https; senão ''. */
export function emblemaDasDefinicoes(definicoes) {
  const url = String(definicoes?.emblema_url ?? '').trim();
  try {
    return new URL(url).protocol === 'https:' ? url : '';
  } catch {
    return '';
  }
}

/** O logótipo (ficheiro ou https://) como { tipo, bytes }. */
async function lerLogo(origem) {
  if (/^https:\/\//i.test(origem)) {
    const r = await fetch(origem, { redirect: 'follow', signal: AbortSignal.timeout(30_000) });
    if (!r.ok) throw new Error(`O emblema não se descarregou (${r.status}): ${origem}`);
    const tipo = String(r.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
    if (!Object.values(TIPOS).includes(tipo)) throw new Error(`O emblema tem de ser SVG, PNG, JPEG ou WebP (veio ${tipo || 'sem tipo'}).`);
    const bytes = Buffer.from(await r.arrayBuffer());
    if (bytes.length > MAX_BYTES) throw new Error('O emblema passa de 5 MB.');
    return { tipo, bytes };
  }
  if (!existsSync(origem)) throw new Error(`Não encontrei o logótipo: ${origem}`);
  const tipo = TIPOS[path.extname(origem).toLowerCase()];
  if (!tipo) throw new Error('O logótipo tem de ser SVG, PNG, JPEG ou WebP.');
  return { tipo, bytes: readFileSync(origem) };
}

/** O logo.svg do ecrã «Sem ligação» a partir de uma imagem que não é SVG: a imagem dentro, sobre branco. */
export function logoDoEcraSemLigacaoDeImagem(tipo, bytes) {
  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 100 100" width="256" height="256" role="img" aria-label="Escola">
<!-- Edu_REDE — gerado por scripts/icones-da-app.mjs a partir do emblema da escola. -->
<rect width="100" height="100" fill="#ffffff"/>
<image x="10" y="10" width="80" height="80" preserveAspectRatio="xMidYMid meet" href="data:${tipo};base64,${bytes.toString('base64')}"/>
</svg>
`;
}

async function emblemaDoSite() {
  const base = String(process.env.VITE_SUPABASE_URL || '').trim().replace(/\/+$/, '');
  if (!/^https:\/\//.test(base)) return '';
  try {
    const r = await fetch(`${base}/functions/v1/app/settings`, { signal: AbortSignal.timeout(30_000) });
    return r.ok ? emblemaDasDefinicoes(await r.json()) : '';
  } catch {
    return '';
  }
}

/** O logo.svg do ecrã «Sem ligação»: o emblema sobre branco, ao centro de um quadrado, como o ícone. */
export function logoDoEcraSemLigacao(svg) {
  const m = svg.match(/<svg\b[^>]*viewBox="([^"]+)"[^>]*>([\s\S]*)<\/svg>/);
  if (!m) return null;
  const [x, y, w, h] = m[1].split(/[\s,]+/).map(Number);
  if (![x, y, w, h].every(Number.isFinite) || w <= 0 || h <= 0) return null;
  const lado = Math.max(w, h) * 1.24;
  const vx = x + w / 2 - lado / 2;
  const vy = y + h / 2 - lado / 2;
  const n = (v) => Number(v.toFixed(2));
  const dentro = m[2].replace(/<title>[\s\S]*?<\/title>/g, '').replace(/<!--[\s\S]*?-->/g, '').trim();
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${n(vx)} ${n(vy)} ${n(lado)} ${n(lado)}" width="256" height="256" role="img" aria-label="Escola">
<!-- Edu_REDE — gerado por scripts/icones-da-app.mjs a partir do logótipo da escola. -->
<rect x="${n(vx)}" y="${n(vy)}" width="${n(lado)}" height="${n(lado)}" fill="#ffffff"/>
${dentro}
</svg>
`;
}

async function main() {
  if (process.argv.includes('--emblema-do-site')) {
    // só o endereço (ou nada): o workflow decide se instala o navegador e desenha
    process.stdout.write(await emblemaDoSite());
    return;
  }
  const { logo, nome, cor } = argumentos(process.argv.slice(2));
  const { tipo, bytes } = await lerLogo(logo);
  const dados = `data:${tipo};base64,${bytes.toString('base64')}`;
  const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
  // CHROMIUM_PATH: um Chromium já instalado, quando o do Playwright do repositório não está descarregado
  const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
  try {
    const page = await browser.newPage();
    for (const img of imagens()) {
      await page.setViewportSize({ width: img.largura, height: img.altura });
      await page.setContent(pagina(img, { logo: dados, nome, cor }));
      await page.waitForFunction(() => [...document.images].every((i) => i.complete && i.naturalWidth > 0));
      const transparente = img.forma === 'circulo' || img.forma === 'transparente';
      const png = await page.screenshot({ omitBackground: transparente, type: 'png' });
      writeFileSync(path.join(APP, img.ficheiro), png);
    }
  } finally {
    await browser.close();
  }
  const ecra = tipo === 'image/svg+xml' ? logoDoEcraSemLigacao(bytes.toString('utf8')) : logoDoEcraSemLigacaoDeImagem(tipo, bytes);
  if (ecra) writeFileSync(path.join(APP, 'www/logo.svg'), ecra);
  const deOnde = /^https:/.test(logo) ? logo : path.relative(RAIZ, logo);
  console.log(`icones-da-app: ${imagens().length} imagens a partir de ${deOnde} («${nome}»).`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  main().catch((err) => { console.error(err.message || err); process.exit(1); });
}
