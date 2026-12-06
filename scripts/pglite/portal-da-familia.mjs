// Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).

// O portal da família em «A minha escola» (migração 20261209090000_portal_da_familia), com as migrações reais:
//   PGLITE_MODULE=… node scripts/pglite/portal-da-familia.mjs supabase/migrations
// Instruções em base.mjs e em docs/GESTAO-ESCOLAR.md §16.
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
const anon = (sql, params) => como('anon', '', '', sql, params);
const one = async (u, sql, params) => (await as(u, sql, params))[0];

const secretaria = await user('secretaria@escola.ao', 'manager', { escola_secretaria: true });
const pedagogico = await user('pedagogico@escola.ao', 'manager', { escola_pedagogico: true });
const direccao = await user('direccao@escola.ao', 'manager', { escola_direccao: true });
const contaDoDirector = await user('paulo@escola.ao');
const contaDaProfessora = await user('quiteria@escola.ao');
const mae = await user('mae@familia.ao');
const tia = await user('tia@familia.ao');
const contaDaAna = await user('ana@aluno.ao');
const estranho = await user('estranho@exemplo.ao');

// A escola: o ano passado (6.ª A, concluído) e este (7.ª A, com o Paulo director de turma e professor de LP, e a
// Quitéria professora de MAT). A Ana tem a Mãe (com conta) e o Pai (sem conta); o Beto tem a Tia.
const [anoPassado] = await q(`insert into public.anos_lectivos (nome, inicio, fim, activo) values ('2025/2026', '2025-09-01', '2026-07-31', false) returning id`);
const [ano] = await q(`insert into public.anos_lectivos (nome, inicio, fim, activo) values ('2026/2027', '2026-09-01', '2027-07-31', true) returning id`);
const classe = Object.fromEntries((await q(`select ordem, id from public.classes where ordem in (6, 7)`)).map((c) => [c.ordem, c.id]));
const disc = Object.fromEntries((await q(`select sigla, id from public.disciplinas`)).map((d) => [d.sigla, d.id]));
await q(`insert into public.plano_curricular (classe_id, disciplina_id, ordem, carga_semanal) values ($1, $2, 1, 5), ($1, $3, 2, 5), ($1, $4, 3, 2)`,
  [classe[7], disc.LP, disc.MAT, disc.HIST]);
await q(`insert into public.precos (ano_lectivo_id, classe_id, propina) values ($1, $2, 15000)`, [ano.id, classe[7]]);
const P = await one(pedagogico, `insert into public.professores (nome) values ('Paulo Director') returning id`);
const Q = await one(pedagogico, `insert into public.professores (nome) values ('Quitéria Professora') returning id`);
await as(pedagogico, `select public.escola_ligar_conta('professor', $1, 'paulo@escola.ao')`, [P.id]);
await as(pedagogico, `select public.escola_ligar_conta('professor', $1, 'quiteria@escola.ao')`, [Q.id]);
const [turma6] = await q(`insert into public.turmas (ano_lectivo_id, classe_id, nome) values ($1, $2, 'A') returning id`, [anoPassado.id, classe[6]]);
const [turma] = await q(`insert into public.turmas (ano_lectivo_id, classe_id, nome, sala, director_id) values ($1, $2, 'A', 'Sala 3', $3) returning id`, [ano.id, classe[7], P.id]);
await q(`insert into public.atribuicoes (turma_id, disciplina_id, professor_id) values ($1, $2, $3), ($1, $4, $5)`, [turma.id, disc.LP, P.id, disc.MAT, Q.id]);

