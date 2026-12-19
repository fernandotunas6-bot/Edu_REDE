// REDE — cenário das notas e pautas (migração notas_e_pautas).
//
//   PGLITE_MODULE=… node scripts/pglite/notas.mjs supabase/migrations
//
// Prova-se que só lança notas quem lecciona a disciplina na turma (ou a direcção); que cada um vê
// só o que deve: o professor a sua disciplina, o director de turma a turma, a família só o seu aluno
// e só o que foi publicado; que o período fechado trava tudo; que cada mudança fica no histórico; e
// que nada passa de uma escola para a outra. Instruções em base.mjs.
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
const valores = (rows) => rows.map((r) => `${r.nome}:${r.valor}`).sort();
const notasVistas = (sub) => asUser(sub, `select a.nome, n.valor from public.notas n join public.alunos a on a.id = n.aluno_id`);

// As escolas e as pessoas -----------------------------------------------------------------------------
const [A] = await q(`insert into public.escolas (nome, slug) values ('Escola A', 'escola-a') returning id`);
const [B] = await q(`insert into public.escolas (nome, slug) values ('Escola B', 'escola-b') returning id`);
const dirA = await user('dir@a.ao'); await membro(A.id, dirA, 'direccao');
const secA = await user('sec@a.ao'); await membro(A.id, secA, 'secretaria', { gerir_alunos: true });
const profM = await user('mat@a.ao'); await membro(A.id, profM, 'professor', { lancar_notas: true });
const profP = await user('port@a.ao'); await membro(A.id, profP, 'professor', { lancar_notas: true });
const dt = await user('dt@a.ao'); await membro(A.id, dt, 'professor');
const pedag = await user('pedagogico@a.ao'); await membro(A.id, pedag, 'secretaria', { ver_pautas: true });
const paiAna = await user('pai-ana@a.ao'); await membro(A.id, paiAna, 'encarregado');
const paiRui = await user('pai-rui@a.ao'); await membro(A.id, paiRui, 'encarregado');
const contaAna = await user('ana@a.ao'); await membro(A.id, contaAna, 'aluno');
const dirB = await user('dir@b.ao'); await membro(B.id, dirB, 'direccao');
const profB = await user('prof@b.ao'); await membro(B.id, profB, 'professor', { lancar_notas: true });

// A escola A: ano, turmas, disciplinas, alunos -----------------------------------------------------
const [ano] = await asUser(dirA, `insert into public.anos_lectivos (escola_id, nome, inicio, fim, corrente) values ($1, '2026/2027', '2026-09-01', '2027-07-15', true) returning id`, [A.id]);
const [ano2] = await asUser(dirA, `insert into public.anos_lectivos (escola_id, nome, inicio, fim) values ($1, '2027/2028', '2027-09-01', '2028-07-15') returning id`, [A.id]);
const [t7a] = await asUser(dirA, `insert into public.turmas (escola_id, ano_lectivo_id, nome, classe, director_turma) values ($1, $2, '7.ª A', '7.ª', $3) returning id`, [A.id, ano.id, dt]);
const [t7b] = await asUser(dirA, `insert into public.turmas (escola_id, ano_lectivo_id, nome, classe) values ($1, $2, '7.ª B', '7.ª') returning id`, [A.id, ano.id]);
const [mat] = await asUser(dirA, `insert into public.disciplinas (escola_id, nome) values ($1, 'Matemática') returning id`, [A.id]);
const [port] = await asUser(dirA, `insert into public.disciplinas (escola_id, nome) values ($1, 'Português') returning id`, [A.id]);
const [mat7a] = await asUser(dirA, `insert into public.turma_disciplinas (escola_id, turma_id, disciplina_id, professor_id) values ($1, $2, $3, $4) returning id`, [A.id, t7a.id, mat.id, profM]);
const [port7a] = await asUser(dirA, `insert into public.turma_disciplinas (escola_id, turma_id, disciplina_id, professor_id) values ($1, $2, $3, $4) returning id`, [A.id, t7a.id, port.id, profP]);
const [ana] = await asUser(secA, `insert into public.alunos (escola_id, nome, user_id) values ($1, 'Ana', $2) returning id`, [A.id, contaAna]);
const [rui] = await asUser(secA, `insert into public.alunos (escola_id, nome) values ($1, 'Rui') returning id`, [A.id]);
const [eva] = await asUser(secA, `insert into public.alunos (escola_id, nome) values ($1, 'Eva') returning id`, [A.id]);
await asUser(secA, `insert into public.aluno_encarregados (escola_id, aluno_id, nome, user_id) values ($1, $2, 'Pai da Ana', $3), ($1, $4, 'Pai do Rui', $5)`, [A.id, ana.id, paiAna, rui.id, paiRui]);
await asUser(dirA, `insert into public.matriculas (escola_id, aluno_id, turma_id, ano_lectivo_id) values ($1, $2, $4, $5), ($1, $3, $4, $5)`, [A.id, ana.id, rui.id, t7a.id, ano.id]);
await asUser(dirA, `insert into public.matriculas (escola_id, aluno_id, turma_id, ano_lectivo_id) values ($1, $2, $3, $4)`, [A.id, eva.id, t7b.id, ano.id]);

