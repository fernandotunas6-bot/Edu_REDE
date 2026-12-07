// Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).

// O motor de avaliação (migração 20261211090000_motor_de_avaliacao), com as migrações reais:
//   PGLITE_MODULE=… node scripts/pglite/motor-de-avaliacao.mjs supabase/migrations
// Instruções em base.mjs e em docs/GESTAO-ESCOLAR.md §18.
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
const one = async (u, sql, params) => (await as(u, sql, params))[0];

const secretaria = await user('secretaria@escola.ao', 'manager', { escola_secretaria: true });
const pedagogico = await user('pedagogico@escola.ao', 'manager', { escola_pedagogico: true });
const direccao = await user('direccao@escola.ao', 'manager', { escola_direccao: true });
const tesouraria = await user('tesouraria@escola.ao', 'manager', { escola_tesouraria: true });
const contaQ = await user('quiteria@escola.ao');
const estranho = await user('estranho@exemplo.ao');

// ---------------------------------------------------------------------------------------------------------------
// Uma turma da 7.ª classe com quatro alunos e as notas do ano todo
// ---------------------------------------------------------------------------------------------------------------
const ano = await one(direccao, `insert into public.anos_lectivos (nome, inicio, fim, activo) values ('2026/2027', '2026-09-01', '2027-07-31', true) returning id`);
const classe7 = (await q(`select id from public.classes where ordem = 7`))[0].id;
const disc = Object.fromEntries((await q(`select sigla, id from public.disciplinas`)).map((d) => [d.sigla, d.id]));
for (const [sigla, ordem, nuclear, exame] of [['LP', 1, true, false], ['MAT', 2, true, true], ['HIST', 3, false, false], ['EF', 4, false, false]]) {
  await as(pedagogico, `insert into public.plano_curricular (classe_id, disciplina_id, ordem, nuclear, com_exame, carga_semanal) values ($1, $2, $3, $4, $5, 4)`, [classe7, disc[sigla], ordem, nuclear, exame]);
}
const turma = await one(secretaria, `insert into public.turmas (ano_lectivo_id, classe_id, nome, capacidade) values ($1, $2, 'A', 30) returning id`, [ano.id, classe7]);
const Q = await one(pedagogico, `insert into public.professores (nome) values ('Quitéria Professora') returning id`);
await as(pedagogico, `insert into public.atribuicoes (turma_id, disciplina_id, professor_id) values ($1, $2, $3)`, [turma.id, disc.HIST, Q.id]);
await as(pedagogico, `select public.escola_ligar_conta('professor', $1, 'quiteria@escola.ao')`, [Q.id]);
await as(tesouraria, `insert into public.precos (ano_lectivo_id, classe_id, propina, taxa_matricula, taxa_confirmacao) values ($1, $2, 15000, 10000, 5000)`, [ano.id, classe7]);

const mat = {};
for (const nome of ['Ana', 'Beto', 'Carla', 'Duarte']) {
  const a = await one(secretaria, `insert into public.alunos (nome) values ($1) returning id`, [`${nome} Aluno`]);
  mat[nome] = (await one(secretaria, `select public.escola_matricular($1, $2, 'matricula', 0, '', '2026-09-01') as m`, [a.id, turma.id])).m;
}
// [LP, MAT, HIST, EF] em cada trimestre (MAC, NPP e NPT iguais, menos a LP da Ana: 12, 13 e 13).
const NOTAS = { Ana: [null, 14, 15, 16], Beto: [8, 12, 12, 12], Carla: [12, 9, 9, 9], Duarte: [12, 9, 12, 12] };
const lancar = (d, tri, notas) => as(pedagogico, `select public.escola_lancar_notas($1, $2, $3, $4::jsonb)`, [turma.id, d, tri, JSON.stringify(notas)]);
for (const tri of [1, 2, 3]) {
  for (const [i, sigla] of ['LP', 'MAT', 'HIST', 'EF'].entries()) {
    await lancar(disc[sigla], tri, Object.entries(NOTAS).map(([nome, ns]) => {
      const v = nome === 'Ana' && sigla === 'LP' ? null : ns[i];
      return v === null ? { matricula_id: mat[nome], mac: 12, npp: 13, npt: 13 } : { matricula_id: mat[nome], mac: v, npp: v, npt: v };
    }));
  }
}
await as(pedagogico, `select public.escola_lancar_exames($1, $2, $3::jsonb)`, [turma.id, disc.MAT, JSON.stringify(
  [{ matricula_id: mat.Ana, nota: 16 }, { matricula_id: mat.Beto, nota: 12 }, { matricula_id: mat.Carla, nota: 8 }, { matricula_id: mat.Duarte, nota: 8 }])]);
