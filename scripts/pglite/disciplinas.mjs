// REDE — cenário das disciplinas e da leccionação (migração disciplinas_e_leccionacao).
//
//   PGLITE_MODULE=… node scripts/pglite/disciplinas.mjs supabase/migrations
//
// Duas escolas, A e B. Prova-se que as disciplinas e as atribuições não passam de uma escola para
// a outra; que só a equipa da própria escola lecciona ou dirige uma turma (mesmo para o servidor);
// e que um professor vê só os alunos, as matrículas e os encarregados das suas turmas, e deixa de os
// ver quando sai da turma ou da escola. Instruções em base.mjs.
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
const asUser = (sub, sql, params = []) => db.transaction(async (tx) => {
  await tx.query(`select set_config('request.jwt.claim.role', 'authenticated', true), set_config('request.jwt.claim.sub', $1, true),
                         set_config('request.jwt.claim.aal', 'aal1', true), set_config('request.headers', '{}', true)`, [sub]);
  await tx.exec('set local role authenticated');
  return (await tx.query(sql, params)).rows;
});
const asAnon = (sql, params = []) => db.transaction(async (tx) => {
  await tx.query(`select set_config('request.jwt.claim.role', 'anon', true), set_config('request.jwt.claim.sub', '', true)`);
  await tx.exec('set local role anon');
  return (await tx.query(sql, params)).rows;
});
const user = async (email) => (await q(`insert into auth.users (email, email_confirmed_at) values ($1, now()) returning id`, [email]))[0].id;
const membro = (escola, uid, papel, permissoes = {}) =>
  q(`insert into public.escola_membros (escola_id, user_id, papel, permissoes) values ($1, $2, $3, $4)`, [escola, uid, papel, JSON.stringify(permissoes)]);
const nomes = (rows) => rows.map((r) => r.nome).sort();

// As escolas e as pessoas -----------------------------------------------------------------------------
const [A] = await q(`insert into public.escolas (nome, slug) values ('Escola A', 'escola-a') returning id`);
const [B] = await q(`insert into public.escolas (nome, slug) values ('Escola B', 'escola-b') returning id`);
const dirA = await user('dir@a.ao'); await membro(A.id, dirA, 'direccao');
const secA = await user('sec@a.ao'); await membro(A.id, secA, 'secretaria', { gerir_alunos: true });
const profM = await user('mat@a.ao'); await membro(A.id, profM, 'professor', { lancar_notas: true });
const profP = await user('port@a.ao'); await membro(A.id, profP, 'professor', { lancar_notas: true, gerir_assiduidade: true });
const pedag = await user('pedagogico@a.ao'); await membro(A.id, pedag, 'secretaria', { ver_pautas: true });
const paiA = await user('pai@a.ao'); await membro(A.id, paiA, 'encarregado');
const dirB = await user('dir@b.ao'); await membro(B.id, dirB, 'direccao');
const profB = await user('prof@b.ao'); await membro(B.id, profB, 'professor', { lancar_notas: true });

// A escola A: um ano, duas turmas, três alunos -------------------------------------------------------
const [ano] = await asUser(dirA, `insert into public.anos_lectivos (escola_id, nome, inicio, fim, corrente) values ($1, '2026/2027', '2026-09-01', '2027-07-15', true) returning id`, [A.id]);
const [t7a] = await asUser(dirA, `insert into public.turmas (escola_id, ano_lectivo_id, nome, classe) values ($1, $2, '7.ª A', '7.ª') returning id`, [A.id, ano.id]);
const [t7b] = await asUser(dirA, `insert into public.turmas (escola_id, ano_lectivo_id, nome, classe) values ($1, $2, '7.ª B', '7.ª') returning id`, [A.id, ano.id]);
const [ana] = await asUser(secA, `insert into public.alunos (escola_id, nome) values ($1, 'Ana Silva') returning id`, [A.id]);
const [rui] = await asUser(secA, `insert into public.alunos (escola_id, nome) values ($1, 'Rui Costa') returning id`, [A.id]);
const [eva] = await asUser(secA, `insert into public.alunos (escola_id, nome) values ($1, 'Eva Lopes') returning id`, [A.id]);
await asUser(secA, `insert into public.aluno_encarregados (escola_id, aluno_id, nome, user_id) values ($1, $2, 'Pai da Ana', $3), ($1, $4, 'Mãe da Eva', null)`, [A.id, ana.id, paiA, eva.id]);
await asUser(dirA, `insert into public.matriculas (escola_id, aluno_id, turma_id, ano_lectivo_id) values ($1, $2, $3, $5), ($1, $4, $3, $5)`, [A.id, ana.id, t7a.id, rui.id, ano.id]);
await asUser(dirA, `insert into public.matriculas (escola_id, aluno_id, turma_id, ano_lectivo_id) values ($1, $2, $3, $4)`, [A.id, eva.id, t7b.id, ano.id]);

