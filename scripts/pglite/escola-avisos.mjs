// Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).

// Os avisos aos encarregados (migração 20261206150000_escola_avisos), com as migrações reais:
//   PGLITE_MODULE=… node scripts/pglite/escola-avisos.mjs supabase/migrations
// Instruções em base.mjs e em docs/GESTAO-ESCOLAR.md §10.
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
const direccao = await user('direccao@escola.ao', 'manager', { escola_direccao: true });
const tesouraria = await user('tesouraria@escola.ao', 'manager', { escola_tesouraria: true });
const pedagogico = await user('pedagogico@escola.ao', 'manager', { escola_pedagogico: true });
const familia = await user('mae@familia.ao');
const estranho = await user('estranho@exemplo.ao');

// 0. As ajudas -------------------------------------------------------------------------------------------
const kz = async (v) => (await q(`select private.escola_kz($1::numeric) as t`, [v]))[0].t;
check('kwanzas com espaço nos milhares', await kz(15000) === '15 000 Kz' && await kz(1234567.5) === '1 234 567,50 Kz'
  && await kz(999) === '999 Kz' && await kz(0) === '0 Kz', [await kz(15000), await kz(1234567.5)]);
const curto = async (n) => (await q(`select private.escola_nome_curto($1) as t`, [n]))[0].t;
check('nome curto: o primeiro e o último', await curto(' Ana  Maria Ngola ') === 'Ana Ngola' && await curto('Ana') === 'Ana'
  && await curto('Beto Aluno') === 'Beto Aluno', [await curto(' Ana  Maria Ngola ')]);
const [cfg0] = await q(`select avisos_propinas, avisos_propinas_dias, avisos_notas, avisos_faltas, avisos_sms from public.escola_configuracoes`);
check('por omissão: propinas (3 dias), notas e faltas; SMS desligada', cfg0.avisos_propinas && cfg0.avisos_propinas_dias === 3
  && cfg0.avisos_notas && cfg0.avisos_faltas && !cfg0.avisos_sms, cfg0);
const jobs = (await q(`select jobname, command from cron.job where jobname like 'escola-avisos%'`)).map((j) => j.jobname).sort();
// A quarta, a dos trabalhos fora do prazo, chega com a sala de aula (20261219100000_escola_sala_de_aula).
check('quatro tarefas no agendador', jobs.join() === 'escola-avisos,escola-avisos-faltas,escola-avisos-propinas,escola-avisos-trabalhos', jobs);

// Referência: um ano, a 7.ª A com LP e MAT, os preços.
const [ano] = await q(`insert into public.anos_lectivos (nome, inicio, fim, activo) values ('2026/2027', '2026-09-01', '2027-07-31', true) returning id`);
const classe7 = (await q(`select id from public.classes where ordem = 7`))[0].id;
const disc = Object.fromEntries((await q(`select sigla, id from public.disciplinas`)).map((d) => [d.sigla, d.id]));
await q(`insert into public.plano_curricular (classe_id, disciplina_id, ordem, carga_semanal) values ($1, $2, 1, 5), ($1, $3, 2, 5)`, [classe7, disc.LP, disc.MAT]);
await q(`insert into public.precos (ano_lectivo_id, classe_id, propina) values ($1, $2, 15000)`, [ano.id, classe7]);
const [turma] = await q(`insert into public.turmas (ano_lectivo_id, classe_id, nome, capacidade) values ($1, $2, 'A', 30) returning id`, [ano.id, classe7]);

// Alunos e encarregados: a Mãe (com conta) é a principal da Ana e do Beto; o Pai é da Ana e da Carla (sem principal
// na Carla); o Tio do Duarte não quer avisos.
const aluno = (nome) => one(secretaria, `insert into public.alunos (nome) values ($1) returning id`, [nome]);
const ana = await aluno('Ana Maria Aluna');
const beto = await aluno('Beto Aluno');
const carla = await aluno('Carla Aluna');
const duarte = await aluno('Duarte Aluno');
const enc = (nome, tel, extra = '') => one(secretaria, `insert into public.encarregados (nome, telefone${extra ? ', email' : ''}) values ($1, $2${extra ? ', $3' : ''}) returning id`,
  extra ? [nome, tel, extra] : [nome, tel]);
