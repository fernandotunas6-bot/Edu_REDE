// Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).

// O emblema de omissão da escola: o escudo com o símbolo da Educação Adventista dentro (pedido do dono a 6/12:
// «dentro do escudo colocar o logotipo da Educação Adventista»).
//
//   node scripts/emblema-da-escola.mjs [--simbolo outro.svg]
//
// Escreve no site (app/web/public) os ficheiros que levam o escudo: logo-icon(-light).svg, favicon.svg,
// icons/icon-{192,512}.svg, logo(-light).svg e logo-compact(-light).svg (só o escudo; o texto fica), e desenha
// os PNG (logo-icon.png, icons/icon-{192,512}.png e favicon.ico). Depois, para a app do telemóvel,
// `node scripts/icones-da-app.mjs`.
//
// O símbolo vem de app/web/public/marca/educacao-adventista.svg: o «A» com as faixas, sem a assinatura (que não se lê
// num ícone) e sem o sombreado fino das faixas (200 KB de polígonos; fica a cor lisa). Com --simbolo, outro SVG vai
// para dentro do escudo. Isto é o emblema de omissão: a escola troca-o no painel (Configurações → Imagens →
// Emblema), sem mexer aqui.
// Desenha os PNG com o Chromium do Playwright (como scripts/icones-da-app.mjs: PLAYWRIGHT_MODULE, CHROMIUM_PATH).

import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PUBLICO = path.join(RAIZ, 'app/web/public');
const MARCA = path.join(PUBLICO, 'marca/educacao-adventista.svg');

export const AZUL = '#013766';
const ESCUDO = 'M32 3 L56 11 V30 C56 45 45.5 55.5 32 61 C18.5 55.5 8 45 8 30 V11 Z';
const ESCUDO_DENTRO = 'M32 6 L53.3 13.1 V30 C53.3 43.4 44 52.8 32 57.9 C20 52.8 10.7 43.4 10.7 30 V13.1 Z';
/** Onde o símbolo fica dentro do escudo (em unidades do quadrado de 64). */
const LUGAR = { x: 16.6, y: 16.2, largura: 36 };

/** Os ficheiros do site com o escudo; o texto deles (o nome) fica como está. */
export const FICHEIROS_SVG = [
  'logo-icon.svg', 'logo-icon-light.svg', 'favicon.svg', 'icons/icon-192.svg', 'icons/icon-512.svg',
  'logo.svg', 'logo-light.svg', 'logo-compact.svg', 'logo-compact-light.svg',
];

/** Os PNG que se desenham a partir dos SVG: [png, svg, lado]. */
export const FICHEIROS_PNG = [
  ['logo-icon.png', 'logo-icon.svg', 512],
  ['icons/icon-192.png', 'icons/icon-192.svg', 192],
  ['icons/icon-512.png', 'icons/icon-512.svg', 512],
];

/** O fim do elemento que abre em `inicio` (conta os <tag> e </tag> encaixados). */
function fimDoElemento(texto, inicio, tag) {
  const re = new RegExp(`<${tag}\\b[^>]*?(/?)>|</${tag}>`, 'g');
  re.lastIndex = inicio;
  let fundo = 0;
  for (let m = re.exec(texto); m; m = re.exec(texto)) {
    if (m[0].startsWith('</')) fundo -= 1;
    else if (!m[1]) fundo += 1;
    if (fundo === 0) return re.lastIndex;
  }
  throw new Error(`emblema: <${tag}> sem fim`);
}

/**
 * O símbolo da Educação Adventista, tirado do logótipo oficial: as definições (gradientes e recortes) e os desenhos
 * de cima, sem a assinatura (tudo o que começa abaixo de y = 55) nem o grupo do sombreado das faixas. Os ids e as
 * classes ganham o prefixo `ea-`, para não chocarem com os da página.
 */
