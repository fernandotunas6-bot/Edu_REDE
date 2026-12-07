// Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).

// Cenários da migração 20261205100000_gestao_escolar, com as migrações reais:
//   PGLITE_MODULE=… node scripts/pglite/gestao-escolar.mjs supabase/migrations
// Instruções em base.mjs e em docs/GESTAO-ESCOLAR.md.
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
const anon = (sql, params) => como('anon', '', '', sql, params);
const user = async (email, role = 'member', permissions = {}) => {
  const [u] = await q(`insert into auth.users (email, email_confirmed_at) values ($1, now()) returning id`, [email]);
  await q(`update public.profiles set role = $2, permissions = $3::jsonb where id = $1`, [u.id, role, JSON.stringify(permissions)]);
  return { id: u.id, email };
};
const as = (u, sql, params) => como('authenticated', u.id, u.email, sql, params);
const one = async (u, sql, params) => (await as(u, sql, params))[0];

// Pessoas -----------------------------------------------------------------------------------------
const admin = await user('admin@escola.ao', 'admin');
const secretaria = await user('secretaria@escola.ao', 'manager', { escola_secretaria: true });
const tesouraria = await user('tesouraria@escola.ao', 'manager', { escola_tesouraria: true });
const pedagogico = await user('pedagogico@escola.ao', 'manager', { escola_pedagogico: true });
const direccao = await user('direccao@escola.ao', 'manager', { escola_direccao: true });
const contaP = await user('paulo@escola.ao');
const contaQ = await user('quiteria@escola.ao');
const contaAna = await user('ana@aluno.ao');
const contaMae = await user('mae@familia.ao');
const estranho = await user('estranho@exemplo.ao');

// 0. Permissões ------------------------------------------------------------------------------------
const [{ p: perms }] = await q(`select private.clean_permissions('{"escola_secretaria": true, "escola_direccao": true, "inventada": true}'::jsonb) as p`);
check('as permissões da escola são chaves conhecidas', perms.escola_secretaria === true && perms.escola_direccao === true && perms.escola_tesouraria === false, perms);
check('uma chave inventada não entra', !('inventada' in perms), perms);

// 1. Ano lectivo e trimestres ----------------------------------------------------------------------
await raises('a secretaria não cria anos lectivos', () => as(secretaria, `insert into public.anos_lectivos (nome, inicio, fim) values ('2026/2027', '2026-09-01', '2027-07-31')`));
const ano = await one(direccao, `insert into public.anos_lectivos (nome, inicio, fim, activo) values ('2026/2027', '2026-09-01', '2027-07-31', true) returning id`);
const tri = await q(`select numero, estado, notas_publicadas from public.trimestres where ano_lectivo_id = $1 order by numero`, [ano.id]);
check('o ano nasce com três trimestres abertos e por publicar', tri.length === 3 && tri.every((t) => t.estado === 'aberto' && !t.notas_publicadas), tri);
await raises('só um ano activo', () => q(`insert into public.anos_lectivos (nome, inicio, fim, activo) values ('2027/2028', '2027-09-01', '2028-07-31', true)`));
const anon_classes = await anon(`select nome from public.classes order by ordem`);
check('o site público lê as classes', anon_classes.length === 14 && anon_classes[0].nome === 'Iniciação', anon_classes.length);
await raises('o site público não lê alunos', () => anon(`select * from public.alunos`), /permission denied/);

// 2. Plano, professores, turmas --------------------------------------------------------------------
const classe7 = (await q(`select id from public.classes where ordem = 7`))[0].id;
const disc = Object.fromEntries((await q(`select sigla, id from public.disciplinas`)).map((d) => [d.sigla, d.id]));
await raises('a secretaria não mexe no plano curricular', () => as(secretaria, `insert into public.plano_curricular (classe_id, disciplina_id) values ($1, $2)`, [classe7, disc.LP]));
for (const [sigla, ordem, nuclear, exame] of [['LP', 1, true, false], ['MAT', 2, true, true], ['HIST', 3, false, false], ['EF', 4, false, false]]) {
  await as(pedagogico, `insert into public.plano_curricular (classe_id, disciplina_id, ordem, nuclear, com_exame, carga_semanal) values ($1, $2, $3, $4, $5, 4)`, [classe7, disc[sigla], ordem, nuclear, exame]);
}
const P = await one(pedagogico, `insert into public.professores (nome, telefone) values ('Paulo Professor', '+244 923 000 001') returning id`);
const Q = await one(pedagogico, `insert into public.professores (nome) values ('Quitéria Professora') returning id`);
await raises('telefone do professor fora do formato', () => as(pedagogico, `insert into public.professores (nome, telefone) values ('Rui', '923000001')`));
const turmaA = await one(secretaria, `insert into public.turmas (ano_lectivo_id, classe_id, nome, capacidade, director_id) values ($1, $2, 'A', 2, $3) returning id`, [ano.id, classe7, P.id]);
const turmaB = await one(secretaria, `insert into public.turmas (ano_lectivo_id, classe_id, nome, capacidade) values ($1, $2, 'B', 30) returning id`, [ano.id, classe7]);
await raises('duas turmas com o mesmo nome na mesma classe', () => as(secretaria, `insert into public.turmas (ano_lectivo_id, classe_id, nome) values ($1, $2, 'A')`, [ano.id, classe7]));
for (const [t, d, p] of [[turmaA.id, 'LP', P.id], [turmaA.id, 'MAT', P.id], [turmaA.id, 'HIST', Q.id], [turmaA.id, 'EF', Q.id], [turmaB.id, 'LP', Q.id]]) {
  await as(pedagogico, `insert into public.atribuicoes (turma_id, disciplina_id, professor_id) values ($1, $2, $3)`, [t, disc[d], p]);
}

