// Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).

// A gestão académica (migração 20261213090000_gestao_academica): as salas e a sala ocupada no horário, apagar
// disciplinas, professores e turmas, copiar as turmas de um ano para outro, as cargas horárias e as salas na
// fotografia do KanGest, com as migrações reais:
//   PGLITE_MODULE=… node scripts/pglite/gestao-academica.mjs supabase/migrations
// Instruções em base.mjs e em docs/GESTAO-ESCOLAR.md §20.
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

const secretaria = await user('secretaria@escola.ao', 'manager', { escola_secretaria: true });
const pedagogico = await user('pedagogico@escola.ao', 'manager', { escola_pedagogico: true });
const direccao = await user('direccao@escola.ao', 'manager', { escola_direccao: true });
const tesouraria = await user('tesouraria@escola.ao', 'manager', { escola_tesouraria: true });
const estranho = await user('estranho@exemplo.ao');

// Uma sala escrita à mão antes desta migração não se perde: a migração já correu, por isso simula-se o mesmo aqui.
const ano = await one(direccao, `insert into public.anos_lectivos (nome, inicio, fim, activo) values ('2026/2027', '2026-09-01', '2027-07-31', true) returning id`);
const ano2 = await one(direccao, `insert into public.anos_lectivos (nome, inicio, fim) values ('2027/2028', '2027-09-01', '2028-07-31') returning id`);
const classe7 = (await q(`select id from public.classes where ordem = 7`))[0].id;
const disc = Object.fromEntries((await q(`select sigla, id from public.disciplinas`)).map((d) => [d.sigla, d.id]));
for (const [sigla, carga] of [['LP', 5], ['MAT', 5], ['HIST', 2]]) {
  await as(pedagogico, `insert into public.plano_curricular (classe_id, disciplina_id, carga_semanal) values ($1, $2, $3)`, [classe7, disc[sigla], carga]);
}

// ---------------------------------------------------------------------------------------------------------------
// 1. As salas
// ---------------------------------------------------------------------------------------------------------------
const s1 = await one(secretaria, `insert into public.salas (nome, capacidade) values ('Sala 1', 30) returning id`);
const lab = await one(pedagogico, `insert into public.salas (nome, tipo, capacidade) values ('Laboratório de Química', 'laboratorio', 24) returning id`);
await raises('o nome da sala é único (sem olhar a maiúsculas)', () => as(direccao, `insert into public.salas (nome) values ('sala 1')`), /duplicate|unique|salas_nome_unico/);
await raises('a tesouraria não cria salas', () => as(tesouraria, `insert into public.salas (nome) values ('Sala 9')`), /row-level security|permission/);
check('toda a gente com conta lê as salas', (await as(estranho, `select id from public.salas`)).length === 2);
await raises('o anónimo não lê as salas', () => como('anon', '', '', `select id from public.salas`), /permission denied/);

const turmaA = await one(secretaria, `insert into public.turmas (ano_lectivo_id, classe_id, nome, capacidade, sala_id) values ($1, $2, 'A', 35, $3) returning id, sala, sala_id`, [ano.id, classe7, s1.id]);
check('escolhida a sala, o texto é o nome dela', turmaA.sala === 'Sala 1');
const turmaB = await one(secretaria, `insert into public.turmas (ano_lectivo_id, classe_id, nome, sala) values ($1, $2, 'B', ' sala 1 ') returning id, sala_id`, [ano.id, classe7]);
check('escrito só o nome, a sala é a desse nome', turmaB.sala_id === s1.id);
const turmaC = await one(secretaria, `insert into public.turmas (ano_lectivo_id, classe_id, nome, sala) values ($1, $2, 'C', 'Pavilhão') returning id, sala_id`, [ano.id, classe7]);
check('um nome que não é sala fica só como texto', turmaC.sala_id === null);
const [c2] = await as(secretaria, `update public.turmas set sala = '' where id = $1 returning sala, sala_id`, [turmaB.id]);
check('sem nome, sem sala', c2.sala === '' && c2.sala_id === null);

