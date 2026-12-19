// Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).

// A sala de aula em «A minha escola» (migração 20261219100000_escola_sala_de_aula), com as migrações reais:
//   PGLITE_MODULE=… node scripts/pglite/sala-de-aula.mjs supabase/migrations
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
const anon = (sql, params) => como('anon', '', '', sql, params);
const one = async (u, sql, params) => (await as(u, sql, params))[0];
const val = async (u, sql, params) => Object.values((await as(u, sql, params))[0])[0];

const secretaria = await user('secretaria@escola.ao', 'manager', { escola_secretaria: true });
const pedagogico = await user('pedagogico@escola.ao', 'manager', { escola_pedagogico: true });
const direccao = await user('direccao@escola.ao', 'manager', { escola_direccao: true });
const contaDoPaulo = await user('paulo@escola.ao');
const contaDaQuiteria = await user('quiteria@escola.ao');
const contaDoRui = await user('rui@escola.ao');
const mae = await user('mae@familia.ao');
const contaDaAna = await user('ana@aluno.ao');
const contaDoBeto = await user('beto@aluno.ao');
const estranho = await user('estranho@exemplo.ao');

// A 7.ª A: o Paulo dá LP (e é o director de turma), a Quitéria dá MAT. O Rui dá MAT noutra turma (7.ª B).
// A Ana (com conta) tem a Mãe (com conta); o Beto (com conta) está na 7.ª A; a Carla entrou depois e saiu (anulada).
const [ano] = await q(`insert into public.anos_lectivos (nome, inicio, fim, activo) values ('2026/2027', '2026-09-01', '2027-07-31', true) returning id`);
const [classe] = await q(`select id from public.classes where ordem = 7`);
const disc = Object.fromEntries((await q(`select sigla, id from public.disciplinas`)).map((d) => [d.sigla, d.id]));
await q(`insert into public.plano_curricular (classe_id, disciplina_id, ordem, carga_semanal) values ($1, $2, 1, 5), ($1, $3, 2, 5)`,
  [classe.id, disc.LP, disc.MAT]);
await q(`insert into public.precos (ano_lectivo_id, classe_id, propina) values ($1, $2, 15000)`, [ano.id, classe.id]);
const prof = async (nome, email) => {
  const p = await one(pedagogico, `insert into public.professores (nome) values ($1) returning id`, [nome]);
  await as(pedagogico, `select public.escola_ligar_conta('professor', $1, $2)`, [p.id, email]);
  return p.id;
};
const P = await prof('Paulo Director', 'paulo@escola.ao');
const Q = await prof('Quitéria Professora', 'quiteria@escola.ao');
const R = await prof('Rui Professor', 'rui@escola.ao');
const [turma] = await q(`insert into public.turmas (ano_lectivo_id, classe_id, nome, director_id) values ($1, $2, 'A', $3) returning id`, [ano.id, classe.id, P]);
const [turmaB] = await q(`insert into public.turmas (ano_lectivo_id, classe_id, nome) values ($1, $2, 'B') returning id`, [ano.id, classe.id]);
await q(`insert into public.atribuicoes (turma_id, disciplina_id, professor_id) values ($1, $2, $3), ($1, $4, $5), ($6, $4, $7)`,
  [turma.id, disc.LP, P, disc.MAT, Q, turmaB.id, R]);

