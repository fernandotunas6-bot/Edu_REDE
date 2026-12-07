// Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).

// A app do telemóvel com o endereço e o nome da escola (docs/APPS.md):
//
//   SITE_URL=https://colegio.ao NOME_DA_ESCOLA="Colégio Adventista do Lubango" node scripts/app-da-escola.mjs
//
// A app é uma casca que abre o site publicado. O repositório guarda-a com um marcador
// (https://site-da-escola.invalid, que nunca responde) e o nome de omissão «Colégio Adventista do Huambo»;
// os workflows «App Android» e «App iOS» correm isto antes do `npx cap sync`, com as variáveis
// SITE_URL e NOME_DA_ESCOLA do repositório, e escrevem:
//  · o endereço que a app abre (capacitor.config.json, www/index.html, www/offline.html);
//  · as ligações do site que abrem na app e as palavras-passe partilhadas (AndroidManifest.xml,
//    App.entitlements), para o domínio e o www (um endereço *.pages.dev fica sem o www);
//  · o nome debaixo do ícone (strings.xml, Info.plist) e o da ficha das lojas (fastlane), com os
//    endereços de suporte, do site e da privacidade.
// Sem SITE_URL, ou com um endereço que não é https, pára: uma app que abre o marcador não serve.
// Escreve nos ficheiros do repositório: numa cópia de trabalho, não os guarde no git
// (`git checkout app/mobile` desfaz).

import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/** O endereço guardado no repositório, até a compilação pôr o da escola. */
export const MARCADOR = 'https://site-da-escola.invalid';
/** O nome de omissão (o mesmo de scripts/configurar-auth.sh e do site). */
export const NOME_PADRAO = 'Colégio Adventista do Huambo';
/** A App Store e a Play Store não aceitam um nome maior. */
export const MAX_NOME = 30;

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const APP = path.join(RAIZ, 'app/mobile');

/**
 * O endereço da escola: a origem (sem a barra final) e os domínios das ligações.
 * Recusa o que não é https, com caminho, utilizador ou porta, e o marcador.
 */
export function siteDaEscola(texto) {
  const bruto = String(texto ?? '').trim().replace(/\/+$/, '');
  if (!bruto) throw new Error('Falta o endereço do site da escola (SITE_URL), por exemplo https://colegio.ao.');
  let u;
  try {
    u = new URL(bruto);
  } catch {
    throw new Error(`SITE_URL não é um endereço: ${JSON.stringify(bruto)}.`);
  }
  if (u.protocol !== 'https:') throw new Error(`SITE_URL tem de ser https: ${JSON.stringify(bruto)}.`);
  if (u.username || u.password || u.port || u.search || u.hash || (u.pathname && u.pathname !== '/')) {
    throw new Error(`SITE_URL é só o endereço do site, sem caminho nem porta: ${JSON.stringify(bruto)}.`);
  }
  const host = u.hostname.toLowerCase();
  if (host.endsWith('.invalid') || !host.includes('.') || /^[\d.]+$/.test(host)) {
    throw new Error(`SITE_URL não é o domínio da escola: ${JSON.stringify(bruto)}.`);
  }
  const base = host.replace(/^www\./, '');
  const dominios = base.endsWith('.pages.dev') ? [host] : [base, `www.${base}`];
  return { origem: `https://${host}`, dominios };
}

/** O nome debaixo do ícone e na ficha: o da escola, ou o de omissão. */
export function nomeDaApp(texto) {
  const nome = String(texto ?? '').replace(/\s+/g, ' ').trim();
  if (!nome) return NOME_PADRAO;
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u001f\u007f<>]/.test(nome)) throw new Error('NOME_DA_ESCOLA tem caracteres que não podem ir no nome da app.');
  if ([...nome].length > MAX_NOME) {
    throw new Error(`NOME_DA_ESCOLA tem ${[...nome].length} caracteres; o nome da app vai até ${MAX_NOME} (as lojas recusam mais).`);
  }
  return nome;
}

const xml = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
/** Num <string> do Android, as plicas e as aspas têm barra; o @ e o ? no início também. */
const stringAndroid = (s) => xml(s).replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/"/g, '\\"').replace(/^([@?])/, '\\$1');

function trocar(texto, antes, depois, onde) {
  if (!antes.test(texto)) throw new Error(`app-da-escola: não encontrei o que trocar em ${onde}.`);
  return texto.replace(antes, depois);
}

/** capacitor.config.json: o nome e o endereço que a app abre. */
export function comCapacitor(texto, { origem, nome }) {
  const c = JSON.parse(texto);
  if (!c.server || typeof c.server.url !== 'string') throw new Error('app-da-escola: o capacitor.config.json não tem server.url.');
  c.appName = nome;
  c.server.url = origem;
  return `${JSON.stringify(c, null, 2)}\n`;
}

