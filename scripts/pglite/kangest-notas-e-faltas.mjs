// Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).

// As notas, os exames e as faltas do site no KanGest Escola (migração 20261206200000_kangest_notas_e_faltas), com as
// migrações reais:
//   PGLITE_MODULE=… node scripts/pglite/kangest-notas-e-faltas.mjs supabase/migrations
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

// Iguais, sem contar com a ordem das chaves (o jsonb ordena-as à maneira dele).
const ordenado = (v) => (Array.isArray(v) ? v.map(ordenado)
  : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, ordenado(v[k])])) : v);
const igual = (a, b) => JSON.stringify(ordenado(a)) === JSON.stringify(ordenado(b));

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
const servidor = (sql, params) => como('service_role', '', '', sql, params);

const pedagogico = await user('pedagogico@escola.ao', 'manager', { escola_pedagogico: true });
const secretaria = await user('secretaria@escola.ao', 'manager', { escola_secretaria: true });

// As datas à volta de hoje (as aulas não podem ser no futuro, e têm de caber no ano lectivo).
const dia = (n) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);
const inicio = dia(-90);
const ano = Number(inicio.slice(0, 4));

// O plano da 7.ª: LP (nuclear) e MAT (com exame).
const classe7 = (await q(`select id from public.classes where ordem = 7`))[0].id;
const disc = Object.fromEntries((await q(`select sigla, id from public.disciplinas`)).map((d) => [d.sigla, d.id]));
await q(`insert into public.plano_curricular (classe_id, disciplina_id, ordem, carga_semanal, nuclear, com_exame)
         values ($1, $2, 1, 5, true, false), ($1, $3, 2, 5, false, true)`, [classe7, disc.LP, disc.MAT]);

const [posto] = await q(`insert into public.kangest_postos (nome, estado, emparelhado_em) values ('Secretaria', 'activo', now()) returning id`);
const [outro] = await q(`insert into public.kangest_postos (nome, estado, emparelhado_em) values ('Portaria', 'activo', now()) returning id`);
const novidades = async (cursores = {}, p = posto.id, limite = 200) =>
  (await servidor(`select public.kangest_escola_novidades($1, $2::jsonb, $3) as r`, [p, JSON.stringify(cursores), limite]))[0].r;
const ped = (n) => Object.fromEntries((n?.pedagogico || []).map((x) => [x.matricula, x]));

// 1. A escola do KanGest no site ----------------------------------------------------------------------------------
await q(`select public.kangest_posto_manda_escola($1, true)`, [posto.id]);
const ITENS = [
  { tipo: 'ano', id: 1, designacao: `${ano}/${ano + 1}`, inicio, fim: dia(200), corrente: true },
  { tipo: 'turma', id: 10, ano_id: 1, classe: '7.ª classe', turma: 'A' },
  { tipo: 'aluno', id: 100, processo: '2026/0001', nome: 'Pedro Ngola', estado: 'ACTIVO' },
  { tipo: 'aluno', id: 101, processo: '2026/0002', nome: 'Rita Lukeny', estado: 'ACTIVO' },
  { tipo: 'matricula', id: 1000, aluno_id: 100, turma_id: 10, ano_id: 1, data: inicio, estado: 'ACTIVA' },
  { tipo: 'matricula', id: 1001, aluno_id: 101, turma_id: 10, ano_id: 1, data: inicio, estado: 'ACTIVA' },
];
const recebido = (await q(`select public.kangest_escola_do_posto($1, $2::jsonb) as r`, [posto.id, JSON.stringify(ITENS)]))[0].r;
check('a escola do KanGest chega ao site', recebido.every((r) => r.estado === 'feita'), recebido);
const turma = (await q(`select id from public.turmas where kangest_id = 10`))[0].id;
const mat = Object.fromEntries((await q(`select kangest_id, id from public.matriculas where kangest_id is not null`)).map((m) => [Number(m.kangest_id), m.id]));

let n = await novidades();
check('sem notas nem faltas, o fluxo pedagógico vem vazio', Array.isArray(n.pedagogico) && n.pedagogico.length === 0 && n.mais.pedagogico === false, n);
check('o outro posto não recebe nada', await novidades({}, outro.id) === null);
await raises('o papel autenticado não lê as novidades', () => as(secretaria, `select public.kangest_escola_novidades($1, '{}'::jsonb)`, [posto.id]), /permission denied/);
let cursor = n.cursores;