// Horários sem sobreposição
await as(pedagogico, `insert into public.horarios (turma_id, disciplina_id, dia_semana, inicio, fim) values ($1, $2, 1, '07:30', '08:15')`, [turmaA.id, disc.LP]);
await raises('a turma não tem duas aulas à mesma hora', () => as(pedagogico, `insert into public.horarios (turma_id, disciplina_id, dia_semana, inicio, fim) values ($1, $2, 1, '08:00', '08:45')`, [turmaA.id, disc.HIST]), /turma já tem uma aula/);
// Q dá HIST na turma A às 08:15 de segunda e LP na turma B
await as(pedagogico, `insert into public.horarios (turma_id, disciplina_id, dia_semana, inicio, fim) values ($1, $2, 1, '08:15', '09:00')`, [turmaA.id, disc.HIST]);
await raises('o professor não está em duas turmas à mesma hora', () => as(pedagogico, `insert into public.horarios (turma_id, disciplina_id, dia_semana, inicio, fim) values ($1, $2, 1, '08:30', '09:15')`, [turmaB.id, disc.LP]), /professor já tem aula na turma A/);
await as(pedagogico, `insert into public.horarios (turma_id, disciplina_id, dia_semana, inicio, fim) values ($1, $2, 1, '07:30', '08:15')`, [turmaB.id, disc.LP]);
check('à mesma hora, duas turmas com professores diferentes', (await q(`select count(*)::int n from public.horarios where dia_semana = 1 and inicio = '07:30'`))[0].n === 2);

// 3. Alunos e encarregados -------------------------------------------------------------------------
await raises('a tesouraria não cria alunos', () => as(tesouraria, `insert into public.alunos (nome) values ('Fulano')`));
const ana = await one(secretaria, `insert into public.alunos (nome, sexo, data_nascimento) values ('Ana Aluna', 'F', '2014-03-02') returning id, numero_processo`);
const beto = await one(secretaria, `insert into public.alunos (nome, sexo) values ('Beto Aluno', 'M') returning id, numero_processo`);
const carla = await one(secretaria, `insert into public.alunos (nome) values ('Carla Aluna') returning id, numero_processo`);
const duarte = await one(secretaria, `insert into public.alunos (nome) values ('Duarte Aluno') returning id, numero_processo`);
check('o número de processo é ANO/00001, seguido', /^\d{4}\/00001$/.test(ana.numero_processo) && beto.numero_processo.endsWith('/00002'), [ana.numero_processo, beto.numero_processo]);
const mae = await one(secretaria, `insert into public.encarregados (nome, telefone) values ('Maria Mãe', '+244 923 111 222') returning id`);
await as(secretaria, `insert into public.aluno_encarregados (aluno_id, encarregado_id, parentesco, principal) values ($1, $3, 'mae', true), ($2, $3, 'mae', true)`, [ana.id, beto.id, mae.id]);
await raises('o encarregado precisa de telefone', () => as(secretaria, `insert into public.encarregados (nome, telefone) values ('Sem Telefone', '')`));