export function simboloDaMarca(svg) {
  const defs = svg.match(/<defs>[\s\S]*?<\/defs>/)?.[0] ?? '';
  let corpo = svg.slice(svg.indexOf('</defs>') + 7);
  // o grupo grande (o sombreado das faixas, recortado pela forma delas) sai; o pequeno (a sombra no «A») fica
  for (const m of [...corpo.matchAll(/<g class="(cls-\d+)">/g)].reverse()) {
    const fim = fimDoElemento(corpo, m.index, 'g');
    if (fim - m.index > 5000) corpo = corpo.slice(0, m.index) + corpo.slice(fim);
  }
  const partes = [];
  const re = /<g class="cls-\d+">[\s\S]*?<\/g>|<(path|polygon)\b[^>]*?(?:\/>|><\/\1>)/g;
  for (const m of corpo.matchAll(re)) {
    const coord = m[0].match(/(?:d="M|points=")\s*(-?[\d.]+)[ ,](-?[\d.]+)/);
    if (coord && Number(coord[2]) > 55) continue; // a assinatura, por baixo do símbolo
    partes.push(m[0].replace(/\s+/g, ' '));
  }
  if (!partes.length) throw new Error('emblema: não encontrei o símbolo no logótipo da Educação Adventista');
  const prefixo = (t) => t
    .replace(/\bid="([^"]+)"/g, 'id="ea-$1"')
    .replace(/url\(#([^)]+)\)/g, 'url(#ea-$1)')
    .replace(/\.cls-(\d+)/g, '.ea-$1')
    .replace(/class="cls-(\d+)"/g, 'class="ea-$1"')
    .replace(/\s+/g, ' ')
    .replace(/> </g, '><');
  return { viewBox: '56.4 -0.4 66.4 55', conteudo: prefixo(defs) + prefixo(partes.join('')) };
}

/** Um SVG qualquer como símbolo (--simbolo): o viewBox e o que está dentro. */
export function simboloDeFicheiro(svg) {
  const m = svg.match(/<svg\b[^>]*viewBox="([^"]+)"[^>]*>([\s\S]*)<\/svg>/);
  if (!m) throw new Error('emblema: o símbolo tem de ser um SVG com viewBox');
  return { viewBox: m[1], conteudo: m[2].replace(/<title>[\s\S]*?<\/title>/g, '').replace(/<!--[\s\S]*?-->/g, '').trim() };
}

/**
 * O escudo com o símbolo, no quadrado de 64. `escuro` (para fundos claros): contorno azul e o símbolo sobre branco;
 * `claro` (para fundos escuros): o escudo branco com o símbolo.
 */
export function desenhoDoEmblema(simbolo, variante) {
  const [, , w, h] = simbolo.viewBox.split(/[\s,]+/).map(Number);
  const altura = Number(((LUGAR.largura * h) / w).toFixed(2));
  const interior = `<svg x="${LUGAR.x}" y="${LUGAR.y}" width="${LUGAR.largura}" height="${altura}" viewBox="${simbolo.viewBox}">${simbolo.conteudo}</svg>`;
  return variante === 'claro'
    ? `<path d="${ESCUDO}" fill="#ffffff"/>\n  ${interior}`
    : `<path d="${ESCUDO}" fill="${AZUL}"/>\n  <path d="${ESCUDO_DENTRO}" fill="#ffffff"/>\n  ${interior}`;
}

/**
 * Troca o escudo de um ficheiro do site pelo novo: o primeiro grupo com `transform` (o do escudo) fica com o mesmo
 * lugar e tamanho e passa a ter `id="emblema"`. A variante sai da cor do escudo que lá estava.
 */