const aluno = (nome) => one(secretaria, `insert into public.alunos (nome) values ($1) returning id`, [nome]);
const ana = await aluno('Ana Maria Aluna');
const beto = await aluno('Beto Aluno');
const carla = await aluno('Carla Aluna');
const encMae = await one(secretaria, `insert into public.encarregados (nome, telefone, email) values ('Maria Mãe', '+244 923 111 222', 'mae@familia.ao') returning id`);
await as(secretaria, `insert into public.aluno_encarregados (aluno_id, encarregado_id, parentesco, principal) values ($1, $2, 'mae', true)`, [ana.id, encMae.id]);
await as(secretaria, `select public.escola_ligar_conta('encarregado', $1, 'mae@familia.ao')`, [encMae.id]);
await as(secretaria, `select public.escola_ligar_conta('aluno', $1, 'ana@aluno.ao')`, [ana.id]);
await as(secretaria, `select public.escola_ligar_conta('aluno', $1, 'beto@aluno.ao')`, [beto.id]);
const matricular = async (a, t, data = '2026-09-01') => (await as(secretaria, `select public.escola_matricular($1, $2, 'matricula', 0, '', $3) as m`, [a.id, t, data]))[0].m;
const matAna = await matricular(ana, turma.id);
const matBeto = await matricular(beto, turma.id);
const matCarla = await matricular(carla, turma.id);
await as(secretaria, `select public.escola_anular_matricula($1, 'Mudou de escola')`, [matCarla]);

const publicar = (u, o) => val(u, `select public.escola_sala_publicar($1, $2, $3, $4, $5, $6, $7::jsonb, $8, $9, $10)`,
  [o.id || null, o.turma ?? turma.id, o.disciplina ?? disc.MAT, o.tipo || 'trabalho', o.titulo ?? 'Exercícios', o.texto ?? '',
    JSON.stringify(o.anexos || []), o.prazo ?? null, o.pontos ?? null, o.fixada ?? false]);
const sala = (u, aluno = null, t = turma.id) => val(u, `select public.escola_sala($1, $2)`, [t, aluno]);
const entregar = (u, pub, a, texto, anexos = [], entregar = true) =>
  val(u, `select public.escola_sala_entregar($1, $2, $3, $4::jsonb, $5)`, [pub, a.id, texto, JSON.stringify(anexos), entregar]);
const corrigir = (u, pub, mat, nota, comentario = '', refazer = false) =>
  val(u, `select public.escola_sala_corrigir($1, $2, $3, $4, $5)`, [pub, mat, nota, comentario, refazer]);
const sino = async (u) => q(`select title, body, href from public.customer_notifications where customer_id = $1 and kind = 'escola' order by id`, [u.id]);
const daqui = (dias) => new Date(Date.now() + dias * 86400_000).toISOString();

// 1. Publicar ----------------------------------------------------------------------------------------------
const pasta = `${turma.id}/professor/`;
const tpc = await publicar(contaDaQuiteria, {
  titulo: 'Fracções: exercícios 1 a 10', texto: 'Resolva no caderno e fotografe.', prazo: daqui(3), pontos: 20,
  anexos: [{ nome: 'Ficha.pdf', caminho: `${pasta}ficha.pdf`, tamanho: 2048, tipo: 'application/pdf' }, { url: 'https://exemplo.ao/video', nome: 'Vídeo da aula' }],
});
check('a professora de MAT publica um trabalho na sua turma', typeof tpc === 'string');
const [linha] = await q(`select * from public.sala_publicacoes where id = $1`, [tpc]);
check('com o professor, os pontos, o prazo e os anexos limpos', linha.professor_id === Q && linha.pontos === 20 && linha.prazo
  && linha.anexos.length === 2 && linha.anexos[0].caminho === `${pasta}ficha.pdf` && linha.anexos[0].tamanho === 2048
  && linha.anexos[1].url === 'https://exemplo.ao/video', linha);
const material = await publicar(contaDaQuiteria, { tipo: 'material', titulo: 'Resumo das fracções', prazo: daqui(5), pontos: 10, fixada: true });
const [lm] = await q(`select prazo, pontos, fixada from public.sala_publicacoes where id = $1`, [material]);
check('um material não tem prazo nem pontos (mesmo que venham)', lm.prazo === null && lm.pontos === null && lm.fixada === true, lm);
const avisoLP = await publicar(contaDoPaulo, { disciplina: disc.LP, tipo: 'aviso', titulo: 'Tragam o livro de leitura amanhã' });
check('o professor de LP publica um aviso em LP', typeof avisoLP === 'string');