// A escola B.
const [anoB] = await asUser(dirB, `insert into public.anos_lectivos (escola_id, nome, inicio, fim) values ($1, '2026/2027', '2026-09-01', '2027-07-15') returning id`, [B.id]);
const [tB] = await asUser(dirB, `insert into public.turmas (escola_id, ano_lectivo_id, nome, classe) values ($1, $2, '7.ª A', '7.ª') returning id`, [B.id, anoB.id]);
const [matB] = await asUser(dirB, `insert into public.disciplinas (escola_id, nome, sigla) values ($1, 'Matemática', 'MAT') returning id`, [B.id]);

// 1. Disciplinas --------------------------------------------------------------------------------------
const [mat] = await asUser(dirA, `insert into public.disciplinas (escola_id, nome, sigla) values ($1, 'Matemática', 'MAT') returning id`, [A.id]);
const [port] = await asUser(dirA, `insert into public.disciplinas (escola_id, nome, sigla) values ($1, 'Língua Portuguesa', 'LP') returning id`, [A.id]);
check('o mesmo nome de disciplina existe em escolas diferentes', true);
await raises('o nome não se repete na escola, nem com maiúsculas e espaços',
  () => asUser(dirA, `insert into public.disciplinas (escola_id, nome) values ($1, ' matemática ')`, [A.id]), /duplicate key/);
await raises('a secretaria sem gerir_turmas não cria disciplinas',
  () => asUser(secA, `insert into public.disciplinas (escola_id, nome) values ($1, 'Física')`, [A.id]), /row-level security/);
await raises('a direcção de A não cria disciplinas na escola B',
  () => asUser(dirA, `insert into public.disciplinas (escola_id, nome) values ($1, 'Intrusa')`, [B.id]), /row-level security/);
check('a direcção de A não muda a disciplina de B (zero linhas)',
  (await asUser(dirA, `update public.disciplinas set nome = 'Mudada' where id = $1 returning id`, [matB.id])).length === 0);
check('os membros de A vêem as disciplinas de A e só essas',
  JSON.stringify(nomes(await asUser(paiA, `select nome, escola_id from public.disciplinas`))) === '["Língua Portuguesa","Matemática"]');
check('a direcção de B não vê as de A', (await asUser(dirB, `select escola_id from public.disciplinas`)).every((d) => d.escola_id === B.id));
await raises('o anónimo não lê disciplinas', () => asAnon(`select * from public.disciplinas`), /permission denied/);
await raises('o anónimo não lê a leccionação', () => asAnon(`select * from public.turma_disciplinas`), /permission denied/);

// 2. Atribuir professores ------------------------------------------------------------------------------
await asUser(dirA, `insert into public.turma_disciplinas (escola_id, turma_id, disciplina_id, professor_id, carga_horaria) values ($1, $2, $3, $4, 5)`, [A.id, t7a.id, mat.id, profM]);
await asUser(dirA, `insert into public.turma_disciplinas (escola_id, turma_id, disciplina_id, professor_id) values ($1, $2, $3, $4)`, [A.id, t7b.id, port.id, profP]);
await raises('a mesma disciplina não se repete na turma',
  () => asUser(dirA, `insert into public.turma_disciplinas (escola_id, turma_id, disciplina_id) values ($1, $2, $3)`, [A.id, t7a.id, mat.id]), /duplicate key/);
