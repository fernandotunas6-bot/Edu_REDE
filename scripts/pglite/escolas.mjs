// REDE — cenário da base do multi-tenant (migração escolas_multi_tenant).
//
//   PGLITE_MODULE=… node scripts/pglite/escolas.mjs supabase/migrations
//
// Duas escolas, A e B. Prova-se que ninguém de A lê, altera ou apaga nada de B; que o anónimo não vê
// nenhuma; que quem gere os membros não se dá a si nem aos outros o que não tem; que a direcção só
// manda na sua escola; e que uma escola desactivada se fecha aos seus membros. Instruções em base.mjs.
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
const asUser = (sub, sql, params = [], aal = 'aal1') => db.transaction(async (tx) => {
  await tx.query(`select set_config('request.jwt.claim.role', 'authenticated', true), set_config('request.jwt.claim.sub', $1, true),
                         set_config('request.jwt.claim.aal', $2, true), set_config('request.headers', '{}', true)`, [sub, aal]);
  await tx.exec('set local role authenticated');
  return (await tx.query(sql, params)).rows;
});
const asAnon = (sql, params = []) => db.transaction(async (tx) => {
  await tx.query(`select set_config('request.jwt.claim.role', 'anon', true), set_config('request.jwt.claim.sub', '', true)`);
  await tx.exec('set local role anon');
  return (await tx.query(sql, params)).rows;
});
const user = async (email, role = 'member') => {
  const [u] = await q(`insert into auth.users (email, email_confirmed_at) values ($1, now()) returning id`, [email]);
  if (role !== 'member') await q(`update public.profiles set role = $2 where id = $1`, [u.id, role]);
  return u.id;
};

// As pessoas ------------------------------------------------------------------------------------------
const admin = await user('admin@rede.ao', 'admin');
const dirA = await user('direccao@escola-a.ao');
const secA = await user('secretaria@escola-a.ao');
const profA = await user('professora@escola-a.ao');
const paiA = await user('encarregado@escola-a.ao');
const dirB = await user('direccao@escola-b.ao');
const profB = await user('professor@escola-b.ao');
const ninguem = await user('sem-escola@exemplo.ao');

// 1. Só a administração da rede cria escolas ----------------------------------------------------------
await raises('a direcção de uma escola não cria escolas', () => asUser(dirA, `insert into public.escolas (nome, slug) values ('Outra', 'outra')`), /row-level security/);
await raises('um utilizador qualquer não cria escolas', () => asUser(ninguem, `insert into public.escolas (nome, slug) values ('Minha', 'minha')`), /row-level security/);
const [A] = await asUser(admin, `insert into public.escolas (nome, slug, provincia) values ('Escola Adventista A', 'escola-a', 'Huambo') returning id`);
const [B] = await asUser(admin, `insert into public.escolas (nome, slug, provincia) values ('Escola Adventista B', 'escola-b', 'Benguela') returning id`);
check('o administrador cria as duas escolas', A?.id && B?.id);

// O administrador põe a direcção de cada escola.
await asUser(admin, `insert into public.escola_membros (escola_id, user_id, papel) values ($1, $2, 'direccao'), ($3, $4, 'direccao')`, [A.id, dirA, B.id, dirB]);

// 2. A direcção monta a sua escola --------------------------------------------------------------------
await asUser(dirA, `insert into public.escola_membros (escola_id, user_id, papel, permissoes) values
  ($1, $2, 'secretaria', '{"gerir_membros": true, "gerir_alunos": true}'),
  ($1, $3, 'professor', '{"lancar_notas": true}'),
  ($1, $4, 'encarregado', '{}')`, [A.id, secA, profA, paiA]);
await asUser(dirB, `insert into public.escola_membros (escola_id, user_id, papel) values ($1, $2, 'professor')`, [B.id, profB]);
check('a direcção de A pôs três pessoas na sua escola', (await q(`select count(*)::int n from public.escola_membros where escola_id = $1`, [A.id]))[0].n === 4);

// 3. Isolamento: ler ----------------------------------------------------------------------------------
await raises('o anónimo não lê escolas', () => asAnon(`select * from public.escolas`), /permission denied/);
await raises('o anónimo não lê pertenças', () => asAnon(`select * from public.escola_membros`), /permission denied/);
await raises('o anónimo não chama minhas_escolas', () => asAnon(`select * from public.minhas_escolas()`), /permission denied/);

