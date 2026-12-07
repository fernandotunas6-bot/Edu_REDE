// Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).

// A Preceptoria: os alunos por igreja e o registo das igrejas (migração 20261207100000_escola_preceptoria), com as
// migrações reais:
//   PGLITE_MODULE=… node scripts/pglite/escola-preceptoria.mjs supabase/migrations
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

const preceptor = await user('preceptoria@escola.ao', 'manager', { escola_preceptoria: true });
const secretaria = await user('secretaria@escola.ao', 'manager', { escola_secretaria: true });
const tesouraria = await user('tesouraria@escola.ao', 'manager', { escola_tesouraria: true });
const registo = await user('registo@escola.ao', 'manager', { manage_church_registry: true });
const familia = await user('familia@exemplo.ao');

// 0. As permissões ---------------------------------------------------------------------------------------
const [{ chaves }] = await q(`select private.permission_keys() as chaves`);
check('a permissão nova existe', chaves.includes('escola_preceptoria'), chaves);
const [{ limpas }] = await q(`select private.clean_permissions('{"escola_preceptoria": true, "inventada": true}'::jsonb) as limpas`);
check('guardar as permissões mantém a nova', limpas.escola_preceptoria === true && !('inventada' in limpas), limpas);

// 1. O registo das igrejas: o preceptor escreve, a secretaria lê, a tesouraria e as famílias não --------------
await q(`insert into public.angola_provinces (id, name, slug) values ('huambo', 'Huambo', 'huambo') on conflict do nothing`);
const [campo] = await as(preceptor, `insert into public.church_fields (name, kind) values ('Missão Centro', 'missao') returning id`);
check('o preceptor cria um campo', !!campo?.id);
const [distrito] = await as(preceptor, `insert into public.church_districts (field_id, name, province_id) values ($1, 'Distrito Central', 'huambo') returning id`, [campo.id]);
const [central] = await as(preceptor, `insert into public.churches (cn, name, district_id) values ('001', 'Igreja Central', $1) returning id, field_id`, [distrito.id]);
check('a igreja fica com o campo do distrito', central.field_id === campo.id, central);
const [bairro] = await as(registo, `insert into public.churches (cn, name, district_id) values ('002', 'Igreja do Bairro', $1) returning id`, [distrito.id]);
check('quem gere o registo também escreve', !!bairro?.id);
const lidas = await as(secretaria, `select name from public.churches order by cn`);
check('a secretaria lê o registo', lidas.map((r) => r.name).join() === 'Igreja Central,Igreja do Bairro', lidas);
await raises('a secretaria não escreve no registo', async () => {
  await as(secretaria, `insert into public.churches (name, district_id) values ('Outra', $1)`, [distrito.id]);
}, /row-level security|permission/);
check('a tesouraria não vê o registo', (await as(tesouraria, `select id from public.churches`)).length === 0);
check('uma família não vê o registo', (await as(familia, `select id from public.churches`)).length === 0);
const [junta] = await as(preceptor, `select public.church_merge_districts($1, $1) as r`, [distrito.id]).catch((e) => [{ erro: e.message }]);
check('o preceptor passa a guarda do registo (assert_church_registry)', !/Sem permissão/.test(junta?.erro || ''), junta);

// 2. Os alunos, com a turma do ano activo ------------------------------------------------------------------
const [ano] = await q(`insert into public.anos_lectivos (nome, inicio, fim, activo) values ('2026/2027', '2026-09-01', '2027-07-31', true) returning id`);
const [velho] = await q(`insert into public.anos_lectivos (nome, inicio, fim) values ('2025/2026', '2025-09-01', '2026-07-31') returning id`);
const [c7] = await q(`select id from public.classes where ordem = 7`);
const [turma] = await q(`insert into public.turmas (ano_lectivo_id, classe_id, nome) values ($1, $2, 'A') returning id`, [ano.id, c7.id]);
const [turmaVelha] = await q(`insert into public.turmas (ano_lectivo_id, classe_id, nome) values ($1, $2, 'B') returning id`, [velho.id, c7.id]);
const [ana] = await q(`insert into public.alunos (nome, sexo, necessidades_especiais) values ('Ana Ngola', 'F', 'Asma') returning id`);
const [bruno] = await q(`insert into public.alunos (nome, sexo) values ('Bruno Kalei', 'M') returning id`);
await q(`insert into public.matriculas (aluno_id, ano_lectivo_id, turma_id) values ($1, $2, $3), ($4, $5, $6)`,
  [ana.id, ano.id, turma.id, bruno.id, velho.id, turmaVelha.id]);