await raises('nem o servidor põe um professor de B a leccionar em A',
  () => q(`insert into public.turma_disciplinas (escola_id, turma_id, disciplina_id, professor_id) values ($1, $2, $3, $4)`, [A.id, t7a.id, port.id, profB]), /não é da equipa desta escola/);
await raises('nem um encarregado da escola',
  () => q(`insert into public.turma_disciplinas (escola_id, turma_id, disciplina_id, professor_id) values ($1, $2, $3, $4)`, [A.id, t7a.id, port.id, paiA]), /não é da equipa desta escola/);
await raises('nem o director de turma pode ser de outra escola',
  () => asUser(dirA, `update public.turmas set director_turma = $1 where id = $2`, [profB, t7a.id]), /não é da equipa desta escola/);
await raises('nem se liga uma disciplina de B a uma turma de A',
  () => q(`insert into public.turma_disciplinas (escola_id, turma_id, disciplina_id) values ($1, $2, $3)`, [A.id, t7a.id, matB.id]), /foreign key/);
await raises('nem uma turma de B com a escola de A',
  () => q(`insert into public.turma_disciplinas (escola_id, turma_id, disciplina_id) values ($1, $2, $3)`, [A.id, tB.id, mat.id]), /foreign key/);
await raises('o professor não se atribui turmas a si próprio',
  () => asUser(profM, `insert into public.turma_disciplinas (escola_id, turma_id, disciplina_id, professor_id) values ($1, $2, $3, $4)`, [A.id, t7b.id, mat.id, profM]), /row-level security/);
check('nem muda a atribuição de outro (zero linhas)',
  (await asUser(profM, `update public.turma_disciplinas set professor_id = $1 where turma_id = $2 returning id`, [profM, t7b.id])).length === 0);
await raises('a carga horária tem limites',
  () => asUser(dirA, `update public.turma_disciplinas set carga_horaria = 99 where turma_id = $1`, [t7a.id]), /check constraint/);

// 3. Cada professor vê só as suas turmas ---------------------------------------------------------------
check('o professor de Matemática (7.ª A) vê a Ana e o Rui, não a Eva',
  JSON.stringify(nomes(await asUser(profM, `select nome from public.alunos`))) === '["Ana Silva","Rui Costa"]');
check('e só as matrículas da 7.ª A', (await asUser(profM, `select turma_id from public.matriculas`)).every((m) => m.turma_id === t7a.id));
check('e o encarregado da Ana, não a mãe da Eva',
  JSON.stringify(nomes(await asUser(profM, `select nome from public.aluno_encarregados`))) === '["Pai da Ana"]');
check('o professor de Português (7.ª B) vê só a Eva, mesmo com gerir_assiduidade',
  JSON.stringify(nomes(await asUser(profP, `select nome from public.alunos`))) === '["Eva Lopes"]');
check('pedir a Eva pelo id ao professor da 7.ª A não devolve nada',
  (await asUser(profM, `select id from public.alunos where id = $1`, [eva.id])).length === 0);
check('ver_pautas abre a escola inteira', (await asUser(pedag, `select id from public.alunos`)).length === 3);
check('o professor de A não vê nada de B', (await asUser(profM, `select escola_id from public.turma_disciplinas`)).every((t) => t.escola_id === A.id));
check('o professor de B não vê os alunos de A', (await asUser(profB, `select id from public.alunos`)).length === 0);

// O director de turma vê a turma dele, sem leccionar.
await asUser(dirA, `update public.turmas set director_turma = $1 where id = $2`, [profM, t7b.id]);
check('como director da 7.ª B, o professor de Matemática passa a ver também a Eva',
  JSON.stringify(nomes(await asUser(profM, `select nome from public.alunos`))) === '["Ana Silva","Eva Lopes","Rui Costa"]');
await asUser(dirA, `update public.turmas set director_turma = null where id = $1`, [t7b.id]);

// Um aluno que sai da turma sai também da vista do professor.
await asUser(dirA, `update public.matriculas set estado = 'anulada' where aluno_id = $1`, [rui.id]);
check('com a matrícula do Rui anulada, o professor deixa de ver a ficha dele',
  JSON.stringify(nomes(await asUser(profM, `select nome from public.alunos`))) === '["Ana Silva"]');
