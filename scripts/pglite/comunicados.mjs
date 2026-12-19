// REDE — cenário dos comunicados (migração comunicados).
//
//   PGLITE_MODULE=… node scripts/pglite/comunicados.mjs supabase/migrations
//
// Prova-se que cada comunicado chega só a quem é destinado (escola, equipa, famílias, turma), que só envia
// quem pode, que o autor não se falsifica, que as leituras são de cada um e que nada passa de uma escola para
// a outra. Instruções em base.mjs.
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

const [A] = await q(`insert into public.escolas (nome, slug) values ('Escola A', 'escola-a') returning id`);
const [B] = await q(`insert into public.escolas (nome, slug) values ('Escola B', 'escola-b') returning id`);
const dirA = await user('dir@a.ao'); await membro(A.id, dirA, 'direccao');
const secA = await user('sec@a.ao'); await membro(A.id, secA, 'secretaria', { enviar_comunicados: true });
const tesA = await user('tes@a.ao'); await membro(A.id, tesA, 'tesouraria', { confirmar_pagamentos: true });
const profA = await user('prof@a.ao'); await membro(A.id, profA, 'professor', { lancar_notas: true });
const profB7 = await user('prof7b@a.ao'); await membro(A.id, profB7, 'professor', { lancar_notas: true });
const paiAna = await user('pai-ana@a.ao'); await membro(A.id, paiAna, 'encarregado');
const paiEva = await user('pai-eva@a.ao'); await membro(A.id, paiEva, 'encarregado');
const dirB = await user('dir@b.ao'); await membro(B.id, dirB, 'direccao');
const paiB = await user('pai@b.ao'); await membro(B.id, paiB, 'encarregado');

const [ano] = await asUser(dirA, `insert into public.anos_lectivos (escola_id, nome, inicio, fim, corrente) values ($1, '2026/2027', '2026-09-01', '2027-07-15', true) returning id`, [A.id]);
const [t7a] = await asUser(dirA, `insert into public.turmas (escola_id, ano_lectivo_id, nome, classe) values ($1, $2, '7.ª A', '7.ª') returning id`, [A.id, ano.id]);
const [t7b] = await asUser(dirA, `insert into public.turmas (escola_id, ano_lectivo_id, nome, classe) values ($1, $2, '7.ª B', '7.ª') returning id`, [A.id, ano.id]);
const [mat] = await asUser(dirA, `insert into public.disciplinas (escola_id, nome) values ($1, 'Matemática') returning id`, [A.id]);
await asUser(dirA, `insert into public.turma_disciplinas (escola_id, turma_id, disciplina_id, professor_id) values ($1, $2, $3, $4), ($1, $5, $3, $6)`, [A.id, t7a.id, mat.id, profA, t7b.id, profB7]);
const [ana] = await asUser(dirA, `insert into public.alunos (escola_id, nome) values ($1, 'Ana') returning id`, [A.id]);
const [eva] = await asUser(dirA, `insert into public.alunos (escola_id, nome) values ($1, 'Eva') returning id`, [A.id]);
await asUser(dirA, `insert into public.aluno_encarregados (escola_id, aluno_id, nome, user_id) values ($1, $2, 'Pai da Ana', $3), ($1, $4, 'Pai da Eva', $5)`, [A.id, ana.id, paiAna, eva.id, paiEva]);
await asUser(dirA, `insert into public.matriculas (escola_id, aluno_id, turma_id, ano_lectivo_id) values ($1, $2, $3, $5), ($1, $4, $6, $5)`, [A.id, ana.id, t7a.id, eva.id, ano.id, t7b.id]);
const [cB] = await asUser(dirB, `insert into public.comunicados (escola_id, titulo, corpo, destino) values ($1, 'Aviso da B', 'Só para a B', 'escola') returning id`, [B.id]);

