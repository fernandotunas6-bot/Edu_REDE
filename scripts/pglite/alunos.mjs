// REDE — cenário do módulo de alunos, turmas e matrículas (migração alunos_turmas_matriculas).
//
//   PGLITE_MODULE=… node scripts/pglite/alunos.mjs supabase/migrations
//
// Duas escolas, A e B. Prova-se que a equipa de A não lê nem mexe nos alunos, turmas e matrículas de
// B; que a base de dados recusa ligar dados de escolas diferentes, mesmo ao servidor; que a família
// só vê os seus; e que cada permissão só abre o que diz. Instruções em base.mjs.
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

// As escolas e as pessoas (montadas pelo servidor) ---------------------------------------------------
const [A] = await q(`insert into public.escolas (nome, slug) values ('Escola A', 'escola-a') returning id`);
const [B] = await q(`insert into public.escolas (nome, slug) values ('Escola B', 'escola-b') returning id`);
const dirA = await user('dir@a.ao'); await membro(A.id, dirA, 'direccao');
const secA = await user('sec@a.ao'); await membro(A.id, secA, 'secretaria', { gerir_alunos: true });
const profA = await user('prof@a.ao'); await membro(A.id, profA, 'professor', { lancar_notas: true });
const tesA = await user('tes@a.ao'); await membro(A.id, tesA, 'tesouraria', { confirmar_pagamentos: true });
const paiA = await user('pai@a.ao'); await membro(A.id, paiA, 'encarregado');
const alunoContaA = await user('aluno@a.ao'); await membro(A.id, alunoContaA, 'aluno');
const outroPai = await user('outro-pai@a.ao'); await membro(A.id, outroPai, 'encarregado');
const dirB = await user('dir@b.ao'); await membro(B.id, dirB, 'direccao');

// 1. A direcção de A monta o ano, as turmas, os alunos e as matrículas -------------------------------
const [anoA] = await asUser(dirA, `insert into public.anos_lectivos (escola_id, nome, inicio, fim, corrente)
  values ($1, '2026/2027', '2026-09-01', '2027-07-15', true) returning id`, [A.id]);
const [turmaA] = await asUser(dirA, `insert into public.turmas (escola_id, ano_lectivo_id, nome, classe) values ($1, $2, '7.ª A', '7.ª') returning id`, [A.id, anoA.id]);
const [ana] = await asUser(secA, `insert into public.alunos (escola_id, numero, nome, user_id) values ($1, 'A-001', 'Ana Silva', $2) returning id`, [A.id, alunoContaA]);
const [rui] = await asUser(secA, `insert into public.alunos (escola_id, numero, nome) values ($1, 'A-002', 'Rui Costa') returning id`, [A.id]);
await asUser(secA, `insert into public.aluno_encarregados (escola_id, aluno_id, nome, parentesco, user_id, principal) values ($1, $2, 'Pai da Ana', 'Pai', $3, true)`, [A.id, ana.id, paiA]);
await asUser(secA, `insert into public.aluno_encarregados (escola_id, aluno_id, nome, user_id) values ($1, $2, 'Pai do Rui', $3)`, [A.id, rui.id, outroPai]);
await asUser(dirA, `insert into public.matriculas (escola_id, aluno_id, turma_id, ano_lectivo_id, numero_na_turma) values ($1, $2, $3, $4, 1), ($1, $5, $3, $4, 2)`,
  [A.id, ana.id, turmaA.id, anoA.id, rui.id]);
check('a escola A ficou com 2 alunos matriculados', (await q(`select count(*)::int n from public.matriculas where escola_id = $1`, [A.id]))[0].n === 2);

// A escola B tem os seus.
const [anoB] = await asUser(dirB, `insert into public.anos_lectivos (escola_id, nome, inicio, fim) values ($1, '2026/2027', '2026-09-01', '2027-07-15') returning id`, [B.id]);
const [turmaB] = await asUser(dirB, `insert into public.turmas (escola_id, ano_lectivo_id, nome, classe) values ($1, $2, '7.ª A', '7.ª') returning id`, [B.id, anoB.id]);
const [beto] = await asUser(dirB, `insert into public.alunos (escola_id, numero, nome) values ($1, 'A-001', 'Beto Neto') returning id`, [B.id]);
await asUser(dirB, `insert into public.matriculas (escola_id, aluno_id, turma_id, ano_lectivo_id) values ($1, $2, $3, $4)`, [B.id, beto.id, turmaB.id, anoB.id]);
check('o mesmo número de aluno pode existir em escolas diferentes', true);