const lista = async (u) => (await as(u, `select public.escola_preceptoria_alunos() as l`))[0].l;
let alunos = await lista(preceptor);
check('o preceptor vê os alunos', alunos.length === 2 && alunos[0].nome === 'Ana Ngola', alunos);
check('com a turma do ano activo', alunos[0].turma?.nome === 'A' && alunos[0].turma.classe === '7.ª Classe', alunos[0].turma);
check('a turma de outro ano não conta', alunos[1].turma === null, alunos[1]);
check('sem a ficha toda (saúde, contactos)', !('necessidades_especiais' in alunos[0]) && !('telefone' in alunos[0]), Object.keys(alunos[0]));
check('a secretaria também vê', (await lista(secretaria)).length === 2);
await raises('a tesouraria não vê a Preceptoria', () => lista(tesouraria), /Sem permissão/);
await raises('quem só gere o registo não vê os alunos', () => lista(registo), /Sem permissão/);
await raises('uma família não vê', () => lista(familia), /Sem permissão/);
check('o preceptor não lê a tabela dos alunos directamente', (await as(preceptor, `select id from public.alunos`)).length === 0);

// 3. A igreja de cada aluno ---------------------------------------------------------------------------------
const mudar = (u, aluno, igreja, outra = '') => as(u, `select public.escola_aluno_igreja($1, $2, $3) as r`, [aluno, igreja, outra]).then((r) => r[0].r);
let r = await mudar(preceptor, ana.id, central.id, 'ignorado');
check('o preceptor põe a Ana na Igreja Central (o nome de outra é ignorado)', r.igreja_id === central.id && r.igreja_outra === '', r);
r = await mudar(secretaria, bruno.id, null, '  Igreja Católica  ');
check('a secretaria põe o Bruno noutra igreja, fora do registo', r.igreja_id === null && r.igreja_outra === 'Igreja Católica', r);
alunos = await lista(preceptor);
check('a lista traz a igreja de cada um', alunos[0].igreja_id === central.id && alunos[1].igreja_outra === 'Igreja Católica', alunos);
r = await mudar(preceptor, bruno.id, null, '');
check('e sem igreja', r.igreja_id === null && r.igreja_outra === '', r);
await raises('uma igreja que não está no registo', () => mudar(preceptor, ana.id, '00000000-0000-0000-0000-000000000001'), /não está no registo/);
await raises('um aluno que não existe', () => mudar(preceptor, '00000000-0000-0000-0000-000000000002', central.id), /Aluno não encontrado/);
await raises('um nome de igreja grande demais', () => mudar(preceptor, ana.id, null, 'x'.repeat(121)), /120 letras/);
await raises('a tesouraria não muda a igreja', () => mudar(tesouraria, ana.id, null, 'Outra'), /Sem permissão/);
await raises('quem só gere o registo não muda a igreja', () => mudar(registo, ana.id, null, 'Outra'), /Sem permissão/);
await raises('a base recusa a igreja do registo e outra ao mesmo tempo', () => q(`update public.alunos set igreja_outra = 'X' where id = $1`, [ana.id]), /alunos_uma_igreja/);

// 4. Um aluno do KanGest: a igreja muda-se no site ----------------------------------------------------------
const [posto] = await q(`insert into public.kangest_postos (nome, estado, emparelhado_em) values ('Secretaria', 'activo', now()) returning id`);
await q(`update public.kangest_postos set manda_escola = true where id = $1`, [posto.id]);
const [kg] = await q(`insert into public.alunos (nome, kangest_id, kangest_posto) values ('Carla do KanGest', 101, $1) returning id`, [posto.id]);
await raises('o nome de um aluno do KanGest não se muda no site', () => as(secretaria, `update public.alunos set nome = 'Outro nome' where id = $1`, [kg.id]), /vem do KanGest/);
r = await mudar(preceptor, kg.id, central.id).catch((e) => ({ erro: e.message }));
check('a igreja de um aluno do KanGest muda-se no site', r.igreja_id === central.id, r);

// 5. Apagar a igreja deixa os alunos sem igreja (não apaga os alunos) ----------------------------------------
await as(preceptor, `delete from public.churches where id = $1`, [central.id]);
const [depois] = await q(`select igreja_id from public.alunos where id = $1`, [ana.id]);
check('apagar a igreja deixa a Ana sem igreja', depois.igreja_id === null, depois);

console.log(`escola-preceptoria: ${ok} ok, ${fail} falhas`);
if (fail) process.exit(1);
