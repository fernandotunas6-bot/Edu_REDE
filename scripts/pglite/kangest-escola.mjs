// Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).

// A ligação do KanGest da escola ao site (migração 20261206090000_kangest_escola), com as migrações reais:
//   PGLITE_MODULE=… node scripts/pglite/kangest-escola.mjs supabase/migrations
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
const secretaria = await user('secretaria@escola.ao', 'manager', { escola_secretaria: true });
const tesouraria = await user('tesouraria@escola.ao', 'manager', { escola_tesouraria: true });
const direccao = await user('direccao@escola.ao', 'manager', { escola_direccao: true });

const [posto] = await q(`insert into public.kangest_postos (nome, estado, emparelhado_em) values ('Secretaria', 'activo', now()) returning id`);
const [outro] = await q(`insert into public.kangest_postos (nome, estado, emparelhado_em) values ('Portaria', 'activo', now()) returning id`);
const enviar = async (itens, p = posto.id) => (await q(`select public.kangest_escola_do_posto($1, $2::jsonb) as r`, [p, JSON.stringify(itens)]))[0].r;
const porId = (r) => Object.fromEntries(r.map((x) => [`${x.tipo}:${x.id}`, x]));

// 0. Só o posto que manda na escola -----------------------------------------------------------------
await raises('um posto que não manda na escola é recusado', () => enviar([{ tipo: 'ano', id: 1 }]), /não manda na escola/);
await q(`select public.kangest_posto_manda_escola($1, true)`, [posto.id]);
await q(`select public.kangest_posto_manda_escola($1, true)`, [outro.id]);
const mandam = await q(`select id from public.kangest_postos where manda_escola`);
check('só um posto manda na escola: ligar outro desliga o primeiro', mandam.length === 1 && mandam[0].id === outro.id, mandam);
await q(`select public.kangest_posto_manda_escola($1, true)`, [posto.id]);
await raises('o papel autenticado não chama a recepção', () => as(secretaria, `select public.kangest_escola_do_posto($1, '[]'::jsonb)`, [posto.id]), /permission denied/);