// 2. As notas -----------------------------------------------------------------------------------------------------
await as(pedagogico, `select public.escola_lancar_notas($1, $2, 1, $3::jsonb)`, [turma, disc.LP, JSON.stringify([
  { matricula_id: mat[1000], mac: 12, npp: 14.5, npt: null }, { matricula_id: mat[1001], mac: null, npp: null, npt: null },
])]);
n = await novidades(cursor);
let p = ped(n);
check('as duas matrículas lançadas seguem, pelo id do KanGest', Object.keys(p).sort().join() === '1000,1001', Object.keys(p));
check('as notas do Pedro, pelo nome da disciplina', igual(p[1000].notas, [
  { disciplina: 'Língua Portuguesa', trimestre: 1, mac: 12, npp: 14.5, npt: null },
]), p[1000].notas);
check('a disciplina com a sigla, o exame e a «nuclear» do plano da classe', igual(p[1000].disciplinas, [
  { nome: 'Língua Portuguesa', sigla: 'LP', com_exame: false, nuclear: true },
]), p[1000].disciplinas);
check('uma linha sem notas não segue (a Rita vai vazia)', p[1001].notas.length === 0 && p[1001].exames.length === 0 && p[1001].faltas.length === 0, p[1001]);
cursor = n.cursores;
check('depois do cursor, nada', (await novidades(cursor)).pedagogico.length === 0);

// 3. Os exames ----------------------------------------------------------------------------------------------------
await as(pedagogico, `select public.escola_lancar_exames($1, $2, $3::jsonb)`, [turma, disc.MAT, JSON.stringify([{ matricula_id: mat[1000], nota: 9 }])]);
n = await novidades(cursor);
p = ped(n);
check('o exame segue com a fotografia toda do Pedro', n.pedagogico.length === 1 && igual(p[1000].exames, [{ disciplina: 'Matemática', nota: 9 }])
  && p[1000].notas.length === 1, n.pedagogico);
check('a Matemática com exame', p[1000].disciplinas.find((d) => d.sigla === 'MAT')?.com_exame === true, p[1000].disciplinas);
cursor = n.cursores;

// 4. As faltas: por disciplina e dia, com os tempos; o atraso e as presenças não contam -----------------------------
const aula = (d, data, tempo, faltas) => as(pedagogico, `select public.escola_registar_aula($1, $2, $3, $4, 'Sumário', $5::jsonb) as a`,
  [turma, d, data, tempo, JSON.stringify(faltas)]).then((r) => r[0].a);
const ontem = dia(-1);
const anteontem = dia(-2);
await aula(disc.LP, anteontem, 3, []);
check('uma aula sem faltas não muda nada no KanGest', (await novidades(cursor)).pedagogico.length === 0);
const a1 = await aula(disc.LP, ontem, 1, [{ matricula_id: mat[1000], estado: 'falta' }]);
const a2 = await aula(disc.LP, ontem, 2, [{ matricula_id: mat[1000], estado: 'falta' }]);
await aula(disc.MAT, anteontem, 1, [{ matricula_id: mat[1000], estado: 'atraso' }, { matricula_id: mat[1001], estado: 'falta' }]);
n = await novidades(cursor);
p = ped(n);
check('dois tempos de LP no mesmo dia: uma falta de 2 tempos', igual(p[1000]?.faltas, [
  { disciplina: 'Língua Portuguesa', data: ontem, tipo: 'INJUSTIFICADA', tempos: 2, motivo: '' },
]), p[1000]?.faltas);
check('o atraso não é falta; a falta da Rita a MAT segue', p[1001]?.faltas.length === 1 && p[1001].faltas[0].disciplina === 'Matemática' && p[1001].faltas[0].data === anteontem, p[1001]);
cursor = n.cursores;

