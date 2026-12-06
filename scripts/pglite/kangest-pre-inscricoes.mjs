// Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).

// As pré-inscrições do site no KanGest Escola (migração 20261206180000_kangest_pre_inscricoes), com as migrações reais:
//   PGLITE_MODULE=… node scripts/pglite/kangest-pre-inscricoes.mjs supabase/migrations
// Instruções em base.mjs e em docs/GESTAO-ESCOLAR.md §9.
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
// O serviço de tempo real não existe no PGlite: um `realtime.send` de ensaio guarda os sinais que receberia.
await q(`create schema if not exists realtime`);
await q(`create table realtime.ensaio (topic text, event text, em timestamptz default clock_timestamp())`);
await q(`create or replace function realtime.send(payload jsonb, event text, topic text, private boolean default true)
         returns void language sql as $f$ insert into realtime.ensaio (topic, event) values (topic, event) $f$`);
const sinais = async () => (await q(`select topic from realtime.ensaio where event = 'novidades' order by em`)).map((r) => r.topic);
const limparSinais = () => q(`delete from realtime.ensaio`);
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

const secretaria = await user('secretaria@escola.ao', 'manager', { escola_secretaria: true });
const direccao = await user('direccao@escola.ao', 'manager', { escola_direccao: true });

// Referência: um ano, um curso, o campus, as pré-inscrições abertas.
const [ano] = await q(`insert into public.anos_lectivos (nome, inicio, fim, activo) values ('2026/2027', '2026-09-01', '2027-07-31', true) returning id`);
const [cfb] = await q(`insert into public.cursos (nome, sigla) values ('Ciências Físicas e Biológicas', 'CFB') returning id`);
const classe = async (ordem) => (await q(`select id, nome from public.classes where ordem = $1`, [ordem]))[0];
const c7 = await classe(7);
const c10 = await classe(10);
const [campus] = await q(`insert into public.physical_stores (name, province, address, active) values ('Campus Central', 'Huambo', 'Rua 1', true) returning id`);
await as(direccao, `update public.escola_configuracoes set pre_inscricoes_abertas = true, pre_inscricoes_ano_id = $1`, [ano.id]);

const BASE = {
  classe_id: c7.id, aluno_nome: 'Ana Ngola', data_nascimento: '2014-03-02', sexo: 'F', tipo: 'novo',
  escola_anterior: 'Escola Primária n.º 12', encarregado_nome: 'Maria Ngola', encarregado_telefone: '923 456 789',
  encarregado_email: 'maria@familia.ao', parentesco: 'mae', observacoes: 'Tem um irmão na 9.ª.', escola_id: campus.id, consentimento: true,
};
const pre = (p) => servidor(`select public.escola_pre_inscrever($1::jsonb) as r`, [JSON.stringify(p)]).then((r) => r[0].r);
const ana = await pre(BASE);
const rui = await pre({ ...BASE, aluno_nome: 'Rui Ngola', sexo: 'M', classe_id: c10.id, curso_id: cfb.id, tipo: 'transferencia' });

const [posto] = await q(`insert into public.kangest_postos (nome, estado, emparelhado_em, topico) values ('Secretaria', 'activo', now(), 'aaaabbbbccccddddeeeeffff00001111') returning id`);
const [loja] = await q(`insert into public.kangest_postos (nome, estado, emparelhado_em, topico) values ('Loja', 'activo', now(), 'aaaabbbbccccddddeeeeffff00002222') returning id`);
const [velho] = await q(`insert into public.kangest_postos (nome, estado, emparelhado_em) values ('Velho', 'revogado', now()) returning id`);
const novidades = async (cursores = {}, p = posto.id, limite = 200) =>
  (await servidor(`select public.kangest_escola_novidades($1, $2::jsonb, $3) as r`, [p, JSON.stringify(cursores), limite]))[0].r;
const convertidas = async (itens, p = posto.id) =>
  (await servidor(`select public.kangest_escola_pre_inscricoes_convertidas($1, $2::jsonb) as n`, [p, JSON.stringify(itens)]))[0].n;

// 1. Quem recebe -------------------------------------------------------------------------------------------
await raises('o papel autenticado não lê as novidades da escola', () => as(secretaria, `select public.kangest_escola_novidades($1, '{}'::jsonb)`, [posto.id]), /permission denied/);
await raises('nem marca convertidas', () => as(secretaria, `select public.kangest_escola_pre_inscricoes_convertidas($1, '[]'::jsonb)`, [posto.id]), /permission denied/);
await raises('um posto revogado é recusado', () => novidades({}, velho.id), /revogado/);
check('um posto que não manda na escola não recebe pré-inscrições', await novidades() === null);
await q(`select public.kangest_posto_manda_escola($1, true)`, [posto.id]);
check('o outro posto continua sem elas', await novidades({}, loja.id) === null);

