// Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).

// Os recibos do KanGest no site, um a um (migração 20261206220000_kangest_recibos), com as migrações reais:
//   PGLITE_MODULE=… node scripts/pglite/kangest-recibos.mjs supabase/migrations
// Instruções em base.mjs e em docs/GESTAO-ESCOLAR.md §8.
import { freshDb } from './base.mjs';

const dir = process.argv[2];
let ok = 0;
let fail = 0;
const check = (name, cond, extra) => {
  if (cond) ok++;
  else { fail++; console.log('FALHOU:', name, extra === undefined ? '' : JSON.stringify(extra)); }
};
const raises = async (name, fn, re) => {
  try { await fn(); fail++; console.log('FALHOU (devia recusar):', name); }
  catch (e) { if (re && !re.test(e.message)) { fail++; console.log('FALHOU (mensagem):', name, '→', e.message); } else ok++; }
};

const db = await freshDb(dir);
const q = async (s, p = []) => (await db.query(s, p)).rows;
const como = (role, sub, email, sql, params = []) => db.transaction(async (tx) => {
  await tx.query(`select set_config('request.jwt.claim.role', $1, true), set_config('request.jwt.claim.sub', $2, true),
                         set_config('request.jwt.claim.email', $3, true), set_config('request.headers', '{}', true)`, [role, sub || '', email || '']);
  await tx.exec(`set local role ${role}`);
  return (await tx.query(sql, params)).rows;
});
const user = async (email, role = 'member', permissions = {}) => {
  const [u] = await q(`insert into auth.users (email, email_confirmed_at) values ($1, now()) returning id`, [email]);
  await q(`update public.profiles set role = $2, permissions = $3::jsonb where id = $1`, [u.id, role, JSON.stringify(permissions)]);
  return { id: u.id, email };
};
const as = (u, sql, params) => como('authenticated', u.id, u.email, sql, params);
const tesouraria = await user('tesouraria@escola.ao', 'manager', { escola_tesouraria: true });

const [posto] = await q(`insert into public.kangest_postos (nome, estado, emparelhado_em) values ('Secretaria', 'activo', now()) returning id`);
const enviar = async (itens) => (await q(`select public.kangest_escola_do_posto($1, $2::jsonb) as r`, [posto.id, JSON.stringify(itens)]))[0].r;
const porId = (r) => Object.fromEntries(r.map((x) => [`${x.tipo}:${x.id}`, x]));
await raises('um posto que não manda na escola é recusado, mesmo só com recibos', () => enviar([{ tipo: 'recibo', id: 1 }]), /não manda na escola/);
await q(`select public.kangest_posto_manda_escola($1, true)`, [posto.id]);

// 1. Dois irmãos, as propinas, e um recibo que paga as duas ---------------------------------------------
const MAE = { id: 500, nome: 'Maria Ngola', telefone: '923456789', parentesco: 'Mãe' };
const r1 = await enviar([
  { tipo: 'ano', id: 1, designacao: '2026/2027', inicio: '2026-09-01', fim: '2027-07-01', corrente: true },
  { tipo: 'turma', id: 10, ano_id: 1, classe: '7.ª classe', turma: 'A' },
  { tipo: 'aluno', id: 100, processo: '2026/0001', nome: 'Pedro Ngola', estado: 'ACTIVO', encarregado: MAE },
  { tipo: 'aluno', id: 101, processo: '2026/0002', nome: 'Ana Ngola', estado: 'ACTIVO', encarregado: MAE },
  { tipo: 'matricula', id: 1000, aluno_id: 100, turma_id: 10, ano_id: 1, data: '2026-08-20', estado: 'ACTIVA' },
  { tipo: 'matricula', id: 1001, aluno_id: 101, turma_id: 10, ano_id: 1, data: '2026-08-20', estado: 'ACTIVA' },
  { tipo: 'cobranca', id: 7000, aluno_id: 100, matricula_id: 1000, categoria: 'propina', numero: 'FT A/1', mes: '2026-09', total: 1500000, pendente: 0, vencimento: '2026-09-10' },
  { tipo: 'cobranca', id: 7001, aluno_id: 101, matricula_id: 1001, categoria: 'propina', numero: 'FT A/2', mes: '2026-09', total: 1500000, pendente: 500000, vencimento: '2026-09-10' },
  { tipo: 'cobranca', id: 7002, aluno_id: 100, categoria: 'emolumento', numero: 'FR A/1', descricao: 'Declaração de matrícula', total: 200000, pendente: 0, vencimento: '2026-09-05' },
  { tipo: 'recibo', id: 8000, numero: 'RC A/1', data: '2026-09-08T10:15:00', metodo: 'transferencia', anulado: false,
    linhas: [{ cobranca_id: 7000, valor: 1500000 }, { cobranca_id: 7001, valor: 1000000 }] },
  { tipo: 'recibo', id: 7002, numero: 'FR A/1', data: '2026-09-05T09:00:00', metodo: 'numerario', linhas: [{ cobranca_id: 7002, valor: 200000 }] },
  { tipo: 'recibo', id: 8001, numero: 'RC A/2', data: '2026-09-09T08:00:00', metodo: 'numerario', linhas: [{ cobranca_id: 7999, valor: 100 }] },
  { tipo: 'recibo', id: 8002, numero: 'RC A/3', linhas: [] },
  { tipo: 'recibo', id: 8003, numero: '', linhas: [{ cobranca_id: 7000, valor: 100 }] },
  { tipo: 'recibo', id: 8004, numero: 'RC A/4', metodo: 'cheque', linhas: [{ cobranca_id: 7000, valor: 0 }] },
]);
check('as respostas vêm pela ordem dos registos', r1.map((x) => `${x.tipo}:${x.id}`).join(' ') ===
  'ano:1 turma:10 aluno:100 aluno:101 matricula:1000 matricula:1001 cobranca:7000 cobranca:7001 cobranca:7002 recibo:8000 recibo:7002 recibo:8001 recibo:8002 recibo:8003 recibo:8004', r1);
