// Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).

// A base de dados da escola de exemplo, no navegador, para a conta da administração da demonstração (ligar.js): o
// Postgres em WebAssembly (PGlite, do jsDelivr) com as migrações reais e o instantâneo dos dados (instantaneo.js,
// gerado por scripts/pglite/demonstracao.mjs), guardada no IndexedDB. A primeira vez leva uns segundos a preparar;
// depois abre já pronta, com o que se mudou nela. O PostgREST pequeno (postgrest.js) responde aos pedidos do painel.
//
// O build da demonstração (demo/vite.config.js) põe os dois ficheiros em /assets e o nome deles, com a versão, em
// __ESCOLA_DA_DEMONSTRACAO__: uma escola de exemplo nova (outro build) começa numa base nova e apaga as antigas.
/* global __ESCOLA_DA_DEMONSTRACAO__ */
import { SEPARADOR, importar } from './instantaneo.js';
import { lerCatalogo, responder } from './postgrest.js';

const PGLITE = 'https://cdn.jsdelivr.net/npm/@electric-sql/pglite@0.2.17/dist/index.js';
const ESCOLA = __ESCOLA_DA_DEMONSTRACAO__;
const PREFIXO = 'edu-rede-demonstracao-';
const NOME = `${PREFIXO}${ESCOLA.versao}`;
// O PGlite guarda cada base numa base do IndexedDB com este nome.
const NO_INDEXEDDB = (nome) => `/pglite/${nome}`;

/** Um ficheiro da escola de exemplo, como texto (vem comprimido em gzip; se o servidor já o descomprimiu, também serve). */
async function descarregar(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`Não foi possível descarregar a escola de exemplo (${r.status}).`);
  const bytes = new Uint8Array(await r.arrayBuffer());
  if (bytes[0] !== 0x1f || bytes[1] !== 0x8b) return new TextDecoder().decode(bytes);
  return new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
}

const apagar = (nome) => new Promise((resolve) => {
  const pedido = indexedDB.deleteDatabase(NO_INDEXEDDB(nome));
  pedido.onsuccess = pedido.onerror = pedido.onblocked = () => resolve();
});

async function apagarAsAntigas() {
  if (!indexedDB.databases) return;
  for (const { name } of await indexedDB.databases()) {
    if (name?.startsWith(NO_INDEXEDDB(PREFIXO)) && name !== NO_INDEXEDDB(NOME)) indexedDB.deleteDatabase(name);
  }
}

/**
 * Só um separador de cada vez usa a base: dois a escrever no mesmo IndexedDB estragavam-na. O primeiro fica com ela até
 * fechar (o recarregar da página larga-a antes de a página nova a pedir). Pede-se uma vez por página: se a abertura
 * falhar depois, a tentativa seguinte já a tem.
 */
let comABase = null;
function ficarComABase() {
  if (!navigator.locks) return Promise.resolve(true);
  comABase ||= new Promise((resolve) => {
    navigator.locks.request(NOME, { ifAvailable: true }, (lock) => {
      resolve(!!lock);
      return lock ? new Promise(() => {}) : undefined;
    });
  });
  return comABase;
}

const respirar = () => new Promise((r) => { setTimeout(r, 0); });

async function preparar(db, aoProgredir) {
  aoProgredir({ texto: 'A descarregar a escola de exemplo…', fraccao: 0.05 });
  const [sql, dados] = await Promise.all([descarregar(ESCOLA.migracoes), descarregar(ESCOLA.dados)]);
  const partes = sql.split(SEPARADOR);
  for (const [i, parte] of partes.entries()) {
    await db.exec(parte);
    if (i % 8 === 0) {
      aoProgredir({ texto: 'A criar as tabelas e as regras da escola…', fraccao: 0.1 + (0.6 * i) / partes.length });
      await respirar();
    }
  }
  aoProgredir({ texto: 'A pôr os alunos, as turmas, as notas e os pagamentos…', fraccao: 0.7 });
  await respirar();
  await importar(db, JSON.parse(dados), (f) => aoProgredir({ texto: 'A pôr os alunos, as turmas, as notas e os pagamentos…', fraccao: 0.7 + 0.28 * f }));
  await db.exec(`create schema demonstracao;
    create table demonstracao.pronta (em timestamptz not null default now());
    insert into demonstracao.pronta default values;`);
}

async function abrir(aoProgredir) {
  if (!(await ficarComABase())) {
    throw new Error('O painel da demonstração já está aberto noutro separador: feche-o e recarregue esta página.');
  }
  aoProgredir({ texto: 'A abrir a base de dados da escola…', fraccao: 0.02 });
  const { PGlite } = await import(/* @vite-ignore */ PGLITE);
  apagarAsAntigas().catch(() => {});
  const criar = () => PGlite.create(`idb://${NOME}`, { relaxedDurability: true });
  let db = await criar();
  const { pronta, comecada } = (await db.query(`select
    exists (select 1 from pg_tables where schemaname = 'demonstracao' and tablename = 'pronta') as pronta,
    exists (select 1 from pg_tables where schemaname = 'public') as comecada`)).rows[0];
  if (!pronta) {
    // a preparação ficou a meio (a página fechou-se): começa de novo, numa base vazia
    if (comecada) {
      await db.close();
      await apagar(NOME);
      db = await criar();
    }
    await preparar(db, aoProgredir);
  }
  const catalogo = await lerCatalogo(db);
  aoProgredir({ texto: 'Pronta.', fraccao: 1 });
  return { db, catalogo };
}

let aberta = null;

/** A base aberta (abre-a e, da primeira vez, prepara-a). `aoProgredir({ texto, fraccao })` acompanha. */
export function abrirBase(aoProgredir = () => {}) {
  if (!aberta) {
    aberta = abrir(aoProgredir);
    aberta.catch(() => { aberta = null; });
  }
  return aberta;
}

/** Responde a um pedido do supabase-js (ver postgrest.js) como `conta`, na base da escola. */
export async function responderNaBase(pedido, conta, aoProgredir) {
  const { db, catalogo } = await abrirBase(aoProgredir);
  return responder(db, catalogo, pedido, conta);
}

/** Apaga a base: a próxima abertura volta à escola de exemplo tal como veio. */
export async function recomecar() {
  if (aberta) {
    try { await (await aberta).db.close(); } catch { /* já fechada, ou nunca abriu */ }
    aberta = null;
  }
  await apagar(NOME);
}