await raises('o professor de LP não publica em MAT', () => publicar(contaDoPaulo, { titulo: 'x' }), /Só o professor desta disciplina/);
await raises('o professor de MAT da 7.ª B não publica na 7.ª A', () => publicar(contaDoRui, { titulo: 'x' }), /Só o professor desta disciplina/);
await raises('um aluno não publica', () => publicar(contaDaAna, { titulo: 'x' }), /Só o professor/);
await raises('um encarregado não publica', () => publicar(mae, { titulo: 'x' }), /Só o professor/);
await raises('a secretaria não publica', () => publicar(secretaria, { titulo: 'x' }), /Só o professor/);
await raises('sem título', () => publicar(contaDaQuiteria, { titulo: '   ' }), /Escreva o título/);
await raises('um tipo que não existe', () => publicar(contaDaQuiteria, { tipo: 'exame' }), /trabalho, um material ou um aviso/);
await raises('pontos fora de 1 a 100', () => publicar(contaDaQuiteria, { pontos: 200 }), /de 1 a 100/);
await raises('um prazo que já passou', () => publicar(contaDaQuiteria, { prazo: daqui(-1) }), /O prazo já passou/);
await raises('um ficheiro de outra turma', () => publicar(contaDaQuiteria, { anexos: [{ caminho: `${turmaB.id}/professor/x.pdf` }] }), /não é desta turma/);
await raises('um ficheiro de um aluno como anexo do professor', () => publicar(contaDaQuiteria, { anexos: [{ caminho: `${turma.id}/alunos/${ana.id}/x.pdf` }] }), /não é desta turma/);
await raises('um caminho com ..', () => publicar(contaDaQuiteria, { anexos: [{ caminho: `${pasta}../x.pdf` }] }), /não é desta turma/);
await raises('uma ligação que não é http', () => publicar(contaDaQuiteria, { anexos: [{ url: 'javascript:alert(1)' }] }), /ligação \(http/);
await raises('mais de 10 anexos', () => publicar(contaDaQuiteria, { anexos: Array.from({ length: 11 }, () => ({ url: 'https://a.ao/x' })) }), /máximo 10/);
await raises('uma disciplina que não é da turma', () => publicar(pedagogico, { disciplina: disc.HIST }), /não é desta turma/);
const doPedagogico = await publicar(pedagogico, { tipo: 'aviso', titulo: 'Visita de estudo na sexta' });
check('a área pedagógica publica em qualquer disciplina da turma (sem professor)',
  (await q(`select professor_id from public.sala_publicacoes where id = $1`, [doPedagogico]))[0].professor_id === null);
await raises('ninguém escreve directamente na tabela', () => as(contaDaQuiteria,
  `insert into public.sala_publicacoes (turma_id, disciplina_id, tipo, titulo) values ($1, $2, 'aviso', 'x')`, [turma.id, disc.MAT]), /permission denied/);

// 2. O sino da turma ---------------------------------------------------------------------------------------
const sinoAna = await sino(contaDaAna);
check('a Ana recebe no sino cada publicação nova (4)', sinoAna.length === 4, sinoAna);
const t1 = sinoAna[0];
check('o trabalho novo diz a disciplina, o título e o prazo, e abre a sala', t1.title === 'Trabalho novo · Matemática'
  && t1.body.startsWith('Fracções: exercícios 1 a 10 · entregar até ') && t1.href === `/escola?aluno=${ana.id}&aba=sala`, t1);
check('o material e o aviso também', sinoAna[1].title === 'Material novo · Matemática' && sinoAna[2].title === 'Aviso · Língua Portuguesa', sinoAna);
check('a Mãe recebe os mesmos', (await sino(mae)).length === 4);
check('o Beto também', (await sino(contaDoBeto)).length === 4);
check('quem não é da turma, nada', (await sino(estranho)).length === 0 && (await sino(contaDoRui)).length === 0);
check('a Carla (anulada, sem conta) não conta', (await q(`select count(*)::int n from public.customer_notifications where href like $1`, [`%${carla.id}%`]))[0].n === 0);

// 3. Ler a sala --------------------------------------------------------------------------------------------
let s = await sala(contaDaAna, ana.id);
check('a Ana vê as 4 publicações, a fixada primeiro', s.publicacoes.length === 4 && s.publicacoes[0].id === material, s.publicacoes.map((p) => p.titulo));
const pTpc = s.publicacoes.find((p) => p.id === tpc);
check('com a disciplina e o professor', pTpc.disciplina === 'Matemática' && pTpc.professor === 'Quitéria Professora' && pTpc.pontos === 20);
check('o trabalho ainda sem entrega dela, e sem as contas da turma', pTpc.entrega === null && pTpc.contas === null && s.alunos === null, pTpc);
check('a Ana não publica', s.pode_publicar.length === 0, s.pode_publicar);
s = await sala(mae, ana.id);
check('a Mãe vê a sala da Ana', s.publicacoes.length === 4);
s = await sala(contaDaQuiteria);
check('a professora vê a sala, com as contas e o número de alunos (2 activos)', s.alunos === 2
  && s.publicacoes.find((p) => p.id === tpc).contas.entregues === 0, s);
check('e só publica em MAT', s.pode_publicar.length === 1 && s.pode_publicar[0] === disc.MAT, s.pode_publicar);
check('o pedagógico publica nas duas', (await sala(pedagogico)).pode_publicar.length === 2);
await raises('quem não é da turma não lê a sala', () => sala(estranho), /Sem acesso a esta turma/);
await raises('o professor da 7.ª B não lê a 7.ª A', () => sala(contaDoRui), /Sem acesso a esta turma/);
await raises('a Mãe não lê a sala com o Beto', () => sala(mae, beto.id), /Sem acesso a este aluno/);
check('pela tabela, a Ana vê as publicações da turma', (await as(contaDaAna, `select id from public.sala_publicacoes`)).length === 4);
check('pela tabela, quem não é da turma não vê nada', (await as(estranho, `select id from public.sala_publicacoes`)).length === 0);
await raises('o anónimo não lê a sala', () => anon(`select public.escola_sala($1, null)`, [turma.id]), /permission denied/);

// 4. Os ficheiros ------------------------------------------------------------------------------------------
const envia = (u, nome) => as(u, `insert into storage.objects (bucket_id, name) values ('sala-de-aula', $1) returning name`, [nome]);
const ve = async (u, nome) => (await as(u, `select name from storage.objects where bucket_id = 'sala-de-aula' and name = $1`, [nome])).length === 1;
const [bucket] = await q(`select public, file_size_limit, allowed_mime_types from storage.buckets where id = 'sala-de-aula'`);
check('o bucket é privado, até 25 MB, com PDF, Word e imagens', bucket.public === false && Number(bucket.file_size_limit) === 26214400
  && bucket.allowed_mime_types.includes('application/pdf') && bucket.allowed_mime_types.includes('image/jpeg')
  && bucket.allowed_mime_types.includes('application/vnd.openxmlformats-officedocument.wordprocessingml.document'), bucket);
await envia(contaDaQuiteria, `${pasta}ficha.pdf`);
check('a professora envia para a pasta da turma', await ve(contaDaQuiteria, `${pasta}ficha.pdf`));
await envia(contaDoPaulo, `${pasta}texto.pdf`);
check('o director de turma também', await ve(contaDoPaulo, `${pasta}texto.pdf`));
await raises('o professor da 7.ª B não envia para a 7.ª A', () => envia(contaDoRui, `${pasta}x.pdf`), /row-level security/);
await raises('um aluno não envia para a pasta do professor', () => envia(contaDaAna, `${pasta}x.pdf`), /row-level security/);
await raises('nem para subpastas da pasta do professor', () => envia(contaDaQuiteria, `${pasta}sub/x.pdf`), /row-level security/);
await raises('nem para uma pasta que não é uma turma', () => envia(contaDaQuiteria, `qualquer/professor/x.pdf`), /row-level security/);
const pastaAna = `${turma.id}/alunos/${ana.id}/`;
await envia(contaDaAna, `${pastaAna}resposta.jpg`);
check('a Ana envia para a sua pasta', await ve(contaDaAna, `${pastaAna}resposta.jpg`));
await envia(mae, `${pastaAna}foto.jpg`);
check('a Mãe também (para a pasta da Ana)', await ve(mae, `${pastaAna}foto.jpg`));
await raises('o Beto não envia para a pasta da Ana', () => envia(contaDoBeto, `${pastaAna}x.jpg`), /row-level security/);
await raises('a Ana não envia para a pasta de outra turma', () => envia(contaDaAna, `${turmaB.id}/alunos/${ana.id}/x.jpg`), /row-level security/);
await raises('a professora não envia para a pasta da Ana', () => envia(contaDaQuiteria, `${pastaAna}x.jpg`), /row-level security/);
check('a Ana e o Beto lêem os ficheiros do professor', await ve(contaDaAna, `${pasta}ficha.pdf`) && await ve(contaDoBeto, `${pasta}ficha.pdf`));
check('a professora e a secretaria lêem os da Ana', await ve(contaDaQuiteria, `${pastaAna}resposta.jpg`) && await ve(secretaria, `${pastaAna}resposta.jpg`));
check('o Beto não lê os da Ana', !(await ve(contaDoBeto, `${pastaAna}resposta.jpg`)));
check('quem não é da turma não lê nada', !(await ve(estranho, `${pasta}ficha.pdf`)) && !(await ve(contaDoRui, `${pastaAna}resposta.jpg`)));
await as(mae, `delete from storage.objects where bucket_id = 'sala-de-aula' and name = $1`, [`${pastaAna}foto.jpg`]);
check('a Mãe apaga um ficheiro da Ana', !(await ve(contaDaAna, `${pastaAna}foto.jpg`)));
await as(contaDoBeto, `delete from storage.objects where bucket_id = 'sala-de-aula' and name = $1`, [`${pastaAna}resposta.jpg`]);
check('o Beto não apaga os da Ana', await ve(contaDaAna, `${pastaAna}resposta.jpg`));

// 5. Entregar ----------------------------------------------------------------------------------------------
let e = await entregar(contaDaAna, tpc, ana, 'Está no ficheiro.', [{ caminho: `${pastaAna}resposta.jpg`, tamanho: 900, tipo: 'image/jpeg' }], false);
check('a Ana guarda um rascunho', e.estado === 'rascunho' && e.entregue_em === null && e.anexos[0].nome === 'resposta.jpg', e);
check('o rascunho não conta como entregue', (await sala(contaDaQuiteria)).publicacoes.find((p) => p.id === tpc).contas.entregues === 0);
e = await entregar(contaDaAna, tpc, ana, 'Está no ficheiro.', [{ caminho: `${pastaAna}resposta.jpg` }]);
check('e entrega', e.estado === 'entregue' && e.entregue_em && e.atrasada === false, e);
e = await entregar(mae, tpc, ana, 'Está no ficheiro. Corrigi o 3.', [{ caminho: `${pastaAna}resposta.jpg` }]);
check('a Mãe volta a entregar (antes da correcção)', e.estado === 'entregue' && e.texto.endsWith('Corrigi o 3.'), e);
e = await entregar(contaDaAna, tpc, ana, e.texto, e.anexos, false);
check('a Ana anula a entrega (volta a rascunho)', e.estado === 'rascunho' && e.entregue_em === null, e);
e = await entregar(contaDaAna, tpc, ana, e.texto, e.anexos);
check('e entrega outra vez', e.estado === 'entregue');
await raises('entregar vazio', () => entregar(contaDoBeto, tpc, beto, '  '), /Escreva a resposta ou junte um ficheiro/);
await raises('o Beto não entrega pela Ana', () => entregar(contaDoBeto, tpc, ana, 'x'), /Só o aluno ou o encarregado/);
await raises('a professora não entrega pela Ana', () => entregar(contaDaQuiteria, tpc, ana, 'x'), /Só o aluno ou o encarregado/);
await raises('um material não tem entrega', () => entregar(contaDaAna, material, ana, 'x'), /não é um trabalho/);
await raises('um ficheiro de outra pessoa como anexo', () => entregar(contaDaAna, tpc, ana, 'x', [{ caminho: `${turma.id}/alunos/${beto.id}/a.jpg` }]), /não é desta turma/);
await raises('um ficheiro do professor como anexo da entrega', () => entregar(contaDaAna, tpc, ana, 'x', [{ caminho: `${pasta}ficha.pdf` }]), /não é desta turma/);
await raises('ninguém escreve directamente nas entregas', () => as(contaDaAna,
  `update public.sala_entregas set nota = 20`), /permission denied/);
e = await entregar(contaDoBeto, tpc, beto, 'Respostas: 1/2, 3/4…');
check('o Beto entrega só com texto', e.estado === 'entregue');

s = await sala(contaDaAna, ana.id);
check('a Ana vê a sua entrega na sala', s.publicacoes.find((p) => p.id === tpc).entrega.estado === 'entregue');
const contas = (await sala(contaDaQuiteria)).publicacoes.find((p) => p.id === tpc).contas;
check('a professora vê 2 entregues, 2 por corrigir', contas.entregues === 2 && contas.por_corrigir === 2 && contas.corrigidas === 0, contas);
check('pela tabela, a Ana vê só a sua entrega', (await as(contaDaAna, `select aluno_id from public.sala_entregas`)).every((r) => r.aluno_id === ana.id)
  && (await as(contaDaAna, `select aluno_id from public.sala_entregas`)).length === 1);
check('pela tabela, a professora vê as duas', (await as(contaDaQuiteria, `select id from public.sala_entregas`)).length === 2);
check('pela tabela, quem não é da turma não vê nenhuma', (await as(estranho, `select id from public.sala_entregas`)).length === 0);

// 6. Corrigir ----------------------------------------------------------------------------------------------
let lista = await val(contaDaQuiteria, `select public.escola_sala_entregas($1)`, [tpc]);
check('as entregas aluno a aluno (os activos; a Carla anulada não aparece)', lista.length === 2
  && lista[0].nome === 'Ana Maria Aluna' && lista[0].entrega.estado === 'entregue' && lista[1].nome === 'Beto Aluno', lista);
await raises('o aluno não vê a lista das entregas', () => val(contaDaAna, `select public.escola_sala_entregas($1)`, [tpc]), /Só os professores da turma/);
check('o director de turma (professor da turma) vê a lista', (await val(contaDoPaulo, `select public.escola_sala_entregas($1)`, [tpc])).length === 2);
await raises('o professor de LP não corrige MAT', () => corrigir(contaDoPaulo, tpc, matAna, 15), /Só o professor desta disciplina/);
await raises('uma nota acima dos pontos', () => corrigir(contaDaQuiteria, tpc, matAna, 21), /de 0 a 20/);
await raises('sem nota num trabalho com pontos', () => corrigir(contaDaQuiteria, tpc, matAna, null, 'Bom'), /de 0 a 20/);
await raises('um aluno de outra turma', () => corrigir(contaDaQuiteria, tpc, matCarla, 10), /não é desta turma/);
e = await corrigir(contaDaQuiteria, tpc, matAna, 17.25, 'Muito bem. Reveja o 7.');
check('corrigida: nota arredondada a uma casa, comentário', e.estado === 'corrigido' && Number(e.nota) === 17.3 && e.comentario === 'Muito bem. Reveja o 7.', e);
const sinoAna2 = await sino(contaDaAna);
check('a Ana recebe a correcção no sino, com a nota em vírgula', sinoAna2.at(-1).title === 'Trabalho corrigido · Matemática'
  && sinoAna2.at(-1).body === 'Fracções: exercícios 1 a 10 · 17,3 em 20', sinoAna2.at(-1));
check('a Mãe também', (await sino(mae)).at(-1).title === 'Trabalho corrigido · Matemática');
await raises('depois de corrigido, a Ana já não muda a entrega', () => entregar(contaDaAna, tpc, ana, 'outra'), /já foi corrigido/);
e = await corrigir(contaDaQuiteria, tpc, matBeto, null, 'Faltam as contas do 4 ao 10.', true);
check('o Beto tem de refazer: volta sem entrega, sem nota', e.estado === 'refazer' && e.entregue_em === null && e.nota === null && e.refazer, e);
check('o Beto recebe no sino o que há a refazer', (await sino(contaDoBeto)).at(-1).title === 'Trabalho a refazer · Matemática'
  && (await sino(contaDoBeto)).at(-1).body.endsWith('Faltam as contas do 4 ao 10.'));
await raises('para refazer é preciso dizer o quê', () => corrigir(contaDaQuiteria, tpc, matBeto, null, '', true), /o que há a refazer/);
e = await entregar(contaDoBeto, tpc, beto, 'Respostas completas.');
check('o Beto entrega de novo e deixa de estar a refazer', e.estado === 'entregue' && !e.refazer, e);
e = await corrigir(contaDaQuiteria, tpc, matBeto, 12);
check('e é corrigido', e.estado === 'corrigido' && Number(e.nota) === 12);

// Um trabalho sem pontos corrige-se só com comentário; o trabalho entregue em papel também se corrige.
const semPontos = await publicar(contaDaQuiteria, { titulo: 'Desenho livre', prazo: daqui(2) });
await raises('um trabalho sem pontos não leva nota', () => corrigir(contaDaQuiteria, semPontos, matAna, 10), /não tem pontos/);
e = await corrigir(contaDaQuiteria, semPontos, matAna, null, 'Entregou em papel. Muito bonito.');
check('corrigido sem nota e sem entrega no site (em papel)', e.estado === 'corrigido' && e.nota === null && e.entregue_em === null, e);

// 7. Alterar, arquivar e apagar ----------------------------------------------------------------------------
await raises('os pontos não descem abaixo das notas dadas', () => publicar(contaDaQuiteria, { id: tpc, titulo: 'Fracções', pontos: 15 }), /Já há notas até 17.3/);
await raises('um trabalho com entregas não passa a material', () => publicar(contaDaQuiteria, { id: tpc, tipo: 'material', titulo: 'x' }), /já tem entregas/);
await publicar(contaDaQuiteria, { id: tpc, titulo: 'Fracções: exercícios 1 a 10 (corrigido o enunciado)', pontos: 20, prazo: daqui(3), disciplina: disc.LP, turma: turmaB.id });
const [mudada] = await q(`select titulo, turma_id, disciplina_id from public.sala_publicacoes where id = $1`, [tpc]);
check('alterar muda o texto mas não a turma nem a disciplina', mudada.titulo.endsWith('(corrigido o enunciado)')
  && mudada.turma_id === turma.id && mudada.disciplina_id === disc.MAT, mudada);
check('alterar não volta a avisar a turma', (await sino(contaDoBeto)).filter((n) => n.title === 'Trabalho novo · Matemática').length === 2);
await raises('o professor de LP não mexe no trabalho de MAT', () => publicar(contaDoPaulo, { id: tpc, titulo: 'x' }), /Só o professor desta disciplina/);
await raises('um trabalho com entregas não se apaga', () => val(contaDaQuiteria, `select public.escola_sala_apagar($1)`, [tpc]), /arquive-o/);
await as(contaDaQuiteria, `select public.escola_sala_arquivar($1, true)`, [tpc]);
check('arquiva-se', (await q(`select arquivada from public.sala_publicacoes where id = $1`, [tpc]))[0].arquivada === true);
await raises('arquivado, já não recebe entregas', () => entregar(contaDaAna, tpc, ana, 'x'), /arquivado/);
check('a nota continua a ver-se no arquivo', (await sala(contaDaAna, ana.id)).publicacoes.find((p) => p.id === tpc).entrega.nota !== null);
await as(contaDaQuiteria, `select public.escola_sala_arquivar($1, false)`, [tpc]);
await raises('a Ana não arquiva', () => as(contaDaAna, `select public.escola_sala_arquivar($1, true)`, [tpc]), /Só o professor/);
const apagados = await val(contaDaQuiteria, `select public.escola_sala_apagar($1)`, [material]);
check('um material apaga-se', apagados.length === 0 && (await q(`select 1 from public.sala_publicacoes where id = $1`, [material])).length === 0);
const comFicheiro = await publicar(contaDaQuiteria, { tipo: 'material', titulo: 'Ficha extra', anexos: [{ caminho: `${pasta}ficha.pdf` }] });
check('apagar devolve os ficheiros do professor a tirar do Storage',
  JSON.stringify(await val(contaDaQuiteria, `select public.escola_sala_apagar($1)`, [comFicheiro])) === JSON.stringify([`${pasta}ficha.pdf`]));

// 8. Os pendentes do aluno e o aviso do prazo -----------------------------------------------------------------
const outro = await publicar(contaDaQuiteria, { titulo: 'Problemas 11 a 15', prazo: daqui(1), pontos: 10 });
let pend = await val(contaDaAna, `select public.escola_sala_pendentes($1)`, [ana.id]);
check('os pendentes da Ana: só o que não entregou (o novo)', pend.length === 1 && pend[0].id === outro && pend[0].atrasado === false, pend);
pend = await val(mae, `select public.escola_sala_pendentes($1)`, [beto.id]).catch((err) => err.message);
check('a Mãe não vê os pendentes do Beto', /Sem acesso/.test(pend), pend);

await q(`update public.sala_publicacoes set prazo = now() - interval '1 hour' where id = $1`, [outro]);
check('passou do prazo: aparece atrasado nos pendentes', (await val(contaDaAna, `select public.escola_sala_pendentes($1)`, [ana.id]))[0].atrasado === true);
e = await entregar(contaDoBeto, outro, beto, 'Entrego tarde.');
check('a entrega depois do prazo fica marcada como atrasada', e.atrasada === true);
check('e conta nas atrasadas da professora', (await sala(contaDaQuiteria)).publicacoes.find((p) => p.id === outro).contas.atrasadas === 1);
let n = await val(direccao, `select public.escola_gerar_avisos('trabalhos')`);
check('o aviso vai à Mãe da Ana (o Beto entregou, a Carla saiu)', n === 1, n);
const [aviso] = await q(`select tipo, titulo, texto, link, encarregado_id from public.escola_avisos where tipo = 'trabalho_em_atraso'`);
check('o aviso diz o trabalho, a disciplina e o prazo, e abre a sala', aviso.encarregado_id === encMae.id
  && aviso.titulo === 'Trabalho por entregar · Ana Aluna' && aviso.texto.includes('«Problemas 11 a 15» de Matemática')
  && aviso.link === `/escola?aluno=${ana.id}&aba=sala`, aviso);
n = await q(`select private.escola_gerar_avisos_trabalhos(now()) as n`);
check('não se repete', n[0].n === 0);
await raises('só a direcção prepara os avisos', () => val(contaDaQuiteria, `select public.escola_gerar_avisos('trabalhos')`), /Sem permissão/);
await q(`update public.escola_configuracoes set avisos_trabalhos = false`);
await q(`update public.sala_publicacoes set prazo = now() - interval '2 hours' where id = $1`, [semPontos]);
await q(`delete from public.escola_avisos`);
check('com os avisos de trabalhos desligados, nada', (await q(`select private.escola_gerar_avisos_trabalhos(now()) as n`))[0].n === 0);
await q(`update public.escola_configuracoes set avisos_trabalhos = true`);
check('quem se matriculou depois do prazo não é avisado', (await (async () => {
  await q(`update public.matriculas set data = current_date + 1 where id = $1`, [matAna]);
  const r = (await q(`select private.escola_gerar_avisos_trabalhos(now()) as n`))[0].n;
  await q(`update public.matriculas set data = '2026-09-01' where id = $1`, [matAna]);
  return r;
})()) === 0);
check('o agendamento de hora a hora existe', (await q(`select 1 from cron.job where command like '%escola_gerar_avisos_trabalhos%'`)).length === 1);

console.log(`sala-de-aula: ${ok} ok, ${fail} falharam`);
process.exit(fail ? 1 : 0);
