// Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).

// Os cursos e as regras de avaliação do site no KanGest Escola, e o curso das turmas do KanGest no site (migração
// 20261212090000_kangest_cursos_e_regras), com as migrações reais:
//   PGLITE_MODULE=… node scripts/pglite/kangest-cursos-e-regras.mjs supabase/migrations
// Instruções em base.mjs e em docs/GESTAO-ESCOLAR.md §19.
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
const servidor = (sql, params) => como('service_role', '', '', sql, params);
const pedagogico = await user('pedagogico@escola.ao', 'manager', { escola_pedagogico: true });

const P = (await as(pedagogico, `insert into public.professores (nome) values ('Paulo Coordenador') returning id`))[0];
const cfb = (await as(pedagogico, `insert into public.cursos (nome, sigla, tipo, vagas, coordenador_id, ordem) values ('Ciências Físicas e Biológicas', 'CFB', 'geral', 80, $1, 1) returning id`, [P.id]))[0];
const inf = (await as(pedagogico, `insert into public.cursos (nome, sigla, tipo, classe_final, ordem) values ('Informática', 'INF', 'tecnico', 13, 2) returning id`))[0];

const [posto] = await q(`insert into public.kangest_postos (nome, estado, emparelhado_em) values ('Secretaria', 'activo', now()) returning id`);
const [outro] = await q(`insert into public.kangest_postos (nome, estado, emparelhado_em) values ('Portaria', 'activo', now()) returning id`);
const novidades = async (cursores = {}, p = posto.id) =>
  (await servidor(`select public.kangest_escola_novidades($1, $2::jsonb, 200) as r`, [p, JSON.stringify(cursores)]))[0].r;
await q(`select public.kangest_posto_manda_escola($1, true)`, [posto.id]);

// ---------------------------------------------------------------------------------------------------------------
// 1. A fotografia académica nas novidades
// ---------------------------------------------------------------------------------------------------------------
let n = await novidades();
check('o fluxo académico vem com uma fotografia, na primeira vez', Array.isArray(n.academico) && n.academico.length === 1, n.academico?.length);
const foto = n.academico[0];
check('a versão vem na fotografia e no cursor', foto.versao && n.cursores.academico.versao === foto.versao, n.cursores);
check('os cursos pela ordem, com o tipo, a classe final, a coordenação e as vagas',
  foto.cursos.map((c) => c.sigla).join() === 'CFB,INF' && foto.cursos[0].coordenacao === 'Paulo Coordenador' && foto.cursos[0].vagas === 80
    && foto.cursos[1].tipo === 'tecnico' && foto.cursos[1].classe_final === 13 && foto.cursos[0].activo === true, foto.cursos);
const c7 = foto.classes.find((c) => c.ordem === 7);
check('as classes com as regras de avaliação', foto.classes.length === 14 && c7.nome === '7.ª Classe' && c7.ciclo === 'i_ciclo'
  && c7.regras.escala === 20 && c7.regras.casas_mt === 2 && Number(c7.regras.peso_exame) === 0.4 && c7.regras.recurso_max === 2, c7);
check('o académico nunca pede mais', n.mais.academico === false);

n = await novidades({ academico: { versao: foto.versao } });
check('com a mesma versão, não vem nada', Array.isArray(n.academico) && n.academico.length === 0 && n.cursores.academico.versao === foto.versao, n.academico);

await as(pedagogico, `update public.classes set faltas_limite = 6, recurso_modo = 'cf' where ordem = 7`);
n = await novidades({ academico: { versao: foto.versao } });
check('mudar uma regra muda a versão e manda a fotografia outra vez', n.academico.length === 1 && n.academico[0].versao !== foto.versao
  && n.academico[0].classes.find((c) => c.ordem === 7).regras.faltas_limite === 6, n.academico[0]?.versao);