// Contas do site
await raises('ligar a um email sem conta', () => as(secretaria, `select public.escola_ligar_conta('aluno', $1, 'ninguem@exemplo.ao')`, [ana.id]), /Ainda não há conta/);
await as(secretaria, `select public.escola_ligar_conta('aluno', $1, 'ANA@aluno.ao')`, [ana.id]);
await as(secretaria, `select public.escola_ligar_conta('encarregado', $1, 'mae@familia.ao')`, [mae.id]);
await raises('a mesma conta em dois alunos', () => as(secretaria, `select public.escola_ligar_conta('aluno', $1, 'ana@aluno.ao')`, [beto.id]), /já está ligada a outro aluno/);
await raises('a secretaria sem pedagógico liga professores? sim; a tesouraria não', () => as(tesouraria, `select public.escola_ligar_conta('professor', $1, 'paulo@escola.ao')`, [P.id]), /Sem permissão/);
await as(pedagogico, `select public.escola_ligar_conta('professor', $1, 'paulo@escola.ao')`, [P.id]);
await as(pedagogico, `select public.escola_ligar_conta('professor', $1, 'quiteria@escola.ao')`, [Q.id]);

// 4. Matrículas e cobranças ------------------------------------------------------------------------
await raises('sem tabela de preços não se matricula', () => as(secretaria, `select public.escola_matricular($1, $2, 'matricula', 0, '', '2026-09-01')`, [ana.id, turmaA.id]), /Falta a tabela de preços da 7.ª Classe/);
await raises('a secretaria não define preços', () => as(secretaria, `insert into public.precos (ano_lectivo_id, classe_id, propina) values ($1, $2, 15000)`, [ano.id, classe7]));
await as(tesouraria, `insert into public.precos (ano_lectivo_id, classe_id, propina, taxa_matricula, taxa_confirmacao) values ($1, $2, 15000, 10000, 5000)`, [ano.id, classe7]);

await raises('a tesouraria não matricula', () => as(tesouraria, `select public.escola_matricular($1, $2)`, [ana.id, turmaA.id]), /Sem permissão/);
await raises('desconto sem motivo', () => as(secretaria, `select public.escola_matricular($1, $2, 'confirmacao', 50, '', '2026-09-01')`, [beto.id, turmaA.id]), /motivo do desconto/);
const [{ m: matAna }] = await as(secretaria, `select public.escola_matricular($1, $2, 'matricula', 0, '', '2026-09-01') as m`, [ana.id, turmaA.id]);
const [{ m: matBeto }] = await as(secretaria, `select public.escola_matricular($1, $2, 'confirmacao', 50, 'Irmãos', '2026-09-01') as m`, [beto.id, turmaA.id]);
const [{ m: matDuarte }] = await as(secretaria, `select public.escola_matricular($1, $2, 'matricula', 0, '', '2026-11-20') as m`, [duarte.id, turmaB.id]);
await raises('a turma A tem 2 lugares', () => as(secretaria, `select public.escola_matricular($1, $2, 'matricula', 0, '', '2026-09-01')`, [carla.id, turmaA.id]), /turma A está cheia/);
await raises('duas matrículas no mesmo ano', () => as(secretaria, `select public.escola_matricular($1, $2, 'matricula', 0, '', '2026-09-01')`, [ana.id, turmaB.id]), /já está matriculado/);

const cobAna = await q(`select tipo, mes, valor, vencimento::text, estado, descricao from public.cobrancas where matricula_id = $1 order by vencimento, tipo`, [matAna]);
check('a Ana tem a matrícula e 11 propinas (setembro a julho)', cobAna.length === 12 && cobAna.filter((c) => c.tipo === 'propina').length === 11, cobAna.length);
check('a taxa de matrícula é 10 000 e vence no dia da matrícula', cobAna[0].tipo === 'matricula' && Number(cobAna[0].valor) === 10000 && cobAna[0].vencimento === '2026-09-01', cobAna[0]);
check('a propina de setembro vence a 10 e diz o mês', cobAna[1].vencimento === '2026-09-10' && cobAna[1].descricao === 'Propina de setembro de 2026', cobAna[1]);
check('a última propina é a de julho de 2027', cobAna.at(-1).descricao === 'Propina de julho de 2027', cobAna.at(-1));
const cobBeto = await q(`select tipo, valor from public.cobrancas where matricula_id = $1 order by vencimento, tipo`, [matBeto]);
check('o Beto confirma (5 000) e tem 50% nas propinas (7 500)', Number(cobBeto[0].valor) === 5000 && cobBeto[0].tipo === 'confirmacao' && Number(cobBeto[1].valor) === 7500, cobBeto.slice(0, 2));
const cobDuarte = await q(`select mes::text, vencimento::text from public.cobrancas where matricula_id = $1 and tipo = 'propina' order by mes`, [matDuarte]);
check('quem entra a 20/11 paga de novembro em diante, e novembro vence no dia da matrícula', cobDuarte.length === 9 && cobDuarte[0].mes === '2026-11-01' && cobDuarte[0].vencimento === '2026-11-20', cobDuarte[0]);