const escolasDe = async (sub) => (await asUser(sub, `select slug from public.escolas order by slug`)).map((r) => r.slug);
check('a direcção de A só vê a escola A', JSON.stringify(await escolasDe(dirA)) === '["escola-a"]', await escolasDe(dirA));
check('o professor de B só vê a escola B', JSON.stringify(await escolasDe(profB)) === '["escola-b"]', await escolasDe(profB));
check('quem não é de nenhuma escola não vê nenhuma', (await escolasDe(ninguem)).length === 0);
check('o administrador vê as duas', (await escolasDe(admin)).length === 2);
check('pedir a escola B pelo id, sendo de A, não devolve nada', (await asUser(dirA, `select id from public.escolas where id = $1`, [B.id])).length === 0);

const membrosVistos = async (sub) => (await asUser(sub, `select escola_id, user_id from public.escola_membros`));
check('a direcção de A vê os membros de A e nenhum de B',
  (await membrosVistos(dirA)).every((m) => m.escola_id === A.id) && (await membrosVistos(dirA)).length === 4);
check('a secretaria (gerir_membros) vê os de A', (await membrosVistos(secA)).length === 4);
check('o professor sem gerir_membros só vê a sua pertença',
  JSON.stringify((await membrosVistos(profA)).map((m) => m.user_id)) === JSON.stringify([profA]));

const minhas = await asUser(secA, `select * from public.minhas_escolas()`);
check('minhas_escolas: a secretaria tem só a A, com as suas permissões',
  minhas.length === 1 && minhas[0].slug === 'escola-a' && JSON.stringify(minhas[0].permissoes) === '["gerir_alunos","gerir_membros"]', minhas);
const minhasDir = await asUser(dirA, `select * from public.minhas_escolas()`);
check('minhas_escolas: a direcção tem todas as permissões da sua escola', minhasDir[0].permissoes.includes('confirmar_pagamentos') && minhasDir[0].permissoes.length === 11, minhasDir);
check('minhas_escolas: sem escola, nada', (await asUser(ninguem, `select * from public.minhas_escolas()`)).length === 0);

// 4. Isolamento: escrever -----------------------------------------------------------------------------
check('a direcção de A não altera a escola B (zero linhas)',
  (await asUser(dirA, `update public.escolas set nome = 'Roubada' where id = $1 returning id`, [B.id])).length === 0);
check('a escola B ficou com o nome', (await q(`select nome from public.escolas where id = $1`, [B.id]))[0].nome === 'Escola Adventista B');
await raises('a direcção de A não mete ninguém na escola B (escola_id alheio)',
  () => asUser(dirA, `insert into public.escola_membros (escola_id, user_id, papel) values ($1, $2, 'professor')`, [B.id, dirA]), /row-level security/);
await raises('a direcção de A não se faz direcção de B',
  () => asUser(dirA, `insert into public.escola_membros (escola_id, user_id, papel) values ($1, $2, 'direccao')`, [B.id, dirA]), /row-level security/);
check('a direcção de A não apaga membros de B (zero linhas)',
  (await asUser(dirA, `delete from public.escola_membros where escola_id = $1 returning id`, [B.id])).length === 0);
check('a direcção de A não muda as permissões do professor de B (zero linhas)',
  (await asUser(dirA, `update public.escola_membros set permissoes = '{"lancar_notas": true}' where user_id = $1 returning id`, [profB])).length === 0);
await raises('uma pertença não muda de escola (passar o professor de A para B)',
  () => asUser(dirA, `update public.escola_membros set escola_id = $1 where user_id = $2`, [B.id, profA]), /não mudam|row-level security/);
await raises('nem muda de pessoa',
  () => asUser(dirA, `update public.escola_membros set user_id = $1 where user_id = $2`, [ninguem, profA]), /não mudam/);
check('a direcção de A não apaga a escola (só a administração)',
  (await asUser(dirA, `delete from public.escolas where id = $1 returning id`, [A.id])).length === 0);

// 5. Quem gere os membros não dá o que não tem --------------------------------------------------------
const novoProf = await user('novo-professor@escola-a.ao');
const [p1] = await asUser(secA, `insert into public.escola_membros (escola_id, user_id, papel, permissoes) values ($1, $2, 'professor', '{"gerir_alunos": true}') returning id, criado_por`, [A.id, novoProf]);
check('a secretaria põe um professor com uma permissão que ela tem, e fica a quem o criou', p1?.criado_por === secA, p1);
await raises('a secretaria não dá uma permissão que não tem',
  () => asUser(secA, `insert into public.escola_membros (escola_id, user_id, papel, permissoes) values ($1, $2, 'tesouraria', '{"confirmar_pagamentos": true}')`, [A.id, novoProf]), /row-level security/);
await raises('a secretaria não põe ninguém na direcção',
  () => asUser(secA, `insert into public.escola_membros (escola_id, user_id, papel) values ($1, $2, 'direccao')`, [A.id, novoProf]), /row-level security/);
