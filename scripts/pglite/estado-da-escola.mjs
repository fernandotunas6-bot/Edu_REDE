// Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).

// O estado da escola num olhar (migração 20261214090000_estado_da_escola): o que está configurado e o que falta em
// cada módulo, e a ligação ao KanGest, com as migrações reais:
//   PGLITE_MODULE=… node scripts/pglite/estado-da-escola.mjs supabase/migrations
// Instruções em base.mjs e em docs/GESTAO-ESCOLAR.md §21.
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
const one = async (u, sql, params) => (await as(u, sql, params))[0];
const estado = async (u, ano = null) => (await one(u, `select public.escola_estado($1) as r`, [ano])).r;

const secretaria = await user('secretaria@escola.ao', 'manager', { escola_secretaria: true });
const pedagogico = await user('pedagogico@escola.ao', 'manager', { escola_pedagogico: true });
const direccao = await user('direccao@escola.ao', 'manager', { escola_direccao: true });
const tesouraria = await user('tesouraria@escola.ao', 'manager', { escola_tesouraria: true });
const estranho = await user('estranho@exemplo.ao');

// ---------------------------------------------------------------------------------------------------------------
// 1. Quem vê, e uma escola por configurar
// ---------------------------------------------------------------------------------------------------------------
await raises('quem não é da escola não vê', () => estado(estranho), /Sem permissão/);
let e = await estado(tesouraria);
check('a tesouraria vê', e && typeof e === 'object');
check('sem ano lectivo, o ano vem vazio', e.ano === null && e.anos === 0, e.ano);
check('as turmas a zero', e.turmas.total === 0 && e.turmas.disciplinas_sem_professor === 0, e.turmas);
check('a configuração de omissão', e.configuracao.dia_de_vencimento === 10 && Number(e.configuracao.peso_exame) === 0.4, e.configuracao);
check('sem KanGest', e.kangest.manda === false && e.kangest.postos.length === 0, e.kangest);
check('as classes na oferta e as sem plano', e.classes.na_oferta > 0 && e.plano.classes_sem_plano.length === e.classes.na_oferta, e.plano);

// ---------------------------------------------------------------------------------------------------------------
// 2. O ano activo, o plano, as turmas e os preços
// ---------------------------------------------------------------------------------------------------------------
const ano = await one(direccao, `insert into public.anos_lectivos (nome, inicio, fim, activo) values ('2026/2027', '2026-09-01', '2027-07-31', true) returning id`);
const classe7 = (await q(`select id from public.classes where ordem = 7`))[0].id;
const disc = Object.fromEntries((await q(`select sigla, id from public.disciplinas`)).map((d) => [d.sigla, d.id]));
for (const [sigla, carga] of [['LP', 5], ['MAT', 5]]) {
  await as(pedagogico, `insert into public.plano_curricular (classe_id, disciplina_id, carga_semanal) values ($1, $2, $3)`, [classe7, disc[sigla], carga]);
}
const marta = await one(pedagogico, `insert into public.professores (nome, carga_maxima) values ('Marta Chissola', 4) returning id`);
await one(pedagogico, `insert into public.professores (nome) values ('Paulo Livre') returning id`);
const sala = await one(secretaria, `insert into public.salas (nome, capacidade) values ('Sala 1', 30) returning id`);
const turmaA = await one(secretaria, `insert into public.turmas (ano_lectivo_id, classe_id, nome, capacidade, sala_id) values ($1, $2, 'A', 2, $3) returning id`, [ano.id, classe7, sala.id]);
await one(secretaria, `insert into public.turmas (ano_lectivo_id, classe_id, nome) values ($1, $2, 'B') returning id`, [ano.id, classe7]);
await as(pedagogico, `insert into public.atribuicoes (turma_id, disciplina_id, professor_id) values ($1, $2, $3), ($1, $4, $3)`, [turmaA.id, disc.LP, marta.id, disc.MAT]);
await as(pedagogico, `update public.turmas set director_id = $1 where id = $2`, [marta.id, turmaA.id]);

