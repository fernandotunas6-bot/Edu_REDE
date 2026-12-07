// Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).

// A oferta formativa e as pré-inscrições do site (migração 20261206120000_escola_pre_inscricoes), com as migrações reais:
//   PGLITE_MODULE=… node scripts/pglite/escola-pre-inscricoes.mjs supabase/migrations
// Instruções em base.mjs e em docs/GESTAO-ESCOLAR.md §9.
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
const servidor = (sql, params) => como('service_role', '', '', sql, params);

const secretaria = await user('secretaria@escola.ao', 'manager', { escola_secretaria: true });
const direccao = await user('direccao@escola.ao', 'manager', { escola_direccao: true });
const tesouraria = await user('tesouraria@escola.ao', 'manager', { escola_tesouraria: true });
const admin = await user('admin@escola.ao', 'admin');
const familia = await user('familia@exemplo.ao');

// Referência: um ano, um curso, o plano de duas classes e os preços.
const [ano] = await q(`insert into public.anos_lectivos (nome, inicio, fim, activo) values ('2026/2027', '2026-09-01', '2027-07-31', true) returning id`);
const [proximo] = await q(`insert into public.anos_lectivos (nome, inicio, fim) values ('2027/2028', '2027-09-01', '2028-07-31') returning id`);
const [cfb] = await q(`insert into public.cursos (nome, sigla) values ('Ciências Físicas e Biológicas', 'CFB') returning id`);
const [velho] = await q(`insert into public.cursos (nome, sigla, activo) values ('Curso Antigo', 'CA', false) returning id`);
const classe = async (ordem) => (await q(`select id, nome from public.classes where ordem = $1`, [ordem]))[0];
const c7 = await classe(7);
const c10 = await classe(10);
const c13 = await classe(13);
const disc = async (sigla) => (await q(`select id from public.disciplinas where sigla = $1`, [sigla]))[0].id;
await q(`insert into public.plano_curricular (classe_id, curso_id, disciplina_id, carga_semanal, com_exame, ordem) values
  ($1, null, $2, 5, false, 1), ($1, null, $3, 5, false, 2),
  ($4, $5, $3, 6, true, 1), ($4, $5, $6, 4, false, 2), ($4, $7, $6, 3, false, 3)`,
[c7.id, await disc('LP'), await disc('MAT'), c10.id, cfb.id, await disc('FIS'), velho.id]);
await q(`insert into public.precos (ano_lectivo_id, classe_id, propina, taxa_matricula) values ($1, $2, 15000, 5000), ($3, $2, 18000, 6000)`,
  [ano.id, c7.id, proximo.id]);
await q(`update public.classes set na_oferta = false where ordem = 13`);
const [campus] = await q(`insert into public.physical_stores (name, province, address, active) values ('Campus Central', 'Huambo', 'Rua 1', true) returning id`);

// 1. A oferta formativa pública ---------------------------------------------------------------------
const oferta = async () => (await anon(`select public.escola_oferta_publica() as o`))[0].o;
let o = await oferta();
check('o anon lê a oferta, com as pré-inscrições fechadas por omissão', o.pre_inscricoes.abertas === false && o.escola, o.pre_inscricoes);
check('o ano das pré-inscrições é o activo', o.pre_inscricoes.ano?.nome === '2026/2027', o.pre_inscricoes.ano);
check('as classes fora da oferta não aparecem', !o.classes.some((c) => c.id === c13.id) && o.classes.length === 13, o.classes.length);
const o7 = o.classes.find((c) => c.id === c7.id);
check('a 7.ª traz o plano, pela ordem', o7?.plano.map((p) => p.sigla).join() === 'LP,MAT', o7?.plano);
const o10 = o.classes.find((c) => c.id === c10.id);
check('a 10.ª traz só o plano dos cursos activos', o10?.plano.length === 2 && o10.plano.every((p) => p.curso_id === cfb.id), o10?.plano);
check('com exame e carga semanal', o10?.plano.find((p) => p.sigla === 'MAT')?.com_exame === true && o10.plano[0].carga_semanal === 6, o10?.plano);
check('só os cursos activos', o.cursos.length === 1 && o.cursos[0].sigla === 'CFB', o.cursos);
check('o campus activo', o.campus.length >= 1 && o.campus.some((c) => c.id === campus.id), o.campus);
check('sem preços por omissão', Array.isArray(o.precos) && o.precos.length === 0, o.precos);
await raises('o anon não lê o plano directamente', () => anon(`select * from public.plano_curricular`), /permission denied/);
await raises('o anon não lê os preços directamente', () => anon(`select * from public.precos`), /permission denied/);

