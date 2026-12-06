// Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).

// Os cursos do ensino médio (migração 20261210090000_cursos_do_ensino_medio), com as migrações reais:
//   PGLITE_MODULE=… node scripts/pglite/cursos-do-ensino-medio.mjs supabase/migrations
// Instruções em base.mjs e em docs/GESTAO-ESCOLAR.md §17.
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
const tesouraria = await user('tesouraria@escola.ao', 'manager', { escola_tesouraria: true });
const estranho = await user('estranho@exemplo.ao');

const [ano] = await q(`insert into public.anos_lectivos (nome, inicio, fim, activo) values ('2026/2027', '2026-09-01', '2027-07-31', true) returning id`);
const [anoPassado] = await q(`insert into public.anos_lectivos (nome, inicio, fim, activo) values ('2025/2026', '2025-09-01', '2026-07-31', false) returning id`);
const classe = Object.fromEntries((await q(`select ordem, id from public.classes where ordem in (10, 12, 13)`)).map((c) => [c.ordem, c.id]));
const disc = Object.fromEntries((await q(`select sigla, id from public.disciplinas`)).map((d) => [d.sigla, d.id]));
await q(`update public.classes set na_oferta = true where ordem in (10, 12, 13)`);
await q(`update public.escola_configuracoes set pre_inscricoes_ano_id = $1`, [ano.id]);

// ---------------------------------------------------------------------------------------------------------------
// Criar e mudar: só a área pedagógica; os campos novos e o arrumar
// ---------------------------------------------------------------------------------------------------------------
const P = await one(pedagogico, `insert into public.professores (nome) values ('Paulo Coordenador') returning id`);
await raises('a secretaria não cria cursos', () => as(secretaria, `insert into public.cursos (nome) values ('Ciências Humanas')`), /row-level security/);
await raises('um estranho não cria cursos', () => as(estranho, `insert into public.cursos (nome) values ('Ciências Humanas')`), /row-level security/);

const cfb = await one(pedagogico, `insert into public.cursos (nome, sigla, tipo, descricao, saidas, vagas, coordenador_id, ordem)
  values ('  Ciências   Físicas e Biológicas ', ' cfb ', 'geral', ' Para quem quer Medicina, Engenharia ou Agronomia. ', 'Medicina, Engenharias', 80, $1, 1)
  returning *`, [P.id]);
check('o nome sem espaços a mais', cfb.nome === 'Ciências Físicas e Biológicas', cfb.nome);
check('a sigla em maiúsculas e sem espaços', cfb.sigla === 'CFB', cfb.sigla);
check('a descrição sem espaços nas pontas', cfb.descricao === 'Para quem quer Medicina, Engenharia ou Agronomia.', cfb.descricao);
check('o geral vai até à 12.ª por omissão', cfb.classe_final === 12, cfb.classe_final);
check('as vagas e a coordenação ficam', cfb.vagas === 80 && cfb.coordenador_id === P.id, cfb);

const inf = await one(pedagogico, `insert into public.cursos (nome, sigla, tipo, classe_final, ordem) values ('Informática', 'INF', 'tecnico', 13, 2) returning *`);
check('o técnico-profissional vai até à 13.ª', inf.tipo === 'tecnico' && inf.classe_final === 13, inf);
await raises('um tipo que não existe', () => as(pedagogico, `insert into public.cursos (nome, tipo) values ('Curso Estranho', 'universitario')`), /check/);
await raises('uma classe final que não é a 12.ª nem a 13.ª', () => as(pedagogico, `insert into public.cursos (nome, classe_final) values ('Curso Curto', 11)`), /check/);
await raises('vagas a zero', () => as(pedagogico, `update public.cursos set vagas = 0 where id = $1`, [inf.id]), /check/);
await raises('dois cursos com o mesmo nome', () => as(pedagogico, `insert into public.cursos (nome) values ('Informática')`), /duplicate|unique/);

const antes = cfb.updated;
const [mudado] = await as(pedagogico, `update public.cursos set descricao = 'Ciências da vida e da matéria.' where id = $1 returning *`, [cfb.id]);
check('mudar acerta o updated', new Date(mudado.updated) >= new Date(antes) && mudado.descricao === 'Ciências da vida e da matéria.', mudado);
const [semMudar] = await as(secretaria, `update public.cursos set nome = 'Outro' where id = $1 returning id`, [cfb.id]);
check('a secretaria não muda cursos (a RLS esconde a linha)', semMudar === undefined);

