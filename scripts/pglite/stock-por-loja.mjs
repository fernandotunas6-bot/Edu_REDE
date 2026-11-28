// Livraria Editora Adventista — Desenvolvido por Valentino Canguele · 926 445 277 · valentinocanguele@gmail.com
// © 2026 Valentino Canguele. Todos os direitos reservados. Proibido copiar, alterar ou redistribuir sem autorização escrita do autor.

// Cenários do stock por loja na loja online (migração 20261128160000_stock_por_loja_na_loja_online), com o exemplo do
// dono de 28/11: «O Grande Conflito» com 23 na Catumbela, 12 no Lubango e 3 no Huambo, e um livro que só uma loja tem.
//   PGLITE_MODULE=… node scripts/pglite/stock-por-loja.mjs supabase/migrations
// O que se confere: a quantidade de cada loja (do KanGest, das marcas, ou desconhecida), o levantamento recusado com a
// loja que tem tudo, a entrega que sai da loja que tem tudo, o que fica igual quando não se sabe, e a mudança à mão.
import { freshDb } from './base.mjs';

const dir = process.argv[2];
let ok = 0;
let fail = 0;
const check = (nome, cond, extra) => {
  if (cond) ok++;
  else { fail++; console.log('FALHOU:', nome, extra === undefined ? '' : JSON.stringify(extra)); }
};
const recusa = async (nome, fn, re) => {
  try { await fn(); fail++; console.log('FALHOU (devia recusar):', nome); }
  catch (e) { if (re && !re.test(e.message)) { fail++; console.log('FALHOU (mensagem):', nome, '→', e.message); } else ok++; }
};

const db = await freshDb(dir);
const q = async (s, p = []) => (await db.query(s, p)).rows;
const anonimo = (sql, params = []) => db.transaction(async (tx) => {
  await tx.exec('set local role anon');
  return (await tx.query(sql, params)).rows;
});

// --- as lojas: o Huambo vem das migrações; a Catumbela, o Lubango e o Namibe (sem KanGest) entram aqui -------------
const [huambo] = await q(`select id, name from public.physical_stores where codigo = 'HUA'`);
await q(`update public.physical_stores set active = true, pickup_enabled = true where id = $1`, [huambo.id]);
const loja = async (name, province) =>
  (await q(`insert into public.physical_stores (name, province, address, active, pickup_enabled) values ($1, $2, $1, true, true) returning id, name`, [name, province]))[0];
const catumbela = await loja('Livraria Adventista — Catumbela', 'Benguela');
const lubango = await loja('Livraria Adventista — Lubango', 'Huíla');
const namibe = await loja('Livraria Adventista — Namibe', 'Namibe');
const posto = async (store, nome, sinc = 'now()') =>
  (await q(`insert into public.kangest_postos (nome, store_id, estado, emparelhado_em, ultima_sinc) values ($1, $2, 'activo', now(), ${sinc}) returning id`, [nome, store.id]))[0].id;
const pHua = await posto(huambo, 'Loja do Huambo');
const pCat = await posto(catumbela, 'Loja da Catumbela');
const pLub = await posto(lubango, 'Loja do Lubango');
const stock = (postoId, store, ref, n) =>
  q(`insert into public.kangest_stock (ligacao, referencia, armazem_id, quantidade, reservado, disponivel, online, store_id)
     values ($1, $2, 1, $3, 0, $3, true, $4)`, [`posto:${postoId}`, ref, n, store.id]);
const livro = async (title, ref) =>
  (await q(`insert into public.stock_books (title, book_code, price, stock, active, kigest_ref) values ($1, $2, 6500, 100, true, $3) returning id, title`, [title, `LIV-${ref}`, ref]))[0];

const gc = await livro('O Grande Conflito', 'GC-1');
await stock(pCat, catumbela, 'GC-1', 23);
await stock(pLub, lubango, 'GC-1', 12);
await stock(pHua, huambo, 'GC-1', 3);
const desejado = await livro('O Desejado de Todas as Nações', 'DTN-1');
await stock(pLub, lubango, 'DTN-1', 4);
await stock(pCat, catumbela, 'DTN-1', 0);
await stock(pHua, huambo, 'DTN-1', 0);

// --- a quantidade de cada loja, como a página do produto a lê -------------------------------------------------------
const disp = await anonimo(`select store_id, book_id, quantidade, mais_de_20 from public.disponibilidade_por_loja($1)`, [[gc.id, desejado.id]]);
const de = (store, book) => disp.find((d) => d.store_id === store.id && d.book_id === book.id);
check('a Catumbela tem «mais de 20» (até 20 à vista)', de(catumbela, gc)?.quantidade === 20 && de(catumbela, gc)?.mais_de_20 === true, de(catumbela, gc));
check('o Lubango tem 12 e o Huambo 3', de(lubango, gc)?.quantidade === 12 && de(huambo, gc)?.quantidade === 3, disp);
check('o Namibe (sem KanGest nem marcas) não sabe', de(namibe, gc) && de(namibe, gc).quantidade === null, de(namibe, gc));
check('só o Lubango tem «O Desejado»', de(lubango, desejado)?.quantidade === 4 && de(catumbela, desejado)?.quantidade === 0 && de(huambo, desejado)?.quantidade === 0, disp);