// em tempo real: só o posto que manda na escola é acordado, um sinal por instrução
await limparSinais();
await as(secretaria, `select public.escola_pre_inscricao_tratar($1, 'pendente', 'Ainda não atendem.')`, [rui.id]);
let s = await sinais();
check('uma pré-inscrição mudada acorda só o posto que manda na escola', s.length === 1 && s[0] === 'kangest:aaaabbbbccccddddeeeeffff00001111', s);
await limparSinais();
await q(`update public.escola_pre_inscricoes set updated = updated`);
check('mesmo com várias de uma vez, um sinal só', (await sinais()).length === 1);

// 2. A primeira vez: todas, por ordem, com os nomes (não os ids do site) ---------------------------------------
let n = await novidades();
check('vêm as duas', n.pre_inscricoes.length === 2 && n.mais.pre_inscricoes === false, n);
const pa = n.pre_inscricoes.find((x) => x.id === ana.id);
check('com o número, o estado, o ano, a classe e o campus pelos nomes', pa?.numero === ana.numero && pa.estado === 'pendente'
  && pa.ano === '2026/2027' && pa.classe === c7.nome && pa.classe_ordem === 7 && pa.campus === 'Campus Central' && pa.curso === null, pa);
check('com os dados do aluno e do encarregado', pa?.aluno_nome === 'Ana Ngola' && pa.data_nascimento === '2014-03-02' && pa.sexo === 'F'
  && pa.encarregado_telefone === '+244 923 456 789' && pa.encarregado_email === 'maria@familia.ao' && pa.parentesco === 'mae'
  && pa.observacoes === 'Tem um irmão na 9.ª.' && pa.escola_anterior === 'Escola Primária n.º 12' && pa.aluno_processo === null, pa);
const pr = n.pre_inscricoes.find((x) => x.id === rui.id);
check('o curso do II ciclo e o tipo', pr?.curso === 'Ciências Físicas e Biológicas' && pr.tipo === 'transferencia' && pr.classe_ordem === 10, pr);
check('sem os ids internos do site', !('classe_id' in pa) && !('escola_id' in pa) && !('aluno_id' in pa) && !('tratado_por' in pa), Object.keys(pa));
check('o cursor é a última', n.cursores.pre_inscricoes?.id === n.pre_inscricoes[1].id, n.cursores);
let cursor = n.cursores;

// 3. Depois do cursor, só o que mudou ---------------------------------------------------------------------------
n = await novidades(cursor);
check('nada de novo: lista vazia e o cursor fica', n.pre_inscricoes.length === 0 && n.cursores.pre_inscricoes.id === cursor.pre_inscricoes.id, n);
await as(secretaria, `select public.escola_pre_inscricao_tratar($1, 'contactada', 'Ligou-se à mãe.')`, [ana.id]);
n = await novidades(cursor);
check('a tratada volta, com o estado e a nota interna', n.pre_inscricoes.length === 1 && n.pre_inscricoes[0].id === ana.id
  && n.pre_inscricoes[0].estado === 'contactada' && n.pre_inscricoes[0].nota_interna === 'Ligou-se à mãe.', n.pre_inscricoes);
cursor = n.cursores;

// às páginas: o limite e o «mais»
const lia = await pre({ ...BASE, aluno_nome: 'Lia Ngola' });
const beto = await pre({ ...BASE, aluno_nome: 'Beto Ngola', sexo: 'M' });
n = await novidades(cursor, posto.id, 1);
check('uma de cada vez: há mais', n.pre_inscricoes.length === 1 && n.pre_inscricoes[0].id === lia.id && n.mais.pre_inscricoes === true, n);
n = await novidades(n.cursores, posto.id, 1);
check('e a seguinte', n.pre_inscricoes.length === 1 && n.pre_inscricoes[0].id === beto.id, n.pre_inscricoes);
cursor = n.cursores;

// 4. As apagadas vão também (só o id) ---------------------------------------------------------------------------
await as(secretaria, `select public.escola_pre_inscricao_tratar($1, 'desistiu', '')`, [beto.id]);
check('a direcção apaga a que desistiu', (await as(direccao, `delete from public.escola_pre_inscricoes where id = $1 returning id`, [beto.id])).length === 1);
n = await novidades(cursor);
const apagada = n.pre_inscricoes.at(-1);
check('a apagada segue só com o id', apagada?.id === beto.id && apagada.apagada === true && !('aluno_nome' in apagada), n.pre_inscricoes);
cursor = n.cursores;
check('e não volta', (await novidades(cursor)).pre_inscricoes.length === 0);
const [marca] = await q(`select count(*)::int as n from private.escola_pre_inscricoes_apagadas where id = $1`, [beto.id]);
check('a marca da apagada fica na base privada', marca.n === 1, marca);
await raises('ninguém lê as marcas das apagadas', () => as(direccao, `select * from private.escola_pre_inscricoes_apagadas`), /permission denied/);