const aluno = (nome) => one(secretaria, `insert into public.alunos (nome) values ($1) returning id`, [nome]);
const ana = await aluno('Ana Maria Aluna');
const beto = await aluno('Beto Aluno');
const enc = (nome, tel, email) => one(secretaria, `insert into public.encarregados (nome, telefone, email) values ($1, $2, $3) returning id`, [nome, tel, email]);
const encMae = await enc('Maria Mãe', '+244 923 111 222', 'mae@familia.ao');
const encPai = await enc('Pedro Pai', '+244 923 333 444', '');
const encTia = await enc('Teresa Tia', '+244 923 555 666', 'tia@familia.ao');
await as(secretaria, `insert into public.aluno_encarregados (aluno_id, encarregado_id, parentesco, principal) values
  ($1, $3, 'mae', true), ($1, $4, 'pai', false), ($2, $5, 'tio', true)`, [ana.id, beto.id, encMae.id, encPai.id, encTia.id]);
await as(secretaria, `select public.escola_ligar_conta('encarregado', $1, 'mae@familia.ao')`, [encMae.id]);
await as(secretaria, `select public.escola_ligar_conta('encarregado', $1, 'tia@familia.ao')`, [encTia.id]);
await as(secretaria, `select public.escola_ligar_conta('aluno', $1, 'ana@aluno.ao')`, [ana.id]);

// O ano passado, já fechado (escrito à mão: o ano já não está activo); este ano, pela secretaria.
await q(`insert into public.matriculas (aluno_id, ano_lectivo_id, turma_id, estado, resultado, data) values ($1, $2, $3, 'concluida', 'transita', '2025-09-01')`,
  [ana.id, anoPassado.id, turma6.id]);
const matricular = async (a) => (await as(secretaria, `select public.escola_matricular($1, $2, 'matricula', 0, '', '2026-09-01') as m`, [a.id, turma.id]))[0].m;
const matAna = await matricular(ana);
const matBeto = await matricular(beto);

// As aulas: o livro de ponto, com todos os alunos presentes, e depois as faltas.
const aula = async (d, data, tempo) => {
  const [a] = await q(`insert into public.aulas (turma_id, disciplina_id, data, tempo) values ($1, $2, $3, $4) returning id`, [turma.id, d, data, tempo]);
  await q(`insert into public.presencas (aula_id, matricula_id) values ($1, $2), ($1, $3)`, [a.id, matAna, matBeto]);
  return a.id;
};
const marcar = (a, m, estado) => q(`update public.presencas set estado = $3 where aula_id = $1 and matricula_id = $2`, [a, m, estado]);
const lp1 = await aula(disc.LP, '2026-10-05', 1);
const mat1 = await aula(disc.MAT, '2026-10-05', 2);
const lp2 = await aula(disc.LP, '2026-10-06', 1);
const mat2 = await aula(disc.MAT, '2026-10-07', 1);
await aula(disc.LP, '2026-10-08', 1);
await marcar(lp1, matAna, 'falta');
await marcar(mat1, matAna, 'falta');
await marcar(lp2, matAna, 'atraso');
await marcar(mat2, matAna, 'falta_justificada');
await marcar(lp1, matBeto, 'falta');

// 1. O portal -------------------------------------------------------------------------------------------
const portal = async (u, a) => (await as(u, `select public.escola_portal($1) as p`, [a.id]))[0].p;
let p = await portal(mae, ana);
check('o aluno e a matrícula deste ano', p.aluno.nome === 'Ana Maria Aluna' && p.matricula.id === matAna && p.matricula.turma === 'A'
  && p.matricula.sala === 'Sala 3' && p.matricula.ano === '2026/2027' && p.matricula.ano_activo === true, p.matricula);
check('o director de turma', p.matricula.director === 'Paulo Director', p.matricula);
check('os professores de cada disciplina, pela ordem do plano (sem professor: null)',
  p.professores.length === 3 && p.professores[0].disciplina === 'Língua Portuguesa' && p.professores[0].professor === 'Paulo Director'
  && p.professores[1].professor === 'Quitéria Professora' && p.professores[2].professor === null, p.professores);