// 1. A primeira volta: tudo de uma vez, em ordem ------------------------------------------------------
const ITENS = [
  { tipo: 'ano', id: 1, designacao: '2026/2027', inicio: '2026-09-01', fim: '2027-07-01', corrente: true },
  { tipo: 'turma', id: 10, ano_id: 1, classe: '7.ª classe', turma: 'A', turno: 'Manhã', sala: 'Sala 3', capacidade: 0 },
  { tipo: 'turma', id: 11, ano_id: 1, classe: '13ª Classe Técnica', turma: 'A', turno: 'Tarde', sala: '', capacidade: 35 },
  {
    tipo: 'aluno', id: 100, processo: '2026/0001', nome: 'Pedro Ngola', sexo: 'M', data_nascimento: '2013-04-02', naturalidade: 'Huambo',
    provincia: 'Huambo', documento: '000123456HO045', morada: 'Bairro Académico', telefone: '', email: 'PEDRO@EXEMPLO', necessidades: '',
    observacoes: '', estado: 'ACTIVO',
    encarregado: { id: 500, nome: 'Maria Ngola', telefone: '00244 923-456-789', email: 'maria@familia.ao', parentesco: 'Mãe' },
  },
  { tipo: 'aluno', id: 101, processo: '2026 0002', nome: 'Rita Lukeny', estado: 'ACTIVO', encarregado: { id: 501, nome: 'Sem Telefone', telefone: '123' } },
  { tipo: 'aluno', id: 102, processo: 'P#3', nome: 'Processo Estranho', estado: 'ACTIVO' },
  { tipo: 'matricula', id: 1000, aluno_id: 100, turma_id: 10, ano_id: 1, data: '2026-08-20 10:00:00', desconto: 10, estado: 'ACTIVA' },
  { tipo: 'matricula', id: 1001, aluno_id: 101, turma_id: 99, ano_id: 1, data: '2026-08-21', desconto: 0, estado: 'ACTIVA' },
  { tipo: 'cobranca', id: 7000, aluno_id: 100, matricula_id: 1000, categoria: 'propina', numero: 'FT A/12', descricao: 'Propina de Setembro', mes: '2026-09', total: 1500000, pendente: 500000, vencimento: '2026-09-10', anulada: false },
  { tipo: 'cobranca', id: 7001, aluno_id: 100, matricula_id: null, categoria: 'emolumento', numero: 'FT A/13', descricao: '', total: 300000, pendente: 0, vencimento: '2026-09-01', anulada: false },
  { tipo: 'cobranca', id: 7002, aluno_id: 100, matricula_id: 1000, numero: 'FT A/14', total: 100, pendente: 200 },
];
const r1 = porId(await enviar(ITENS));
check('o ano lectivo fica no site', r1['ano:1']?.estado === 'feita', r1['ano:1']);
const [anoSite] = await q(`select nome, inicio::text, fim::text, activo, (select count(*) from public.trimestres t where t.ano_lectivo_id = a.id)::int as tri from public.anos_lectivos a where kangest_id = 1`);
check('o ano vai até ao fim do mês do fim, activo, com os três trimestres', anoSite?.fim === '2027-07-31' && anoSite.activo && anoSite.tri === 3, anoSite);
check('a turma da 7.ª classe entra (classe pelo nome)', r1['turma:10']?.estado === 'feita', r1['turma:10']);
const [tA] = await q(`select t.nome, t.turno, t.sala, t.capacidade, c.ordem from public.turmas t join public.classes c on c.id = t.classe_id where t.kangest_id = 10`);
check('a turma com o turno, a sala e capacidade 40 quando o KanGest diz 0', tA?.turno === 'manha' && tA.sala === 'Sala 3' && tA.capacidade === 40 && tA.ordem === 7, tA);
check('a 13.ª classe técnica entra pelo número (ordem 13)', r1['turma:11']?.estado === 'feita', r1['turma:11']);
check('o aluno entra', r1['aluno:100']?.estado === 'feita' && !r1['aluno:100'].erro, r1['aluno:100']);
const [pedro] = await q(`select id, numero_processo, sexo, email, telefone, estado from public.alunos where kangest_id = 100`);
check('o email inválido fica vazio, o resto passa', pedro?.numero_processo === '2026/0001' && pedro.sexo === 'M' && pedro.email === '' && pedro.estado === 'activo', pedro);
const enc = await q(`select e.nome, e.telefone, ae.parentesco, ae.principal from public.aluno_encarregados ae join public.encarregados e on e.id = ae.encarregado_id where ae.aluno_id = $1`, [pedro.id]);
check('o encarregado entra com o telefone no formato do site e é o principal', enc.length === 1 && enc[0].telefone === '+244 923 456 789' && enc[0].parentesco === 'mae' && enc[0].principal, enc);
check('o n.º de processo com espaço fica sem ele', r1['aluno:101']?.estado === 'feita', r1['aluno:101']);
check('o encarregado sem telefone fica de fora, com o aviso', /encarregado ficou de fora/.test(r1['aluno:101']?.erro || ''), r1['aluno:101']);
check('um n.º de processo com # é recusado', r1['aluno:102']?.estado === 'recusada', r1['aluno:102']);
check('a matrícula entra', r1['matricula:1000']?.estado === 'feita', r1['matricula:1000']);
const [mat] = await q(`select estado, desconto_percentagem::float as d, data::text from public.matriculas where kangest_id = 1000`);
check('a matrícula com o desconto e a data', mat?.estado === 'activa' && mat.d === 10 && mat.data === '2026-08-20', mat);
check('a matrícula numa turma que ainda não chegou espera', r1['matricula:1001']?.estado === 'espera', r1['matricula:1001']);
check('a factura da propina entra', r1['cobranca:7000']?.estado === 'feita', r1['cobranca:7000']);
const [c1] = await q(`select tipo, mes::text, valor::float, valor_pago::float, estado, kangest_numero from public.cobrancas where kangest_id = 7000`);
check('a propina em kwanzas, paga em parte', c1?.tipo === 'propina' && c1.mes === '2026-09-01' && c1.valor === 15000 && c1.valor_pago === 10000 && c1.estado === 'parcial' && c1.kangest_numero === 'FT A/12', c1);
const [c2] = await q(`select tipo, descricao, estado from public.cobrancas where kangest_id = 7001`);
check('um emolumento pago, sem descrição: «Factura FT A/13»', c2?.tipo === 'outro' && c2.descricao === 'Factura FT A/13' && c2.estado === 'paga', c2);
check('uma factura com o pendente acima do total é recusada', r1['cobranca:7002']?.estado === 'recusada', r1['cobranca:7002']);