// 5. Tesouraria ------------------------------------------------------------------------------------
await raises('a secretaria não recebe pagamentos', () => as(secretaria, `select public.escola_registar_pagamento($1, 1000, 'numerario')`, [ana.id]), /Sem permissão/);
const [{ r: rec1 }] = await as(tesouraria, `select public.escola_registar_pagamento($1, 25000, 'numerario') as r`, [ana.id]);
check('o recibo é REC-ANO-000001', /^REC-\d{4}-000001$/.test(rec1.recibo), rec1.recibo);
check('25 000 pagam a matrícula e setembro', rec1.aplicado.length === 2 && rec1.aplicado.every((a) => a.valor === 10000 || a.valor === 15000), rec1.aplicado);
const [{ r: rec2 }] = await as(tesouraria, `select public.escola_registar_pagamento($1, 5000, 'numerario') as r`, [ana.id]);
let [outAna] = await q(`select estado, valor_pago from public.cobrancas where matricula_id = $1 and mes = '2026-10-01'`, [matAna]);
check('5 000 deixam outubro parcial', outAna.estado === 'parcial' && Number(outAna.valor_pago) === 5000, outAna);
await raises('transferência sem referência', () => as(tesouraria, `select public.escola_registar_pagamento($1, 10000, 'transferencia')`, [ana.id]), /referência do comprovativo/);
await as(tesouraria, `select public.escola_registar_pagamento($1, 10000, 'transferencia', 'TRF-123')`, [ana.id]);
[outAna] = await q(`select estado from public.cobrancas where matricula_id = $1 and mes = '2026-10-01'`, [matAna]);
check('a transferência fecha outubro', outAna.estado === 'paga', outAna);
await raises('a mesma referência duas vezes', () => as(tesouraria, `select public.escola_registar_pagamento($1, 1000, 'transferencia', 'trf-123')`, [ana.id]), /já foi usada no recibo/);
await raises('mais do que a dívida', () => as(tesouraria, `select public.escola_registar_pagamento($1, 999999, 'numerario')`, [ana.id]), /maior do que a dívida/);
const [cobDoBeto] = await q(`select id from public.cobrancas where matricula_id = $1 order by vencimento limit 1`, [matBeto]);
await raises('pagar a cobrança de outro aluno', () => as(tesouraria, `select public.escola_registar_pagamento($1, 1000, 'numerario', '', array[$2]::uuid[])`, [ana.id, cobDoBeto.id]), /não são deste aluno/);
await raises('valor com três casas decimais', () => as(tesouraria, `select public.escola_registar_pagamento($1, 10.555, 'numerario')`, [ana.id]), /duas casas decimais/);

await raises('anular sem motivo', () => as(tesouraria, `select public.escola_anular_pagamento($1, '')`, [rec2.id]), /motivo/);
await as(tesouraria, `select public.escola_anular_pagamento($1, 'Nota falsa detectada')`, [rec2.id]);
[outAna] = await q(`select estado, valor_pago from public.cobrancas where matricula_id = $1 and mes = '2026-10-01'`, [matAna]);
check('anular o recibo de 5 000 devolve outubro a parcial (10 000 pagos)', outAna.estado === 'parcial' && Number(outAna.valor_pago) === 10000, outAna);
await raises('anular duas vezes', () => as(tesouraria, `select public.escola_anular_pagamento($1, 'Outra vez sim')`, [rec2.id]), /já está anulado/);
const [aud] = await q(`select count(*)::int n, bool_or(alerted) a from public.security_audit_log where table_name = 'pagamentos_escolares'`);
check('os recibos e a anulação ficam no registo de segurança, a anulação com alerta', aud.n === 4 && aud.a, aud);

// Outras cobranças e isenções
const [{ c: uniforme }] = await as(tesouraria, `select public.escola_lancar_cobranca($1, 'uniforme', 'Uniforme completo', 12000) as c`, [carla.id]);
check('uma cobrança de uniforme a quem ainda não tem matrícula', !!uniforme);
await raises('a tesouraria não isenta', () => as(tesouraria, `select public.escola_isentar_cobranca($1, 'Bolsa da igreja')`, [uniforme]), /Sem permissão/);
await as(direccao, `select public.escola_isentar_cobranca($1, 'Bolsa da igreja')`, [uniforme]);
const [iso] = await q(`select estado from public.cobrancas where id = $1`, [uniforme]);
check('a direcção isenta', iso.estado === 'isenta', iso);