const enviar = (sub, destino, extra = {}) => asUser(sub,
  `insert into public.comunicados (escola_id, titulo, corpo, destino, turma_id, autor, importante) values ($1, $2, 'Texto', $3, $4, $5, $6) returning *`,
  [A.id, extra.titulo || `Para ${destino}`, destino, extra.turma || null, extra.autor || null, !!extra.importante]);

// 1. Enviar ---------------------------------------------------------------------------------------------
const [cEscola] = await enviar(secA, 'escola', { autor: dirA, importante: true });
check('a secretaria (enviar_comunicados) envia, e o autor é ela, não o que mandou', cEscola.autor === secA);
const [cEquipa] = await enviar(dirA, 'equipa');
const [cFamilias] = await enviar(secA, 'familias');
const [c7a] = await enviar(profA, 'turma', { turma: t7a.id, titulo: 'Teste de Matemática na 7.ª A' });
check('o professor envia para a sua turma', !!c7a.id);
await raises('mas não para a turma de outro', () => enviar(profA, 'turma', { turma: t7b.id }), /row-level security/);
await raises('nem para a escola toda', () => enviar(profA, 'escola'), /row-level security/);
await raises('a tesouraria sem enviar_comunicados não envia', () => enviar(tesA, 'equipa'), /row-level security/);
await raises('a família não envia', () => enviar(paiAna, 'turma', { turma: t7a.id }), /row-level security/);
await raises('para uma turma, a turma é obrigatória', () => enviar(secA, 'turma'), /check constraint/);
await raises('nem o servidor manda para uma turma de outra escola', () => q(`insert into public.comunicados (escola_id, titulo, corpo, destino, turma_id) values ($1, 'Misturado', 'x', 'turma', $2)`, [B.id, t7a.id]), /foreign key/);
await raises('a direcção de B não envia em A', () => enviar(dirB, 'escola'), /row-level security/);

// 2. Quem lê --------------------------------------------------------------------------------------------
const titulos = async (sub) => (await asUser(sub, `select titulo from public.comunicados order by titulo`)).map((c) => c.titulo);
const T = { escola: 'Para escola', equipa: 'Para equipa', familias: 'Para familias', t7a: 'Teste de Matemática na 7.ª A' };
check('a direcção lê todos os de A', JSON.stringify(await titulos(dirA)) === JSON.stringify([T.equipa, T.escola, T.familias, T.t7a].sort()), await titulos(dirA));
check('a tesouraria lê escola, equipa e famílias, não a turma', JSON.stringify(await titulos(tesA)) === JSON.stringify([T.equipa, T.escola, T.familias].sort()), await titulos(tesA));
check('o professor da 7.ª A lê também o da sua turma', (await titulos(profA)).includes(T.t7a));
check('o professor da 7.ª B não lê o da 7.ª A', !(await titulos(profB7)).includes(T.t7a));
check('o pai da Ana (7.ª A) lê escola, famílias e a turma, não a equipa',
  JSON.stringify(await titulos(paiAna)) === JSON.stringify([T.escola, T.familias, T.t7a].sort()), await titulos(paiAna));
check('o pai da Eva (7.ª B) não lê o da 7.ª A', JSON.stringify(await titulos(paiEva)) === JSON.stringify([T.escola, T.familias].sort()), await titulos(paiEva));
check('a família de B não lê nada de A', (await asUser(paiB, `select escola_id from public.comunicados`)).every((c) => c.escola_id === B.id));
await raises('o anónimo não lê comunicados', () => asAnon(`select * from public.comunicados`), /permission denied/);
await raises('nem leituras', () => asAnon(`select * from public.comunicado_leituras`), /permission denied/);