// O horário: a sala de cada tempo, e a sala não tem duas aulas ao mesmo tempo
const P = await one(pedagogico, `insert into public.professores (nome, carga_maxima) values ('Paula Química', 6) returning id`);
const Q = await one(pedagogico, `insert into public.professores (nome) values ('Quim História') returning id`);
for (const t of [turmaA, turmaB]) {
  await as(pedagogico, `insert into public.atribuicoes (turma_id, disciplina_id, professor_id) values ($1, $2, $3)`, [t.id, disc.MAT, P.id]);
}
await as(pedagogico, `insert into public.atribuicoes (turma_id, disciplina_id, professor_id) values ($1, $2, $3)`, [turmaA.id, disc.HIST, Q.id]);
const tempo = (turmaId, d, dia, inicio, fim, sala) => one(pedagogico,
  `insert into public.horarios (turma_id, disciplina_id, dia_semana, inicio, fim, sala) values ($1, $2, $3, $4, $5, $6) returning id, sala_id`,
  [turmaId, d, dia, inicio, fim, sala]);
const h1 = await tempo(turmaA.id, disc.MAT, 1, '07:00', '07:45', 'Laboratório de Química');
check('o tempo fica com a sala do nome', h1.sala_id === lab.id);
await raises('a sala ocupada a essa hora', () => tempo(turmaC.id, disc.LP, 1, '07:30', '08:15', 'laboratório de química'), /A sala laboratório de química já tem aula da turma 7.ª Classe A a essa hora/);
await raises('o professor continua a não estar em duas turmas', () => tempo(turmaB.id, disc.MAT, 1, '07:00', '07:45', ''), /O professor já tem aula/);
await tempo(turmaC.id, disc.LP, 1, '07:45', '08:30', 'Laboratório de Química');
check('logo a seguir, a sala está livre', true);
await tempo(turmaA.id, disc.HIST, 2, '07:00', '07:45', 'Sala 1');
await tempo(turmaA.id, disc.MAT, 2, '07:45', '08:30', 'Sala 1');
const [mudado] = await as(pedagogico, `update public.horarios set sala_id = $2 where id = $1 returning sala`, [h1.id, s1.id]);
check('mudar a sala do tempo muda o texto', mudado.sala === 'Sala 1');

// ---------------------------------------------------------------------------------------------------------------
// 2. As cargas horárias
// ---------------------------------------------------------------------------------------------------------------
// três alunos na turma A (35 lugares, na Sala 1 de 30)
await as(tesouraria, `insert into public.precos (ano_lectivo_id, classe_id, propina, taxa_matricula, taxa_confirmacao) values ($1, $2, 15000, 10000, 5000)`, [ano.id, classe7]);
for (const nome of ['Ana', 'Beto', 'Carla']) {
  const a = await one(secretaria, `insert into public.alunos (nome) values ($1) returning id`, [`${nome} Aluno`]);
  await as(secretaria, `select public.escola_matricular($1, $2, 'matricula', 0, '', '2026-09-01')`, [a.id, turmaA.id]);
}
const cargas = async (u = secretaria, a = ano.id) => (await one(u, `select public.escola_cargas_horarias($1) as r`, [a])).r;
const c = await cargas();
const tA = c.turmas.find((t) => t.id === turmaA.id);
check('a turma: a carga do plano, os tempos marcados e as disciplinas sem professor',
  tA.carga === 12 && tA.marcados === 3 && tA.sem_professor === 1 && tA.alunos === 3 && tA.nome === '7.ª Classe A', tA);
const mat = tA.disciplinas.find((d) => d.nome === 'Matemática');
check('cada disciplina: a carga, os marcados e o professor', mat.carga === 5 && mat.marcados === 2 && mat.professor === 'Paula Química', mat);
const paula = c.professores.find((p) => p.id === P.id);
check('o professor: os tempos que lhe cabem (5 + 5), os marcados e a carga máxima',
  paula.atribuida === 10 && paula.marcados === 2 && paula.turmas === 2 && paula.carga_maxima === 6, paula);