// A escola B.
const [anoB] = await asUser(dirB, `insert into public.anos_lectivos (escola_id, nome, inicio, fim) values ($1, '2026/2027', '2026-09-01', '2027-07-15') returning id`, [B.id]);
const [tB] = await asUser(dirB, `insert into public.turmas (escola_id, ano_lectivo_id, nome, classe) values ($1, $2, '7.ª A', '7.ª') returning id`, [B.id, anoB.id]);
const [dB] = await asUser(dirB, `insert into public.disciplinas (escola_id, nome) values ($1, 'Matemática') returning id`, [B.id]);
const [tdB] = await asUser(dirB, `insert into public.turma_disciplinas (escola_id, turma_id, disciplina_id, professor_id) values ($1, $2, $3, $4) returning id`, [B.id, tB.id, dB.id, profB]);
const [pB] = await asUser(dirB, `insert into public.periodos (escola_id, ano_lectivo_id, nome, ordem) values ($1, $2, '1.º Trimestre', 1) returning id`, [B.id, anoB.id]);
const [beto] = await asUser(dirB, `insert into public.alunos (escola_id, nome) values ($1, 'Beto') returning id`, [B.id]);
await asUser(dirB, `insert into public.matriculas (escola_id, aluno_id, turma_id, ano_lectivo_id) values ($1, $2, $3, $4)`, [B.id, beto.id, tB.id, anoB.id]);
const [avB] = await asUser(profB, `insert into public.avaliacoes (escola_id, turma_disciplina_id, periodo_id, nome) values ($1, $2, $3, 'Teste B') returning id`, [B.id, tdB.id, pB.id]);
await asUser(profB, `insert into public.notas (escola_id, avaliacao_id, aluno_id, valor) values ($1, $2, $3, 18)`, [B.id, avB.id, beto.id]);

// 1. Períodos -----------------------------------------------------------------------------------------
const [p1] = await asUser(dirA, `insert into public.periodos (escola_id, ano_lectivo_id, nome, ordem, inicio, fim) values ($1, $2, '1.º Trimestre', 1, '2026-09-01', '2026-12-15') returning id`, [A.id, ano.id]);
const [p2] = await asUser(dirA, `insert into public.periodos (escola_id, ano_lectivo_id, nome, ordem) values ($1, $2, '2.º Trimestre', 2) returning id`, [A.id, ano.id]);
const [pOutroAno] = await asUser(dirA, `insert into public.periodos (escola_id, ano_lectivo_id, nome, ordem) values ($1, $2, '1.º Trimestre', 1) returning id`, [A.id, ano2.id]);
await raises('a ordem do período não se repete no ano', () => asUser(dirA, `insert into public.periodos (escola_id, ano_lectivo_id, nome, ordem) values ($1, $2, 'Outro', 1)`, [A.id, ano.id]), /duplicate key/);
await raises('o professor não cria períodos', () => asUser(profM, `insert into public.periodos (escola_id, ano_lectivo_id, nome, ordem) values ($1, $2, '3.º Trimestre', 3)`, [A.id, ano.id]), /row-level security/);
await raises('nem o servidor põe um período de A num ano de B', () => q(`insert into public.periodos (escola_id, ano_lectivo_id, nome, ordem) values ($1, $2, 'X1', 3)`, [A.id, anoB.id]), /foreign key/);
check('a família vê os períodos (é membro)', (await asUser(paiAna, `select id from public.periodos`)).length === 3);
check('a direcção de B não vê os de A', (await asUser(dirB, `select escola_id from public.periodos`)).every((p) => p.escola_id === B.id));