await as(direccao, `update public.escola_configuracoes set oferta_mostrar_precos = true, pre_inscricoes_ano_id = $1,
  pre_inscricoes_abertas = true, pre_inscricoes_texto = 'Traga o BI.'`, [proximo.id]);
o = await oferta();
check('a direcção escolhe o ano: os preços são os desse ano', o.pre_inscricoes.ano?.nome === '2027/2028'
  && o.precos.length === 1 && Number(o.precos[0].propina) === 18000, o.precos);
check('abertas, com o texto', o.pre_inscricoes.abertas === true && o.pre_inscricoes.texto === 'Traga o BI.', o.pre_inscricoes);
await raises('a secretaria não abre as pré-inscrições', async () => {
  const r = await as(secretaria, `update public.escola_configuracoes set pre_inscricoes_abertas = false returning id`);
  if (!r.length) throw new Error('recusado pela RLS');
}, /recusado|permission/);

// 2. Pré-inscrever ------------------------------------------------------------------------------------
const BASE = {
  classe_id: c7.id, aluno_nome: '  Ana   Ngola ', data_nascimento: '2014-03-02', sexo: 'f', tipo: 'novo',
  escola_anterior: 'Escola Primária n.º 12', encarregado_nome: 'Maria Ngola', encarregado_telefone: '00244 923-456-789',
  encarregado_email: 'MARIA@Familia.ao ', parentesco: 'mae', observacoes: 'Tem um irmão na 9.ª.', escola_id: campus.id, consentimento: true,
};
const pre = (p) => servidor(`select public.escola_pre_inscrever($1::jsonb) as r`, [JSON.stringify(p)]).then((r) => r[0].r);
await raises('o anon não pré-inscreve directamente', () => anon(`select public.escola_pre_inscrever('{}'::jsonb)`), /permission denied/);
await raises('nem uma conta', () => as(familia, `select public.escola_pre_inscrever('{}'::jsonb)`), /permission denied/);

const avisosAntes = (await q(`select count(*)::int as n from public.staff_notifications where kind = 'escola_pre_inscricao'`))[0].n;
const r1 = await pre(BASE);
check('a pré-inscrição tem número PI-ANO-00001', /^PI-\d{4}-00001$/.test(r1.numero), r1);
const [ana] = await q(`select * from public.escola_pre_inscricoes where id = $1`, [r1.id]);
check('nome e telefone normalizados, email em minúsculas, sexo em maiúscula', ana.aluno_nome === 'Ana Ngola'
  && ana.encarregado_telefone === '+244 923 456 789' && ana.encarregado_email === 'maria@familia.ao' && ana.sexo === 'F', ana);
check('fica pendente, no ano das pré-inscrições e no campus', ana.estado === 'pendente' && ana.ano_lectivo_id === proximo.id
  && ana.escola_id === campus.id && ana.consentimento_em, ana);
const avisos = await q(`select staff_id from public.staff_notifications where kind = 'escola_pre_inscricao'`);
const ids = new Set(avisos.map((a) => a.staff_id));
check('a secretaria, a direcção e o administrador são avisados; a tesouraria não',
  avisos.length - avisosAntes >= 3 && ids.has(secretaria.id) && ids.has(direccao.id) && ids.has(admin.id) && !ids.has(tesouraria.id), [...ids]);

await raises('o mesmo aluno com o mesmo telefone não se repete', () => pre({ ...BASE, aluno_nome: 'ana ngola' }), /Já existe uma pré-inscrição/);
const irmao = await pre({ ...BASE, aluno_nome: 'Pedro Ngola', sexo: 'M', data_nascimento: '2012-01-01' });
check('um irmão com o mesmo telefone entra', /-00002$/.test(irmao.numero), irmao);
await raises('sem consentimento', () => pre({ ...BASE, aluno_nome: 'Rui Ngola', consentimento: false }), /tratamento dos dados/);
await raises('telefone inválido', () => pre({ ...BASE, aluno_nome: 'Rui Ngola', encarregado_telefone: '12345' }), /Telefone do encarregado/);
await raises('email inválido', () => pre({ ...BASE, aluno_nome: 'Rui Ngola', encarregado_email: 'não-é-email' }), /Email do encarregado/);
await raises('sem data de nascimento', () => pre({ ...BASE, aluno_nome: 'Rui Ngola', data_nascimento: '' }), /data de nascimento/);
await raises('data de nascimento impossível', () => pre({ ...BASE, aluno_nome: 'Rui Ngola', data_nascimento: '2099-01-01' }), /Data de nascimento/);
await raises('data de nascimento que não é data', () => pre({ ...BASE, aluno_nome: 'Rui Ngola', data_nascimento: 'ontem' }), /Data de nascimento/);
await raises('na transferência, a escola anterior é obrigatória', () => pre({ ...BASE, aluno_nome: 'Rui Ngola', tipo: 'transferencia', escola_anterior: '' }), /escola e a classe anteriores/);
await raises('uma classe fora da oferta', () => pre({ ...BASE, aluno_nome: 'Rui Ngola', classe_id: c13.id }), /classe pretendida/);
await raises('no II ciclo, o curso é obrigatório', () => pre({ ...BASE, aluno_nome: 'Rui Ngola', classe_id: c10.id }), /curso pretendido/);
await raises('um curso inactivo não serve', () => pre({ ...BASE, aluno_nome: 'Rui Ngola', classe_id: c10.id, curso_id: velho.id }), /curso pretendido/);
const rui = await pre({ ...BASE, aluno_nome: 'Rui Ngola', classe_id: c10.id, curso_id: cfb.id, escola_id: 'nao-existe', parentesco: 'primo', tipo: 'x' });
const [ruiL] = await q(`select curso_id, escola_id, parentesco, tipo from public.escola_pre_inscricoes where id = $1`, [rui.id]);
check('com o curso; campus desconhecido, parentesco e tipo estranhos ficam no habitual', ruiL.curso_id === cfb.id
  && ruiL.escola_id === null && ruiL.parentesco === 'encarregado' && ruiL.tipo === 'novo', ruiL);