// A Carla faltou a três aulas de História.
for (const tempo of [1, 2, 3]) {
  await as(pedagogico, `select public.escola_registar_aula($1, $2, '2026-10-05', $3, 'Sumário', $4::jsonb)`,
    [turma.id, disc.HIST, tempo, JSON.stringify([{ matricula_id: mat.Carla, estado: 'falta' }])]);
}

const notas = async (nome) => Object.fromEntries((await q(`select d.sigla, n.* from private.escola_notas_da_matricula($1, false) n
  join public.disciplinas d on d.id = n.disciplina_id`, [mat[nome]])).map((n) => [n.sigla, n]));
const resultado = async (nome) => (await q(`select private.escola_resultado($1, false) as r`, [mat[nome]]))[0].r;
const regras = (sql, params = []) => q(`update public.classes set ${sql} where id = $1`, [classe7, ...params]);

// ---------------------------------------------------------------------------------------------------------------
// 1. As regras por omissão: as contas de sempre
// ---------------------------------------------------------------------------------------------------------------
const [{ r: r0 }] = await q(`select private.escola_regras_json($1) as r`, [classe7]);
check('por omissão: MT com duas casas, MFD às unidades, o exame da escola (0,4), recurso até 2 negativas no lugar do exame',
  r0.casas_mt === 2 && r0.mfd_inteira === true && Number(r0.peso_exame) === 0.4 && r0.peso_exame_da_escola === true
    && r0.recurso_max === 2 && r0.recurso_modo === 'exame' && r0.nuclear_reprova === true && r0.faltas_limite === 0, r0);
let ana = await notas('Ana');
check('MT da LP da Ana: (12 + 13 + 13) / 3 = 12,67', Number(ana.LP.mt1) === 12.67, ana.LP);
check('MFD da LP às unidades: 13', Number(ana.LP.mfd) === 13, ana.LP);
check('CF da MAT: 14 × 0,6 + 16 × 0,4 = 14,8 → 15', Number(ana.MAT.cf) === 15 && Number(ana.MAT.cf_antes) === 15, ana.MAT);
check('a Ana transita, sem recurso', (await resultado('Ana')).situacao === 'transita' && (await resultado('Ana')).recurso == null);

// ---------------------------------------------------------------------------------------------------------------
// 2. Mudar as contas: as casas, a MFD e o peso do exame
// ---------------------------------------------------------------------------------------------------------------
await raises('a secretaria não muda as regras', () => as(secretaria, `update public.classes set casas_mt = 1 where id = $1 returning id`, [classe7]).then((r) => { if (!r.length) throw new Error('row-level security'); }), /row-level security/);
await raises('três casas não', () => regras('casas_mt = 3'), /check/);
await raises('um modo de recurso que não existe', () => regras(`recurso_modo = 'oral'`), /check/);
await as(pedagogico, `update public.classes set casas_mt = 1, mfd_inteira = false, peso_exame = 0 where id = $1`, [classe7]);
ana = await notas('Ana');
check('MT com uma casa: 12,7', Number(ana.LP.mt1) === 12.7, ana.LP);
check('MFD com uma casa: 12,7', Number(ana.LP.mfd) === 12.7, ana.LP);
check('o exame com peso 0 nesta classe: a CF da MAT é a MFD (14)', Number(ana.MAT.cf) === 14, ana.MAT);
const [{ r: r1 }] = await q(`select private.escola_regras_json($1) as r`, [classe7]);
check('as regras dizem o peso da classe', Number(r1.peso_exame) === 0 && r1.peso_exame_da_escola === false, r1);
await regras('casas_mt = 0');
check('MT às unidades: 13', Number((await notas('Ana')).LP.mt1) === 13);
await regras('casas_mt = 2, mfd_inteira = true, peso_exame = null');

