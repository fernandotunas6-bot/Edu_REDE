// Livraria Editora Adventista — Desenvolvido por Valentino Canguele · 926 445 277 · valentinocanguele@gmail.com
// © 2026 Valentino Canguele. Todos os direitos reservados. Proibido copiar, alterar ou redistribuir sem autorização escrita do autor.

// Cenários do stock por loja na loja online (migrações 20261128160000_stock_por_loja_na_loja_online e
// 20261128170000_transferencias_entre_lojas), com o exemplo do dono de 28/11: «O Grande Conflito» com 23 na Catumbela,
// 12 no Lubango e 3 no Huambo, e um livro que só uma loja tem.
//   PGLITE_MODULE=… node scripts/pglite/stock-por-loja.mjs supabase/migrations
// O que se confere: a quantidade de cada loja (do KanGest, das marcas, ou desconhecida); o levantamento que recebe por
// transferência o que falta; a entrega que sai da loja que tem tudo ou se junta por transferência na da província; o
// que só se recusa quando as lojas juntas não chegam; os passos da transferência; o cancelamento; e a mudança à mão.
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
const como = (sub, sql, params = []) => db.transaction(async (tx) => {
  await tx.query(`select set_config('request.jwt.claim.role', 'authenticated', true), set_config('request.jwt.claim.sub', $1, true),
                         set_config('request.headers', '{}', true)`, [sub || '']);
  await tx.exec('set local role authenticated');
  return (await tx.query(sql, params)).rows;
});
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
// como na produção, cada posto emite as encomendas da sua loja: elas entram na fila do KanGest e contam contra a loja
const posto = async (store, nome, sinc = 'now()') =>
  (await q(`insert into public.kangest_postos (nome, store_id, estado, emparelhado_em, ultima_sinc, emitir_encomendas) values ($1, $2, 'activo', now(), ${sinc}, true) returning id`, [nome, store.id]))[0].id;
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

// --- as encomendas, como as cria o checkout (os gatilhos escolhem a loja e pedem as transferências) -------------
let n = 0;
const encomenda = async ({ itens, metodo = 'delivery', levantar = null, provincia = 'Huambo' }) =>
  (await q(`insert into public.orders (order_number, customer_email, customer_name, items, total, shipping_method, pickup_store, delivery_province)
            values ($1, 'cliente@x.ao', 'Maria', $2::jsonb, 10000, $3, $4, $5) returning id, store_id`,
  [`ENC-${++n}`, JSON.stringify(itens.map(([b, quantity]) => ({ book_id: b.id, title: b.title, quantity }))), metodo, levantar, provincia]))[0];
const transferencias = async (orderId) =>
  q(`select book_id, quantidade, de_loja, para_loja, estado from public.stock_transferencias where order_id = $1 order by quantidade desc`, [orderId]);
const quanto = async (store, book) =>
  (await anonimo(`select quantidade from public.disponibilidade_por_loja($1) where store_id = $2`, [[book.id], store.id]))[0]?.quantidade;

// levantamento de 5 no Huambo, que só tem 3: entra, e os 2 que faltam vêm da Catumbela (a que tem mais)
let o = await encomenda({ itens: [[gc, 5]], metodo: 'pickup', levantar: huambo.name });
let t = await transferencias(o.id);
check('levantar 5 no Huambo (tem 3) entra, na loja do Huambo', o.store_id === huambo.id, o);
check('os 2 que faltam vêm da Catumbela, por transferência pedida', t.length === 1 && t[0].quantidade === 2 && t[0].de_loja === catumbela.id && t[0].para_loja === huambo.id && t[0].estado === 'pedida', t);
check('o Huambo fica com 0 à venda (3 + 2 a chegar − 5 da encomenda)', (await quanto(huambo, gc)) === 0);
check('a Catumbela fica com 21 à venda (23 − 2 a sair): «mais de 20»', (await anonimo(`select quantidade, mais_de_20 from public.disponibilidade_por_loja($1) where store_id = $2`, [[gc.id], catumbela.id]))[0]?.mais_de_20 === true);

// «O Desejado», que só o Lubango tem, levantado na Catumbela: vem 1 do Lubango
o = await encomenda({ itens: [[desejado, 1]], metodo: 'pickup', levantar: catumbela.name });
t = await transferencias(o.id);
check('levantar «O Desejado» na Catumbela (não tem) entra, com 1 do Lubango', o.store_id === catumbela.id && t.length === 1 && t[0].de_loja === lubango.id && t[0].quantidade === 1, t);