// 2. Avaliações: só quem lecciona ---------------------------------------------------------------------
const [teste1] = await asUser(profM, `insert into public.avaliacoes (escola_id, turma_disciplina_id, periodo_id, nome, peso) values ($1, $2, $3, '1.º teste', 2) returning id, criada_por`, [A.id, mat7a.id, p1.id]);
check('o professor de Matemática cria a avaliação da sua disciplina, e fica como autor', teste1.criada_por === profM);
await raises('mas não a de Português', () => asUser(profM, `insert into public.avaliacoes (escola_id, turma_disciplina_id, periodo_id, nome) values ($1, $2, $3, 'Intrusa')`, [A.id, port7a.id, p1.id]), /row-level security/);
await raises('o director de turma sem lancar_notas não cria avaliações', () => asUser(dt, `insert into public.avaliacoes (escola_id, turma_disciplina_id, periodo_id, nome) values ($1, $2, $3, 'DT')`, [A.id, mat7a.id, p1.id]), /row-level security/);
await raises('a secretaria não cria avaliações', () => asUser(secA, `insert into public.avaliacoes (escola_id, turma_disciplina_id, periodo_id, nome) values ($1, $2, $3, 'Sec')`, [A.id, mat7a.id, p1.id]), /row-level security/);
await raises('o professor de B não cria avaliações em A', () => asUser(profB, `insert into public.avaliacoes (escola_id, turma_disciplina_id, periodo_id, nome) values ($1, $2, $3, 'B')`, [A.id, mat7a.id, p1.id]), /row-level security/);
await raises('o período tem de ser do ano lectivo da turma', () => asUser(profM, `insert into public.avaliacoes (escola_id, turma_disciplina_id, periodo_id, nome) values ($1, $2, $3, 'Fora do ano')`, [A.id, mat7a.id, pOutroAno.id]), /mesmo ano lectivo/);
await raises('nem o servidor usa um período de B numa avaliação de A', () => q(`insert into public.avaliacoes (escola_id, turma_disciplina_id, periodo_id, nome) values ($1, $2, $3, 'Mistura')`, [A.id, mat7a.id, pB.id]), /foreign key|desta escola/);
await raises('nem a disciplina de B numa avaliação de A', () => q(`insert into public.avaliacoes (escola_id, turma_disciplina_id, periodo_id, nome) values ($1, $2, $3, 'Mistura')`, [A.id, tdB.id, p1.id]), /foreign key|desta escola/);
const [trabDir] = await asUser(dirA, `insert into public.avaliacoes (escola_id, turma_disciplina_id, periodo_id, nome, tipo, escala) values ($1, $2, $3, 'Trabalho', 'trabalho', 10) returning id`, [A.id, port7a.id, p1.id]);
check('a direcção cria avaliações em qualquer disciplina', !!trabDir.id);

// 3. Notas ---------------------------------------------------------------------------------------------
await asUser(profM, `insert into public.notas (escola_id, avaliacao_id, aluno_id, valor) values ($1, $2, $3, 15), ($1, $2, $4, 9.5)`, [A.id, teste1.id, ana.id, rui.id]);
check('o professor lança as notas e fica como quem lançou', (await q(`select lancada_por from public.notas where avaliacao_id = $1`, [teste1.id])).every((n) => n.lancada_por === profM));
await raises('a nota não passa a escala', () => asUser(dirA, `insert into public.notas (escola_id, avaliacao_id, aluno_id, valor) values ($1, $2, $3, 12)`, [A.id, trabDir.id, ana.id]), /passa a escala/);
await raises('nem é negativa', () => asUser(dirA, `insert into public.notas (escola_id, avaliacao_id, aluno_id, valor) values ($1, $2, $3, -1)`, [A.id, trabDir.id, ana.id]), /check constraint/);
await raises('só leva nota quem está na turma', () => asUser(profM, `insert into public.notas (escola_id, avaliacao_id, aluno_id, valor) values ($1, $2, $3, 10)`, [A.id, teste1.id, eva.id]), /não está matriculado nesta turma/);
await raises('nem o servidor dá nota a um aluno de B numa avaliação de A', () => q(`insert into public.notas (escola_id, avaliacao_id, aluno_id, valor) values ($1, $2, $3, 10)`, [A.id, teste1.id, beto.id]), /foreign key|não está matriculado/);
await raises('a mesma avaliação não leva duas notas do mesmo aluno', () => asUser(profM, `insert into public.notas (escola_id, avaliacao_id, aluno_id, valor) values ($1, $2, $3, 10)`, [A.id, teste1.id, ana.id]), /duplicate key/);
await raises('o professor de Português não lança na de Matemática', () => asUser(profP, `update public.notas set valor = 20 where avaliacao_id = $1 returning id`, [teste1.id]).then((r) => { if (!r.length) throw new Error('row-level security: zero linhas'); }), /row-level security/);
await raises('uma nota não muda de aluno', () => asUser(profM, `update public.notas set aluno_id = $1 where avaliacao_id = $2 and aluno_id = $3`, [rui.id, teste1.id, ana.id]), /não muda de aluno|duplicate key/);
await raises('sem valor, só se for falta', () => asUser(dirA, `insert into public.notas (escola_id, avaliacao_id, aluno_id) values ($1, $2, $3)`, [A.id, trabDir.id, ana.id]), /check constraint/);
await asUser(dirA, `insert into public.notas (escola_id, avaliacao_id, aluno_id, valor, falta) values ($1, $2, $3, 7, true)`, [A.id, trabDir.id, rui.id]);
check('uma falta à prova fica sem valor', (await q(`select valor, falta from public.notas where avaliacao_id = $1 and aluno_id = $2`, [trabDir.id, rui.id]))[0]?.valor === null);

