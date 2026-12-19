// Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).

// Sem a Livraria, 2.º corte (20261219090000_tipo_de_produto_da_escola), com as migrações reais:
//   PGLITE_MODULE=… node scripts/pglite/tipo-de-produto-da-escola.mjs supabase/migrations
//
// O catálogo da Livraria que as migrações antigas trazem fica inactivo e os produtos da escola ficam como estavam; um
// produto novo sem tipo é um produto da escola, sem editora; um manual fica com a língua «Português» e sem editora por
// omissão; os tipos antigos continuam aceites; e nenhum produto fica com edição digital.
import { readFileSync, readdirSync } from 'node:fs';
import { freshDb, migrationSql } from './base.mjs';

const dir = process.argv[2];
let ok = 0;
let fail = 0;
const check = (name, cond, extra) => {
  if (cond) ok++;
  else { fail++; console.log('FALHOU:', name, extra === undefined ? '' : JSON.stringify(extra)); }
};

const ficheiro = readdirSync(dir).find((f) => f.startsWith('20261219090000'));
const db = await freshDb(dir, { upTo: '20261214090000' });
const q = async (s, p = []) => (await db.query(s, p)).rows;

const [antes] = await q(`select count(*) filter (where active)::int activos, count(*)::int todos from public.stock_books`);
check('antes: o catálogo da Livraria vinha activo', antes.activos > 200, antes);

// Os produtos que a escola já tinha posto na loja.
await q(`insert into public.stock_books (title, product_type, price, stock, active, publisher)
         values ('Uniforme de Educação Física', 'uniforme', 9000, 10, true, ''),
                ('Manual de Matemática 7.ª classe', 'livro', 6500, 10, true, 'Texto Editores'),
                ('Sumo de manga', 'alimentar', 350, 10, true, '')`);
// E um produto antigo com edição digital, no produto e numa variante.
await q(`insert into public.stock_books (title, product_type, price, stock, active, publisher, digital, versions)
         values ('Lição em PDF', 'revista', 500, 0, true, 'Livraria Adventista', true,
                 '[{"title": "Impressa", "stock": 3}, {"title": "PDF", "digital": true}]'::jsonb)`);

await db.exec(migrationSql(readFileSync(`${dir}/${ficheiro}`, 'utf8')));

const activos = await q(`select title from public.stock_books where active order by title`);
check('depois: só os produtos da escola ficam activos', JSON.stringify(activos.map((r) => r.title))
  === JSON.stringify(['Manual de Matemática 7.ª classe', 'Sumo de manga', 'Uniforme de Educação Física']), activos);
const [inactivos] = await q(`select count(*)::int n, count(*) filter (where featured)::int destaque from public.stock_books where not active`);
// O catálogo que as migrações trazem e a lição em PDF.
check('o catálogo da Livraria fica (inactivo, sem destaque)', inactivos.n === antes.todos + 1 && inactivos.destaque === 0, inactivos);

const [pdf] = await q(`select digital, versions from public.stock_books where title = 'Lição em PDF'`);
check('nenhum produto fica com edição digital', pdf.digital === false && pdf.versions.length === 2
  && pdf.versions[0].title === 'Impressa' && pdf.versions[0].stock === 3 && pdf.versions[1].title === 'PDF'
  && pdf.versions.every((v) => !('digital' in v)), pdf);
const [digitais] = await q(`select count(*)::int n from public.stock_books
                            where digital or (jsonb_typeof(versions) = 'array' and versions::text like '%"digital"%')`);
check('nem no catálogo antigo', digitais.n === 0, digitais);

const [semTipo] = await q(`insert into public.stock_books (title, price, stock) values ('Agenda escolar', 1500, 5)
                           returning product_type, book_code, publisher, language`);
check('um produto sem tipo é um produto da escola, sem editora', semTipo.product_type === 'escola'
  && /^ESC-\d{3}$/.test(semTipo.book_code) && semTipo.publisher === '' && semTipo.language === '', semTipo);

const [tipoVazio] = await q(`insert into public.stock_books (title, product_type, price) values ('Caneta', '  ', 100) returning product_type`);
check('um tipo em branco também passa a produto da escola', tipoVazio.product_type === 'escola', tipoVazio);

const [manual] = await q(`insert into public.stock_books (title, product_type, price) values ('Manual de Português', 'livro', 6000)
                          returning publisher, language, book_code`);
check('um manual fica em português e sem editora por omissão', manual.publisher === '' && manual.language === 'Português'
  && /^LIV-\d{3}$/.test(manual.book_code), manual);

const [uniforme] = await q(`insert into public.stock_books (title, product_type, price) values ('Bata', 'uniforme', 4000) returning publisher, language`);
check('um uniforme não tem editora nem língua', uniforme.publisher === '' && uniforme.language === '', uniforme);

let recusado = '';
try { await q(`insert into public.stock_books (title, product_type, price) values ('Bíblia', 'biblia', 9000)`); } catch (e) { recusado = e.message; }
check('os tipos antigos continuam aceites (para o histórico)', recusado === '', recusado);

const [omissao] = await q(`select column_default d from information_schema.columns
                           where table_schema = 'public' and table_name = 'stock_books' and column_name = 'product_type'`);
check('o tipo por omissão da coluna é «escola»', /'escola'/.test(omissao.d), omissao);

console.log(`tipo-de-produto-da-escola: ${ok} ok, ${fail} falhas`);
if (fail) process.exit(1);