const mae = await enc('Maria Mãe', '+244 923 111 222', 'mae@familia.ao');
const pai = await enc('Pedro Pai', '+244 923 333 444');
const tio = await enc('Tomás Tio', '+244 923 555 666');
await as(secretaria, `insert into public.aluno_encarregados (aluno_id, encarregado_id, parentesco, principal) values
  ($1, $5, 'mae', true), ($1, $6, 'pai', false), ($2, $5, 'mae', true), ($3, $6, 'pai', false), ($4, $7, 'tio', true)`,
[ana.id, beto.id, carla.id, duarte.id, mae.id, pai.id, tio.id]);
await as(secretaria, `select public.escola_ligar_conta('encarregado', $1, 'mae@familia.ao')`, [mae.id]);
const [tioOff] = await as(secretaria, `update public.encarregados set recebe_avisos = false where id = $1 returning recebe_avisos`, [tio.id]);
check('a secretaria desliga os avisos de um encarregado', tioOff?.recebe_avisos === false, tioOff);

const matricular = async (a, desconto = 0) => (await as(secretaria,
  `select public.escola_matricular($1, $2, 'matricula', $3, $4, '2026-09-01') as m`, [a.id, turma.id, desconto, desconto ? 'Irmãos' : '']))[0].m;
const matAna = await matricular(ana);
const matBeto = await matricular(beto, 50);
const matCarla = await matricular(carla);
const matDuarte = await matricular(duarte);

const avisos = (where = 'true', p = []) => q(`select a.*, e.nome as enc from public.escola_avisos a join public.encarregados e on e.id = a.encarregado_id
  where ${where} order by a.criado, e.nome`, p);
const gerar = async (fn, dia) => (await q(`select private.${fn}($1::date) as n`, [dia]))[0].n;

// 1. Propinas --------------------------------------------------------------------------------------------
let n = await gerar('escola_gerar_avisos_propinas', '2026-10-08');
let lista = await avisos(`tipo = 'propina_a_vencer'`);
check('a 08/10, a propina de Outubro (vence a 10) avisa os pagadores: Mãe (Ana e Beto) e Pai (Carla)', n === 3 && lista.length === 3, lista.map((a) => a.enc));
const aAna = lista.find((a) => a.aluno_id === ana.id);
check('só o principal recebe a propina da Ana', aAna.encarregado_id === mae.id && !lista.some((a) => a.aluno_id === ana.id && a.encarregado_id === pai.id));
check('sem principal marcado, todos os encarregados da Carla', lista.some((a) => a.aluno_id === carla.id && a.encarregado_id === pai.id));
check('quem desligou os avisos não recebe', !lista.some((a) => a.encarregado_id === tio.id));
check('o texto da propina a vencer', aAna.titulo === 'Propina a vencer · Ana Aluna'
  && aAna.texto === 'Propina de outubro de 2026 de Ana Maria Aluna: 15 000 Kz, vence a 10/10/2026. Pode pagar na tesouraria da escola. Se já pagou, ignore este aviso.', aAna);
check('a ligação abre as propinas do aluno', aAna.link === `/escola?aluno=${ana.id}&aba=propinas`, aAna.link);
const aBeto = lista.find((a) => a.aluno_id === beto.id);
check('com o desconto de 50 %: 7 500 Kz', /: 7 500 Kz, vence a 10\/10\/2026/.test(aBeto.texto), aBeto.texto);
check('por enviar', lista.every((a) => a.enviado_em === null && a.erro === ''));
check('outra vez no mesmo dia: nada de novo', await gerar('escola_gerar_avisos_propinas', '2026-10-08') === 0);
check('no próprio dia do vencimento, já foi avisado: nada', await gerar('escola_gerar_avisos_propinas', '2026-10-10') === 0);

// O sino de quem tem conta.
const sino = await as(familia, `select kind, title, body, href, dispatched_at from public.customer_notifications where kind = 'escola' order by title`);
check('a Mãe tem os dois avisos no sino, já dados por enviados', sino.length === 2 && sino.every((s) => s.dispatched_at && s.href.startsWith('/escola?aluno=')), sino);
check('no sino, o mesmo título e texto', sino.some((s) => s.title === aAna.titulo && s.body === aAna.texto));
check('o Pai não tem conta: nenhum sino', (await q(`select count(*)::int as n from public.customer_notifications where kind = 'escola'`))[0].n === 2);