// 6. Multas ----------------------------------------------------------------------------------------
const [{ n: multas }] = await q(`select private.escola_aplicar_multas('2026-11-15') as n`);
// Ana: outubro parcial (venc 10/10) e novembro (10/11). Beto: setembro, outubro e novembro. Duarte: nada vencido.
check('5 multas a 15/11', multas === 5, multas);
const [{ n: outra }] = await q(`select private.escola_aplicar_multas('2026-11-16') as n`);
check('a multa não se repete', outra === 0, outra);
const [mOut] = await q(`select valor from public.cobrancas where tipo = 'multa' and aluno_id = $1 and descricao like '%outubro%'`, [ana.id]);
check('a multa é 10% da propina (1 500)', Number(mOut.valor) === 1500, mOut);
const [{ n: cron }] = await q(`select count(*)::int n from cron.job where jobname = 'escola-multas'`);
check('o agendador corre as multas todos os dias', cron === 1, cron);
await raises('a secretaria não aplica multas', () => as(secretaria, `select public.escola_aplicar_multas('2026-12-15')`), /Sem permissão/);

// 7. Quem vê o quê ---------------------------------------------------------------------------------
const verAna = await as(contaAna, `select aluno_id from public.cobrancas`);
check('a Ana vê só as suas cobranças', verAna.length > 0 && verAna.every((c) => c.aluno_id === ana.id), verAna.length);
const verMae = await as(contaMae, `select distinct aluno_id from public.cobrancas`);
check('a mãe vê as cobranças dos dois educandos', verMae.length === 2, verMae);
check('um estranho não vê alunos, matrículas, cobranças nem recibos',
  (await as(estranho, `select 1 from public.alunos`)).length === 0 && (await as(estranho, `select 1 from public.matriculas`)).length === 0
  && (await as(estranho, `select 1 from public.cobrancas`)).length === 0 && (await as(estranho, `select 1 from public.pagamentos_escolares`)).length === 0);
const alunosDoP = (await as(contaP, `select nome from public.alunos order by nome`)).map((a) => a.nome);
check('o professor P vê os alunos da sua turma e não os da turma B', alunosDoP.join() === 'Ana Aluna,Beto Aluno', alunosDoP);
check('o professor não vê propinas', (await as(contaP, `select 1 from public.cobrancas`)).length === 0);
check('a mãe vê os encarregados e não vê o Duarte', (await as(contaMae, `select nome from public.alunos`)).length === 2);
const turmasAna = await as(contaAna, `select nome from public.turmas`);
check('a Ana vê a sua turma', turmasAna.length === 1 && turmasAna[0].nome === 'A', turmasAna);
const recibosAna = await as(contaAna, `select recibo from public.pagamentos_escolares`);
check('a Ana vê os seus recibos', recibosAna.length === 3, recibosAna.length);
await raises('ninguém escreve matrículas directamente', () => as(secretaria, `insert into public.matriculas (aluno_id, ano_lectivo_id, turma_id) values ($1, $2, $3)`, [carla.id, ano.id, turmaB.id]), /permission denied/);
await raises('ninguém escreve cobranças directamente', () => as(tesouraria, `update public.cobrancas set valor_pago = valor where aluno_id = $1`, [ana.id]), /permission denied/);

// 8. Notas -----------------------------------------------------------------------------------------
const lancar = (u, t, d, tri, notas) => as(u, `select public.escola_lancar_notas($1, $2, $3, $4::jsonb) as n`, [t, d, tri, JSON.stringify(notas)]);
await lancar(contaP, turmaA.id, disc.LP, 1, [{ matricula_id: matAna, mac: 12, npp: 14, npt: 13 }, { matricula_id: matBeto, mac: 8, npp: 9, npt: 7 }]);
const [mtAna] = await q(`select private.escola_mt($1, mac, npp, npt) as mt from public.notas where matricula_id = $2 and trimestre = 1`, [classe7, matAna]);
check('MT = (12 + 14 + 13) / 3 = 13', Number(mtAna.mt) === 13, mtAna);
await raises('o professor P não lança História', () => lancar(contaP, turmaA.id, disc.HIST, 1, [{ matricula_id: matAna, mac: 10 }]), /Sem permissão/);
await raises('nota acima de 20', () => lancar(contaP, turmaA.id, disc.LP, 1, [{ matricula_id: matAna, mac: 21 }]), /fora da escala/);
await raises('nota com três casas', () => lancar(contaP, turmaA.id, disc.LP, 1, [{ matricula_id: matAna, mac: 12.555 }]), /fora da escala/);
await raises('nota que não é número', () => lancar(contaP, turmaA.id, disc.LP, 1, [{ matricula_id: matAna, mac: 'doze' }]), /Nota inválida/);
await raises('um aluno de outra turma', () => lancar(contaP, turmaA.id, disc.LP, 1, [{ matricula_id: matDuarte, mac: 10 }]), /não pertence a esta turma/);
await raises('uma disciplina fora da turma', () => lancar(pedagogico, turmaA.id, disc.FIS, 1, [{ matricula_id: matAna, mac: 10 }]), /não faz parte da turma/);
check('antes de publicar, a Ana não vê as notas', (await as(contaAna, `select 1 from public.notas`)).length === 0);
check('o director de turma vê as notas da turma', (await as(contaP, `select 1 from public.notas`)).length === 2);
await raises('o professor não publica trimestres', () => as(contaP, `select public.escola_trimestre($1, 1, null, true)`, [ano.id]), /Sem permissão/);
await as(direccao, `select public.escola_trimestre($1, 1, 'fechado', true)`, [ano.id]);
check('publicado o 1.º trimestre, a Ana vê as suas notas', (await as(contaAna, `select matricula_id from public.notas`)).every((n) => n.matricula_id === matAna)
  && (await as(contaAna, `select 1 from public.notas`)).length === 1);