/** www/index.html: a página que só reencaminha para o site. */
export function comIndex(texto, { origem, nome }) {
  const t = trocar(texto, /window\.location\.replace\('[^']*'\)/, `window.location.replace('${origem}/')`, 'www/index.html');
  return trocar(t, /<title>[^<]*<\/title>/, `<title>${xml(nome)}</title>`, 'www/index.html');
}

/** www/offline.html: para onde volta o «Tentar outra vez». */
export function comOffline(texto, { origem }) {
  return trocar(texto, /var SITE = '[^']*';/, `var SITE = '${origem}/';`, 'www/offline.html');
}

/** AndroidManifest.xml: os domínios do filtro com a verificação (App Links). */
export function comManifesto(texto, { dominios }) {
  const bloco = /(<intent-filter android:autoVerify="true">[\s\S]*?<data android:scheme="https" \/>\n)((?:\s*<data android:host="[^"]*" \/>\n)+)/;
  const m = texto.match(bloco);
  if (!m) throw new Error('app-da-escola: não encontrei as ligações do site no AndroidManifest.xml.');
  const recuo = m[2].match(/^(\s*)/)[1];
  const linhas = dominios.map((d) => `${recuo}<data android:host="${d}" />\n`).join('');
  return texto.replace(bloco, `$1${linhas}`);
}

/** strings.xml: o nome debaixo do ícone e o da janela. */
export function comStrings(texto, { nome }) {
  let t = trocar(texto, /<string name="app_name">[^<]*<\/string>/, `<string name="app_name">${stringAndroid(nome)}</string>`, 'strings.xml');
  t = trocar(t, /<string name="title_activity_main">[^<]*<\/string>/, `<string name="title_activity_main">${stringAndroid(nome)}</string>`, 'strings.xml');
  return t;
}

/** Info.plist: o nome debaixo do ícone no iPhone. */
export function comInfoPlist(texto, { nome }) {
  return trocar(texto, /(<key>CFBundleDisplayName<\/key>\s*<string>)[^<]*(<\/string>)/, `$1${xml(nome)}$2`, 'Info.plist');
}

/** App.entitlements: as ligações e as palavras-passe do site da escola. */
export function comEntitlements(texto, { dominios }) {
  const bloco = /(<key>com\.apple\.developer\.associated-domains<\/key>\s*<array>\n)([\s\S]*?)(\s*<\/array>)/;
  const m = texto.match(bloco);
  if (!m) throw new Error('app-da-escola: não encontrei os domínios associados no App.entitlements.');
  const recuo = (m[2].match(/^([ \t]*)/) || ['', '\t\t'])[1] || '\t\t';
  const linhas = [
    ...dominios.map((d) => `${recuo}<string>applinks:${d}</string>`),
    ...dominios.map((d) => `${recuo}<string>webcredentials:${d}</string>`),
  ].join('\n');
  return texto.replace(bloco, `$1${linhas}$3`);
}

/** Os textos da ficha que dependem da escola: o nome, os direitos e os endereços. */
export function fichaDaEscola({ origem, nome }, ano = new Date().getFullYear()) {
  return {
    'fastlane/metadata/ios/pt-PT/name.txt': nome,
    'fastlane/metadata/ios/copyright.txt': `${ano} ${nome}`,
    'fastlane/metadata/ios/pt-PT/marketing_url.txt': origem,
    'fastlane/metadata/ios/pt-PT/support_url.txt': `${origem}/contact`,
    'fastlane/metadata/ios/pt-PT/privacy_url.txt': `${origem}/privacidade`,
    'fastlane/metadata/android/pt-PT/title.txt': nome,
  };
}

/** Os ficheiros da app e o que se faz a cada um (relativos a app/mobile). */
export const FICHEIROS = {
  'capacitor.config.json': comCapacitor,
  'www/index.html': comIndex,
  'www/offline.html': comOffline,
  'android/app/src/main/AndroidManifest.xml': comManifesto,
  'android/app/src/main/res/values/strings.xml': comStrings,
  'ios/App/App/Info.plist': comInfoPlist,
  'ios/App/App/App.entitlements': comEntitlements,
};

/** Escreve tudo em `pasta` (app/mobile); devolve os ficheiros mudados. */
export function aplicar(pasta, escola) {
  const mudados = [];
  for (const [rel, fazer] of Object.entries(FICHEIROS)) {
    const f = path.join(pasta, rel);
    const antes = readFileSync(f, 'utf8');
    const depois = fazer(antes, escola);
    if (depois !== antes) { writeFileSync(f, depois); mudados.push(rel); }
  }
  for (const [rel, texto] of Object.entries(fichaDaEscola(escola))) {
    writeFileSync(path.join(pasta, rel), `${texto}\n`);
    mudados.push(rel);
  }
  return mudados;
}

function main() {
  const { origem, dominios } = siteDaEscola(process.env.SITE_URL);
  const nome = nomeDaApp(process.env.NOME_DA_ESCOLA);
  const mudados = aplicar(APP, { origem, dominios, nome });
  console.log(`app-da-escola: «${nome}» abre ${origem} (ligações: ${dominios.join(', ')}); ${mudados.length} ficheiros.`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  try {
    main();
  } catch (err) {
    console.error(`::error::${err.message} (docs/APPS.md)`);
    process.exit(1);
  }
}