const semCurso = await pre({ ...BASE, aluno_nome: 'Lia Ngola', curso_id: cfb.id });
const [liaL] = await q(`select curso_id from public.escola_pre_inscricoes where id = $1`, [semCurso.id]);
check('fora do II ciclo, o curso é ignorado', liaL.curso_id === null, liaL);
for (const n of ['Um', 'Dois']) await pre({ ...BASE, aluno_nome: `Filho ${n} Ngola` });
await raises('um telefone com seis pedidos em aberto não pede mais', () => pre({ ...BASE, aluno_nome: 'Filho Tres Ngola' }), /muitas pré-inscrições/);

// 3. Quem lê e quem trata -----------------------------------------------------------------------------
check('a secretaria lê', (await as(secretaria, `select id from public.escola_pre_inscricoes`)).length === 6);
check('a direcção lê', (await as(direccao, `select id from public.escola_pre_inscricoes`)).length === 6);
check('a tesouraria não lê', (await as(tesouraria, `select id from public.escola_pre_inscricoes`)).length === 0);
check('uma conta qualquer não lê', (await as(familia, `select id from public.escola_pre_inscricoes`)).length === 0);
await raises('o anon não lê', () => anon(`select id from public.escola_pre_inscricoes`), /permission denied/);
await raises('ninguém escreve directamente', () => as(secretaria, `update public.escola_pre_inscricoes set estado = 'aceite'`), /permission denied/);
await raises('nem insere', () => as(admin, `insert into public.escola_pre_inscricoes (numero) values ('x')`), /permission denied/);

await as(secretaria, `select public.escola_pre_inscricao_tratar($1, 'contactada', 'Ligou-se à mãe: vem quinta.')`, [r1.id]);
const [tratada] = await q(`select estado, nota_interna, tratado_por from public.escola_pre_inscricoes where id = $1`, [r1.id]);
check('a secretaria marca como contactada, com a nota e quem tratou', tratada.estado === 'contactada'
  && tratada.nota_interna.startsWith('Ligou-se') && tratada.tratado_por === secretaria.id, tratada);
await as(secretaria, `select public.escola_pre_inscricao_tratar($1, 'aceite')`, [r1.id]);
const [semNota] = await q(`select estado, nota_interna from public.escola_pre_inscricoes where id = $1`, [r1.id]);
check('sem nota, a nota fica', semNota.estado === 'aceite' && semNota.nota_interna.startsWith('Ligou-se'), semNota);
await raises('a tesouraria não trata', () => as(tesouraria, `select public.escola_pre_inscricao_tratar($1, 'recusada')`, [r1.id]), /Sem permissão/);
await raises('estado desconhecido', () => as(secretaria, `select public.escola_pre_inscricao_tratar($1, 'convertida')`, [r1.id]), /desconhecido/);

// 4. Passar a aluno -----------------------------------------------------------------------------------
const [encAntes] = await q(`insert into public.encarregados (nome, telefone) values ('Maria N. (já cá estava)', '+244 923 456 789') returning id`);
await raises('a direcção sem secretaria não converte', () => as(direccao, `select public.escola_pre_inscricao_converter($1)`, [r1.id]), /Sem permissão/);
const [{ aluno }] = await as(secretaria, `select public.escola_pre_inscricao_converter($1) as aluno`, [r1.id]);
const [al] = await q(`select nome, data_nascimento::text, sexo, escola_id, observacoes, numero_processo from public.alunos where id = $1`, [aluno]);
check('o aluno nasce com os dados e o número de processo', al?.nome === 'Ana Ngola' && al.data_nascimento === '2014-03-02'
  && al.sexo === 'F' && al.escola_id === campus.id && /^\d{4}\/\d{5}$/.test(al.numero_processo), al);