// 3. Leituras -------------------------------------------------------------------------------------------
await asUser(paiAna, `insert into public.comunicado_leituras (comunicado_id, escola_id) values ($1, $2)`, [c7a.id, A.id]);
await asUser(paiAna, `insert into public.comunicado_leituras (comunicado_id, escola_id) values ($1, $2)`, [cEscola.id, A.id]);
await raises('lido duas vezes, conta uma', () => asUser(paiAna, `insert into public.comunicado_leituras (comunicado_id, escola_id) values ($1, $2)`, [c7a.id, A.id]), /duplicate key/);
await raises('ninguém marca como lido em nome de outro', () => asUser(paiAna, `insert into public.comunicado_leituras (comunicado_id, escola_id, user_id) values ($1, $2, $3)`, [cEscola.id, A.id, paiEva]), /row-level security/);
await raises('nem marca um comunicado que não pode ler', () => asUser(paiEva, `insert into public.comunicado_leituras (comunicado_id, escola_id) values ($1, $2)`, [c7a.id, A.id]), /row-level security/);
await raises('nem cruza escolas', () => asUser(paiB, `insert into public.comunicado_leituras (comunicado_id, escola_id) values ($1, $2)`, [cEscola.id, B.id]), /row-level security|foreign key/);
check('o autor vê quem leu o seu', (await asUser(profA, `select user_id from public.comunicado_leituras where comunicado_id = $1`, [c7a.id])).length === 1);
check('quem tem enviar_comunicados vê as leituras', (await asUser(secA, `select user_id from public.comunicado_leituras`)).length === 2);
check('a família só vê as suas leituras', (await asUser(paiEva, `select user_id from public.comunicado_leituras`)).length === 0);
check('o professor da 7.ª B não vê as leituras dos outros', (await asUser(profB7, `select user_id from public.comunicado_leituras`)).length === 0);
await raises('as leituras não se apagam pela app', () => asUser(paiAna, `delete from public.comunicado_leituras`), /permission denied/);

// 4. Mudar e apagar -------------------------------------------------------------------------------------
await asUser(profA, `update public.comunicados set corpo = 'Texto corrigido' where id = $1`, [c7a.id]);
check('o autor corrige o seu', (await q(`select corpo from public.comunicados where id = $1`, [c7a.id]))[0].corpo === 'Texto corrigido');
await raises('mas não muda o autor', () => asUser(profA, `update public.comunicados set autor = $1 where id = $2`, [dirA, c7a.id]), /não mudam/);
check('o professor da 7.ª B não mexe no da 7.ª A (zero linhas)', (await asUser(profB7, `update public.comunicados set titulo = 'Mudado' where id = $1 returning id`, [c7a.id])).length === 0);
check('o professor não apaga o da secretaria (zero linhas)', (await asUser(profA, `delete from public.comunicados where id = $1 returning id`, [cEscola.id])).length === 0);
await raises('o autor não passa o seu para a escola toda', () => asUser(profA, `update public.comunicados set destino = 'escola', turma_id = null where id = $1`, [c7a.id]), /row-level security/);
check('a direcção apaga qualquer um de A', (await asUser(dirA, `delete from public.comunicados where id = $1 returning id`, [cFamilias.id])).length === 1);
check('a direcção de A não apaga o de B (zero linhas)', (await asUser(dirA, `delete from public.comunicados where id = $1 returning id`, [cB.id])).length === 0);
await q(`update public.escola_membros set activo = false where user_id = $1`, [paiAna]);
check('desactivado na escola, o encarregado deixa de ler', (await titulos(paiAna)).length === 0);
await q(`delete from public.escolas where id = $1`, [A.id]);
check('apagar a escola A leva os comunicados e as leituras', (await q(`select count(*)::int n from public.comunicado_leituras`))[0].n === 0
  && (await q(`select count(*)::int n from public.comunicados where escola_id = $1`, [A.id]))[0].n === 0);
check('a escola B ficou com o seu', (await q(`select count(*)::int n from public.comunicados where escola_id = $1`, [B.id]))[0].n === 1);
void cEquipa;

console.log(`comunicados: ${ok} verificações passaram, ${fail} falharam`);
if (fail) process.exit(1);