// O Beto paga metade de Outubro; a Carla paga tudo.
await q(`update public.cobrancas set valor_pago = 3000 where matricula_id = $1 and mes = '2026-10-01' and tipo = 'propina'`, [matBeto]);
await q(`update public.cobrancas set valor_pago = valor where matricula_id = $1 and mes = '2026-10-01' and tipo = 'propina'`, [matCarla]);
n = await gerar('escola_gerar_avisos_propinas', '2026-10-11');
lista = await avisos(`tipo = 'propina_vencida'`);
check('a 11/10: em atraso a da Ana e o resto da do Beto; a da Carla está paga', n === 2 && lista.length === 2
  && !lista.some((a) => a.aluno_id === carla.id), lista.map((a) => a.texto));
check('o texto da propina em atraso, com o que falta', lista.some((a) => a.titulo === 'Propina em atraso · Beto Aluno'
  && a.texto === 'Propina de outubro de 2026 de Beto Aluno: 4 500 Kz por pagar desde 10/10/2026. Regularize na tesouraria da escola. Se já pagou, ignore este aviso.'), lista.map((a) => a.texto));
check('o atraso avisa uma vez só', await gerar('escola_gerar_avisos_propinas', '2026-10-12') === 0);
check('as de setembro (há mais de uma semana) não avisam: só a última semana', (await avisos(`texto like 'Propina de outubro%'`)).length === 5
  && !(await avisos(`texto like 'Propina de setembro%'`)).length);

await q(`update public.alunos set estado = 'suspenso' where id = $1`, [beto.id]);
n = await gerar('escola_gerar_avisos_propinas', '2026-11-08');
const novembro = await avisos(`texto like 'Propina de novembro%'`);
check('a 08/11: a de novembro da Ana e da Carla; o Beto está suspenso', n === 2 && novembro.length === 2
  && novembro.every((a) => a.aluno_id !== beto.id), n);
await q(`update public.alunos set estado = 'activo' where id = $1`, [beto.id]);
await as(direccao, `update public.escola_configuracoes set avisos_propinas = false`);
check('com os avisos das propinas desligados, nada', await gerar('escola_gerar_avisos_propinas', '2026-12-08') === 0);
await as(direccao, `update public.escola_configuracoes set avisos_propinas = true, avisos_propinas_dias = 1`);
check('um dia antes: a 08/12 ainda nada', await gerar('escola_gerar_avisos_propinas', '2026-12-08') === 0);
check('a 09/12, sim', await gerar('escola_gerar_avisos_propinas', '2026-12-09') === 3);
await raises('a antecedência vai de 1 a 15 dias', () => as(direccao, `update public.escola_configuracoes set avisos_propinas_dias = 30`), /avisos_propinas_dias/);
await raises('a secretaria não muda os avisos da escola', async () => {
  const r = await as(secretaria, `update public.escola_configuracoes set avisos_sms = true returning id`);
  if (!r.length) throw new Error('recusado pela RLS');
}, /recusado|permission/);

// 2. Notas publicadas ----------------------------------------------------------------------------------
const lancar = (d, notas) => as(pedagogico, `select public.escola_lancar_notas($1, $2, 1, $3::jsonb)`, [turma.id, d, JSON.stringify(notas)]);
await lancar(disc.LP, [{ matricula_id: matAna, mac: 12, npp: 14, npt: 13 }, { matricula_id: matBeto, mac: 15, npp: 15, npt: 15 }, { matricula_id: matCarla, mac: 9, npp: 9, npt: 9 }]);
await lancar(disc.MAT, [{ matricula_id: matAna, mac: 8, npp: 9, npt: 7 }, { matricula_id: matBeto, mac: 14, npp: 12 }]);
check('antes de publicar, nenhum aviso de notas', !(await avisos(`tipo = 'notas_publicadas'`)).length);
await as(direccao, `select public.escola_trimestre($1, 1, 'fechado', true)`, [ano.id]);
lista = await avisos(`tipo = 'notas_publicadas'`);
check('publicado o 1.º trimestre: Ana (Mãe e Pai), Beto (Mãe), Carla (Pai); o Duarte não tem notas', lista.length === 4
  && lista.filter((a) => a.aluno_id === ana.id).length === 2 && !lista.some((a) => a.aluno_id === duarte.id), lista.map((a) => `${a.aluno_id === ana.id ? 'Ana' : '?'}:${a.enc}`));
const nAna = lista.find((a) => a.aluno_id === ana.id);
check('o texto das notas, com as negativas', nAna.titulo === 'Notas do 1.º trimestre · Ana Aluna'
  && nAna.texto === 'Já saíram as notas do 1.º trimestre de Ana Maria Aluna (7.ª Classe, turma A). Negativas: Matemática (8).', nAna.texto);