// 2. Isolamento: ler -----------------------------------------------------------------------------------
const nomes = async (sub, tabela) => (await asUser(sub, `select * from public.${tabela}`)).map((r) => r.escola_id);
for (const t of ['anos_lectivos', 'turmas', 'alunos', 'aluno_encarregados', 'matriculas']) {
  check(`a direcção de A só vê ${t} de A`, (await nomes(dirA, t)).every((e) => e === A.id) && (await nomes(dirA, t)).length > 0);
  check(`a direcção de B não vê ${t} de A`, (await nomes(dirB, t)).every((e) => e === B.id));
  await raises(`o anónimo não lê ${t}`, () => asAnon(`select * from public.${t}`), /permission denied/);
}
check('pedir o aluno de B pelo id, sendo de A, não devolve nada', (await asUser(dirA, `select id from public.alunos where id = $1`, [beto.id])).length === 0);

// 3. Isolamento: escrever, e as chaves compostas -------------------------------------------------------
await raises('a direcção de A não cria alunos na escola B', () => asUser(dirA, `insert into public.alunos (escola_id, nome) values ($1, 'Intruso')`, [B.id]), /row-level security/);
check('a direcção de A não muda o aluno de B (zero linhas)', (await asUser(dirA, `update public.alunos set nome = 'X' where id = $1 returning id`, [beto.id])).length === 0);
check('nem o apaga (zero linhas)', (await asUser(dirA, `delete from public.alunos where id = $1 returning id`, [beto.id])).length === 0);
await raises('a direcção de A não matricula o aluno de B na sua turma',
  () => asUser(dirA, `insert into public.matriculas (escola_id, aluno_id, turma_id, ano_lectivo_id) values ($1, $2, $3, $4)`, [A.id, beto.id, turmaA.id, anoA.id]), /foreign key/);
await raises('nem o servidor liga um aluno de A a uma turma de B',
  () => q(`insert into public.matriculas (escola_id, aluno_id, turma_id, ano_lectivo_id) values ($1, $2, $3, $4)`, [A.id, rui.id, turmaB.id, anoB.id]), /foreign key/);
await raises('nem cria uma turma de A num ano lectivo de B',
  () => q(`insert into public.turmas (escola_id, ano_lectivo_id, nome, classe) values ($1, $2, 'X', '7.ª')`, [A.id, anoB.id]), /foreign key/);
await raises('nem põe um encarregado de A num aluno de B',
  () => q(`insert into public.aluno_encarregados (escola_id, aluno_id, nome) values ($1, $2, 'Encarregado alheio')`, [A.id, beto.id]), /foreign key/);
await raises('um aluno não muda de escola (a matrícula prende-o)',
  () => asUser(dirA, `update public.alunos set escola_id = $1 where id = $2`, [B.id, rui.id]), /row-level security|foreign key/);

// Uma turma de outro ano lectivo da mesma escola.
const [ano2] = await asUser(dirA, `insert into public.anos_lectivos (escola_id, nome, inicio, fim) values ($1, '2027/2028', '2027-09-01', '2028-07-15') returning id`, [A.id]);
await raises('a turma tem de ser do ano lectivo da matrícula',
  () => asUser(dirA, `insert into public.matriculas (escola_id, aluno_id, turma_id, ano_lectivo_id, estado) values ($1, $2, $3, $4, 'concluida')`, [A.id, rui.id, turmaA.id, ano2.id]), /foreign key/);
await raises('um aluno não tem duas matrículas activas no mesmo ano',
  () => asUser(dirA, `insert into public.matriculas (escola_id, aluno_id, turma_id, ano_lectivo_id) values ($1, $2, $3, $4)`, [A.id, rui.id, turmaA.id, anoA.id]), /duplicate key/);
await raises('dois anos correntes na mesma escola não',
  () => asUser(dirA, `update public.anos_lectivos set corrente = true where id = $1`, [ano2.id]), /duplicate key/);
await raises('o número na turma não se repete',
  async () => {
    const [x] = await asUser(secA, `insert into public.alunos (escola_id, nome) values ($1, 'Novo') returning id`, [A.id]);
    await asUser(dirA, `insert into public.matriculas (escola_id, aluno_id, turma_id, ano_lectivo_id, numero_na_turma) values ($1, $2, $3, $4, 1)`, [A.id, x.id, turmaA.id, anoA.id]);
  }, /duplicate key/);