e = await estado(secretaria);
check('sem ano pedido, o activo', e.ano?.id === ano.id && e.ano.activo === true && e.anos === 1, e.ano);
check('os trimestres do ano (sem datas)', e.trimestres.total === 3 && e.trimestres.com_datas === 0, e.trimestres);
check('a 7.ª já tem plano', !e.plano.classes_sem_plano.includes('7.ª Classe'), e.plano.classes_sem_plano);
check('a 7.ª não tem preços', JSON.stringify(e.precos.classes_sem_preco) === JSON.stringify(['7.ª Classe']), e.precos);
check('as turmas: sem director, sem sala, sem horário', e.turmas.total === 2 && e.turmas.sem_director === 1 && e.turmas.sem_sala === 1 && e.turmas.sem_horario === 2, e.turmas);
check('as disciplinas sem professor (as duas da turma B)', e.turmas.disciplinas_sem_professor === 2, e.turmas);
check('a Marta passa a carga máxima (10 tempos para 4)', e.professores.activos === 2 && e.professores.acima_do_maximo === 1 && e.professores.com_conta === 0, e.professores);
check('as salas', e.salas.activas === 1 && e.salas.lugares === 30, e.salas);

// os preços e as matrículas: dois alunos (a turma A enche), um terceiro por matricular e sem encarregado
await as(tesouraria, `insert into public.precos (ano_lectivo_id, classe_id, propina, taxa_matricula, taxa_confirmacao) values ($1, $2, 15000, 10000, 5000)`, [ano.id, classe7]);
for (const nome of ['Ana', 'Beto']) {
  const a = await one(secretaria, `insert into public.alunos (nome) values ($1) returning id`, [`${nome} Aluno`]);
  await as(secretaria, `select public.escola_matricular($1, $2, 'matricula', 0, '', '2026-09-01')`, [a.id, turmaA.id]);
}
await one(secretaria, `insert into public.alunos (nome) values ('Carla Aluna') returning id`);
e = await estado(direccao, ano.id);
check('com preços', e.precos.classes_sem_preco.length === 0, e.precos);
check('a turma A cheia', e.turmas.cheias === 1 && e.turmas.alunos === 2 && e.turmas.lugares === 42, e.turmas);
check('os alunos: activos, matrículas, por matricular, sem encarregado', e.alunos.activos === 3 && e.alunos.matriculas === 2 && e.alunos.sem_matricula === 1 && e.alunos.sem_encarregado === 3, e.alunos);

// ---------------------------------------------------------------------------------------------------------------
// 3. A ligação ao KanGest
// ---------------------------------------------------------------------------------------------------------------
await q(`insert into public.kangest_postos (nome, estado, emparelhado_em, ultima_sinc, ultimo_erro, versao_programa) values
  ('Secretaria', 'activo', now(), now() - interval '2 hours', '', '1.4.14'),
  ('Antigo', 'revogado', now(), null, '', '')`);
const [posto] = await q(`select id from public.kangest_postos where nome = 'Secretaria'`);
await q(`select public.kangest_posto_manda_escola($1, true)`, [posto.id]);
await q(`update public.kangest_postos set ultimo_erro = 'Sem rede' where id = $1`, [posto.id]);
e = await estado(pedagogico);
check('o posto que manda (o revogado não aparece)', e.kangest.manda === true && e.kangest.postos.length === 1, e.kangest);
const p = e.kangest.postos[0];
check('com a última sincronização, o erro e a versão', p.nome === 'Secretaria' && p.manda_escola === true && p.ultima_sinc && p.ultimo_erro === 'Sem rede' && p.versao_programa === '1.4.14', p);
check('sem a chave do posto', !('chave_publica' in p) && !('codigo_resumo' in p), Object.keys(p));

console.log(`\nestado-da-escola: ${ok} certos, ${fail} falhados`);
if (fail) process.exit(1);