await raises('a secretaria não se dá a si mesma mais permissões',
  () => asUser(secA, `update public.escola_membros set permissoes = permissoes || '{"ver_financas": true}' where user_id = $1`, [secA]), /row-level security/);
check('a secretaria não mexe na direcção (zero linhas)',
  (await asUser(secA, `update public.escola_membros set activo = false where user_id = $1 returning id`, [dirA])).length === 0);
check('nem a apaga (zero linhas)',
  (await asUser(secA, `delete from public.escola_membros where user_id = $1 returning id`, [dirA])).length === 0);
check('o professor (sem gerir_membros) não muda as suas permissões (zero linhas)',
  (await asUser(profA, `update public.escola_membros set permissoes = '{"ver_financas": true}' where user_id = $1 returning id`, [profA])).length === 0);
await raises('o professor não põe ninguém na escola',
  () => asUser(profA, `insert into public.escola_membros (escola_id, user_id, papel) values ($1, $2, 'aluno')`, [A.id, ninguem]), /row-level security/);
const subiu = await asUser(dirA, `update public.escola_membros set permissoes = '{"lancar_notas": true, "ver_pautas": true}' where user_id = $1 returning id`, [profA]);
check('a direcção dá ao professor outra permissão', subiu.length === 1);

// 6. As permissões gravadas são sempre as da lista, em booleano ---------------------------------------
await raises('uma permissão em texto ("true") não se grava',
  () => asUser(dirA, `update public.escola_membros set permissoes = '{"lancar_notas": "true"}' where user_id = $1`, [profA]), /check constraint/);
await raises('uma chave que não existe não se grava',
  () => asUser(dirA, `update public.escola_membros set permissoes = '{"manage_users": true}' where user_id = $1`, [profA]), /check constraint/);
await raises('encarregados e alunos não recebem permissões de gestão',
  () => asUser(dirA, `update public.escola_membros set permissoes = '{"gerir_alunos": true}' where user_id = $1`, [paiA]), /check constraint/);
await raises('um papel que não existe não se grava',
  () => asUser(dirA, `insert into public.escola_membros (escola_id, user_id, papel) values ($1, $2, 'reitor')`, [A.id, ninguem]), /check constraint/);

// 7. A pergunta que os módulos vão fazer: pode_na_escola ---------------------------------------------
const pode = async (sub, escola, chave, aal) => (await asUser(sub, `select private.pode_na_escola($1, $2) as v`, [escola, chave], aal))[0].v;
check('o professor de A lança notas em A', await pode(profA, A.id, 'lancar_notas'));
check('o professor de A não lança notas em B', !(await pode(profA, B.id, 'lancar_notas')));
check('o professor de A não confirma pagamentos', !(await pode(profA, A.id, 'confirmar_pagamentos')));
check('a direcção de A confirma pagamentos em A', await pode(dirA, A.id, 'confirmar_pagamentos'));
check('a direcção de A nada pode em B', !(await pode(dirA, B.id, 'confirmar_pagamentos')) && !(await pode(dirA, B.id, 'gerir_membros')));
check('o encarregado não tem permissões de gestão', !(await pode(paiA, A.id, 'gerir_alunos')));
check('uma chave fora da lista nunca dá, nem à direcção', !(await pode(dirA, A.id, 'manage_users')));
check('o administrador da rede pode em qualquer escola', await pode(admin, B.id, 'lancar_notas'));

// 8. MFA: com factor verificado, só em aal2 -----------------------------------------------------------
await q(`insert into auth.mfa_factors (user_id, factor_type, status) values ($1, 'totp', 'verified')`, [dirA]);
check('a direcção com MFA, em aal1, perde as permissões', !(await pode(dirA, A.id, 'gerir_membros', 'aal1')));
check('em aal2 tem-nas', await pode(dirA, A.id, 'gerir_membros', 'aal2'));
check('em aal1 continua a ver a sua escola (pertença não é permissão)', (await asUser(dirA, `select id from public.escolas`, [], 'aal1')).length === 1);
await q(`delete from auth.mfa_factors where user_id = $1`, [dirA]);

// 9. Dados da escola: a direcção edita; activar e o endereço são da administração ---------------------
check('a direcção de A muda o telefone da escola',
  (await asUser(dirA, `update public.escolas set telefone = '+244 900 000 000' where id = $1 returning id`, [A.id])).length === 1);
await raises('a direcção não desactiva a sua escola',
  () => asUser(dirA, `update public.escolas set activa = false where id = $1`, [A.id]), /administração da rede/);
await raises('nem lhe muda o endereço',
  () => asUser(dirA, `update public.escolas set slug = 'outra-coisa' where id = $1`, [A.id]), /administração da rede/);