// O coordenador que sai da escola: o curso fica, sem coordenação.
const Q = await one(pedagogico, `insert into public.professores (nome) values ('Quitéria Coordenadora') returning id`);
await as(pedagogico, `update public.cursos set coordenador_id = $2 where id = $1`, [inf.id, Q.id]);
await q(`delete from public.professores where id = $1`, [Q.id]);
check('apagar o professor deixa o curso sem coordenação', (await q(`select coordenador_id from public.cursos where id = $1`, [inf.id]))[0].coordenador_id === null);

// ---------------------------------------------------------------------------------------------------------------
// O resumo do painel
// ---------------------------------------------------------------------------------------------------------------
await q(`insert into public.plano_curricular (classe_id, curso_id, disciplina_id, ordem) values ($1, $2, $3, 1), ($1, $2, $4, 2), ($1, $5, $6, 1)`,
  [classe[10], cfb.id, disc.BIO, disc.MAT, inf.id, disc.TIC]);
const [turmaCfb] = await q(`insert into public.turmas (ano_lectivo_id, classe_id, curso_id, nome) values ($1, $2, $3, 'A') returning id`, [ano.id, classe[10], cfb.id]);
await q(`insert into public.turmas (ano_lectivo_id, classe_id, curso_id, nome) values ($1, $2, $3, 'A') returning id`, [anoPassado.id, classe[10], cfb.id]);
const alunos = await q(`insert into public.alunos (nome) values ('Ana Aluna'), ('Beto Aluno'), ('Carla Aluna') returning id`);
await q(`insert into public.matriculas (aluno_id, turma_id, ano_lectivo_id, estado) values ($1, $4, $5, 'activa'), ($2, $4, $5, 'activa'), ($3, $4, $5, 'anulada')`,
  [alunos[0].id, alunos[1].id, alunos[2].id, turmaCfb.id, ano.id]);
const preInscricao = (numero, curso, estado) => q(`insert into public.escola_pre_inscricoes
  (numero, ano_lectivo_id, classe_id, curso_id, aluno_nome, encarregado_nome, encarregado_telefone, consentimento_em, estado)
  values ($1, $2, $3, $4, 'Novo Aluno', 'Encarregado Novo', '+244 923 000 111', now(), $5)`, [numero, ano.id, classe[10], curso, estado]);
await preInscricao('PI-1', inf.id, 'pendente');
await preInscricao('PI-2', inf.id, 'recusada');
await preInscricao('PI-3', cfb.id, 'convertida');

const resumo = Object.fromEntries((await one(secretaria, `select public.escola_cursos_resumo($1) as r`, [ano.id])).r.map((x) => [x.curso_id, x]));
check('o resumo traz os cursos todos', Object.keys(resumo).length === 2, resumo);
check('CFB: uma turma este ano, duas ao todo', resumo[cfb.id].turmas === 1 && resumo[cfb.id].turmas_todas === 2, resumo[cfb.id]);
check('CFB: os alunos activos deste ano (a anulada não conta)', resumo[cfb.id].alunos === 2, resumo[cfb.id]);
check('CFB: duas disciplinas no plano; nenhuma pré-inscrição por tratar', resumo[cfb.id].disciplinas === 2 && resumo[cfb.id].pre_inscricoes === 0, resumo[cfb.id]);
check('Informática: sem turmas, uma disciplina, uma pré-inscrição por tratar', resumo[inf.id].turmas === 0 && resumo[inf.id].disciplinas === 1 && resumo[inf.id].pre_inscricoes === 1, resumo[inf.id]);
const doAnoPassado = Object.fromEntries((await one(direccao, `select public.escola_cursos_resumo($1) as r`, [anoPassado.id])).r.map((x) => [x.curso_id, x]));
check('o resumo de outro ano', doAnoPassado[cfb.id].turmas === 1 && doAnoPassado[cfb.id].alunos === 0, doAnoPassado[cfb.id]);
const semAno = Object.fromEntries((await one(pedagogico, `select public.escola_cursos_resumo() as r`)).r.map((x) => [x.curso_id, x]));
check('sem ano, o activo', semAno[cfb.id].turmas === 1, semAno[cfb.id]);
await raises('a tesouraria não vê o resumo', () => as(tesouraria, `select public.escola_cursos_resumo($1)`, [ano.id]), /Sem permissão/);
await raises('um estranho não vê o resumo', () => as(estranho, `select public.escola_cursos_resumo($1)`, [ano.id]), /Sem permissão/);
await raises('o anónimo nem chama o resumo', () => anon(`select public.escola_cursos_resumo($1)`, [ano.id]), /permission denied/);