export function comEmblema(ficheiro, simbolo) {
  const m = ficheiro.match(/<g (?:id="emblema" )?transform="([^"]*)"(?: data-variante="(escuro|claro)")?>/);
  if (!m) throw new Error('emblema: o ficheiro não tem o grupo do escudo');
  const fim = fimDoElemento(ficheiro, m.index, 'g');
  const grupo = ficheiro.slice(m.index, fim);
  const variante = m[2] || (/<path d="M32 3 [^"]*" fill="#ffffff"/.test(grupo) ? 'claro' : 'escuro');
  const novo = `<g id="emblema" transform="${m[1]}" data-variante="${variante}">\n  ${desenhoDoEmblema(simbolo, variante)}\n</g>`;
  return ficheiro.slice(0, m.index) + novo + ficheiro.slice(fim);
}

const COMENTARIO = '<!-- Edu_REDE — emblema de omissão: o escudo com o símbolo da Educação Adventista (scripts/emblema-da-escola.mjs). A escola troca-o no painel, em Configurações → Imagens → Emblema. -->';

/** O comentário de cabeçalho, uma vez só, logo a seguir à abertura do <svg>. */
export function comComentario(ficheiro) {
  const sem = ficheiro.replace(/<!-- Edu_REDE — emblema de omissão[\s\S]*?-->\n?/g, '');
  return sem.replace(/(<svg\b[^>]*>\n?)/, `$1${COMENTARIO}\n`);
}

/** Um .ico com um PNG dentro (o Windows e os navegadores aceitam-no desde o Vista). */
export function icoDePng(png, lado) {
  const cab = Buffer.alloc(6 + 16);
  cab.writeUInt16LE(0, 0);
  cab.writeUInt16LE(1, 2);
  cab.writeUInt16LE(1, 4);
  cab.writeUInt8(lado >= 256 ? 0 : lado, 6);
  cab.writeUInt8(lado >= 256 ? 0 : lado, 7);
  cab.writeUInt8(0, 8);
  cab.writeUInt8(0, 9);
  cab.writeUInt16LE(1, 10);
  cab.writeUInt16LE(32, 12);
  cab.writeUInt32LE(png.length, 14);
  cab.writeUInt32LE(22, 18);
  return Buffer.concat([cab, png]);
}

async function desenhar(svg, lado, page) {
  await page.setViewportSize({ width: lado, height: lado });
  const dados = `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`;
  await page.setContent(`<!doctype html><html><body style="margin:0;background:transparent"><img src="${dados}" style="display:block;width:${lado}px;height:${lado}px"></body></html>`);
  await page.waitForFunction(() => [...document.images].every((i) => i.complete && i.naturalWidth > 0));
  return page.screenshot({ omitBackground: true, type: 'png' });
}

async function main() {
  const argv = process.argv.slice(2);
  const i = argv.indexOf('--simbolo');
  const simbolo = i >= 0 && argv[i + 1]
    ? simboloDeFicheiro(readFileSync(path.resolve(argv[i + 1]), 'utf8'))
    : simboloDaMarca(readFileSync(MARCA, 'utf8'));

  for (const rel of FICHEIROS_SVG) {
    const f = path.join(PUBLICO, rel);
    writeFileSync(f, comComentario(comEmblema(readFileSync(f, 'utf8'), simbolo)));
  }

  const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
  const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
  try {
    const page = await browser.newPage();
    for (const [png, svg, lado] of FICHEIROS_PNG) {
      writeFileSync(path.join(PUBLICO, png), await desenhar(readFileSync(path.join(PUBLICO, svg), 'utf8'), lado, page));
    }
    const favicon = await desenhar(readFileSync(path.join(PUBLICO, 'favicon.svg'), 'utf8'), 48, page);
    writeFileSync(path.join(PUBLICO, 'favicon.ico'), icoDePng(favicon, 48));
  } finally {
    await browser.close();
  }
  console.log(`emblema: ${FICHEIROS_SVG.length} SVG e ${FICHEIROS_PNG.length + 1} imagens. Para a app: node scripts/icones-da-app.mjs`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  main().catch((err) => { console.error(err.message || err); process.exit(1); });
}