// 4. Quem vê ---------------------------------------------------------------------------------------------
check('o professor de Matemática vê as notas da sua disciplina', JSON.stringify(valores(await notasVistas(profM))) === '["Ana:15.00","Rui:9.50"]', await notasVistas(profM));
check('o de Português vê só as da sua (o trabalho), não as de Matemática', JSON.stringify(valores(await notasVistas(profP))) === '["Rui:null"]', await notasVistas(profP));
check('o director de turma vê todas as da turma', (await notasVistas(dt)).length === 3);
check('ver_pautas vê todas', (await notasVistas(pedag)).length === 3);
check('a secretaria só com gerir_alunos não vê notas', (await notasVistas(secA)).length === 0);
check('a direcção de B não vê as notas de A', (await asUser(dirB, `select escola_id from public.notas`)).every((n) => n.escola_id === B.id));
check('o professor de B não vê as avaliações de A', (await asUser(profB, `select escola_id from public.avaliacoes`)).every((a) => a.escola_id === B.id));
check('antes de publicada, a família não vê a avaliação nem a nota',
  (await notasVistas(paiAna)).length === 0 && (await asUser(paiAna, `select id from public.avaliacoes`)).length === 0);
await asUser(profM, `update public.avaliacoes set publicada = true where id = $1`, [teste1.id]);
check('publicada, o pai da Ana vê só a nota da Ana', JSON.stringify(valores(await notasVistas(paiAna))) === '["Ana:15.00"]');
check('e a avaliação publicada, não a outra', JSON.stringify((await asUser(paiAna, `select nome from public.avaliacoes`)).map((a) => a.nome)) === '["1.º teste"]');
check('a Ana com conta vê a sua', JSON.stringify(valores(await notasVistas(contaAna))) === '["Ana:15.00"]');
check('o pai do Rui vê só a do Rui', JSON.stringify(valores(await notasVistas(paiRui))) === '["Rui:9.50"]');
check('a família não muda notas (zero linhas)', (await asUser(paiAna, `update public.notas set valor = 20 returning id`)).length === 0);
for (const t of ['periodos', 'avaliacoes', 'notas', 'notas_historico']) {
  await raises(`o anónimo não lê ${t}`, () => asAnon(`select * from public.${t}`), /permission denied/);
}

// 5. Histórico -------------------------------------------------------------------------------------------
await asUser(profM, `update public.notas set valor = 10.5 where avaliacao_id = $1 and aluno_id = $2`, [teste1.id, rui.id]);
await asUser(profM, `update public.notas set observacao = 'Recuperou' where avaliacao_id = $1 and aluno_id = $2`, [teste1.id, rui.id]);
const hist = await asUser(profM, `select valor_antigo, valor_novo, accao, mudado_por from public.notas_historico`);
check('mudar o valor fica no histórico (só o valor, não a observação)',
  hist.length === 1 && Number(hist[0].valor_antigo) === 9.5 && Number(hist[0].valor_novo) === 10.5 && hist[0].mudado_por === profM, hist);
