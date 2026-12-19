// Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).

// A loja da escola (20261206233000_loja_da_escola), com as migrações reais:
//   PGLITE_MODULE=… node scripts/pglite/loja-da-escola.mjs supabase/migrations
//
// Os dois tipos novos (produto da escola e comestível) entram com o seu prefixo e a sua contagem, um tipo que não existe
// é recusado, e a editora por omissão fica só nos livros: um uniforme já gravado com a editora do gatilho antigo perde-a.
import { freshDb } from './base.mjs';

const dir = process.argv[2];
const MIGRACAO = '20261206233000';

let ok = 0;
let fail = 0;
const check = (name, cond, extra) => {
  if (cond) ok++;
  else { fail++; console.log('FALHOU:', name, extra === undefined ? '' : JSON.stringify(extra)); }
};

// Até à migração anterior: um uniforme gravado pelo gatilho antigo fica com a editora da Livraria.
const db = await freshDb(dir, { upTo: '20261206231000' });
const q = async (s, p = []) => (await db.query(s, p)).rows;
await q(`insert into public.stock_books (title, product_type, price, stock, active) values ('Uniforme antigo', 'uniforme', 9000, 4, true)`);
const [antigo] = await q(`select publisher from public.stock_books where title = 'Uniforme antigo'`);
check('antes: o gatilho antigo dava editora ao uniforme', antigo.publisher === 'Livraria Adventista', antigo);
let recusado = '';
try { await q(`insert into public.stock_books (title, product_type, price) values ('Sumo', 'alimentar', 300)`); } catch (e) { recusado = e.message; }
check('antes: «alimentar» ainda não era um tipo', /stock_books_product_type_check/.test(recusado), recusado);

const db2 = await freshDb(dir);
const q2 = async (s, p = []) => (await db2.query(s, p)).rows;
const novo = async (title, product_type, extra = {}) => (await q2(
  `insert into public.stock_books (title, product_type, price, stock, active, publisher)
   values ($1, $2, $3, 10, true, $4) returning book_code, publisher, language, product_type`,
  [title, product_type, extra.price ?? 500, extra.publisher ?? ''],
))[0];

const sumo = await novo('Sumo de manga 330 ml', 'alimentar', { price: 350 });
const bolacha = await novo('Bolachas de aveia', 'alimentar', { price: 250 });
const agenda = await novo('Agenda escolar com o emblema', 'escola', { price: 3500 });
const livro = await novo('Manual de Matemática 7.ª classe', 'livro', { price: 6000 });
check('o comestível tem o prefixo ALI- e a sua contagem', sumo.book_code === 'ALI-001' && bolacha.book_code === 'ALI-002', [sumo, bolacha]);
check('o produto da escola tem o prefixo ESC-', agenda.book_code === 'ESC-001', agenda);
check('o livro continua com LIV-', livro.book_code.startsWith('LIV-'), livro);
check('o comestível e o produto da escola ficam sem editora nem idioma', sumo.publisher === '' && agenda.publisher === '' && sumo.language === '', [sumo, agenda]);
// Desde 20261219090000_tipo_de_produto_da_escola nenhum produto tem editora por omissão; o livro fica com o idioma.
check('o livro fica com o idioma por omissão e sem editora', livro.publisher === '' && livro.language === 'Português', livro);
const comEditora = await novo('Caderno com editora', 'papelaria', { publisher: 'Papelaria do Huambo' });
check('uma editora escrita fica, em qualquer tipo', comEditora.publisher === 'Papelaria do Huambo', comEditora);

let tipoMau = '';
try { await q2(`insert into public.stock_books (title, product_type, price) values ('Coisa', 'comida', 100)`); } catch (e) { tipoMau = e.message; }
check('um tipo que não existe é recusado', /stock_books_product_type_check/.test(tipoMau), tipoMau);
const [prefixos] = await q2(`select public.product_code_prefix('escola') e, public.product_code_prefix('alimentar') a`);
check('o prefixo de cada tipo novo', prefixos.e === 'ESC-' && prefixos.a === 'ALI-', prefixos);

// A limpeza da editora nos produtos já gravados: corre a migração sobre a base de antes.
const { migrationSql } = await import('./base.mjs');
const { readFileSync, readdirSync } = await import('node:fs');
const ficheiro = readdirSync(dir).find((f) => f.startsWith(MIGRACAO));
await db.exec(migrationSql(readFileSync(`${dir}/${ficheiro}`, 'utf8')));
const [depois] = await q(`select publisher from public.stock_books where title = 'Uniforme antigo'`);
check('o uniforme gravado pelo gatilho antigo perde a editora da Livraria', depois.publisher === '', depois);
await q(`insert into public.stock_books (title, product_type, price) values ('Sumo', 'alimentar', 300)`);
check('e o comestível passa a entrar', (await q(`select count(*)::int n from public.stock_books where product_type = 'alimentar'`))[0].n === 1);

console.log(`loja-da-escola: ${ok} ok, ${fail} falhas`);
if (fail) process.exit(1);