// ---------------------------------------------------------------------------------------------------------------
// 3. A nuclear e as faltas
// ---------------------------------------------------------------------------------------------------------------
let beto = await resultado('Beto');
check('o Beto, com negativa só na LP (nuclear), não transita: motivo nuclear', beto.situacao === 'nao_transita' && beto.motivo === 'nuclear' && beto.negativas === 1, beto);
await regras('nuclear_reprova = false');
beto = await resultado('Beto');
check('sem a regra da nuclear, uma negativa transita', beto.situacao === 'transita' && beto.motivo == null, beto);
await regras('nuclear_reprova = true');

let carla = await notas('Carla');
check('a Carla tem 3 faltas injustificadas a História', carla.HIST.faltas === 3 && carla.HIST.faltas_a_mais === false, carla.HIST);
check('com três negativas (MAT, nuclear, HIST e EF) não transita, e não tem recurso', (await resultado('Carla')).motivo === 'nuclear' && (await resultado('Carla')).negativas === 3 && (await resultado('Carla')).recurso == null, await resultado('Carla'));
await regras('nuclear_reprova = false');
check('sem a regra da nuclear, são as negativas a mais', (await resultado('Carla')).motivo === 'negativas');
await regras('nuclear_reprova = true');
await regras('faltas_limite = 3');
carla = await notas('Carla');
check('com o limite em 3 faltas, a História passa do limite', carla.HIST.faltas_a_mais === true);
check('e o motivo passa a ser as faltas', (await resultado('Carla')).motivo === 'faltas');
check('a Ana, sem faltas, não muda', (await resultado('Ana')).situacao === 'transita');
await regras('faltas_limite = 4');
check('com o limite em 4, as 3 faltas não chegam', (await notas('Carla')).HIST.faltas_a_mais === false);
await regras('faltas_limite = 0');

// ---------------------------------------------------------------------------------------------------------------
// 4. O exame de recurso
// ---------------------------------------------------------------------------------------------------------------
beto = await resultado('Beto');
check('o Beto pode ir a recurso a LP', JSON.stringify(beto.recurso) === JSON.stringify([disc.LP]), beto.recurso);
const duarte0 = await resultado('Duarte');
check('o Duarte (MAT: 9 × 0,6 + 8 × 0,4 = 8,6 → 9) pode ir a recurso a MAT', JSON.stringify(duarte0.recurso) === JSON.stringify([disc.MAT]) && duarte0.motivo === 'nuclear', duarte0);
const recurso = (u, d, lista) => as(u, `select public.escola_lancar_recursos($1, $2, $3::jsonb) as n`, [turma.id, d, JSON.stringify(lista)]);
await raises('com o 3.º trimestre aberto, ainda não há recurso', () => recurso(pedagogico, disc.LP, [{ matricula_id: mat.Beto, nota: 12 }]), /depois de fechado o 3.º trimestre/);
await as(direccao, `select public.escola_trimestre($1, 3, 'fechado', true)`, [ano.id]);
// fecha-se o ano da turma antes dos recursos: o resultado refaz-se com eles
await as(direccao, `select public.escola_fechar_turma($1)`, [turma.id]);
const antesDoRecurso = await q(`select resultado from public.matriculas where id = $1`, [mat.Beto]);
check('no fecho, o Beto não transita', antesDoRecurso[0].resultado === 'nao_transita', antesDoRecurso);

await raises('um estranho não lança recursos', () => recurso(estranho, disc.LP, [{ matricula_id: mat.Beto, nota: 12 }]), /Sem permissão/);
await raises('a professora de História não lança o recurso de LP', () => recurso(contaQ, disc.LP, [{ matricula_id: mat.Beto, nota: 12 }]), /Sem permissão/);
await raises('a Ana não tem negativas: não vai a recurso', () => recurso(pedagogico, disc.LP, [{ matricula_id: mat.Ana, nota: 12 }]), /não pode ir a recurso/);
await raises('o Beto não vai a recurso a MAT (é positiva)', () => recurso(pedagogico, disc.MAT, [{ matricula_id: mat.Beto, nota: 12 }]), /não pode ir a recurso/);
await raises('a Carla tem três negativas: não vai a recurso', () => recurso(contaQ, disc.HIST, [{ matricula_id: mat.Carla, nota: 12 }]), /não pode ir a recurso/);
await raises('nota de recurso fora da escala', () => recurso(pedagogico, disc.LP, [{ matricula_id: mat.Beto, nota: 21 }]), /fora da escala/);
await raises('ninguém escreve recursos directamente', () => as(pedagogico, `insert into public.recursos (matricula_id, disciplina_id, nota) values ($1, $2, 12)`, [mat.Beto, disc.LP]), /permission denied/);