// 4. Cada permissão só abre o que diz ------------------------------------------------------------------
check('a secretaria (gerir_alunos) vê os alunos', (await asUser(secA, `select id from public.alunos`)).length >= 2);
await raises('a secretaria sem gerir_turmas não cria turmas',
  () => asUser(secA, `insert into public.turmas (escola_id, ano_lectivo_id, nome, classe) values ($1, $2, '7.ª B', '7.ª')`, [A.id, anoA.id]), /row-level security/);
await raises('nem matricula',
  () => asUser(secA, `insert into public.matriculas (escola_id, aluno_id, turma_id, ano_lectivo_id, estado) values ($1, $2, $3, $4, 'anulada')`, [A.id, rui.id, turmaA.id, anoA.id]), /row-level security/);
// Sem turmas atribuídas, `lancar_notas` não abre os alunos (migração disciplinas_e_leccionacao: os
// professores vêem só os das suas turmas; o cenário disciplinas.mjs prova o resto).
check('o professor (lancar_notas) sem turmas não vê os alunos', (await asUser(profA, `select id from public.alunos`)).length === 0 && (await asUser(profA, `select id from public.matriculas`)).length === 0);
await raises('o professor não cria alunos', () => asUser(profA, `insert into public.alunos (escola_id, nome) values ($1, 'X')`, [A.id]), /row-level security/);
check('o professor não muda alunos (zero linhas)', (await asUser(profA, `update public.alunos set nome = 'X' where id = $1 returning id`, [rui.id])).length === 0);
check('a tesouraria só com confirmar_pagamentos não vê os alunos', (await asUser(tesA, `select id from public.alunos`)).length === 0);
check('mas vê o ano lectivo e as turmas (é membro da escola)', (await asUser(tesA, `select id from public.turmas`)).length === 1);

// 5. A família só vê os seus ---------------------------------------------------------------------------
const doPai = await asUser(paiA, `select nome from public.alunos`);
check('o encarregado da Ana vê só a Ana', JSON.stringify(doPai.map((a) => a.nome)) === '["Ana Silva"]', doPai);
check('vê a matrícula da Ana e não a do Rui', (await asUser(paiA, `select aluno_id from public.matriculas`)).every((m) => m.aluno_id === ana.id));
check('vê os encarregados da Ana e não os do Rui', (await asUser(paiA, `select aluno_id from public.aluno_encarregados`)).every((e) => e.aluno_id === ana.id));
check('a aluna com conta vê a sua ficha', JSON.stringify((await asUser(alunoContaA, `select nome from public.alunos`)).map((a) => a.nome)) === '["Ana Silva"]');
check('o outro encarregado vê só o Rui', JSON.stringify((await asUser(outroPai, `select nome from public.alunos`)).map((a) => a.nome)) === '["Rui Costa"]');
check('o encarregado não muda a ficha (zero linhas)', (await asUser(paiA, `update public.alunos set nome = 'X' where id = $1 returning id`, [ana.id])).length === 0);
await raises('o encarregado não se acrescenta a outro aluno',
  () => asUser(paiA, `insert into public.aluno_encarregados (escola_id, aluno_id, nome, user_id) values ($1, $2, 'Eu', $3)`, [A.id, rui.id, paiA]), /row-level security/);
const [ninguem] = [await user('sem@escola.ao')];
await q(`insert into public.aluno_encarregados (escola_id, aluno_id, nome, user_id) values ($1, $2, 'Sem pertença', $3)`, [A.id, rui.id, ninguem]);
check('um encarregado ligado ao aluno mas sem pertença à escola não vê nada', (await asUser(ninguem, `select id from public.alunos`)).length === 0);

// 6. Escola desactivada fecha-se também às famílias ----------------------------------------------------
await q(`update public.escolas set activa = false where id = $1`, [A.id]);
check('com a escola desactivada, o encarregado deixa de ver o aluno', (await asUser(paiA, `select id from public.alunos`)).length === 0);
check('e a equipa também', (await asUser(secA, `select id from public.alunos`)).length === 0);
await q(`update public.escolas set activa = true where id = $1`, [A.id]);