// 5. O aluno do KanGest que veio da pré-inscrição: «Já é aluno» -------------------------------------------------
const aluno = {
  tipo: 'aluno', id: 100, processo: '2026/0001', nome: 'Ana Ngola', sexo: 'F', data_nascimento: '2014-03-02', estado: 'ACTIVO',
  pre_inscricao: ana.numero, encarregado: { id: 500, nome: 'Maria Ngola', telefone: '923 456 789', parentesco: 'Mãe' },
};
const [r] = (await q(`select public.kangest_escola_do_posto($1, $2::jsonb) as r`, [posto.id, JSON.stringify([aluno])]))[0].r;
check('o aluno chega ao site', r?.estado === 'feita', r);
check('um posto que não manda na escola não converte', await convertidas([{ id: 100, pre_inscricao: ana.numero }], loja.id).catch((e) => e.message).then((m) => /não manda na escola/.test(m)));
check('números e ids estranhos são ignorados', await convertidas([{ id: '100', pre_inscricao: ana.numero }, { id: 100, pre_inscricao: 'PI-1' }, { id: 999, pre_inscricao: ana.numero }]) === 0);
check('a pré-inscrição passa a convertida', await convertidas([{ id: 100, pre_inscricao: ana.numero }]) === 1);
const [anaL] = await q(`select p.estado, p.aluno_id, p.tratado_em, a.numero_processo, p.nota_interna
  from public.escola_pre_inscricoes p join public.alunos a on a.id = p.aluno_id where p.id = $1`, [ana.id]);
check('ligada ao aluno do KanGest, com a nota que tinha', anaL?.estado === 'convertida' && anaL.numero_processo === '2026/0001'
  && anaL.tratado_em && anaL.nota_interna === 'Ligou-se à mãe.', anaL);
check('uma segunda vez não muda nada', await convertidas([{ id: 100, pre_inscricao: ana.numero }]) === 0);
const [audit] = await q(`select count(*)::int as n from public.security_audit_log where table_name = 'escola_pre_inscricoes' and row_id = $1`, [ana.numero]);
check('fica no registo de segurança', audit.n === 1, audit);
n = await novidades(cursor);
check('e volta ao KanGest como convertida, com o processo', n.pre_inscricoes.length === 1 && n.pre_inscricoes[0].estado === 'convertida'
  && n.pre_inscricoes[0].aluno_processo === '2026/0001', n.pre_inscricoes);

// outro aluno do KanGest com o mesmo número não lhe tira a pré-inscrição
await q(`select public.kangest_escola_do_posto($1, $2::jsonb)`, [posto.id, JSON.stringify([{ ...aluno, id: 101, processo: '2026/0002', nome: 'Ana Outra' }])]);
check('uma convertida noutro aluno não muda', await convertidas([{ id: 101, pre_inscricao: ana.numero }]) === 0);
check('continua com o primeiro', (await q(`select a.numero_processo from public.escola_pre_inscricoes p join public.alunos a on a.id = p.aluno_id where p.id = $1`, [ana.id]))[0]?.numero_processo === '2026/0001');

// uma recusada que o KanGest matriculou passa também (a escola decidiu lá)
await as(secretaria, `select public.escola_pre_inscricao_tratar($1, 'recusada', 'Sem vaga.')`, [lia.id]);
await q(`select public.kangest_escola_do_posto($1, $2::jsonb)`, [posto.id, JSON.stringify([{ ...aluno, id: 102, processo: '2026/0003', nome: 'Lia Ngola', pre_inscricao: lia.numero }])]);
check('a recusada passa a convertida', await convertidas([{ id: 102, pre_inscricao: lia.numero }]) === 1
  && (await q(`select estado from public.escola_pre_inscricoes where id = $1`, [lia.id]))[0].estado === 'convertida');

// 6. Deixar de mandar na escola ---------------------------------------------------------------------------------
await q(`select public.kangest_posto_manda_escola($1, false)`, [posto.id]);
check('o posto deixa de receber', await novidades(cursor) === null);
await limparSinais();
await pre({ ...BASE, aluno_nome: 'Tarde Ngola' });
s = await sinais();
check('e de ser acordado', s.length === 0, s);

console.log(`kangest-pre-inscricoes: ${ok} verificações certas, ${fail} falhadas`);
process.exit(fail ? 1 : 0);