const a1 = p.assiduidade;
check('a assiduidade: 5 aulas, 2 faltas, 1 justificada, 1 atraso', a1.aulas === 5 && a1.faltas === 2 && a1.justificadas === 1 && a1.atrasos === 1, a1);
const lpD = a1.por_disciplina.find((d) => d.disciplina === 'Língua Portuguesa');
check('por disciplina', a1.por_disciplina.length === 2 && lpD.aulas === 3 && lpD.faltas === 1 && lpD.atrasos === 1, a1.por_disciplina);
check('as faltas e os atrasos um a um, os mais recentes primeiro (os presentes não)', a1.registos.length === 4
  && a1.registos.map((r) => r.data).join() === '2026-10-07,2026-10-06,2026-10-05,2026-10-05' && a1.registos[2].tempo === 2
  && a1.registos.every((r) => r.pedido === null), a1.registos);
check('o percurso: este ano primeiro e o anterior com o resultado do fecho', p.percurso.length === 2 && p.percurso[0].actual
  && p.percurso[1].ano === '2025/2026' && p.percurso[1].resultado.situacao === 'transita' && !p.percurso[1].actual, p.percurso);
check('a Mãe recebe os avisos', p.avisos?.recebe === true, p.avisos);

await raises('a Mãe não vê o Beto', () => portal(mae, beto), /Sem permissão/);
await raises('uma conta qualquer não vê', () => portal(estranho, ana), /Sem permissão/);
await raises('o anon nem chama', () => anon(`select public.escola_portal($1)`, [ana.id]), /permission denied/);
p = await portal(contaDaAna, ana);
check('a própria Ana vê o seu portal (sem a escolha dos avisos)', p.matricula.id === matAna && p.avisos === null, p.avisos);
p = await portal(secretaria, ana);
check('a secretaria vê o que a família vê', p.assiduidade.faltas === 2 && p.avisos === null);
check('o Beto (pela Tia): sem percurso anterior', (await portal(tia, beto)).percurso.length === 1);

// 2. Pedir a justificação -------------------------------------------------------------------------------
const pedir = (u, a, m, texto) => as(u, `select public.escola_pedir_justificacao($1, $2, $3) as r`, [a, m, texto]);
const sino = (u) => q(`select title, body, href from public.customer_notifications where customer_id = $1 and kind = 'escola' order by id`, [u.id]);
await raises('a Tia não pede pela Ana', () => pedir(tia, lp1, matAna, 'Estava doente.'), /Só o encarregado/);
await raises('a própria Ana não pede (é o encarregado)', () => pedir(contaDaAna, lp1, matAna, 'Estava doente.'), /Só o encarregado/);
await raises('o director de turma não pede (responde)', () => pedir(contaDoDirector, lp1, matAna, 'Estava doente.'), /Só o encarregado/);
await raises('um atraso não se justifica por aqui', () => pedir(mae, lp2, matAna, 'O autocarro atrasou.'), /Só uma falta por justificar/);
await raises('uma falta já justificada', () => pedir(mae, mat2, matAna, 'Consulta.'), /Só uma falta por justificar/);
await raises('uma aula que o aluno não tem', () => pedir(mae, lp1, matBeto, 'Doente.'), /Só o encarregado/);
await raises('sem motivo', () => pedir(mae, lp1, matAna, '  ok '), /Escreva o motivo/);
await raises('motivo comprido de mais', () => pedir(mae, lp1, matAna, 'x'.repeat(301)), /até 300/);
await pedir(mae, lp1, matAna, 'Estava com febre.');
await pedir(mae, lp1, matAna, 'Estava com febre; ficou em casa.');
await pedir(mae, mat1, matAna, 'Consulta no Centro Médico.');
p = await portal(mae, ana);
const pedidoLp1 = p.assiduidade.registos.find((r) => r.aula_id === lp1).pedido;
check('o pedido aparece na falta, pendente e com o último texto', pedidoLp1?.estado === 'pendente' && pedidoLp1.texto === 'Estava com febre; ficou em casa.', pedidoLp1);
let notas = await sino(contaDoDirector);
check('o director de turma recebe cada pedido no sino, com a ligação às faltas da turma', notas.length === 3
  && notas[0].title === 'Pedido de justificação · Ana Aluna'
  && notas[0].body === 'Ana Maria Aluna faltou a Língua Portuguesa no dia 05/10/2026. Motivo: Estava com febre.'
  && notas[0].href === `/escola?turma=${turma.id}&aba=faltas`, notas);