check('mas continua a ver a matrícula anulada na sua turma (histórico da turma)',
  (await asUser(profM, `select estado from public.matriculas where aluno_id = $1`, [rui.id]))[0]?.estado === 'anulada');

// O professor que sai da turma, ou da escola, deixa de ver.
await asUser(dirA, `update public.turma_disciplinas set professor_id = null where turma_id = $1 and disciplina_id = $2`, [t7a.id, mat.id]);
check('sem a atribuição, o professor de Matemática não vê alunos', (await asUser(profM, `select id from public.alunos`)).length === 0);
await asUser(dirA, `update public.turma_disciplinas set professor_id = $1 where turma_id = $2 and disciplina_id = $3`, [profM, t7a.id, mat.id]);
await q(`update public.escola_membros set activo = false where user_id = $1`, [profM]);
check('desactivado na escola, deixa de ver mesmo atribuído', (await asUser(profM, `select id from public.alunos`)).length === 0);
await raises('e não pode receber turmas novas',
  () => asUser(dirA, `insert into public.turma_disciplinas (escola_id, turma_id, disciplina_id, professor_id) values ($1, $2, $3, $4)`, [A.id, t7b.id, mat.id, profM]), /não é da equipa desta escola/);
await q(`update public.escola_membros set activo = true where user_id = $1`, [profM]);
await q(`update public.escolas set activa = false where id = $1`, [A.id]);
check('com a escola desactivada, o professor não vê alunos', (await asUser(profM, `select id from public.alunos`)).length === 0);
await q(`update public.escolas set activa = true where id = $1`, [A.id]);

// MFA: um professor com factor verificado precisa de aal2.
await q(`insert into auth.mfa_factors (user_id, status, factor_type) values ($1, 'verified', 'totp')`, [profM]).catch(async () => {
  await q(`insert into auth.mfa_factors (user_id, status) values ($1, 'verified')`, [profM]);
});
check('com MFA ligado e a sessão em aal1, o professor não vê alunos', (await asUser(profM, `select id from public.alunos`)).length === 0);
await q(`delete from auth.mfa_factors where user_id = $1`, [profM]);

// 4. A lista de quem pode leccionar --------------------------------------------------------------------
const lista = await asUser(dirA, `select user_id, papel from public.professores_da_escola($1)`, [A.id]);
check('a direcção vê os professores e a direcção da escola, sem secretaria nem encarregados',
  lista.length === 3 && lista.some((p) => p.user_id === profM) && lista.some((p) => p.user_id === dirA) && !lista.some((p) => p.user_id === secA || p.user_id === paiA), lista);
check('a direcção de B não vê os professores de A', (await asUser(dirB, `select user_id from public.professores_da_escola($1)`, [A.id])).length === 0);
check('um professor sem gerir_turmas não recebe a lista', (await asUser(profM, `select user_id from public.professores_da_escola($1)`, [A.id])).length === 0);
await raises('o anónimo não chama professores_da_escola', () => asAnon(`select * from public.professores_da_escola($1)`, [A.id]), /permission denied/);

// 5. Apagar --------------------------------------------------------------------------------------------
await asUser(dirA, `delete from public.disciplinas where id = $1`, [port.id]);
check('apagar a disciplina leva as suas atribuições', (await q(`select count(*)::int n from public.turma_disciplinas where disciplina_id = $1`, [port.id]))[0].n === 0);
check('a escola B não perdeu nada', (await q(`select count(*)::int n from public.disciplinas where escola_id = $1`, [B.id]))[0].n === 1);
await q(`delete from public.escolas where id = $1`, [A.id]);
check('apagar a escola A leva as disciplinas e a leccionação', (await q(`select count(*)::int n from public.turma_disciplinas`))[0].n === 0
  && (await q(`select count(*)::int n from public.disciplinas where escola_id = $1`, [A.id]))[0].n === 0);

console.log(`disciplinas: ${ok} verificações passaram, ${fail} falharam`);
if (fail) process.exit(1);