// entregas
o = await encomenda({ itens: [[gc, 5]], provincia: 'Huambo' });
check('entregar 5 no Huambo (agora com 0) sai da Catumbela, que tem tudo: um envio, sem transferência', o.store_id === catumbela.id && (await transferencias(o.id)).length === 0, o);
o = await encomenda({ itens: [[gc, 2], [desejado, 1]], provincia: 'Huambo' });
check('os dois livros juntos saem do Lubango, a única que tem os dois', o.store_id === lubango.id && (await transferencias(o.id)).length === 0, o);
// a Catumbela tem 16 e o Lubango 10: ninguém tem 20, e juntam-se no Huambo (16 + 4)
o = await encomenda({ itens: [[gc, 20]], provincia: 'Huambo' });
t = await transferencias(o.id);
check('20 de uma vez (nenhuma loja tem tudo): juntam-se no Huambo, a da província', o.store_id === huambo.id, o);
check('… com 16 da Catumbela e 4 do Lubango', t.length === 2 && t[0].de_loja === catumbela.id && t[0].quantidade === 16 && t[1].de_loja === lubango.id && t[1].quantidade === 4, t);
// já não há para mais 30: fica na loja da província, sem transferências, para a equipa resolver
o = await encomenda({ itens: [[gc, 30]], provincia: 'Huambo' });
check('30 que nem as lojas juntas têm: fica na loja da província, sem transferências', o.store_id === huambo.id && (await transferencias(o.id)).length === 0, o);
await recusa('levantar 50 no Lubango, que nem as lojas juntas têm: recusado',
  () => encomenda({ itens: [[gc, 50]], metodo: 'pickup', levantar: lubango.name }), /Lubango não tem: «O Grande Conflito».*Nem juntando as outras lojas/);

// uma loja sem dados fica como antes; uma que marcou «não temos» recebe por transferência
o = await encomenda({ itens: [[gc, 2]], metodo: 'pickup', levantar: namibe.name });
check('levantar no Namibe, que não tem dados, entra como antes, sem transferências', o.store_id === namibe.id && (await transferencias(o.id)).length === 0, o);
await q(`insert into public.store_stock (store_id, book_id, available, updated) values ($1, $2, false, now())`, [namibe.id, desejado.id]);
o = await encomenda({ itens: [[desejado, 1]], metodo: 'pickup', levantar: namibe.name });
t = await transferencias(o.id);
check('o Namibe marcou «não temos» em «O Desejado»: vem do Lubango', t.length === 1 && t[0].de_loja === lubango.id && t[0].para_loja === namibe.id, t);

// os passos da transferência, pela equipa
const [admin] = await q(`insert into auth.users (email, email_confirmed_at) values ('admin@x.ao', now()) returning id`);
await q(`update public.profiles set role = 'admin' where id = $1`, [admin.id]);
const [membro] = await q(`insert into auth.users (email, email_confirmed_at) values ('membro@x.ao', now()) returning id`);
const [tr] = await q(`select id from public.stock_transferencias where para_loja = $1 and estado = 'pedida' limit 1`, [namibe.id]);
check('a equipa vê as transferências', (await como(admin.id, `select count(*)::int n from public.stock_transferencias`))[0].n >= 5);
check('o cliente não as vê', (await como(membro.id, `select count(*)::int n from public.stock_transferencias`))[0].n === 0);
await recusa('o cliente não as marca', () => como(membro.id, `select public.stock_transferencia_marcar($1, 'enviada')`, [tr.id]), /Sem permissão/);
await recusa('pedida não passa directamente a recebida', () => como(admin.id, `select public.stock_transferencia_marcar($1, 'recebida')`, [tr.id]), /não passa a/);
await como(admin.id, `select public.stock_transferencia_marcar($1, 'enviada')`, [tr.id]);
await como(admin.id, `select public.stock_transferencia_marcar($1, 'recebida')`, [tr.id]);
const [feita] = await q(`select estado, enviado_em is not null enviada, recebido_em is not null recebida, actualizado_por from public.stock_transferencias where id = $1`, [tr.id]);
check('enviada e depois recebida, com as horas e quem marcou', feita.estado === 'recebida' && feita.enviada && feita.recebida && feita.actualizado_por === admin.id, feita);

// uma encomenda cancelada cancela as transferências que ainda não saíram, e a loja de origem volta a ter os livros
const antes = await quanto(lubango, desejado);
const [comT] = await q(`select order_id from public.stock_transferencias where de_loja = $1 and book_id = $2 and estado = 'pedida' limit 1`, [lubango.id, desejado.id]);
await q(`update public.orders set status = 'cancelled' where id = $1`, [comT.order_id]);
check('cancelada a encomenda, a transferência fica cancelada', (await q(`select estado from public.stock_transferencias where order_id = $1`, [comT.order_id])).every((x) => x.estado === 'cancelada'));
check('e o Lubango volta a ter esse livro à venda', (await quanto(lubango, desejado)) === antes + 1, { antes, depois: await quanto(lubango, desejado) });

// um posto sem sincronizar há mais de 24 horas deixa de contar: não se sabe
await q(`update public.kangest_postos set ultima_sinc = now() - interval '2 days' where id = $1`, [pLub]);
check('o Lubango sem sincronizar há 2 dias: não se sabe', (await quanto(lubango, gc)) === null);

// a equipa muda a loja à mão: nunca é recusado
o = await encomenda({ itens: [[gc, 1]], metodo: 'pickup', levantar: namibe.name });
await q(`update public.orders set pickup_store = $2 where id = $1`, [o.id, huambo.name]);
check('a mudança à mão no painel passa', (await q(`select store_id from public.orders where id = $1`, [o.id]))[0].store_id === huambo.id);

// as funções internas não se chamam de fora
await recusa('o anónimo não lê a quantidade exacta', () => anonimo(`select private.stock_na_loja($1, $2)`, [huambo.id, gc.id]), /permission denied/);

console.log(`stock-por-loja: ${ok} ok, ${fail} falhas`);
process.exit(fail ? 1 : 0);