// ---------------------------------------------------------------------------------------------------------------
// A oferta formativa do site
// ---------------------------------------------------------------------------------------------------------------
const desligado = await one(pedagogico, `insert into public.cursos (nome, sigla, tipo, activo, ordem) values ('Contabilidade e Gestão', 'CG', 'tecnico', false, 3) returning id`);
await q(`insert into public.plano_curricular (classe_id, curso_id, disciplina_id, ordem) values ($1, $2, $3, 1), ($4, $5, $6, 1), ($4, $7, $8, 1)`,
  [classe[10], desligado.id, disc.EMPR, classe[13], cfb.id, disc.BIO, inf.id, disc.TIC]);
const oferta = (await anon(`select public.escola_oferta_publica() as o`))[0].o;
check('a oferta só traz os cursos activos, pela ordem', oferta.cursos.map((c) => c.sigla).join() === 'CFB,INF', oferta.cursos);
const ofertaCfb = oferta.cursos.find((c) => c.sigla === 'CFB');
check('cada curso com o tipo, as classes, a descrição, as saídas e as vagas',
  ofertaCfb.tipo === 'geral' && ofertaCfb.classe_final === 12 && ofertaCfb.descricao === 'Ciências da vida e da matéria.'
  && ofertaCfb.saidas === 'Medicina, Engenharias' && ofertaCfb.vagas === 80, ofertaCfb);
const c10 = oferta.classes.find((c) => c.ordem === 10);
check('na 10.ª, o plano dos cursos activos (o desactivado não)', c10.plano.length === 3 && !c10.plano.some((p) => p.curso_id === desligado.id), c10.plano);
const c13 = oferta.classes.find((c) => c.ordem === 13);
check('na 13.ª, só o plano dos cursos que lá chegam (o geral acaba na 12.ª)', c13.plano.length === 1 && c13.plano[0].curso_id === inf.id, c13.plano);

// ---------------------------------------------------------------------------------------------------------------
// Apagar
// ---------------------------------------------------------------------------------------------------------------
await raises('a secretaria não apaga cursos', () => as(secretaria, `select public.escola_apagar_curso($1)`, [desligado.id]), /Sem permissão/);
await raises('a direcção (sem a área pedagógica) não apaga cursos', () => as(direccao, `select public.escola_apagar_curso($1)`, [desligado.id]), /Sem permissão/);
await raises('o anónimo nem chama', () => anon(`select public.escola_apagar_curso($1)`, [desligado.id]), /permission denied/);
await raises('um curso com turmas não se apaga', () => as(pedagogico, `select public.escola_apagar_curso($1)`, [cfb.id]), /tem 2 turma\(s\).*Desactive-o/);
await raises('um curso com pré-inscrições por tratar não se apaga', () => as(pedagogico, `select public.escola_apagar_curso($1)`, [inf.id]), /1 pré-inscrição\(ões\) por tratar/);
await raises('um curso que não existe', () => as(pedagogico, `select public.escola_apagar_curso($1)`, ['00000000-0000-4000-8000-000000000999']), /não encontrado/);

const apagado = (await one(pedagogico, `select public.escola_apagar_curso($1) as r`, [desligado.id])).r;
check('apagar diz o curso e as disciplinas do plano que saíram', apagado.curso === 'Contabilidade e Gestão' && apagado.disciplinas_do_plano === 1, apagado);
check('o curso saiu', (await q(`select 1 from public.cursos where id = $1`, [desligado.id])).length === 0);
check('o plano dele saiu também', (await q(`select 1 from public.plano_curricular where curso_id = $1`, [desligado.id])).length === 0);

// Tratada a pré-inscrição, a Informática já se apaga; a pré-inscrição recusada fica, sem curso.
await q(`update public.escola_pre_inscricoes set estado = 'desistiu' where numero = 'PI-1'`);
await as(pedagogico, `select public.escola_apagar_curso($1)`, [inf.id]);
const semCurso = await q(`select numero, curso_id from public.escola_pre_inscricoes where numero in ('PI-1', 'PI-2') order by numero`);
check('as pré-inscrições tratadas ficam, sem o curso', semCurso.length === 2 && semCurso.every((x) => x.curso_id === null), semCurso);

console.log(`cursos do ensino médio: ${ok} ok, ${fail} falharam`);
if (fail) process.exit(1);