const sala1 = c.salas.find((s) => s.id === s1.id);
check('a sala: os tempos ocupados e as turmas que não cabem lá', sala1.ocupados === 3 && sala1.turmas.length === 1 && sala1.turmas[0].nao_cabe === true, sala1);
check('a direcção também vê', (await cargas(direccao)).turmas.length === 3);
await raises('a tesouraria não vê as cargas', () => cargas(tesouraria), /Sem permissão/);

// ---------------------------------------------------------------------------------------------------------------
// 3. Apagar
// ---------------------------------------------------------------------------------------------------------------
const nova = await one(pedagogico, `insert into public.disciplinas (nome, sigla) values ('Robótica', 'ROB') returning id`);
await as(pedagogico, `insert into public.plano_curricular (classe_id, disciplina_id) values ($1, $2)`, [classe7, nova.id]);
await raises('a secretaria não apaga disciplinas', () => as(secretaria, `select public.escola_apagar_disciplina($1)`, [nova.id]), /Sem permissão/);
const [{ r: apagada }] = await as(pedagogico, `select public.escola_apagar_disciplina($1) as r`, [nova.id]);
check('uma disciplina nunca usada apaga-se, e sai do plano', apagada.disciplina === 'Robótica' && apagada.do_plano === 1, apagada);
await raises('uma disciplina com professores não se apaga', () => as(pedagogico, `select public.escola_apagar_disciplina($1)`, [disc.MAT]), /já tem professores, horário, aulas ou notas: desactive-a/);
check('e fica no plano', (await q(`select count(*)::int as n from public.plano_curricular where disciplina_id = $1`, [disc.MAT]))[0].n === 1);

await raises('um professor com turmas não se apaga', () => as(pedagogico, `select public.escola_apagar_professor($1)`, [Q.id]), /dá disciplinas em turmas/);
await as(secretaria, `update public.turmas set director_id = $2 where id = $1`, [turmaC.id, Q.id]);
await raises('nem o director de turma', () => as(pedagogico, `select public.escola_apagar_professor($1)`, [Q.id]), /é director de turma/);
const R = await one(pedagogico, `insert into public.professores (nome) values ('Rui Sem Turmas') returning id`);
check('um professor sem nada apaga-se', (await one(pedagogico, `select public.escola_apagar_professor($1) as r`, [R.id])).r === 'Rui Sem Turmas');

await raises('uma turma com matrículas não se apaga', () => as(secretaria, `select public.escola_apagar_turma($1)`, [turmaA.id]), /tem matrículas/);
check('uma turma sem alunos apaga-se, com o horário e os professores', (await one(secretaria, `select public.escola_apagar_turma($1) as r`, [turmaB.id])).r === '7.ª Classe B'
  && (await q(`select count(*)::int as n from public.atribuicoes where turma_id = $1`, [turmaB.id]))[0].n === 0);
await raises('a tesouraria não apaga turmas', () => as(tesouraria, `select public.escola_apagar_turma($1)`, [turmaC.id]), /Sem permissão/);
await q(`update public.turmas set kangest_id = 77 where id = $1`, [turmaC.id]);
await raises('a turma do KanGest apaga-se lá', () => as(secretaria, `select public.escola_apagar_turma($1)`, [turmaC.id]), /vem do KanGest/);
await q(`update public.turmas set kangest_id = null where id = $1`, [turmaC.id]);