// --- as encomendas, como as cria o checkout (o gatilho escolhe a loja) -------------------------------------------
let n = 0;
const encomenda = async ({ itens, metodo = 'delivery', levantar = null, provincia = 'Huambo' }) =>
  (await q(`insert into public.orders (order_number, customer_email, customer_name, items, total, shipping_method, pickup_store, delivery_province)
            values ($1, 'cliente@x.ao', 'Maria', $2::jsonb, 10000, $3, $4, $5) returning id, store_id`,
  [`ENC-${++n}`, JSON.stringify(itens.map(([b, quantity]) => ({ book_id: b.id, title: b.title, quantity }))), metodo, levantar, provincia]))[0];

// levantamento
await recusa('levantar 5 no Huambo, que só tem 3: recusado, a dizer que a Catumbela tem tudo',
  () => encomenda({ itens: [[gc, 5]], metodo: 'pickup', levantar: huambo.name }),
  /Huambo não tem: «O Grande Conflito» \(só tem 3, pediu 5\)\. A Livraria Adventista — Catumbela tem tudo/);
let o = await encomenda({ itens: [[gc, 3]], metodo: 'pickup', levantar: huambo.name });
check('levantar 3 no Huambo entra, na loja do Huambo', o.store_id === huambo.id, o);
await recusa('levantar «O Desejado» na Catumbela, que não o tem: recusado, a dizer que o Lubango tem',
  () => encomenda({ itens: [[desejado, 1]], metodo: 'pickup', levantar: catumbela.name }),
  /Catumbela não tem: «O Desejado de Todas as Nações»\. A Livraria Adventista — Lubango tem tudo/);
o = await encomenda({ itens: [[gc, 2]], metodo: 'pickup', levantar: namibe.name });
check('levantar no Namibe, que não tem dados, entra como antes', o.store_id === namibe.id, o);

// entrega
o = await encomenda({ itens: [[gc, 2]], provincia: 'Huambo' });
check('entregar 2 no Huambo sai do Huambo (tem 3)', o.store_id === huambo.id, o);
o = await encomenda({ itens: [[gc, 5]], provincia: 'Huambo' });
check('entregar 5 no Huambo sai da Catumbela (tem tudo, e mais)', o.store_id === catumbela.id, o);
o = await encomenda({ itens: [[gc, 2], [desejado, 1]], provincia: 'Huambo' });
check('«O Grande Conflito» e «O Desejado» juntos saem do Lubango, a única que tem os dois', o.store_id === lubango.id, o);
o = await encomenda({ itens: [[gc, 30]], provincia: 'Huambo' });
check('30 de uma vez (nenhuma loja tem tudo): fica a da província, para a equipa resolver', o.store_id === huambo.id, o);

// as encomendas que o posto ainda não emitiu contam contra a loja
await q(`insert into public.kangest_fila (order_id, accao, estado, posto_id) values ($1, 'ne', 'pendente', $2)`, [(await encomenda({ itens: [[gc, 2]], provincia: 'Huambo' })).id, pHua]);
const [h] = await anonimo(`select quantidade from public.disponibilidade_por_loja($1) where store_id = $2`, [[gc.id], huambo.id]);
check('as 2 que o posto do Huambo ainda não emitiu saem das 3: fica 1', h?.quantidade === 1, h);

// um posto sem sincronizar há mais de 24 horas deixa de contar: não se sabe
await q(`update public.kangest_postos set ultima_sinc = now() - interval '2 days' where id = $1`, [pLub]);
const [l] = await anonimo(`select quantidade from public.disponibilidade_por_loja($1) where store_id = $2`, [[gc.id], lubango.id]);
check('o Lubango sem sincronizar há 2 dias: não se sabe (não 12)', l && l.quantidade === null, l);

// uma loja sem KanGest que marcou «não temos» não deixa levantar
await q(`insert into public.store_stock (store_id, book_id, available, updated) values ($1, $2, false, now())`, [namibe.id, desejado.id]);
await recusa('o Namibe marcou «não temos»: levantar lá é recusado',
  () => encomenda({ itens: [[desejado, 1]], metodo: 'pickup', levantar: namibe.name }), /Namibe não tem/);

// a equipa muda a loja à mão: nunca é recusado
o = await encomenda({ itens: [[gc, 1]], metodo: 'pickup', levantar: catumbela.name });
await q(`update public.orders set pickup_store = $2 where id = $1`, [o.id, huambo.name]);
const [mudada] = await q(`select store_id from public.orders where id = $1`, [o.id]);
check('a mudança à mão no painel passa, e a encomenda fica no Huambo', mudada.store_id === huambo.id, mudada);

// as funções internas não se chamam de fora
await recusa('o anónimo não lê a quantidade exacta', () => anonimo(`select private.stock_na_loja($1, $2)`, [huambo.id, gc.id]), /permission denied/);

console.log(`stock-por-loja: ${ok} ok, ${fail} falhas`);
process.exit(fail ? 1 : 0);