check('a professora de MAT não recebe', (await sino(contaDaProfessora)).length === 0);

// Quem vê os pedidos.
const pedidos = (u) => as(u, `select aula_id, estado from public.escola_justificacoes order by pedido_em`);
check('a Mãe vê os seus pedidos', (await pedidos(mae)).length === 2);
check('o director de turma e os professores da turma vêem', (await pedidos(contaDoDirector)).length === 2 && (await pedidos(contaDaProfessora)).length === 2);
check('a secretaria vê', (await pedidos(secretaria)).length === 2);
check('a Tia não vê os pedidos da Ana', (await pedidos(tia)).length === 0);
check('uma conta qualquer não vê', (await pedidos(estranho)).length === 0);
await raises('ninguém escreve pedidos à mão', () => as(mae, `insert into public.escola_justificacoes (aula_id, matricula_id, texto) values ($1, $2, 'Doente.')`, [lp2, matAna]), /permission denied/);
await raises('nem os aceita à mão', () => as(contaDoDirector, `update public.escola_justificacoes set estado = 'aceite'`), /permission denied/);
await raises('o anon não lê', () => anon(`select * from public.escola_justificacoes`), /permission denied/);

// 3. Responder -------------------------------------------------------------------------------------------
const responder = (u, a, m, aceitar, resposta = '') => as(u, `select public.escola_responder_justificacao($1, $2, $3, $4) as r`, [a, m, aceitar, resposta]);
const presenca = async (a, m) => (await q(`select estado, justificacao from public.presencas where aula_id = $1 and matricula_id = $2`, [a, m]))[0];
await raises('a professora de MAT não é a directora de turma', () => responder(contaDaProfessora, lp1, matAna, true), /Sem permissão/);
await raises('a Mãe não responde ao seu pedido', () => responder(mae, lp1, matAna, true), /Sem permissão/);
await raises('a direcção (sem secretaria nem pedagógico) não responde', () => responder(direccao, lp1, matAna, true), /Sem permissão/);
await raises('recusar sem dizer porquê', () => responder(contaDoDirector, lp1, matAna, false, ' '), /porque recusa/);
await raises('uma falta sem pedido', () => responder(contaDoDirector, lp1, matBeto, true), /Não há pedido/);
await responder(contaDoDirector, lp1, matAna, false, 'Precisa do atestado médico.');
check('recusada: a falta continua por justificar', (await presenca(lp1, matAna)).estado === 'falta');
notas = await sino(mae);
check('a Mãe recebe a recusa e o motivo', notas.length === 1 && notas[0].title === 'Justificação recusada · Ana Aluna'
  && notas[0].body === 'A falta de Ana Maria Aluna a Língua Portuguesa no dia 05/10/2026 não foi justificada: Precisa do atestado médico.'
  && notas[0].href === `/escola?aluno=${ana.id}&aba=faltas`, notas);
await raises('um pedido com resposta não se responde outra vez', () => responder(contaDoDirector, lp1, matAna, true), /já teve resposta/);
p = await portal(mae, ana);
const recusado = p.assiduidade.registos.find((r) => r.aula_id === lp1).pedido;
check('a família vê a recusa no portal', recusado.estado === 'recusada' && recusado.resposta === 'Precisa do atestado médico.' && recusado.respondido_em, recusado);
await pedir(mae, lp1, matAna, 'Já entreguei o atestado na secretaria.');
check('pede-se outra vez: fica pendente, sem a resposta anterior',
  (await portal(mae, ana)).assiduidade.registos.find((r) => r.aula_id === lp1).pedido.resposta === '');