const p1 = porId(r1);
check('o recibo das facturas que chegaram na mesma volta entra', p1['recibo:8000']?.estado === 'feita', p1['recibo:8000']);
const rc1 = await q(`select a.nome, p.recibo, p.valor::float, p.metodo, p.origem, p.anulado,
                            to_char(p.recebido_em at time zone 'Africa/Luanda', 'YYYY-MM-DD HH24:MI') as quando,
                            (select json_agg(json_build_object('f', c.kangest_numero, 'v', pc.valor::float)) from public.pagamento_cobrancas pc
                               join public.cobrancas c on c.id = pc.cobranca_id where pc.pagamento_id = p.id) as linhas
                       from public.pagamentos_escolares p join public.alunos a on a.id = p.aluno_id where p.kangest_id = 8000 order by a.nome`);
check('um recibo por irmão, com o mesmo número e a parte de cada um', rc1.length === 2
  && rc1[0].nome === 'Ana Ngola' && rc1[0].recibo === 'RC A/1' && rc1[0].valor === 10000
  && rc1[1].nome === 'Pedro Ngola' && rc1[1].recibo === 'RC A/1' && rc1[1].valor === 15000, rc1);
check('com a hora de Luanda, a forma de pagamento e a origem', rc1.every((r) => r.quando === '2026-09-08 10:15' && r.metodo === 'transferencia' && r.origem === 'kangest' && !r.anulado), rc1);
check('as linhas dizem que factura pagou', JSON.stringify(rc1[0].linhas) === JSON.stringify([{ f: 'FT A/2', v: 10000 }]) && JSON.stringify(rc1[1].linhas) === JSON.stringify([{ f: 'FT A/1', v: 15000 }]), rc1);
const [c7001] = await q(`select valor_pago::float, estado from public.cobrancas where kangest_id = 7001`);
check('o que está pago continua a vir da factura (as linhas não somam outra vez)', c7001?.valor_pago === 10000 && c7001.estado === 'parcial', c7001);
check('a factura-recibo de um emolumento é o seu próprio recibo', p1['recibo:7002']?.estado === 'feita', p1['recibo:7002']);
const [fr] = await q(`select recibo, valor::float, metodo from public.pagamentos_escolares where kangest_id = 7002`);
check('a FR fica com o número dela, paga em numerário', fr?.recibo === 'FR A/1' && fr.valor === 2000 && fr.metodo === 'numerario', fr);
check('um recibo de uma factura que ainda não chegou espera', p1['recibo:8001']?.estado === 'espera', p1['recibo:8001']);
check('um recibo sem facturas é recusado', p1['recibo:8002']?.estado === 'recusada', p1['recibo:8002']);
check('um recibo sem número é recusado', p1['recibo:8003']?.estado === 'recusada', p1['recibo:8003']);
check('um recibo sem valores é recusado', p1['recibo:8004']?.estado === 'recusada', p1['recibo:8004']);