await raises('trimestre fechado não aceita notas', () => lancar(contaP, turmaA.id, disc.LP, 1, [{ matricula_id: matAna, mac: 15 }]), /1.º trimestre está fechado/);
await as(direccao, `select public.escola_trimestre($1, 1, 'aberto', null)`, [ano.id]);
await lancar(contaP, turmaA.id, disc.LP, 1, [{ matricula_id: matAna, mac: 12, npp: 14, npt: 13 }]);
const [{ n: alertasNotas }] = await q(`select count(*)::int n from public.security_audit_log where table_name = 'notas' and alerted`);
check('mudar notas depois de publicadas fica no registo, com alerta', alertasNotas === 1, alertasNotas);

// Ano completo da turma A (a área pedagógica lança o que falta)
const anoCompleto = async (mat, notas) => {
  for (const [sigla, mts] of Object.entries(notas)) {
    for (let t = 1; t <= 3; t++) {
      const v = mts[t - 1];
      await lancar(pedagogico, turmaA.id, disc[sigla], t, [{ matricula_id: mat, mac: v, npp: v, npt: v }]);
    }
  }
};
// Ana: tudo positivo menos HIST (não nuclear) → transita com 1 negativa. LP: 13, 14, 12.5 → MFD 13.
await anoCompleto(matAna, { LP: [13, 14, 12.5], MAT: [12, 12, 12], HIST: [8, 9, 8], EF: [15, 15, 16] });
// Beto: negativa a LP (nuclear) → não transita
await anoCompleto(matBeto, { LP: [8, 9, 7], MAT: [12, 13, 11], HIST: [11, 11, 11], EF: [14, 14, 14] });

let [res] = await q(`select private.escola_resultado($1, false) as r`, [matAna]);
check('falta o exame de Matemática: incompleto', res.r.situacao === 'incompleto', res.r);
await raises('exame numa disciplina sem exame', () => as(pedagogico, `select public.escola_lancar_exames($1, $2, $3::jsonb)`, [turmaA.id, disc.LP, JSON.stringify([{ matricula_id: matAna, nota: 10 }])]), /não tem exame/);
await as(contaP, `select public.escola_lancar_exames($1, $2, $3::jsonb)`, [turmaA.id, disc.MAT, JSON.stringify([{ matricula_id: matAna, nota: 8 }, { matricula_id: matBeto, nota: 14 }])]);
const notasAna = await q(`select disciplina, mfd, exame, cf, aprovado from private.escola_notas_da_matricula($1, false)`, [matAna]);
const lp = notasAna.find((n) => n.disciplina === 'Língua Portuguesa');
const mat = notasAna.find((n) => n.disciplina === 'Matemática');
check('LP: MFD de 13, 14 e 12,5 é 13', Number(lp.mfd) === 13 && Number(lp.cf) === 13 && lp.aprovado, lp);
check('MAT: CF = 12 × 0,6 + 8 × 0,4 = 10,4 → 10, aprovado', Number(mat.cf) === 10 && mat.aprovado, mat);
[res] = await q(`select private.escola_resultado($1, false) as r`, [matAna]);
check('a Ana transita com uma negativa (História)', res.r.situacao === 'transita' && res.r.negativas === 1, res.r);
[res] = await q(`select private.escola_resultado($1, false) as r`, [matBeto]);
check('o Beto não transita: negativa a Língua Portuguesa (nuclear)', res.r.situacao === 'nao_transita', res.r);