check('a família não vê o histórico', (await asUser(paiRui, `select id from public.notas_historico`)).length === 0);
await raises('ninguém escreve no histórico', () => asUser(dirA, `insert into public.notas_historico (escola_id, nota_id, avaliacao_id, aluno_id, accao) values ($1, $2, $2, $2, 'mudou')`, [A.id, ana.id]), /permission denied/);
await raises('nem o apaga', () => asUser(dirA, `delete from public.notas_historico`), /permission denied/);

// 6. Período fechado ----------------------------------------------------------------------------------
await raises('o professor não fecha o período', async () => {
  const r = await asUser(profM, `update public.periodos set fechado = true where id = $1 returning id`, [p1.id]);
  if (!r.length) throw new Error('row-level security: zero linhas');
}, /row-level security/);
await asUser(dirA, `update public.periodos set fechado = true where id = $1`, [p1.id]);
await raises('fechado, o professor não muda notas', () => asUser(profM, `update public.notas set valor = 20 where avaliacao_id = $1`, [teste1.id]), /período está fechado/);
await raises('nem lança novas', () => asUser(dirA, `insert into public.notas (escola_id, avaliacao_id, aluno_id, valor) values ($1, $2, $3, 8)`, [A.id, trabDir.id, ana.id]), /período está fechado/);
await raises('nem apaga', () => asUser(profM, `delete from public.notas where avaliacao_id = $1`, [teste1.id]), /período está fechado/);
await raises('nem a direcção muda notas com o período fechado', () => asUser(dirA, `update public.notas set valor = 20 where avaliacao_id = $1`, [teste1.id]), /período está fechado/);
await raises('nem cria avaliações nesse período', () => asUser(profM, `insert into public.avaliacoes (escola_id, turma_disciplina_id, periodo_id, nome) values ($1, $2, $3, 'Tardia')`, [A.id, mat7a.id, p1.id]), /período está fechado/);
await raises('nem passa uma avaliação para fora do período fechado', () => asUser(profM, `update public.avaliacoes set periodo_id = $1 where id = $2`, [p2.id, teste1.id]), /período está fechado/);
await asUser(dirA, `update public.periodos set fechado = false where id = $1`, [p1.id]);
await asUser(profM, `update public.notas set valor = 11 where avaliacao_id = $1 and aluno_id = $2`, [teste1.id, rui.id]);
check('reaberto pela direcção, o professor volta a corrigir', Number((await q(`select valor from public.notas where avaliacao_id = $1 and aluno_id = $2`, [teste1.id, rui.id]))[0].valor) === 11);

// 7. Apagar --------------------------------------------------------------------------------------------
await raises('não se tira a disciplina da turma com notas lançadas', () => asUser(dirA, `delete from public.turma_disciplinas where id = $1`, [mat7a.id]), /Há notas lançadas/);
await raises('nem se apaga o período com notas', () => asUser(dirA, `delete from public.periodos where id = $1`, [p1.id]), /Há notas lançadas/);
await asUser(dirA, `delete from public.avaliacoes where id = $1`, [trabDir.id]);
check('apagar a avaliação regista cada nota apagada', (await q(`select accao from public.notas_historico where avaliacao_id = $1`, [trabDir.id])).map((h) => h.accao).join() === 'apagou');
await asUser(dirA, `update public.turma_disciplinas set professor_id = null where id = $1`, [mat7a.id]);
check('sem a disciplina atribuída, o professor deixa de ver as notas', (await notasVistas(profM)).length === 0);
await raises('e de lançar', () => asUser(profM, `insert into public.avaliacoes (escola_id, turma_disciplina_id, periodo_id, nome) values ($1, $2, $3, 'Sem turma')`, [A.id, mat7a.id, p2.id]), /row-level security/);
await q(`delete from public.escolas where id = $1`, [A.id]);
check('apagar a escola A (servidor) leva tudo, sem erro do histórico',
  (await q(`select count(*)::int n from public.notas where escola_id = $1`, [A.id]))[0].n === 0
  && (await q(`select count(*)::int n from public.notas_historico where escola_id = $1`, [A.id]))[0].n === 0);
check('a escola B ficou com a sua nota', (await q(`select count(*)::int n from public.notas where escola_id = $1`, [B.id]))[0].n === 1);

console.log(`notas: ${ok} verificações passaram, ${fail} falharam`);
if (fail) process.exit(1);