check('a secretaria sem gerir_escola não muda os dados da escola (zero linhas)',
  (await asUser(secA, `update public.escolas set nome = 'Nome novo' where id = $1 returning id`, [A.id])).length === 0);

// 10. Uma escola desactivada fecha-se aos seus membros --------------------------------------------------
await asUser(admin, `update public.escolas set activa = false where id = $1`, [B.id]);
check('o professor de B deixa de ver a escola', (await escolasDe(profB)).length === 0);
check('e deixa de ter permissões', !(await pode(profB, B.id, 'lancar_notas')) && !(await pode(dirB, B.id, 'gerir_membros')));
check('minhas_escolas deixa de a mostrar', (await asUser(dirB, `select * from public.minhas_escolas()`)).length === 0);
check('o administrador continua a vê-la', (await escolasDe(admin)).includes('escola-b'));
check('a escola A não foi afectada', (await escolasDe(profA)).length === 1);

// 11. Uma pertença desactivada também fecha ------------------------------------------------------------
await asUser(dirA, `update public.escola_membros set activo = false where user_id = $1`, [profA]);
check('o professor desactivado deixa de ver a escola e de lançar notas',
  (await escolasDe(profA)).length === 0 && !(await pode(profA, A.id, 'lancar_notas')));

// 12. Os membros da escola, com nome e email, e acrescentar pelo email (migração membros_da_escola) -------
const listaA = await asUser(dirA, `select email, papel from public.membros_da_escola($1)`, [A.id]);
check('a direcção de A vê os membros de A com o email', listaA.length >= 5 && listaA.some((m) => m.email === 'secretaria@escola-a.ao'), listaA);
check('a direcção de A não vê os membros de B', (await asUser(dirA, `select * from public.membros_da_escola($1)`, [B.id])).length === 0);
check('o professor (sem gerir_membros) não vê a lista', (await asUser(profB, `select * from public.membros_da_escola($1)`, [B.id])).length === 0);
await raises('o anónimo não chama membros_da_escola', () => asAnon(`select * from public.membros_da_escola($1)`, [A.id]), /permission denied/);

const conta = await user('Nova.Professora@Exemplo.ao');
const [novoId] = await asUser(secA, `select public.adicionar_membro_por_email($1, ' nova.professora@exemplo.ao ', 'professor', '{"gerir_alunos": true}') as id`, [A.id]);
check('a secretaria acrescenta pelo email (sem olhar a maiúsculas nem espaços)',
  (await q(`select user_id, criado_por from public.escola_membros where id = $1`, [novoId.id]))[0]?.user_id === conta);
await raises('o email sem conta não cria ninguém',
  () => asUser(secA, `select public.adicionar_membro_por_email($1, 'nao-existe@exemplo.ao', 'professor', '{}')`, [A.id]), /criar conta primeiro/);
await raises('a secretaria não põe ninguém na direcção pelo email',
  () => asUser(secA, `select public.adicionar_membro_por_email($1, 'nova.professora@exemplo.ao', 'direccao', '{}')`, [A.id]), /Só a direcção/);
await raises('a secretaria não dá pelo email o que não tem',
  () => asUser(secA, `select public.adicionar_membro_por_email($1, 'nova.professora@exemplo.ao', 'tesouraria', '{"ver_financas": true}')`, [A.id]), /não tem/);
await raises('a direcção de A não acrescenta ninguém à escola B',
  () => asUser(dirA, `select public.adicionar_membro_por_email($1, 'nova.professora@exemplo.ao', 'professor', '{}')`, [B.id]), /Sem permissão/);
await raises('quem não gere membros não procura emails',
  () => asUser(ninguem, `select public.adicionar_membro_por_email($1, 'direccao@escola-a.ao', 'aluno', '{}')`, [A.id]), /Sem permissão/);
await raises('uma permissão inventada não passa pela função',
  () => asUser(dirA, `select public.adicionar_membro_por_email($1, 'nova.professora@exemplo.ao', 'professor', '{"manage_users": true}')`, [A.id]), /check constraint/);
await asUser(dirA, `update public.escola_membros set activo = false where id = $1`, [novoId.id]);
const [denovo] = await asUser(secA, `select public.adicionar_membro_por_email($1, 'nova.professora@exemplo.ao', 'professor', '{}') as id`, [A.id]);
check('acrescentar outra vez reactiva a mesma pertença',
  denovo.id === novoId.id && (await q(`select activo from public.escola_membros where id = $1`, [novoId.id]))[0].activo === true);

console.log(`escolas: ${ok} verificações passaram, ${fail} falharam`);
if (fail) process.exit(1);