await responder(contaDoDirector, lp1, matAna, true);
const justificada = await presenca(lp1, matAna);
check('aceite: a falta fica justificada com o texto do pedido', justificada.estado === 'falta_justificada'
  && justificada.justificacao === 'Já entreguei o atestado na secretaria.', justificada);
check('e a Mãe sabe', (await sino(mae)).at(-1).title === 'Falta justificada · Ana Aluna');
await raises('uma falta já justificada não se pede outra vez', () => pedir(mae, lp1, matAna, 'De novo.'), /Só uma falta por justificar/);

// A secretaria também responde; e uma falta justificada por outro caminho dá o pedido por aceite.
await as(secretaria, `select public.escola_justificar_falta($1, $2, 'Atestado entregue.')`, [mat1, matAna]);
const viaSecretaria = (await q(`select estado, respondido_em from public.escola_justificacoes where aula_id = $1 and matricula_id = $2`, [mat1, matAna]))[0];
check('justificada pela secretaria: o pedido pendente fica aceite', viaSecretaria.estado === 'aceite' && viaSecretaria.respondido_em, viaSecretaria);
const lp3 = await aula(disc.LP, '2026-10-09', 1);
await marcar(lp3, matAna, 'falta');
await pedir(mae, lp3, matAna, 'Doente.');
await marcar(lp3, matAna, 'presente');
check('a falta corrigida para presente: o pedido sai', (await q(`select 1 from public.escola_justificacoes where aula_id = $1`, [lp3])).length === 0);
await marcar(lp3, matAna, 'falta');
await pedir(mae, lp3, matAna, 'Doente.');
await responder(pedagogico, lp3, matAna, false, 'Sem atestado.');
check('a área pedagógica também responde', (await q(`select estado from public.escola_justificacoes where aula_id = $1`, [lp3]))[0].estado === 'recusada');

// 4. Os avisos: o encarregado decide ---------------------------------------------------------------------
const avisos = (u, v) => as(u, `select public.escola_os_meus_avisos($1) as r`, [v]);
await avisos(mae, false);
check('a Mãe desliga os avisos', (await q(`select recebe_avisos from public.encarregados where id = $1`, [encMae.id]))[0].recebe_avisos === false
  && (await portal(mae, ana)).avisos.recebe === false);
check('o Pai (o outro encarregado) fica como estava', (await q(`select recebe_avisos from public.encarregados where id = $1`, [encPai.id]))[0].recebe_avisos === true);
await avisos(mae, true);
check('e volta a ligá-los', (await portal(mae, ana)).avisos.recebe === true);
await raises('uma conta que não é de encarregado', () => avisos(estranho, false), /não é de um encarregado/);
await raises('a conta do aluno também não', () => avisos(contaDaAna, false), /não é de um encarregado/);
await raises('sem dizer sim nem não', () => avisos(mae, null), /Diga se quer/);
await raises('o anon nem chama', () => anon(`select public.escola_os_meus_avisos(false)`), /permission denied/);

// 5. O aviso das faltas leva ao separador das faltas ------------------------------------------------------
const lp4 = await aula(disc.LP, '2026-10-12', 1);
await marcar(lp4, matBeto, 'falta');
await q(`select private.escola_gerar_avisos_faltas('2026-10-12'::date)`);
const [avisoBeto] = await q(`select texto, link from public.escola_avisos where tipo = 'faltas' and aluno_id = $1`, [beto.id]);
check('o aviso diz onde pedir a justificação e abre as faltas', avisoBeto?.link === `/escola?aluno=${beto.id}&aba=faltas`
  && avisoBeto.texto.endsWith('Se houve motivo, peça a justificação em «A minha escola».'), avisoBeto);

console.log(`portal da família: ${ok} ok, ${fail} falharam`);
if (fail) process.exit(1);