// Boletim e pauta
const [{ b: boletimEquipa }] = await as(contaP, `select public.escola_boletim($1) as b`, [matAna]);
check('o professor vê o boletim completo', boletimEquipa.disciplinas.length === 4 && boletimEquipa.trimestres_publicados.length === 3, boletimEquipa.trimestres_publicados);
const [{ b: boletimAna }] = await as(contaAna, `select public.escola_boletim($1) as b`, [matAna]);
const lpAna = boletimAna.disciplinas.find((d) => d.disciplina === 'Língua Portuguesa');
check('a Ana vê só o 1.º trimestre (o único publicado)', boletimAna.trimestres_publicados.join() === '1' && Number(lpAna.mt1) === 13 && lpAna.mt2 === null, lpAna);
check('no boletim da Ana o resultado ainda é incompleto', boletimAna.resultado.situacao === 'incompleto', boletimAna.resultado);
await raises('um estranho não vê o boletim', () => as(estranho, `select public.escola_boletim($1)`, [matAna]), /Sem permissão/);
await raises('a Ana não vê o boletim do Duarte', () => as(contaAna, `select public.escola_boletim($1)`, [matDuarte]), /Sem permissão/);
const [{ b: boletimMae }] = await as(contaMae, `select public.escola_boletim($1) as b`, [matBeto]);
check('a mãe vê o boletim do Beto', boletimMae.aluno.nome === 'Beto Aluno');
const [{ p: pauta1 }] = await as(contaQ, `select public.escola_pauta($1, 1) as p`, [turmaA.id]);
check('a pauta do 1.º trimestre tem os dois alunos numerados por ordem alfabética', pauta1.alunos.length === 2 && pauta1.alunos[0].numero === 1 && pauta1.alunos[0].nome === 'Ana Aluna', pauta1.alunos.map((a) => a.nome));
check('na pauta do trimestre aparecem MAC, NPP, NPT e MT', Number(pauta1.alunos[0].notas[disc.LP].mt) === 13 && Number(pauta1.alunos[0].notas[disc.LP].mac) === 13, pauta1.alunos[0].notas[disc.LP]);
const [{ p: pautaFinal }] = await as(direccao, `select public.escola_pauta($1) as p`, [turmaA.id]);
check('a pauta final traz o resultado', pautaFinal.alunos[1].resultado.situacao === 'nao_transita', pautaFinal.alunos[1].resultado);
await raises('o aluno não vê a pauta', () => as(contaAna, `select public.escola_pauta($1)`, [turmaA.id]), /Sem permissão/);

// 9. Aulas e faltas --------------------------------------------------------------------------------
const aula = async (u, d, data, tempo, faltas = []) => (await as(u, `select public.escola_registar_aula($1, $2, $3, $4, 'Sumário', $5::jsonb) as a`, [turmaA.id, d, data, tempo, JSON.stringify(faltas)]))[0].a;
const a1 = await aula(contaP, disc.LP, '2026-10-05', 1, [{ matricula_id: matBeto, estado: 'falta' }]);
const pres = await q(`select matricula_id, estado from public.presencas where aula_id = $1`, [a1]);
check('a aula marca todos presentes e o Beto com falta', pres.length === 2 && pres.find((p) => p.matricula_id === matBeto).estado === 'falta' && pres.find((p) => p.matricula_id === matAna).estado === 'presente', pres);
await raises('outra disciplina no mesmo tempo', () => aula(contaQ, disc.HIST, '2026-10-05', 1), /já tem uma aula de Língua Portuguesa/);
await raises('uma aula no futuro', () => aula(contaP, disc.LP, '2099-01-01', 1), /dentro do ano lectivo|ainda não aconteceu/);
await raises('a professora Q não regista aulas de LP na turma A', () => aula(contaQ, disc.LP, '2026-10-06', 1), /Sem permissão/);
await raises('a professora Q (não é directora) não justifica faltas', () => as(contaQ, `select public.escola_justificar_falta($1, $2, 'Doença')`, [a1, matBeto]), /Sem permissão/);
await as(contaP, `select public.escola_justificar_falta($1, $2, 'Atestado médico')`, [a1, matBeto]);
await aula(contaP, disc.LP, '2026-10-05', 1, [{ matricula_id: matBeto, estado: 'falta' }]);
const [pj] = await q(`select estado from public.presencas where aula_id = $1 and matricula_id = $2`, [a1, matBeto]);
check('regravar a aula não desfaz a justificação', pj.estado === 'falta_justificada', pj);
await raises('justificar quem não faltou', () => as(secretaria, `select public.escola_justificar_falta($1, $2, 'Nada')`, [a1, matAna]), /não tem falta/);
const [{ b: bBeto }] = await as(contaMae, `select public.escola_boletim($1) as b`, [matBeto]);
check('o boletim conta a falta justificada', bBeto.faltas.justificadas === 1 && bBeto.faltas.injustificadas === 0, bBeto.faltas);
check('o aluno vê os sumários da sua turma', (await as(contaAna, `select sumario from public.aulas`)).length === 1);