// ---------------------------------------------------------------------------------------------------------------
// 4. Copiar as turmas para o ano seguinte
// ---------------------------------------------------------------------------------------------------------------
await as(pedagogico, `update public.professores set activo = false where id = $1`, [Q.id]);
await raises('o mesmo ano não', () => as(pedagogico, `select public.escola_copiar_turmas($1, $1)`, [ano.id]), /dois anos lectivos diferentes/);
const [{ r: copia }] = await as(pedagogico, `select public.escola_copiar_turmas($1, $2) as r`, [ano.id, ano2.id]);
check('as turmas e quem dá as disciplinas (só os activos)', copia.turmas === 2 && copia.atribuicoes === 1 && copia.ja_havia === 0, copia);
const novas = await q(`select t.nome, t.sala_id, t.capacidade, t.director_id from public.turmas t where t.ano_lectivo_id = $1 order by t.nome`, [ano2.id]);
check('com a sala e os lugares; sem o director inactivo', novas[0].sala_id === s1.id && novas[0].capacidade === 35 && novas[1].director_id === null, novas);
const [{ r: outra }] = await as(secretaria, `select public.escola_copiar_turmas($1, $2) as r`, [ano.id, ano2.id]);
check('as que o ano já tem ficam; a secretaria copia sem professores', outra.turmas === 0 && outra.ja_havia === 2 && outra.atribuicoes === 0, outra);

// ---------------------------------------------------------------------------------------------------------------
// 5. As salas na fotografia académica do KanGest
// ---------------------------------------------------------------------------------------------------------------
const [posto] = await q(`insert into public.kangest_postos (nome, estado, emparelhado_em) values ('Secretaria', 'activo', now()) returning id`);
await q(`select public.kangest_posto_manda_escola($1, true)`, [posto.id]);
const novidades = async (cursores = {}) => (await como('service_role', '', '', `select public.kangest_escola_novidades($1, $2::jsonb, 200) as r`, [posto.id, JSON.stringify(cursores)]))[0].r;
let n = await novidades();
const foto = n.academico[0];
check('as salas vão na fotografia', foto.salas.map((s) => s.nome).join() === 'Laboratório de Química,Sala 1' && foto.salas[0].tipo === 'laboratorio' && foto.salas[0].capacidade === 24, foto.salas);
await as(secretaria, `update public.salas set capacidade = 32 where id = $1`, [s1.id]);
n = await novidades({ academico: { versao: foto.versao } });
check('mudar uma sala manda a fotografia outra vez', n.academico.length === 1 && n.academico[0].salas.find((s) => s.nome === 'Sala 1').capacidade === 32);

// A turma do KanGest com o nome da sala fica com a sala
await q(`insert into public.physical_stores (id, name, province, address) values ('campus-2', 'Campus 2', 'Huambo', 'Huambo') on conflict do nothing`);
const [{ r: recebidas }] = await q(`select public.kangest_escola_do_posto($1, $2::jsonb) as r`, [posto.id, JSON.stringify([
  { tipo: 'ano', id: 1, designacao: '2026/2027', inicio: '2026-09-01', fim: '2027-07-31', corrente: true },
  { tipo: 'turma', id: 10, ano_id: 1, classe: '7.ª classe', turma: 'K', sala: 'SALA 1' },
])]);
check('a turma do KanGest chega', recebidas.every((x) => x.estado === 'feita'), recebidas);
check('e fica com a sala pelo nome', (await q(`select sala_id from public.turmas where kangest_id = 10`))[0].sala_id === s1.id);
const [turmaK] = await q(`select id from public.turmas where kangest_id = 10`);
await raises('o site não muda a sala de uma turma do KanGest pela lista', () => as(secretaria, `update public.turmas set sala_id = $1 where id = $2`, [lab.id, turmaK.id]), /vem do KanGest da escola \(sala\)/);
await raises('nem pelo nome', () => as(secretaria, `update public.turmas set sala = 'Sala 2' where id = $1`, [turmaK.id]), /vem do KanGest da escola \(sala\)/);

// Apagar uma sala: as turmas e os tempos ficam com o texto
await as(secretaria, `delete from public.salas where id = $1`, [lab.id]);
const [h] = await q(`select sala, sala_id from public.horarios where turma_id = $1 and dia_semana = 1 and inicio = '07:45'`, [turmaC.id]);
check('apagada a sala, o tempo fica com o nome', h.sala === 'Laboratório de Química' && h.sala_id === null, h);

console.log(`\ngestao-academica: ${ok} certos, ${fail} falhados`);
if (fail) process.exit(1);