const v2 = n.academico[0].versao;
await as(pedagogico, `update public.cursos set activo = false where id = $1`, [inf.id]);
n = await novidades({ academico: { versao: v2 } });
check('desactivar um curso também', n.academico.length === 1 && n.academico[0].cursos.find((c) => c.sigla === 'INF').activo === false);
await q(`update public.escola_configuracoes set peso_exame = 0.5`);
n = await novidades({ academico: { versao: n.cursores.academico.versao } });
check('o peso do exame da escola entra nas regras das classes que não têm o seu', n.academico.length === 1
  && Number(n.academico[0].classes.find((c) => c.ordem === 7).regras.peso_exame) === 0.5);

check('um posto que não manda na escola não recebe nada', (await novidades({}, outro.id)) === null);
await raises('o papel autenticado não lê as novidades', () => as(pedagogico, `select public.kangest_escola_novidades($1, '{}'::jsonb)`, [posto.id]), /permission denied/);

// Os outros fluxos continuam a vir.
check('os outros fluxos continuam', Array.isArray(n.pre_inscricoes) && Array.isArray(n.pedagogico) && 'pre_inscricoes' in n.cursores && 'pedagogico' in n.cursores);

// ---------------------------------------------------------------------------------------------------------------
// 2. O curso das turmas do KanGest
// ---------------------------------------------------------------------------------------------------------------
const receber = async (itens, p = posto.id) => (await q(`select public.kangest_escola_do_posto($1, $2::jsonb) as r`, [p, JSON.stringify(itens)]))[0].r;
const ANO = { tipo: 'ano', id: 1, designacao: '2026/2027', inicio: '2026-09-01', fim: '2027-07-31', corrente: true };
let r = await receber([
  ANO,
  { tipo: 'turma', id: 10, ano_id: 1, classe: '10.ª classe', turma: 'A', curso: 'ciências físicas e biológicas' },
  { tipo: 'turma', id: 11, ano_id: 1, classe: '10.ª classe', turma: 'B', curso: 'inf' },
  { tipo: 'turma', id: 12, ano_id: 1, classe: '10.ª classe', turma: 'C', curso: 'Curso que o site não tem' },
  { tipo: 'turma', id: 13, ano_id: 1, classe: '7.ª classe', turma: 'A' },
]);
check('as turmas chegam', r.every((x) => x.estado === 'feita'), r);
const turma = async (kid) => (await q(`select t.curso_id from public.turmas t where t.kangest_posto = $1 and t.kangest_id = $2`, [posto.id, kid]))[0];
check('o curso pelo nome, sem olhar a maiúsculas', (await turma(10)).curso_id === cfb.id);
check('o curso pela sigla (mesmo desactivado)', (await turma(11)).curso_id === inf.id);
check('um curso que o site não tem deixa a turma sem curso', (await turma(12)).curso_id === null);
check('uma turma sem curso fica sem curso', (await turma(13)).curso_id === null);

await receber([{ tipo: 'turma', id: 10, ano_id: 1, classe: '10.ª classe', turma: 'A', curso: 'INF' }]);
check('mudar o curso no KanGest muda no site', (await turma(10)).curso_id === inf.id);
await receber([{ tipo: 'turma', id: 10, ano_id: 1, classe: '10.ª classe', turma: 'A' }]);
check('um KanGest que não manda o curso não o apaga', (await turma(10)).curso_id === inf.id);
await receber([{ tipo: 'turma', id: 10, ano_id: 1, classe: '10.ª classe', turma: 'A', curso: '' }]);
check('o curso vazio tira o curso', (await turma(10)).curso_id === null);
await raises('um posto que não manda na escola não manda turmas', () => receber([{ tipo: 'turma', id: 20, ano_id: 1, classe: '10.ª classe', turma: 'Z', curso: 'CFB' }], outro.id), /não manda na escola/);

console.log(`\nkangest-cursos-e-regras: ${ok} certos, ${fail} falhados`);
if (fail) process.exit(1);