// 7. Mudar de turma (migração matriculas_mudar_de_turma) -----------------------------------------------
const [turmaA2] = await asUser(dirA, `insert into public.turmas (escola_id, ano_lectivo_id, nome, classe) values ($1, $2, '7.ª B', '7.ª') returning id`, [A.id, anoA.id]);
const [matRui] = await q(`select id from public.matriculas where aluno_id = $1 and estado = 'activa'`, [rui.id]);
const [nova] = await asUser(dirA, `select public.mudar_de_turma($1, $2) as id`, [matRui.id, turmaA2.id]);
const depois = await q(`select id, estado, turma_id from public.matriculas where aluno_id = $1 order by created_at, estado`, [rui.id]);
check('mudar de turma fecha a antiga (transferida) e abre a nova, activa',
  depois.find((m) => m.id === matRui.id)?.estado === 'transferida' && depois.find((m) => m.id === nova.id)?.estado === 'activa'
  && depois.find((m) => m.id === nova.id)?.turma_id === turmaA2.id, depois);
await raises('só uma matrícula activa muda de turma', () => asUser(dirA, `select public.mudar_de_turma($1, $2)`, [matRui.id, turmaA.id]), /Só uma matrícula activa/);
await raises('não muda para a mesma turma', () => asUser(dirA, `select public.mudar_de_turma($1, $2)`, [nova.id, turmaA2.id]), /já está nessa turma/);
await raises('não muda para uma turma de outra escola', () => asUser(dirA, `select public.mudar_de_turma($1, $2)`, [nova.id, turmaB.id]), /desta escola e do mesmo ano/);
const [turmaOutroAno] = await asUser(dirA, `insert into public.turmas (escola_id, ano_lectivo_id, nome, classe) values ($1, $2, '8.ª A', '8.ª') returning id`, [A.id, ano2.id]);
await raises('não muda para uma turma de outro ano lectivo', () => asUser(dirA, `select public.mudar_de_turma($1, $2)`, [nova.id, turmaOutroAno.id]), /desta escola e do mesmo ano/);
await raises('a secretaria sem gerir_turmas não muda de turma', () => asUser(secA, `select public.mudar_de_turma($1, $2)`, [nova.id, turmaA.id]), /não encontrada/);
const [matBeto] = await q(`select id from public.matriculas where aluno_id = $1`, [beto.id]);
await raises('a direcção de A não mexe numa matrícula de B (nem sabe que existe)', () => asUser(dirA, `select public.mudar_de_turma($1, $2)`, [matBeto.id, turmaA.id]), /não encontrada/);
await raises('o anónimo não chama mudar_de_turma', () => asAnon(`select public.mudar_de_turma($1, $2)`, [nova.id, turmaA.id]), /permission denied/);

// 8. Não se apaga uma turma nem um ano com alunos; a escola inteira apaga-se -------------------------
await raises('não se apaga uma turma com alunos activos', () => asUser(dirA, `delete from public.turmas where id = $1`, [turmaA.id]), /tem alunos matriculados/);
await raises('nem o ano lectivo com alunos activos', () => asUser(dirA, `delete from public.anos_lectivos where id = $1`, [anoA.id]), /tem alunos matriculados/);
await asUser(dirA, `update public.matriculas set estado = 'anulada' where turma_id = $1 and estado = 'activa'`, [turmaA.id]);
await asUser(dirA, `delete from public.turmas where id = $1`, [turmaA.id]);
check('anuladas as matrículas, a turma apaga-se (com o histórico dela)', (await q(`select count(*)::int n from public.matriculas where turma_id = $1`, [turmaA.id]))[0].n === 0);
check('a escola B não perdeu nada', (await q(`select count(*)::int n from public.matriculas where escola_id = $1`, [B.id]))[0].n === 1);
await asUser(dirA, `update public.alunos set activo = false, telefone = '900' where id = $1`, [rui.id]);
check('a secretaria/direcção desactiva e edita um aluno', (await q(`select activo from public.alunos where id = $1`, [rui.id]))[0].activo === false);
await q(`delete from public.escolas where id = $1`, [B.id]);
check('apagar a escola B (administração) leva tudo em cascata, alunos matriculados incluídos',
  (await q(`select count(*)::int n from public.alunos where escola_id = $1`, [B.id]))[0].n === 0);

console.log(`alunos: ${ok} verificações passaram, ${fail} falharam`);
if (fail) process.exit(1);