check('sem negativas', lista.find((a) => a.aluno_id === beto.id).texto.endsWith(' Sem negativas.'), lista.find((a) => a.aluno_id === beto.id).texto);
check('a Carla tem negativa a LP', / Negativas: Língua Portuguesa \(9\)\.$/.test(lista.find((a) => a.aluno_id === carla.id).texto));
check('a ligação abre as notas', nAna.link === `/escola?aluno=${ana.id}&aba=notas`);
await as(direccao, `select public.escola_trimestre($1, 1, null, false)`, [ano.id]);
await as(direccao, `select public.escola_trimestre($1, 1, null, true)`, [ano.id]);
check('retirar e voltar a publicar não repete', (await avisos(`tipo = 'notas_publicadas'`)).length === 4);
await as(direccao, `update public.escola_configuracoes set avisos_notas = false`);
await q(`update public.trimestres set estado = 'aberto' where ano_lectivo_id = $1 and numero = 2`, [ano.id]);
await as(pedagogico, `select public.escola_lancar_notas($1, $2, 2, $3::jsonb)`, [turma.id, disc.LP, JSON.stringify([{ matricula_id: matAna, mac: 10, npp: 10, npt: 10 }])]);
await as(direccao, `select public.escola_trimestre($1, 2, null, true)`, [ano.id]);
check('com os avisos das notas desligados, publicar não avisa', (await avisos(`tipo = 'notas_publicadas'`)).length === 4);
await as(direccao, `update public.escola_configuracoes set avisos_notas = true`);

// 3. Faltas ------------------------------------------------------------------------------------------------
const aula = async (d, data, tempo) => (await q(`insert into public.aulas (turma_id, disciplina_id, data, tempo) values ($1, $2, $3, $4) returning id`, [turma.id, d, data, tempo]))[0].id;
const presenca = (a, m, estado) => q(`insert into public.presencas (aula_id, matricula_id, estado) values ($1, $2, $3)
  on conflict (aula_id, matricula_id) do update set estado = excluded.estado`, [a, m, estado]);
const lp5 = await aula(disc.LP, '2026-10-05', 1);
const mat5 = await aula(disc.MAT, '2026-10-05', 2);
await presenca(lp5, matAna, 'falta');
await presenca(mat5, matAna, 'falta');
await presenca(lp5, matBeto, 'falta_justificada');
await presenca(lp5, matCarla, 'atraso');
await presenca(mat5, matDuarte, 'falta');
n = await gerar('escola_gerar_avisos_faltas', '2026-10-05');
lista = await avisos(`tipo = 'faltas'`);
check('as faltas da Ana vão aos dois encarregados; justificada, atraso e o Tio sem avisos não', n === 2 && lista.length === 2
  && lista.every((a) => a.aluno_id === ana.id), lista.map((a) => a.enc));
check('o texto das faltas', lista[0].titulo === 'Faltas · Ana Aluna'
  && lista[0].texto === 'Ana Maria Aluna faltou a 2 aulas no dia 05/10/2026: Língua Portuguesa, Matemática. Se houve motivo, peça a justificação em «A minha escola».', lista[0].texto);
const lp6 = await aula(disc.LP, '2026-10-06', 1);
await presenca(lp6, matBeto, 'falta');
await presenca(lp5, matCarla, 'falta'); // registada no dia seguinte, para o dia 5
n = await gerar('escola_gerar_avisos_faltas', '2026-10-06');
lista = await avisos(`tipo = 'faltas'`);
check('no dia seguinte: a do Beto (dia 6) e a da Carla (dia 5, registada depois); a Ana não repete', n === 2 && lista.length === 4, lista.map((a) => a.texto));
check('uma falta só: «Falta» e «1 aula»', lista.some((a) => a.titulo === 'Falta · Beto Aluno' && a.texto.startsWith('Beto Aluno faltou a 1 aula no dia 06/10/2026: Língua Portuguesa.')));
check('dias sem faltas: nada', await gerar('escola_gerar_avisos_faltas', '2026-10-09') === 0);
await as(direccao, `update public.escola_configuracoes set avisos_faltas = false`);
await presenca(lp6, matAna, 'falta');
check('com os avisos das faltas desligados, nada', await gerar('escola_gerar_avisos_faltas', '2026-10-06') === 0);
await as(direccao, `update public.escola_configuracoes set avisos_faltas = true`);