await as(secretaria, `select public.escola_justificar_falta($1, $2, 'Consulta médica')`, [a1, mat[1000]]);
p = ped(n = await novidades(cursor));
check('um tempo justificado e outro não: fica injustificada, com o motivo', p[1000]?.faltas[0]?.tipo === 'INJUSTIFICADA' && p[1000].faltas[0].motivo === 'Consulta médica', p[1000]?.faltas);
cursor = n.cursores;
await as(secretaria, `select public.escola_justificar_falta($1, $2, 'Consulta médica')`, [a2, mat[1000]]);
p = ped(n = await novidades(cursor));
check('os dois justificados: justificada (o motivo uma vez)', p[1000]?.faltas[0]?.tipo === 'JUSTIFICADA' && p[1000].faltas[0].motivo === 'Consulta médica' && p[1000].faltas[0].tempos === 2, p[1000]?.faltas);
cursor = n.cursores;

// uma aula que muda de dia leva as faltas de quem faltou
await q(`update public.aulas set data = $2 where id = $1`, [a1, dia(-3)]);
p = ped(n = await novidades(cursor));
check('a aula mudou de dia: o Pedro volta, com as faltas nos dois dias', p[1000]?.faltas.length === 2 && Object.keys(p).length === 1, p[1000]?.faltas);
cursor = n.cursores;

// 5. O que se apaga no site sai também (a fotografia vai sem ele) ----------------------------------------------------
await as(pedagogico, `select public.escola_lancar_exames($1, $2, $3::jsonb)`, [turma, disc.MAT, JSON.stringify([{ matricula_id: mat[1000], nota: null }])]);
p = ped(n = await novidades(cursor));
check('o exame apagado: o Pedro volta sem ele', p[1000]?.exames.length === 0 && p[1000].notas.length === 1, p[1000]);
cursor = n.cursores;

// 6. Só as matrículas deste KanGest; uma que passa a ser dele leva o que já tinha ------------------------------------
const [aluno] = await q(`insert into public.alunos (nome) values ('Aluno do Site') returning id`);
const [m3] = await q(`insert into public.matriculas (aluno_id, ano_lectivo_id, turma_id) select $1, ano_lectivo_id, id from public.turmas where id = $2 returning id`, [aluno.id, turma]);
await q(`insert into public.notas (matricula_id, disciplina_id, trimestre, mac) values ($1, $2, 1, 15)`, [m3.id, disc.LP]);
check('uma matrícula só do site não segue', (await novidades(cursor)).pedagogico.length === 0);
await q(`update public.matriculas set kangest_posto = $2, kangest_id = 1002 where id = $1`, [m3.id, posto.id]);
p = ped(n = await novidades(cursor));
check('ao passar a ser do KanGest, segue com as notas que tinha', p[1002]?.notas[0]?.mac === 15, n.pedagogico);
cursor = n.cursores;
await q(`update public.matriculas set kangest_posto = $2 where id = $1`, [m3.id, outro.id]);
await q(`update public.notas set mac = 16 where matricula_id = $1`, [m3.id]);
check('a matrícula de outro posto não vai a este', (await novidades(cursor)).pedagogico.length === 0);

// 7. Às páginas, e desde o princípio -----------------------------------------------------------------------------
n = await novidades({}, posto.id, 1);
check('uma de cada vez: há mais', n.pedagogico.length === 1 && n.mais.pedagogico === true, n.mais);
n = await novidades(n.cursores, posto.id, 1);
check('e a seguinte', n.pedagogico.length === 1 && n.mais.pedagogico === true);
const todas = (await novidades({})).pedagogico.map((x) => x.matricula).sort();
check('do princípio (um KanGest novo): as duas deste posto', todas.join() === '1000,1001', todas);
check('as pré-inscrições continuam no mesmo pedido', Array.isArray((await novidades({})).pre_inscricoes));

// 8. Deixar de mandar na escola ------------------------------------------------------------------------------------
await q(`select public.kangest_posto_manda_escola($1, false)`, [posto.id]);
check('o posto deixa de receber', await novidades(cursor) === null);
await raises('ninguém lê as marcas', () => as(pedagogico, `select * from private.escola_pedagogico_mudou`), /permission denied/);

console.log(`kangest-notas-e-faltas: ${ok} verificações certas, ${fail} falhadas`);
process.exit(fail ? 1 : 0);