// 2. A volta seguinte: muda o que mudou, sem duplicar ----------------------------------------------
const r2 = porId(await enviar([
  { tipo: 'turma', id: 99, ano_id: 1, classe: '7.ª Classe', turma: 'B' },
  { tipo: 'matricula', id: 1001, aluno_id: 101, turma_id: 99, ano_id: 1, data: '2026-08-21', estado: 'ACTIVA' },
  { tipo: 'cobranca', id: 7000, aluno_id: 100, matricula_id: 1000, categoria: 'propina', numero: 'FT A/12', descricao: 'Propina de Setembro', mes: '2026-09', total: 1500000, pendente: 0, vencimento: '2026-09-10' },
  { tipo: 'aluno', id: 100, processo: '2026/0001', nome: 'Pedro Ngola Sacaia', estado: 'TRANSFERIDO', encarregado: { id: 500, nome: 'Maria Ngola', telefone: '923456789', parentesco: 'Mãe' } },
  { tipo: 'turma', id: 12, ano_id: 1, classe: 'Classe Inventada', turma: 'A' },
  { tipo: 'coisa', id: 1 },
]));
check('a turma nova e a matrícula que esperava entram', r2['turma:99']?.estado === 'feita' && r2['matricula:1001']?.estado === 'feita', r2);
const [c1b] = await q(`select estado, valor_pago::float from public.cobrancas where kangest_id = 7000`);
check('o pagamento feito no KanGest chega: a propina fica paga', c1b?.estado === 'paga' && c1b.valor_pago === 15000, c1b);
const [pedro2] = await q(`select nome, estado, (select count(*) from public.alunos where kangest_id = 100)::int as n from public.alunos where kangest_id = 100`);
check('o aluno muda (nome e estado), sem duplicar', pedro2?.nome === 'Pedro Ngola Sacaia' && pedro2.estado === 'transferido' && pedro2.n === 1, pedro2);
check('uma classe sem número que o site não tem é recusada com o caminho', r2['turma:12']?.estado === 'recusada' && /Escola → Plano → Classes/.test(r2['turma:12'].erro), r2['turma:12']);

// 2b. Uma classe com número que o site não tem: cria-se, com as regras do nível ---------------------------------
const r2b = porId(await enviar([
  { tipo: 'turma', id: 13, ano_id: 1, classe: '14.ª  classe (técnico-profissional)', turma: 'A' },
  { tipo: 'turma', id: 14, ano_id: 1, classe: '14.ª Classe', turma: 'B' },
  { tipo: 'turma', id: 15, ano_id: 1, classe: 'Pré-escolar', turma: 'A' },
  { tipo: 'turma', id: 16, ano_id: 1, classe: '21.ª classe', turma: 'A' },
]));
check('a turma de uma classe com número que o site não tem entra', r2b['turma:13']?.estado === 'feita', r2b['turma:13']);
const classes14 = await q(`select nome, ciclo, nota_maxima, nota_minima::float, max_negativas from public.classes where ordem = 14`);
check('a classe cria-se com o nome do KanGest e as regras do II ciclo', classes14.length === 1 && classes14[0].nome === '14.ª classe (técnico-profissional)'
  && classes14[0].ciclo === 'ii_ciclo' && classes14[0].nota_maxima === 20 && classes14[0].nota_minima === 10 && classes14[0].max_negativas === 2, classes14);
const [t14] = await q(`select c.ordem from public.turmas t join public.classes c on c.id = t.classe_id where t.kangest_id = 14`);
check('outra turma da mesma classe, com outro nome, vai para a mesma (pelo número)', r2b['turma:14']?.estado === 'feita' && t14?.ordem === 14, t14);
const [t15] = await q(`select c.nome from public.turmas t join public.classes c on c.id = t.classe_id where t.kangest_id = 15`);
check('o pré-escolar, sem número, é a iniciação (ordem 0)', r2b['turma:15']?.estado === 'feita' && t15?.nome === 'Iniciação', t15);
check('uma classe acima da 20.ª é recusada', r2b['turma:16']?.estado === 'recusada', r2b['turma:16']);
const [{ n: auditadas }] = await q(`select count(*)::int as n from public.security_audit_log where table_name = 'classes' and summary like '%criada pelo KanGest%'`);
check('a classe criada fica no registo de segurança', auditadas === 1, auditadas);
check('um tipo desconhecido é recusado', r2['coisa:1']?.estado === 'recusada', r2['coisa:1']);
const [{ n: encs }] = await q(`select count(*)::int as n from public.encarregados where kangest_id = 500`);
check('o encarregado não se duplica', encs === 1, encs);

// 3. Um aluno do site com o mesmo n.º de processo liga-se ao do KanGest --------------------------------
const [doSite] = await as(secretaria, `insert into public.alunos (numero_processo, nome) values ('2025/0099', 'Ana do Site') returning id`);
const r3 = porId(await enviar([{ tipo: 'aluno', id: 103, processo: '2025/0099', nome: 'Ana Kiala', estado: 'ACTIVO' }]));
const [ana] = await q(`select id, nome, kangest_id::int from public.alunos where numero_processo = '2025/0099'`);
check('o aluno do site passa a ser o do KanGest (o mesmo registo)', r3['aluno:103']?.estado === 'feita' && ana.id === doSite.id && ana.kangest_id === 103 && ana.nome === 'Ana Kiala', ana);
const r3b = porId(await enviar([{ tipo: 'aluno', id: 104, processo: '2025/0099', nome: 'Outra Pessoa' }]));
check('o mesmo n.º de processo de outro aluno do KanGest é recusado', r3b['aluno:104']?.estado === 'recusada', r3b['aluno:104']);