// 4. Quem vê e quem mexe ---------------------------------------------------------------------------------
const total = (await q(`select count(*)::int as n from public.escola_avisos`))[0].n;
for (const [nome, u] of [['secretaria', secretaria], ['direcção', direccao], ['tesouraria', tesouraria], ['pedagógico', pedagogico]]) {
  check(`a ${nome} vê os avisos`, (await as(u, `select id from public.escola_avisos`)).length === total);
}
check('a família não vê a lista (tem o sino)', (await as(familia, `select id from public.escola_avisos`)).length === 0);
check('uma conta qualquer não vê', (await as(estranho, `select id from public.escola_avisos`)).length === 0);
await raises('o anon não lê', () => anon(`select * from public.escola_avisos`), /permission denied/);
await raises('ninguém escreve avisos à mão', () => as(direccao, `insert into public.escola_avisos (tipo, chave, aluno_id, encarregado_id, titulo, texto)
  values ('faltas', 'x', $1, $2, 'x', 'x')`, [ana.id, mae.id]), /permission denied/);
await raises('nem os dá por enviados', () => as(direccao, `update public.escola_avisos set enviado_em = now()`), /permission denied/);
await raises('nem chama os geradores', () => as(direccao, `select private.escola_gerar_avisos_faltas(current_date)`), /permission denied/);
check('a direcção prepara já os de hoje', typeof (await one(direccao, `select public.escola_gerar_avisos('faltas') as n`)).n === 'number');
await raises('a secretaria não', () => as(secretaria, `select public.escola_gerar_avisos('propinas')`), /Sem permissão/);
await raises('um tipo inventado', () => as(direccao, `select public.escola_gerar_avisos('festas')`), /Tipo de aviso inválido/);
await raises('o anon não', () => anon(`select public.escola_gerar_avisos('propinas')`), /permission denied/);

// 5. O agendador só acorda o envio de dia e quando há avisos -------------------------------------------
await q(`insert into vault.secrets (name, secret) values ('email_queue_url', 'https://x.supabase.co/functions/v1/app/cron/email-queue'), ('email_queue_token', 't')`);
await q(`create or replace function net.http_post(url text, body jsonb default '{}'::jsonb, params jsonb default '{}'::jsonb,
  headers jsonb default '{}'::jsonb, timeout_milliseconds int default 5000) returns bigint language plpgsql as $$
  begin perform set_config('teste.url', url, false); perform set_config('teste.chamadas', (coalesce(nullif(current_setting('teste.chamadas', true), ''), '0')::int + 1)::text, false); return 1; end $$`);
const correr = async (agora) => {
  await q(`select set_config('teste.chamadas', '0', false)`);
  await q(`select private.run_escola_avisos($1::timestamptz)`, [agora]);
  return { n: Number((await q(`select current_setting('teste.chamadas', true) as n`))[0].n), url: (await q(`select current_setting('teste.url', true) as u`))[0].u };
};
const agora = (await q(`select to_char(now() at time zone 'Africa/Luanda', 'YYYY-MM-DD') as d`))[0].d;
let r = await correr(`${agora} 10:00:00+01`);
check('às 10 h de Luanda, com avisos por enviar, acorda a função', r.n === 1 && r.url === 'https://x.supabase.co/functions/v1/app/cron/escola-avisos', r);
r = await correr(`${agora} 22:30:00+01`);
check('às 22 h 30 não (ninguém recebe SMS da escola de noite)', r.n === 0, r);
r = await correr(`${agora} 06:59:00+01`);
check('às 6 h 59 também não', r.n === 0, r);
await q(`update public.escola_avisos set enviado_em = now()`);
r = await correr(`${agora} 10:00:00+01`);
check('tudo enviado: não acorda por nada', r.n === 0, r);

// 6. Limpeza ------------------------------------------------------------------------------------------------
await q(`update public.escola_avisos set criado = now() - interval '14 months' where id = (select id from public.escola_avisos order by criado limit 1)`);
check('os avisos com mais de 13 meses saem', (await q(`select private.escola_limpar_avisos() as n`))[0].n === 1);
await q(`delete from public.encarregados where id = $1`, [pai.id]);
check('apagado o encarregado, os avisos dele vão também', !(await avisos(`encarregado_id = $1`, [pai.id])).length);

console.log(`\n${ok} certos, ${fail} falhados`);
process.exit(fail ? 1 : 0);