// 10. A área de cada conta -------------------------------------------------------------------------
const [{ a: areaP }] = await as(contaP, `select public.escola_minha_area() as a`);
check('o professor P vê as suas duas disciplinas e a direcção da turma A', areaP.professor.aulas.length === 2 && areaP.professor.direccao_de_turma.length === 1, areaP.professor);
const [{ a: areaAna }] = await as(contaAna, `select public.escola_minha_area() as a`);
check('a Ana vê a sua matrícula na 7.ª A', areaAna.aluno.matricula.turma === 'A' && areaAna.aluno.matricula.classe === '7.ª Classe' && areaAna.professor === null, areaAna.aluno);
const [{ a: areaMae }] = await as(contaMae, `select public.escola_minha_area() as a`);
check('a mãe vê os dois educandos', areaMae.educandos.length === 2 && areaMae.educandos[0].parentesco === 'mae', areaMae.educandos);
const [{ a: areaSec }] = await as(secretaria, `select public.escola_minha_area() as a`);
check('a secretaria vê a sua área', areaSec.equipa.secretaria && !areaSec.equipa.tesouraria && areaSec.ano_lectivo.nome === '2026/2027', areaSec.equipa);
const [{ h: horario }] = await as(contaAna, `select public.escola_horario($1) as h`, [turmaA.id]);
check('o horário traz o nome do professor', horario.length === 2 && horario[0].professor === 'Paulo Professor' && horario[0].inicio === '07:30', horario[0]);

// 11. Mudar de turma, anular e fechar o ano -------------------------------------------------------
await raises('mudar para uma turma cheia', async () => {
  const [{ m }] = await as(secretaria, `select public.escola_matricular($1, $2, 'matricula', 0, '', '2026-09-01') as m`, [carla.id, turmaB.id]);
  await as(secretaria, `select public.escola_mudar_turma($1, $2)`, [m, turmaA.id]);
}, /turma A está cheia/);
await raises('fechar a turma com o 3.º trimestre aberto', () => as(direccao, `select public.escola_fechar_turma($1)`, [turmaA.id]), /Feche primeiro o 3.º trimestre/);
await as(direccao, `select public.escola_trimestre($1, 3, 'fechado', true)`, [ano.id]);
await raises('a secretaria não fecha o ano', () => as(secretaria, `select public.escola_fechar_turma($1)`, [turmaA.id]), /Sem permissão/);
const [{ f: fecho }] = await as(direccao, `select public.escola_fechar_turma($1) as f`, [turmaA.id]);
const fechadas = await q(`select aluno_id, estado, resultado from public.matriculas where turma_id = $1 order by aluno_id = $2 desc`, [turmaA.id, ana.id]);
check('o fecho grava transita / não transita e conclui as matrículas', fecho.alunos === 2 && fechadas[0].resultado === 'transita' && fechadas[1].resultado === 'nao_transita' && fechadas.every((m) => m.estado === 'concluida'), fechadas);

const [{ n: anuladas }] = await as(secretaria, `select public.escola_anular_matricula($1, 'Mudou de cidade') as n`, [matDuarte]);
const restantes = await q(`select estado, count(*)::int n from public.cobrancas where matricula_id = $1 group by estado`, [matDuarte]);
check('anular a matrícula do Duarte anula as cobranças por pagar', anuladas === 10 && restantes.length === 1 && restantes[0].estado === 'anulada', { anuladas, restantes });
await raises('anular duas vezes', () => as(secretaria, `select public.escola_anular_matricula($1, 'Outra vez')`, [matDuarte]), /Só se anula uma matrícula activa/);
const [{ m: matDuarte2 }] = await as(secretaria, `select public.escola_matricular($1, $2, 'matricula', 0, '', '2026-12-01') as m`, [duarte.id, turmaB.id]);
check('depois de anulada, o aluno pode matricular-se de novo', !!matDuarte2);

console.log(`gestao-escolar: ${ok} certos, ${fail} falhados`);
if (fail) process.exit(1);