// 4. O que vem do KanGest não se muda nem se cobra no site --------------------------------------------
await raises('a secretaria não muda o nome de um aluno do KanGest', () => as(secretaria, `update public.alunos set nome = 'Outro Nome' where kangest_id = 100`), /vem do KanGest/);
await raises('nem apaga a turma', () => as(secretaria, `delete from public.turmas where kangest_id = 99`), /vem do KanGest|permission denied/);
const contaPedro = await user('pedro@aluno.ao');
await as(secretaria, `select public.escola_ligar_conta('aluno', $1, $2)`, [pedro.id, contaPedro.email]);
const [ligado] = await q(`select profile_id from public.alunos where id = $1`, [pedro.id]);
check('mas liga-lhe a conta do site (é do site)', ligado.profile_id === contaPedro.id, ligado);
const [turma7] = await q(`select id from public.turmas where kangest_id = 10`);
const [anoId] = await q(`select id from public.anos_lectivos where kangest_id = 1`);
await q(`insert into public.precos (ano_lectivo_id, classe_id, propina) select ano_lectivo_id, classe_id, 15000 from public.turmas where id = $1`, [turma7.id]);
await raises('um aluno do KanGest matricula-se lá', () => as(secretaria, `select public.escola_matricular($1, $2)`, [ana.id, turma7.id]), /matricula-se lá|vem do KanGest/);
const r4 = porId(await enviar([{ tipo: 'cobranca', id: 7003, aluno_id: 103, matricula_id: null, numero: 'FT A/20', descricao: 'Propina de Outubro', mes: '2026-10', categoria: 'propina', total: 1500000, pendente: 1500000, vencimento: '2026-10-10' }]));
check('a propina de Outubro da Ana entra', r4['cobranca:7003']?.estado === 'feita', r4['cobranca:7003']);
const [c7003] = await q(`select id from public.cobrancas where kangest_id = 7003`);
await raises('a tesouraria do site não recebe uma factura do KanGest', () => as(tesouraria,
  `select public.escola_registar_pagamento($1, 1000, 'numerario', '', $2::uuid[])`, [ana.id, `{${c7003.id}}`]), /KanGest/);
await raises('nem a isenta', () => as(direccao, `select public.escola_isentar_cobranca($1, 'bolsa de estudo')`, [c7003.id]), /vem do KanGest/);
await raises('nem lança uma cobrança sua a um aluno do KanGest', () => as(tesouraria,
  `select public.escola_lancar_cobranca($1, 'outro', 'Cartão de estudante', 500)`, [ana.id]), /lançam-se lá/);
const [{ activo }] = await as(secretaria, `select public.escola_kangest_activo() as activo`);
check('os ecrãs sabem que há um KanGest a mandar na escola', activo === true, activo);

// 5. As multas do site não pegam nas propinas do KanGest ---------------------------------------------
await q(`update public.escola_configuracoes set multa_percentagem = 10, multa_tolerancia_dias = 0`);
const [{ n: multas }] = await q(`select private.escola_aplicar_multas('2026-12-01') as n`);
check('sem multas do site para as facturas do KanGest', multas === 0, multas);

// 6. Um posto que deixou de mandar: recusado, e o site volta a mandar no que já chegou -----------------------
await q(`select public.kangest_posto_manda_escola($1, false)`, [posto.id]);
await raises('depois de desligado, é recusado', () => enviar([{ tipo: 'ano', id: 1 }]), /não manda na escola/);
await as(secretaria, `update public.alunos set nome = 'Pedro N. Sacaia' where kangest_id = 100`);
const [pedro3] = await q(`select nome from public.alunos where kangest_id = 100`);
check('com o KanGest desligado, a secretaria muda o aluno no site', pedro3?.nome === 'Pedro N. Sacaia', pedro3);
await as(direccao, `select public.escola_isentar_cobranca($1, 'bolsa de estudo')`, [c7003.id]);
const [c7003b] = await q(`select estado from public.cobrancas where id = $1`, [c7003.id]);
check('e a direcção isenta a factura que veio dele', c7003b?.estado === 'isenta', c7003b);
const [{ activo: depois }] = await as(secretaria, `select public.escola_kangest_activo() as activo`);
check('e os ecrãs sabem que já não há', depois === false, depois);

console.log(`kangest-escola: ${ok} certos, ${fail} falhados`);
process.exit(fail ? 1 : 0);