await recurso(pedagogico, disc.LP, [{ matricula_id: mat.Beto, nota: 12 }]);
let betoN = await notas('Beto');
check('LP sem exame: o recurso é a CF (12), e a de antes fica (8)', Number(betoN.LP.cf) === 12 && Number(betoN.LP.cf_antes) === 8 && betoN.LP.aprovado === true, betoN.LP);
beto = await resultado('Beto');
check('com o recurso, o Beto transita', beto.situacao === 'transita' && beto.negativas === 0, beto);
const depois = await q(`select resultado, estado from public.matriculas where id = $1`, [mat.Beto]);
check('a matrícula concluída refaz o resultado', depois[0].resultado === 'transita' && depois[0].estado === 'concluida', depois);
check('o recurso continua possível (para corrigir a nota)', JSON.stringify(beto.recurso) === JSON.stringify([disc.LP]), beto.recurso);

await recurso(pedagogico, disc.MAT, [{ matricula_id: mat.Duarte, nota: 12 }]);
let duarte = await notas('Duarte');
check('MAT com exame, recurso no lugar do exame: 9 × 0,6 + 12 × 0,4 = 10,2 → 10', Number(duarte.MAT.cf) === 10 && duarte.MAT.aprovado === true, duarte.MAT);
await regras(`recurso_modo = 'cf'`);
duarte = await notas('Duarte');
check('no modo «cf», o recurso é a classificação final: 12', Number(duarte.MAT.cf) === 12, duarte.MAT);
await recurso(pedagogico, disc.MAT, [{ matricula_id: mat.Duarte, nota: 5 }]);
duarte = await notas('Duarte');
check('um recurso pior não baixa a classificação: fica 9', Number(duarte.MAT.cf) === 9 && duarte.MAT.aprovado === false, duarte.MAT);
await recurso(pedagogico, disc.MAT, [{ matricula_id: mat.Duarte, nota: '' }]);
check('nota vazia apaga o recurso', (await q(`select 1 from public.recursos where matricula_id = $1`, [mat.Duarte])).length === 0);
check('e o resultado volta a não transitar', (await q(`select resultado from public.matriculas where id = $1`, [mat.Duarte]))[0].resultado === 'nao_transita');

await regras('recurso_max = 0');
await raises('uma classe sem recurso', () => recurso(pedagogico, disc.MAT, [{ matricula_id: mat.Duarte, nota: 12 }]), /não tem exame de recurso/);
check('sem recurso na classe, o resultado não o oferece', (await resultado('Duarte')).recurso == null);
await regras(`recurso_max = 2, recurso_modo = 'exame'`);

// ---------------------------------------------------------------------------------------------------------------
// 5. O boletim, a pauta e o KanGest
// ---------------------------------------------------------------------------------------------------------------
const [{ b: boletim }] = await as(pedagogico, `select public.escola_boletim($1) as b`, [mat.Beto]);
const lp = boletim.disciplinas.find((d) => d.disciplina_id === disc.LP);
check('o boletim traz o recurso, as faltas e as regras', Number(lp.recurso) === 12 && lp.faltas === 0 && boletim.regras.recurso_max === 2, { lp, regras: boletim.regras });
const [{ p: pauta }] = await as(pedagogico, `select public.escola_pauta($1) as p`, [turma.id]);
const linhaBeto = pauta.alunos.find((a) => a.matricula_id === mat.Beto);
check('a pauta final traz a CF de antes e a do recurso', Number(linhaBeto.notas[disc.LP].cf_antes) === 8 && Number(linhaBeto.notas[disc.LP].cf) === 12, linhaBeto.notas[disc.LP]);
check('a pauta traz as regras da classe', pauta.regras.casas_mt === 2 && pauta.regras.escala === 20, pauta.regras);
const [{ j }] = await q(`select private.escola_pedagogico_da_matricula_json($1) as j`, [mat.Beto]);
check('o recurso segue para o KanGest com as notas', j.recursos.length === 1 && j.recursos[0].disciplina === 'Língua Portuguesa' && Number(j.recursos[0].nota) === 12, j.recursos);

console.log(`\n${ok} certos, ${fail} falhados`);
if (fail) process.exit(1);
