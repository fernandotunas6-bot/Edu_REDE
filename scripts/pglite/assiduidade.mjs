// REDE — cenário da assiduidade (migração assiduidade).
//
//   PGLITE_MODULE=… node scripts/pglite/assiduidade.mjs supabase/migrations
//
// Prova-se que só marca faltas quem lecciona a disciplina (com gerir_assiduidade) ou a direcção; que
// cada um vê o que deve; que a família pede a justificação e só o director de turma, a secretaria ou a
// direcção a decidem; e que ninguém salta esse caminho mudando a linha directamente. Instruções em base.mjs.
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
const zero = async (name, fn) => {
  const r = await fn();
  check(name, r.length === 0, r);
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

// A escola A e a B ------------------------------------------------------------------------------------
const [A] = await q(`insert into public.escolas (nome, slug) values ('Escola A', 'escola-a') returning id`);
const [B] = await q(`insert into public.escolas (nome, slug) values ('Escola B', 'escola-b') returning id`);
const dirA = await user('dir@a.ao'); await membro(A.id, dirA, 'direccao');
const secA = await user('sec@a.ao'); await membro(A.id, secA, 'secretaria', { gerir_alunos: true });
const profM = await user('mat@a.ao'); await membro(A.id, profM, 'professor', { gerir_assiduidade: true });
const profSem = await user('semperm@a.ao'); await membro(A.id, profSem, 'professor', { lancar_notas: true });
const profP = await user('port@a.ao'); await membro(A.id, profP, 'professor', { gerir_assiduidade: true });
const dt = await user('dt@a.ao'); await membro(A.id, dt, 'professor');
const paiAna = await user('pai-ana@a.ao'); await membro(A.id, paiAna, 'encarregado');
const paiRui = await user('pai-rui@a.ao'); await membro(A.id, paiRui, 'encarregado');
const dirB = await user('dir@b.ao'); await membro(B.id, dirB, 'direccao');

const [ano] = await asUser(dirA, `insert into public.anos_lectivos (escola_id, nome, inicio, fim, corrente) values ($1, '2026/2027', '2026-09-01', '2027-07-15', true) returning id`, [A.id]);
const [t7a] = await asUser(dirA, `insert into public.turmas (escola_id, ano_lectivo_id, nome, classe, director_turma) values ($1, $2, '7.ª A', '7.ª', $3) returning id`, [A.id, ano.id, dt]);
const [t7b] = await asUser(dirA, `insert into public.turmas (escola_id, ano_lectivo_id, nome, classe) values ($1, $2, '7.ª B', '7.ª') returning id`, [A.id, ano.id]);
const [mat] = await asUser(dirA, `insert into public.disciplinas (escola_id, nome) values ($1, 'Matemática') returning id`, [A.id]);
const [port] = await asUser(dirA, `insert into public.disciplinas (escola_id, nome) values ($1, 'Português') returning id`, [A.id]);
const [mat7a] = await asUser(dirA, `insert into public.turma_disciplinas (escola_id, turma_id, disciplina_id, professor_id) values ($1, $2, $3, $4) returning id`, [A.id, t7a.id, mat.id, profM]);
const [port7a] = await asUser(dirA, `insert into public.turma_disciplinas (escola_id, turma_id, disciplina_id, professor_id) values ($1, $2, $3, $4) returning id`, [A.id, t7a.id, port.id, profP]);
const [mat7b] = await asUser(dirA, `insert into public.turma_disciplinas (escola_id, turma_id, disciplina_id, professor_id) values ($1, $2, $3, $4) returning id`, [A.id, t7b.id, mat.id, profSem]);
const [ana] = await asUser(secA, `insert into public.alunos (escola_id, nome) values ($1, 'Ana') returning id`, [A.id]);
const [rui] = await asUser(secA, `insert into public.alunos (escola_id, nome) values ($1, 'Rui') returning id`, [A.id]);
const [eva] = await asUser(secA, `insert into public.alunos (escola_id, nome) values ($1, 'Eva') returning id`, [A.id]);
await asUser(secA, `insert into public.aluno_encarregados (escola_id, aluno_id, nome, user_id) values ($1, $2, 'Pai da Ana', $3), ($1, $4, 'Pai do Rui', $5)`, [A.id, ana.id, paiAna, rui.id, paiRui]);
await asUser(dirA, `insert into public.matriculas (escola_id, aluno_id, turma_id, ano_lectivo_id) values ($1, $2, $4, $5), ($1, $3, $4, $5)`, [A.id, ana.id, rui.id, t7a.id, ano.id]);
await asUser(dirA, `insert into public.matriculas (escola_id, aluno_id, turma_id, ano_lectivo_id) values ($1, $2, $3, $4)`, [A.id, eva.id, t7b.id, ano.id]);

const [anoB] = await asUser(dirB, `insert into public.anos_lectivos (escola_id, nome, inicio, fim) values ($1, '2026/2027', '2026-09-01', '2027-07-15') returning id`, [B.id]);
const [tB] = await asUser(dirB, `insert into public.turmas (escola_id, ano_lectivo_id, nome, classe) values ($1, $2, '7.ª A', '7.ª') returning id`, [B.id, anoB.id]);
const [dB] = await asUser(dirB, `insert into public.disciplinas (escola_id, nome) values ($1, 'Matemática') returning id`, [B.id]);
const [tdB] = await asUser(dirB, `insert into public.turma_disciplinas (escola_id, turma_id, disciplina_id) values ($1, $2, $3) returning id`, [B.id, tB.id, dB.id]);
const [beto] = await asUser(dirB, `insert into public.alunos (escola_id, nome) values ($1, 'Beto') returning id`, [B.id]);
await asUser(dirB, `insert into public.matriculas (escola_id, aluno_id, turma_id, ano_lectivo_id) values ($1, $2, $3, $4)`, [B.id, beto.id, tB.id, anoB.id]);
await asUser(dirB, `insert into public.faltas (escola_id, aluno_id, turma_disciplina_id, data) values ($1, $2, $3, current_date)`, [B.id, beto.id, tdB.id]);

const marcar = (sub, td, aluno, extra = {}) => asUser(sub,
  `insert into public.faltas (escola_id, aluno_id, turma_disciplina_id, data, tempo, tipo, estado, justificacao)
   values ($1, $2, $3, coalesce($4::date, current_date), $5, $6, $7, $8) returning *`,
  [A.id, aluno, td, extra.data || null, extra.tempo || 1, extra.tipo || 'falta', extra.estado || 'por_justificar', extra.justificacao || null]);

// 1. Marcar ---------------------------------------------------------------------------------------------
const [fAna] = await marcar(profM, mat7a.id, ana.id, { estado: 'justificada', justificacao: 'auto' });
check('o professor marca a falta e fica como quem registou', fAna.registada_por === profM);
check('quem marca não a deixa já justificada (o estado começa sempre por justificar)', fAna.estado === 'por_justificar' && fAna.justificacao === null);
const [fRui] = await marcar(profM, mat7a.id, rui.id, { tipo: 'atraso', tempo: 2 });
check('um atraso noutro tempo', fRui.tipo === 'atraso');
await raises('a mesma aula não leva duas faltas do mesmo aluno', () => marcar(profM, mat7a.id, ana.id), /duplicate key/);
await raises('o professor não marca na disciplina de outro', () => marcar(profM, port7a.id, ana.id), /row-level security/);
await raises('sem gerir_assiduidade, o professor da disciplina não marca', () => marcar(profSem, mat7b.id, eva.id), /row-level security/);
await raises('o director de turma sem gerir_assiduidade não marca', () => marcar(dt, mat7a.id, ana.id, { tempo: 3 }), /row-level security/);
await raises('só a alunos matriculados na turma', () => marcar(profM, mat7a.id, eva.id), /não está matriculado/);
await raises('não no futuro', () => marcar(profM, mat7a.id, ana.id, { data: '2999-01-01' }), /futuro/);
await raises('nem o servidor mistura escolas', () => q(`insert into public.faltas (escola_id, aluno_id, turma_disciplina_id, data) values ($1, $2, $3, current_date)`, [A.id, beto.id, mat7a.id]), /foreign key|não está matriculado/);
await raises('a direcção de B não marca em A', () => marcar(dirB, mat7a.id, ana.id, { tempo: 4 }), /row-level security/);
const [fDir] = await marcar(dirA, port7a.id, rui.id);
check('a direcção marca em qualquer disciplina', !!fDir.id);

// 2. Quem vê --------------------------------------------------------------------------------------------
const vistas = async (sub) => (await asUser(sub, `select id from public.faltas`)).length;
check('o professor de Matemática vê as suas 2', await vistas(profM) === 2);
check('o de Português vê só a da sua disciplina', await vistas(profP) === 1);
check('o director de turma vê as 3 da turma', await vistas(dt) === 3);
check('a secretaria (gerir_alunos) vê todas as de A', await vistas(secA) === 3);
check('o pai da Ana vê só a da Ana', JSON.stringify((await asUser(paiAna, `select aluno_id from public.faltas`)).map((f) => f.aluno_id)) === JSON.stringify([ana.id]));
check('o pai do Rui vê as 2 do Rui', await vistas(paiRui) === 2);
check('a direcção de B não vê as de A', (await asUser(dirB, `select escola_id from public.faltas`)).every((f) => f.escola_id === B.id));
await raises('o anónimo não lê faltas', () => asAnon(`select * from public.faltas`), /permission denied/);
const resumo = await asUser(paiRui, `select * from public.resumo_de_faltas($1, $2)`, [A.id, rui.id]);
check('o resumo do Rui: 1 atraso a Matemática e 1 falta a Português', resumo.length === 2
  && resumo.some((r) => r.turma_disciplina_id === mat7a.id && Number(r.atrasos) === 1)
  && resumo.some((r) => r.turma_disciplina_id === port7a.id && Number(r.faltas) === 1), resumo);
check('o resumo pedido pelo pai da Ana sobre o Rui vem vazio', (await asUser(paiAna, `select * from public.resumo_de_faltas($1, $2)`, [A.id, rui.id])).length === 0);

// 3. Justificar ------------------------------------------------------------------------------------------
await raises('ninguém justifica mudando a linha', () => asUser(profM, `update public.faltas set estado = 'justificada' where id = $1`, [fAna.id]), /só se muda o tipo/);
await raises('nem a direcção', () => asUser(dirA, `update public.faltas set justificacao = 'x', estado = 'pedida' where id = $1`, [fAna.id]), /só se muda o tipo/);
await zero('a família não muda a linha (zero linhas)', () => asUser(paiAna, `update public.faltas set tipo = 'atraso' where id = $1 returning id`, [fAna.id]));
await asUser(profM, `update public.faltas set tipo = 'atraso' where id = $1`, [fAna.id]);
check('o professor corrige falta para atraso', (await q(`select tipo from public.faltas where id = $1`, [fAna.id]))[0].tipo === 'atraso');
await raises('o pai do Rui não pede pela Ana', () => asUser(paiRui, `select public.pedir_justificacao($1, 'Estava doente')`, [fAna.id]), /não encontrada/);
await raises('o motivo tem de dizer alguma coisa', () => asUser(paiAna, `select public.pedir_justificacao($1, 'ok')`, [fAna.id]), /motivo/);
await asUser(paiAna, `select public.pedir_justificacao($1, 'Consulta médica, com declaração')`, [fAna.id]);
check('o pedido fica registado', (await q(`select estado, justificacao from public.faltas where id = $1`, [fAna.id]))[0].estado === 'pedida');
await raises('o professor da disciplina não decide', () => asUser(profM, `select public.decidir_justificacao($1, true)`, [fAna.id]), /não encontrada/);
await raises('o professor de outra disciplina também não', () => asUser(profP, `select public.decidir_justificacao($1, true)`, [fAna.id]), /não encontrada/);
await raises('a direcção de B não decide em A', () => asUser(dirB, `select public.decidir_justificacao($1, true)`, [fAna.id]), /não encontrada/);
await asUser(dt, `select public.decidir_justificacao($1, true, 'Declaração entregue')`, [fAna.id]);
const decidida = (await q(`select estado, decidida_por, nota_da_escola from public.faltas where id = $1`, [fAna.id]))[0];
check('o director de turma justifica, e fica quem decidiu', decidida.estado === 'justificada' && decidida.decidida_por === dt && decidida.nota_da_escola === 'Declaração entregue', decidida);
await raises('depois de decidida, a família não volta a pedir', () => asUser(paiAna, `select public.pedir_justificacao($1, 'Outra vez o motivo')`, [fAna.id]), /já foi decidida/);
await zero('uma falta justificada já não se tira', () => asUser(profM, `delete from public.faltas where id = $1 returning id`, [fAna.id]));
await asUser(secA, `select public.decidir_justificacao($1, false, 'Sem documento')`, [fDir.id]);
check('a secretaria (gerir_alunos) recusa', (await q(`select estado from public.faltas where id = $1`, [fDir.id]))[0].estado === 'recusada');
await raises('o anónimo não chama as funções', () => asAnon(`select public.pedir_justificacao($1, 'Qualquer motivo')`, [fRui.id]), /permission denied/);

// 4. Tirar ------------------------------------------------------------------------------------------------
const tirada = await asUser(profM, `delete from public.faltas where id = $1 returning id`, [fRui.id]);
check('o professor tira uma falta marcada por engano', tirada.length === 1);
await zero('o professor de Português não tira faltas de Matemática', async () => {
  const [f] = await marcar(profM, mat7a.id, rui.id, { tempo: 5 });
  return asUser(profP, `delete from public.faltas where id = $1 returning id`, [f.id]);
});
await q(`delete from public.escolas where id = $1`, [A.id]);
check('apagar a escola A leva as faltas', (await q(`select count(*)::int n from public.faltas where escola_id = $1`, [A.id]))[0].n === 0);
check('a escola B ficou com a sua', (await q(`select count(*)::int n from public.faltas where escola_id = $1`, [B.id]))[0].n === 1);

console.log(`assiduidade: ${ok} verificações passaram, ${fail} falharam`);
if (fail) process.exit(1);