check('as observações dizem de onde veio', al.observacoes.includes(r1.numero) && al.observacoes.includes('Escola Primária n.º 12')
  && al.observacoes.includes('irmão'), al.observacoes);
const lig = await q(`select encarregado_id, parentesco, principal from public.aluno_encarregados where aluno_id = $1`, [aluno]);
check('o encarregado com o mesmo telefone é o mesmo (não se repete)', lig.length === 1 && lig[0].encarregado_id === encAntes.id
  && lig[0].parentesco === 'mae' && lig[0].principal, lig);
const [conv] = await q(`select estado, aluno_id from public.escola_pre_inscricoes where id = $1`, [r1.id]);
check('a pré-inscrição fica convertida, com o aluno', conv.estado === 'convertida' && conv.aluno_id === aluno, conv);
await raises('não se converte duas vezes', () => as(secretaria, `select public.escola_pre_inscricao_converter($1)`, [r1.id]), /já passou a aluno/);
await raises('nem se muda o estado depois', () => as(secretaria, `select public.escola_pre_inscricao_tratar($1, 'pendente')`, [r1.id]), /já passou a aluno/);
const audit = await q(`select summary from public.security_audit_log where table_name = 'alunos' and row_id = $1`, [aluno]);
check('a conversão fica na auditoria', audit.some((a) => a.summary.includes(r1.numero)), audit);

// sem encarregado com o telefone: nasce um novo
await q(`update public.encarregados set telefone = '+244 911 111 111' where id = $1`, [encAntes.id]);
const [{ aluno: pedro }] = await as(secretaria, `select public.escola_pre_inscricao_converter($1) as aluno`, [irmao.id]);
const [encNovo] = await q(`select e.nome, e.telefone, e.email from public.aluno_encarregados ae join public.encarregados e on e.id = ae.encarregado_id where ae.aluno_id = $1`, [pedro]);
check('sem encarregado com o telefone, cria-se um, com o email', encNovo?.nome === 'Maria Ngola' && encNovo.telefone === '+244 923 456 789'
  && encNovo.email === 'maria@familia.ao', encNovo);

// recusada: não converte; a direcção pode apagar
await as(secretaria, `select public.escola_pre_inscricao_tratar($1, 'recusada', 'Sem vaga.')`, [rui.id]);
await raises('uma recusada não converte', () => as(secretaria, `select public.escola_pre_inscricao_converter($1)`, [rui.id]), /reabra-a/);
check('a secretaria não apaga', (await as(secretaria, `delete from public.escola_pre_inscricoes where id = $1 returning id`, [rui.id])).length === 0);
check('a direcção não apaga uma em aberto', (await as(direccao, `delete from public.escola_pre_inscricoes where id = $1 returning id`, [semCurso.id])).length === 0);
check('a direcção apaga uma recusada', (await as(direccao, `delete from public.escola_pre_inscricoes where id = $1 returning id`, [rui.id])).length === 1);

// com o KanGest a mandar na escola, o aluno nasce no KanGest
const [posto] = await q(`insert into public.kangest_postos (nome, estado, emparelhado_em) values ('Secretaria', 'activo', now()) returning id`);
await q(`select public.kangest_posto_manda_escola($1, true)`, [posto.id]);
await raises('com o KanGest, o site não converte', () => as(secretaria, `select public.escola_pre_inscricao_converter($1)`, [semCurso.id]), /trabalha com o KanGest/);
await as(secretaria, `select public.escola_pre_inscricao_tratar($1, 'aceite', 'Registada no KanGest.')`, [semCurso.id]);
check('mas pode marcá-la como aceite', (await q(`select estado from public.escola_pre_inscricoes where id = $1`, [semCurso.id]))[0].estado === 'aceite');

// 5. Fechadas ----------------------------------------------------------------------------------------
await as(direccao, `update public.escola_configuracoes set pre_inscricoes_abertas = false`);
await raises('fechadas, não entram', () => pre({ ...BASE, aluno_nome: 'Tarde Demais', encarregado_telefone: '934 000 000' }), /fechadas/);

console.log(`escola-pre-inscricoes: ${ok} verificações certas, ${fail} falhadas`);
process.exit(fail ? 1 : 0);