// 2. Outra vez o mesmo, e depois anulado no KanGest -----------------------------------------------------
const RC1 = { tipo: 'recibo', id: 8000, numero: 'RC A/1', data: '2026-09-08T10:15:00', metodo: 'transferencia',
  linhas: [{ cobranca_id: 7000, valor: 1500000 }, { cobranca_id: 7001, valor: 1000000 }] };
await enviar([RC1]);
const [{ n }] = await q(`select count(*)::int as n from public.pagamentos_escolares where kangest_id = 8000`);
check('mandado outra vez, não se duplica', n === 2, n);
await raises('a tesouraria do site não anula um recibo do KanGest', () => as(tesouraria, `select public.escola_anular_pagamento(id, 'pagou em dobro') from public.pagamentos_escolares where kangest_id = 8000 limit 1`), /anula-se lá/);
await raises('nem o muda à mão', () => q(`update public.pagamentos_escolares set valor = 1 where kangest_id = 8000`), /vem do KanGest/);
await enviar([{ ...RC1, anulado: true, motivo: 'Transferência devolvida pelo banco.' },
  { tipo: 'cobranca', id: 7000, aluno_id: 100, matricula_id: 1000, categoria: 'propina', numero: 'FT A/1', mes: '2026-09', total: 1500000, pendente: 1500000, vencimento: '2026-09-10' }]);
const anul = await q(`select anulado, motivo_anulacao, anulado_em is not null as em from public.pagamentos_escolares where kangest_id = 8000`);
check('anulado no KanGest, fica anulado no site, com o motivo', anul.length === 2 && anul.every((a) => a.anulado && a.motivo_anulacao === 'Transferência devolvida pelo banco.' && a.em), anul);
const [c7000] = await q(`select valor_pago::float, estado from public.cobrancas where kangest_id = 7000`);
check('e a factura volta a dever (vem da factura)', c7000?.valor_pago === 0 && c7000.estado === 'por_pagar', c7000);
const [{ n: auditados }] = await q(`select count(*)::int as n from public.security_audit_log where table_name = 'pagamentos_escolares' and summary like 'Recibo RC A/1 do KanGest anulado lá%'`);
check('a anulação fica no registo de segurança (uma por aluno)', auditados === 2, auditados);

// 3. Um aluno que sai do recibo sai do site; os recibos do site continuam com número único --------------------------
await enviar([{ tipo: 'recibo', id: 8000, numero: 'RC A/1', metodo: 'transferencia', anulado: true, linhas: [{ cobranca_id: 7000, valor: 1500000 }] }]);
const [{ n: ficam }] = await q(`select count(*)::int as n from public.pagamentos_escolares where kangest_id = 8000`);
check('o recibo do aluno que saiu dele sai do site', ficam === 1, ficam);
await raises('dois recibos do site com o mesmo número continuam proibidos', () => q(`
  with a as (select id from public.alunos where kangest_id = 100)
  insert into public.pagamentos_escolares (recibo, aluno_id, valor, metodo) select 'REC-2026-000001', id, 1, 'numerario' from a
  union all select 'REC-2026-000001', id, 1, 'numerario' from a`), /duplicate|unique/);
const lidos = await as(tesouraria, `select recibo from public.pagamentos_escolares where origem = 'kangest' order by recibo`);
check('a tesouraria lê os recibos do KanGest', lidos.map((r) => r.recibo).join(',') === 'FR A/1,RC A/1', lidos);

// 4. Com o KanGest desligado, o site volta a mandar nos recibos que já chegaram ----------------------------------
await q(`select public.kangest_posto_manda_escola($1, false)`, [posto.id]);
await as(tesouraria, `select public.escola_anular_pagamento(id, 'emitido por engano') from public.pagamentos_escolares where kangest_id = 7002`);
const [frAnulada] = await q(`select anulado from public.pagamentos_escolares where kangest_id = 7002`);
check('com o KanGest desligado, a tesouraria anula um recibo que veio dele', frAnulada?.anulado === true, frAnulada);

console.log(`kangest-recibos: ${ok} certos, ${fail} falhados`);
process.exit(fail ? 1 : 0);
