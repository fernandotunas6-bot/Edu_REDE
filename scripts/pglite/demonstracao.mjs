// Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).

// A escola de exemplo da demonstração (app/web/demo): na conta da administração, o painel de gestão escolar corre no
// navegador sobre o PGlite, com as migrações reais e os dados de app/web/demo/escola/dados.sql. Este ensaio:
//   1. corre as migrações e o dados.sql e confere a escola: mais de 400 alunos, o ano anterior fechado com as regras
//      angolanas (transita, não transita, recurso), pagamentos, notas, horários e avisos;
//   2. tira o instantâneo (demo/escola/instantaneo.js), repõe-no numa base acabada de migrar, como o navegador faz, e
//      confere que as tabelas ficaram iguais;
//   3. nessa base, faz os pedidos do painel com a API verdadeira (app/web/src/lib/escolaApi.js) e o supabase-js, pelo
//      PostgREST pequeno da demonstração (demo/escola/postgrest.js): leituras, escritas, erros e as regras RLS;
//   4. com uma pasta de saída, escreve os dois ficheiros que o build da demonstração publica (demo/vite.config.js).
//
//   PGLITE_MODULE=… node scripts/pglite/demonstracao.mjs supabase/migrations [app/web/demo/escola/gerado]
//
// O supabase-js vem do node_modules do projecto. Onde não há (o CI corre os ensaios sem o npm ci), SUPABASE_JS_MODULE
// diz onde está, como o PGLITE_MODULE: o caminho do dist/index.mjs do @supabase/supabase-js instalado à parte.
//
// Instruções em base.mjs e em docs/GESTAO-ESCOLAR.md §12.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { register } from 'node:module';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { BASE_SQL, freshDb, migrationFiles, migrationSql } from './base.mjs';
import { SEPARADOR, assinaturas, exportar, importar } from '../../app/web/demo/escola/instantaneo.js';
import { lerCatalogo, responder } from '../../app/web/demo/escola/postgrest.js';

const { createClient } = await import(process.env.SUPABASE_JS_MODULE || '@supabase/supabase-js');

const [dir, saida] = process.argv.slice(2);
const DADOS = new URL('../../app/web/demo/escola/dados.sql', import.meta.url);
const ADMINISTRACAO = { id: '00000000-0000-4000-8000-000000009010', email: 'administracao@demonstracao.invalid' };
// Tabelas que não vão no instantâneo: o registo de segurança (cada escrita do dados.sql deixa lá uma linha).
const DE_FORA = new Set(['public.security_audit_log']);

let ok = 0;
let fail = 0;
const check = (name, cond, extra) => {
  if (cond) ok++;
  else { fail++; console.log('FALHOU:', name, extra === undefined ? '' : JSON.stringify(extra).slice(0, 600)); }
};
const raises = async (name, fn, re) => {
  try { await fn(); fail++; console.log('FALHOU (devia recusar):', name); }
  catch (e) { if (re && !re.test(e.message)) { fail++; console.log('FALHOU (mensagem):', name, '→', e.message); } else ok++; }
};

// ---------------------------------------------------------------------------------------------------------------
// 1. A escola
// ---------------------------------------------------------------------------------------------------------------
// Uma base acabada de migrar, para comparar: o que o dados.sql não mudou fica de fora do instantâneo (e o que as
// migrações semeiam com valores ao acaso entra, para as referências baterem certo no navegador).
const nova = await freshDb(dir);
const daNova = await assinaturas(nova);

const db = await freshDb(dir);
let t0 = Date.now();
await db.exec(readFileSync(DADOS, 'utf8'));
console.log(`dados.sql: ${((Date.now() - t0) / 1000).toFixed(1)} s`);
// As consultas de conferência: na base do dados.sql e, depois da reposição, na base reposta (onde o painel escreve).
let base = db;
const q = async (s, p = []) => (await base.query(s, p)).rows;
const um = async (s, p = []) => (await q(s, p))[0];

const n = await um(`select
  (select count(*)::int from public.alunos where estado = 'activo') as activos,
  (select count(*)::int from public.matriculas m join public.anos_lectivos a on a.id = m.ano_lectivo_id and a.activo where m.estado = 'activa') as matriculas,
  (select count(*)::int from public.turmas t join public.anos_lectivos a on a.id = t.ano_lectivo_id and a.activo) as turmas,
  (select count(*)::int from public.matriculas where resultado = 'transita') as transitaram,
  (select count(*)::int from public.matriculas where resultado = 'nao_transita') as reprovaram,
  (select count(*)::int from public.recursos) as recursos,
  (select count(*)::int from public.notas) as notas,
  (select count(*)::int from public.exames) as exames,
  (select count(*)::int from public.pagamentos_escolares) as recibos,
  (select count(*)::int from public.cobrancas where estado in ('por_pagar', 'parcial')) as em_divida,
  (select count(*)::int from public.cobrancas where tipo = 'multa') as multas,
  (select count(*)::int from public.horarios) as horarios,
  (select count(*)::int from public.presencas where estado = 'falta') as faltas,
  (select count(*)::int from public.escola_justificacoes where estado = 'pendente') as pedidos,
  (select count(*)::int from public.escola_pre_inscricoes) as pre_inscricoes,
  (select count(*)::int from public.escola_avisos) as avisos,
  (select count(*)::int from public.professores where activo) as professores,
  (select count(*)::int from public.salas where activa) as salas`);
check('mais de 400 alunos activos e matriculados no ano lectivo', n.activos > 400 && n.matriculas > 400, n);
check('as turmas do ano, do primário ao ensino médio', n.turmas >= 20, n);
check('o ano anterior fechado com as regras angolanas: transita, não transita e recurso',
  n.transitaram > 300 && n.reprovaram > 10 && n.recursos > 5, n);
check('notas, exames, recibos, dívidas e multas', n.notas > 10000 && n.exames > 100 && n.recibos > 1000 && n.em_divida > 100 && n.multas > 0, n);
check('horários, faltas, pedidos de justificação, pré-inscrições e avisos',
  n.horarios > 300 && n.faltas > 0 && n.pedidos === 2 && n.pre_inscricoes === 8 && n.avisos > 0, n);
check('professores e salas', n.professores >= 25 && n.salas === 20, n);

const conta = await um(`select p.role, p.name, p.email, p.permissions from public.profiles p where p.id = $1`, [ADMINISTRACAO.id]);
check('a conta da administração', conta?.role === 'admin' && conta.email === ADMINISTRACAO.email
  && conta.permissions.escola_direccao === true && conta.permissions.manage_settings === true, conta);

// Ninguém fica com mais de um ano activo, nem com uma matrícula activa em dois anos.
const coerente = await um(`select
  (select count(*)::int from public.anos_lectivos where activo) as anos_activos,
  (select count(*)::int from (select aluno_id from public.matriculas where estado = 'activa' group by 1 having count(*) > 1) x) as duas_activas,
  (select count(*)::int from public.turmas t where (select count(*) from public.matriculas m where m.turma_id = t.id and m.estado = 'activa') > t.capacidade) as cheias`);
check('um só ano activo, uma matrícula activa por aluno, turmas dentro da capacidade',
  coerente.anos_activos === 1 && coerente.duas_activas === 0 && coerente.cheias === 0, coerente);

// ---------------------------------------------------------------------------------------------------------------
// 2. O instantâneo e a reposição
// ---------------------------------------------------------------------------------------------------------------
const depois = await assinaturas(db);
const tabelas = [...depois.keys()].filter((t) => !DE_FORA.has(t) && depois.get(t) !== daNova.get(t));
check('o instantâneo leva as tabelas da escola e a conta', ['public.alunos', 'public.notas', 'public.pagamentos_escolares', 'public.profiles', 'auth.users']
  .every((t) => tabelas.includes(t)), tabelas);
const instantaneo = await exportar(db, tabelas);
const json = JSON.stringify(instantaneo);

t0 = Date.now();
await importar(nova, JSON.parse(json));
console.log(`reposição: ${((Date.now() - t0) / 1000).toFixed(1)} s`);
base = nova;
const repostas = await assinaturas(nova);
const diferentes = [...depois.keys()].filter((t) => !DE_FORA.has(t) && repostas.get(t) !== depois.get(t));
check('reposta numa base nova, todas as tabelas ficam iguais', diferentes.length === 0, diferentes);
const seq = await (async () => {
  const a = (await db.query(`select string_agg(sequencename || '=' || last_value, ',' order by 1) as s from pg_sequences where last_value is not null`)).rows[0].s;
  const b = (await nova.query(`select string_agg(sequencename || '=' || last_value, ',' order by 1) as s from pg_sequences where last_value is not null`)).rows[0].s;
  return a === b;
})();
check('e as sequências também (os números de processo e dos recibos continuam)', seq);

// ---------------------------------------------------------------------------------------------------------------
// 3. O painel, com a API verdadeira, sobre a base reposta
// ---------------------------------------------------------------------------------------------------------------
// O src/lib/escolaApi.js importa o cliente do site (@/lib/supabaseClient): aqui é o supabase-js com o fetch a passar
// pelo PostgREST da demonstração, como no navegador (demo/ligar.js).
const SRC = new URL('../../app/web/src/', import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`
export async function resolve(especificador, contexto, seguinte) {
  if (especificador === '@/lib/supabaseClient') {
    return { url: 'data:text/javascript,export const supabase = globalThis.supabaseDaDemonstracao;', shortCircuit: true };
  }
  if (especificador.startsWith('@/')) return seguinte(${JSON.stringify(SRC)} + especificador.slice(2) + '.js', contexto);
  return seguinte(especificador, contexto);
}`)}`);

const catalogo = await lerCatalogo(nova);
let comoQuem = ADMINISTRACAO;
const pedidos = [];
globalThis.supabaseDaDemonstracao = createClient('https://supabase.e2e.invalid', 'sb_publishable_demonstracao', {
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  global: {
    fetch: async (entrada, opcoes) => {
      const pedido = new Request(entrada, opcoes);
      const url = new URL(pedido.url);
      const headers = {};
      pedido.headers.forEach((v, k) => { headers[k.toLowerCase()] = v; });
      const body = ['GET', 'HEAD'].includes(pedido.method) ? '' : await pedido.text();
      const r = await responder(nova, catalogo, { method: pedido.method, path: url.pathname, params: url.searchParams, headers, body }, comoQuem);
      pedidos.push(`${pedido.method} ${url.pathname} ${r.status}`);
      const semCorpo = r.status === 204 || r.status === 304 || pedido.method === 'HEAD';
      return new Response(semCorpo ? null : r.body, { status: r.status, headers: r.headers });
    },
  },
});
const api = await import('../../app/web/src/lib/escolaApi.js');
const supabase = globalThis.supabaseDaDemonstracao;

// A referência e o estado da escola.
const ref = await api.carregarReferencia();
const ano = ref.anos.find((a) => a.activo);
const anterior = ref.anos.find((a) => !a.activo);
check('a referência: dois anos (um activo), as classes, os cursos, as disciplinas, as salas e a configuração',
  ref.anos.length === 2 && ano && anterior && ref.classes.length === 14 && ref.cursos.length === 3 && ref.disciplinas.length >= 20
  && ref.salas.length === 20 && ref.configuracao?.id === true && ref.kangest === false, { anos: ref.anos.length, classes: ref.classes.length, cursos: ref.cursos.length });
check('as classes pela ordem', ref.classes.every((c, i) => i === 0 || c.ordem >= ref.classes[i - 1].ordem));
const estado = await api.estadoDaEscola();
check('o estado da escola (pelo rpc)', estado.ano?.id === ano.id && estado.alunos.matriculas > 400 && estado.kangest.postos.length === 2, estado.alunos);

// As turmas do ano, com a classe, o curso, o director e os alunos.
const turmas = await api.turmasDoAno(ano.id);
check('as turmas do ano, com os alunos contados', turmas.length === n.turmas && turmas.reduce((s, t) => s + t.alunos, 0) === n.matriculas,
  turmas.length);
check('com a classe (objecto inteiro), o curso e o director embutidos',
  turmas.every((t) => t.classe?.nome && 'nota_maxima' in t.classe) && turmas.some((t) => t.curso?.nome && !('ordem' in t.curso))
  && turmas.filter((t) => t.director?.nome).length >= turmas.length - 1, turmas[0]);
const t10 = turmas.find((t) => t.curso && t.alunos > 15 && t.classe.ordem > 0);
const uma = await api.turma(t10.id);
check('uma turma (como objecto: .single())', uma.id === t10.id && uma.classe.id === t10.classe_id, uma);
const atribuicoes = await api.atribuicoesDaTurma(t10.id);
check('as atribuições com a disciplina e o professor', atribuicoes.length > 5 && atribuicoes.every((a) => a.disciplina?.nome && a.professor?.nome), atribuicoes[0]);
const horario = await api.horario(t10.id);
check('o horário da turma (rpc que devolve jsonb)', horario != null, horario);
const daTurma = await api.alunosDaTurma(t10.id);
check('os alunos da turma, por ordem alfabética', daTurma.length === t10.alunos
  && daTurma.every((a, i) => i === 0 || a.nome.localeCompare(daTurma[i - 1].nome, 'pt') >= 0) && daTurma[0].numero_processo, daTurma[0]);
const cargas = await api.cargasHorarias(ano.id);
check('as cargas horárias dos professores', Array.isArray(cargas) ? cargas.length > 0 : cargas != null);
const precos = await api.precosDoAno(ano.id);
check('os preços do ano, por classe', precos.length === 14 && precos.every((p) => Number(p.propina) > 0), precos[0]);
const professores = await api.professores();
check('os professores', professores.length === n.professores + (await um(`select count(*)::int as c from public.professores where not activo`)).c);

// As matrículas e o percurso de um aluno que já cá estava no ano anterior.
const antigo = await um(`select m.aluno_id from public.matriculas m join public.anos_lectivos a on a.id = m.ano_lectivo_id and not a.activo
  where m.resultado = 'transita' and exists (select 1 from public.matriculas m2 where m2.aluno_id = m.aluno_id and m2.estado = 'activa') limit 1`);
const percurso = await api.matriculasDoAluno(antigo.aluno_id);
check('as matrículas do aluno, com o ano e a turma (e a classe da turma)', percurso.length === 2
  && percurso.every((m) => m.ano?.nome && m.turma?.classe?.nome) && percurso[0].data >= percurso[1].data, percurso);
const doAno = await api.matriculasDoAnoComAlunos(ano.id);
check('a vista «Matrículas»: as do ano, com o aluno', doAno.length >= n.matriculas && doAno.every((m) => m.aluno?.nome));
const porAluno = await api.matriculasDoAno(ano.id);
check('as matrículas do ano por aluno', Object.keys(porAluno).length >= n.matriculas);
const encarregados = await api.encarregadosDoAluno(antigo.aluno_id);
check('os encarregados do aluno, com o parentesco', encarregados.length >= 1 && encarregados[0].nome && encarregados[0].parentesco, encarregados);

// A tesouraria: as dívidas (mais de mil linhas: lê-se às páginas), as cobranças e os recibos.
const dividas = await api.cobrancasEmDivida();
check('as cobranças em dívida, com o aluno, todas (às páginas de mil)', dividas.length === n.em_divida && dividas.every((c) => c.aluno?.nome)
  && dividas.every((c, i) => i === 0 || c.vencimento >= dividas[i - 1].vencimento), { lidas: dividas.length, base: n.em_divida });
const devedor = dividas[0].aluno.id;
const cobrancas = await api.cobrancasDoAluno(devedor);
check('as cobranças de um aluno', cobrancas.length > 0 && cobrancas.every((c) => c.aluno_id === devedor));
const comRecibos = await um(`select aluno_id from public.pagamentos_escolares group by 1 order by count(*) desc limit 1`);
const recibos = await api.recibosDoAluno(comRecibos.aluno_id);
check('os recibos do aluno, com as linhas e a descrição de cada cobrança', recibos.length > 1
  && recibos.every((r) => r.linhas.length > 0 && r.linhas.every((l) => l.cobranca?.descricao && Number(l.valor) > 0)), recibos[0]);
const ultimoDia = (await um(`select to_char(max(recebido_em) at time zone 'Africa/Luanda', 'YYYY-MM-DD') as d from public.pagamentos_escolares`)).d;
const doDia = await api.recibosDoDia(ultimoDia);
const doDiaNaBase = (await um(`select count(*)::int as c from public.pagamentos_escolares where (recebido_em at time zone 'Africa/Luanda')::date = $1::date`, [ultimoDia])).c;
check('a caixa do dia (gte e lt nas datas)', doDia.length === doDiaNaBase && doDia.length > 0, { api: doDia.length, base: doDiaNaBase });

// As notas, os exames e a pauta de uma turma do ano anterior (fechada) e o boletim.
const fechada = await um(`select t.id, (select count(*)::int from public.matriculas m where m.turma_id = t.id and m.estado <> 'anulada') as alunos
  from public.turmas t join public.classes c on c.id = t.classe_id join public.anos_lectivos a on a.id = t.ano_lectivo_id and not a.activo
  where c.ordem = (select ordem from public.classes where nome like '9.ª%') limit 1`);
const disc = await um(`select d.disciplina_id as id from private.escola_disciplinas_da_turma($1) d where d.com_exame limit 1`, [fechada.id]);
const lancadas = await api.notasLancadas(fechada.id, disc.id, 1);
check('as notas lançadas (com o filtro no embutido !inner)', Object.keys(lancadas).length === fechada.alunos
  && Object.values(lancadas).every((x) => x.mac != null && x.npt != null), Object.keys(lancadas).length);
const exames = await api.examesLancados(fechada.id, disc.id);
check('os exames da 9.ª classe', Object.keys(exames).length > 0 && Object.keys(exames).length <= fechada.alunos);
const pauta = await api.pauta(fechada.id);
const situacoes = pauta.alunos.map((a) => a.resultado?.situacao);
check('a pauta final: cada aluno com a situação', pauta.alunos.length === fechada.alunos && situacoes.every((s) => ['transita', 'nao_transita'].includes(s))
  && pauta.disciplinas.length > 5 && pauta.regras, situacoes);
const pautaT1 = await api.pauta(t10.id, 1);
check('a pauta do 1.º trimestre do ano corrente, com as médias', pautaT1.alunos.length === t10.alunos
  && pautaT1.alunos.some((a) => Object.values(a.notas).some((x) => x.mt != null)), pautaT1.alunos[0]);
const boletim = await api.boletim(pauta.alunos[0].matricula_id);
check('o boletim de uma matrícula', boletim && (boletim.disciplinas || boletim.notas || boletim.aluno), Object.keys(boletim || {}));

// As aulas, as faltas e os pedidos de justificação.
const comAulas = await um(`select turma_id from public.aulas group by 1 order by count(*) desc limit 1`);
const aulas = await api.aulasDaTurma(comAulas.turma_id, { limite: 20 });
check('as aulas da turma, as mais recentes primeiro, com a disciplina e as presenças (um-para-muitos)', aulas.length === 20
  && aulas.every((a) => a.disciplina?.nome && Array.isArray(a.presencas)) && aulas[0].data >= aulas[19].data
  && aulas.some((a) => a.presencas.length > 0), aulas[0]);
const pendentes = await q(`select matricula_id from public.escola_justificacoes where estado = 'pendente'`);
const pedidosJ = await api.pedidosDeJustificacao(pendentes.map((p) => p.matricula_id));
check('os pedidos de justificação, com a aula e a disciplina pela falta (embutidos encadeados)', pedidosJ.length === 2
  && pedidosJ.every((p) => p.presenca?.aula?.data && p.presenca.aula.disciplina?.nome), pedidosJ);

// As pré-inscrições, os avisos, os cursos e o plano.
const pre = await api.preInscricoes();
check('as pré-inscrições, as mais recentes primeiro', pre.length === 8 && pre.every((p, i) => i === 0 || p.created <= pre[i - 1].created));
const avisos = await api.avisosAosEncarregados({ dias: 30 });
check('os avisos dos últimos 30 dias, com o aluno e o encarregado', avisos.length > 0 && avisos.every((a) => a.aluno?.nome && 'recebe_avisos' in (a.encarregado || {})), avisos[0]);
const cursos = await api.resumoDosCursos(ano.id);
check('o resumo dos cursos', Array.isArray(cursos) && cursos.length === 3, cursos);
const plano = await api.planoCurricular();
check('o plano curricular', plano.length > 100);
const tris = await api.trimestres(ano.id);
check('os trimestres do ano (o 1.º fechado e publicado)', tris.length === 3 && tris[0].estado === 'fechado' && tris[0].notas_publicadas === true, tris);

// O que se conta sem trazer as linhas (HEAD com Prefer: count=exact).
const contagem = await supabase.from('alunos').select('*', { count: 'exact', head: true });
check('contar sem trazer (HEAD)', contagem.count === (await um(`select count(*)::int as c from public.alunos`)).c && !contagem.error, contagem);
const filtrados = await supabase.from('alunos').select('id, nome', { count: 'exact' }).ilike('nome', 'a%').not('estado', 'eq', 'transferido').range(0, 4);
check('ilike, not e range, com o total', filtrados.data.length === 5 && filtrados.count > 5 && filtrados.data.every((a) => /^a/i.test(a.nome)), filtrados.count);
const nulos = await supabase.from('alunos').select('id').is('data_nascimento', null);
check('is null', Array.isArray(nulos.data) && !nulos.error);

// Escritas: uma sala nova, alterada e apagada.
const sala = await api.guardarSala({ nome: 'Sala 21', capacidade: 32, tipo: 'sala', activa: true });
check('criar uma sala (insert com return=representation, como objecto)', sala?.id && sala.nome === 'Sala 21', sala);
const sala2 = await api.guardarSala({ ...sala, capacidade: 36 });
check('mudar a sala (patch)', sala2.capacidade === 36 && sala2.id === sala.id, sala2);
await raises('outra sala com o mesmo nome', () => api.guardarSala({ nome: 'Sala 21', capacidade: 10 }), /./);
await api.apagarSala(sala.id);
check('apagar a sala (delete)', !(await um(`select 1 as x from public.salas where id = $1`, [sala.id])));

// Um aluno novo, com o encarregado, matriculado, a pagar a matrícula.
const turmaComLugar = turmas.find((t) => t.alunos < t.capacidade - 2 && t.classe.ordem > 0);
const aluno = await api.guardarAluno({ nome: 'Teresa Kalei Ndumba', data_nascimento: '2015-03-14', sexo: 'F', bi: '', morada: 'Bairro Académico, Huambo' });
check('um aluno novo, com o número de processo da sequência', aluno?.id && aluno.numero_processo, aluno);
const enc = await api.guardarEncarregado(aluno.id, { nome: 'Rosa Ndumba', telefone: '+244 923 555 101', parentesco: 'mae', principal: true });
const enc2 = await api.guardarEncarregado(aluno.id, { ...enc, parentesco: 'mae', principal: true, profissao: 'Enfermeira' });
const encs = await api.encarregadosDoAluno(aluno.id);
check('o encarregado (insert, depois patch e upsert com on_conflict)', enc2.id === enc.id && encs.length === 1 && encs[0].principal === true
  && encs[0].profissao === 'Enfermeira', encs);
check('procurar o encarregado pelo telefone', (await api.procurarEncarregado('+244 923 555 101'))?.id === enc.id);
const mat = await api.matricular({ alunoId: aluno.id, turmaId: turmaComLugar.id, tipo: 'matricula' });
check('matricular (rpc com argumentos pelo nome)', mat != null, mat);
const dele = await api.cobrancasDoAluno(aluno.id);
check('a matrícula lança as cobranças (taxa e propinas)', dele.length > 1 && dele.some((c) => c.tipo === 'matricula') && dele.some((c) => c.tipo === 'propina'), dele.map((c) => c.tipo));
const taxa = dele.find((c) => c.tipo === 'matricula');
const recibo = await api.registarPagamento({ alunoId: aluno.id, valor: taxa.valor, metodo: 'numerario', cobrancas: [taxa.id] });
check('pagar a taxa de matrícula (o recibo)', recibo != null, recibo);
const paga = (await api.cobrancasDoAluno(aluno.id)).find((c) => c.id === taxa.id);
check('a cobrança fica paga', paga.estado === 'paga', paga);
await raises('matricular duas vezes no mesmo ano', () => api.matricular({ alunoId: aluno.id, turmaId: turmaComLugar.id }), /./);

// Notas do 2.º trimestre (aberto) e o preço de uma classe (upsert).
const disc10 = atribuicoes[0].disciplina_id;
const mats10 = daTurma.slice(0, 3);
const lancou = await api.lancarNotas(t10.id, disc10, 2, mats10.map((a, i) => ({ matricula_id: a.matricula_id, mac: 12 + i, npp: 11, npt: 13 })));
check('lançar notas no 2.º trimestre (rpc com jsonb)', lancou === 3, lancou);
const t2 = await api.notasLancadas(t10.id, disc10, 2);
check('e lê-las de volta', Number(t2[mats10[1].matricula_id]?.mac) === 13, t2[mats10[1].matricula_id]);
await raises('notas no 1.º trimestre (fechado)', () => api.lancarNotas(t10.id, disc10, 1, [{ matricula_id: mats10[0].matricula_id, mac: 10 }]), /fechado/);
const preco = precos[0];
const preco2 = await api.guardarPreco({ ...preco, propina: Number(preco.propina) + 500 });
check('mudar um preço (upsert com on_conflict, como objecto)', Number(preco2.propina) === Number(preco.propina) + 500 && preco2.id === preco.id, preco2);

// As pré-inscrições: tratar, e só a direcção apaga as recusadas.
const pendente = pre.find((p) => p.estado === 'pendente');
await api.tratarPreInscricao(pendente.id, 'contactada', 'Ligámos à família.');
check('tratar uma pré-inscrição', (await um(`select estado from public.escola_pre_inscricoes where id = $1`, [pendente.id])).estado === 'contactada');
await raises('apagar uma pré-inscrição ainda em curso', () => api.apagarPreInscricao(pendente.id), /Só a direcção apaga/);

// A configuração (patch com eq id = true).
const conf = await api.guardarConfiguracao({ multa_tolerancia_dias: 5 });
check('guardar a configuração', conf?.id === true && conf.multa_tolerancia_dias === 5, conf);

// Erros como o PostgREST os dá: uma linha que não há (.single()) e uma tabela que não há.
const nenhuma = await supabase.from('alunos').select('*').eq('id', '00000000-0000-4000-8000-000000000000').single();
check('.single() sem linhas: o erro PGRST116', nenhuma.error?.code === 'PGRST116', nenhuma.error);
const semTabela = await supabase.from('tabela_que_nao_ha').select('*');
check('uma tabela que não há: 42P01', semTabela.error?.code === '42P01', semTabela.error);

// As regras RLS valem: uma conta sem papel na escola não vê os alunos nem a pauta.
comoQuem = { id: '00000000-0000-4000-8000-00000000abcd', email: 'ninguem@demonstracao.invalid' };
const deFora = await supabase.from('alunos').select('id');
check('uma conta sem papel na escola não vê os alunos (RLS)', Array.isArray(deFora.data) && deFora.data.length === 0, deFora.error);
await raises('nem a pauta', () => api.pauta(fechada.id), /Sem permissão/);
comoQuem = ADMINISTRACAO;

check('todos os pedidos passaram pelo PostgREST da demonstração', pedidos.length > 60, pedidos.length);
const desconhecidos = pedidos.filter((p) => / 404$/.test(p) && !p.includes('tabela_que_nao_ha'));
check('nenhum pedido do painel ficou sem resposta (404)', desconhecidos.length === 0, desconhecidos);

// ---------------------------------------------------------------------------------------------------------------
// 4. Os ficheiros da demonstração
// ---------------------------------------------------------------------------------------------------------------
if (saida) {
  const migracoes = [BASE_SQL, ...migrationFiles(dir).map((f) => migrationSql(readFileSync(join(dir, f), 'utf8')))].join(SEPARADOR);
  mkdirSync(saida, { recursive: true });
  const m = gzipSync(migracoes, { level: 9 });
  const d = gzipSync(json, { level: 9 });
  writeFileSync(join(saida, 'migracoes.sql.gz'), m);
  writeFileSync(join(saida, 'dados.json.gz'), d);
  console.log(`escritos em ${saida}: migracoes.sql.gz (${(m.length / 1048576).toFixed(2)} MB), dados.json.gz (${(d.length / 1048576).toFixed(2)} MB)`);
}

console.log(`\ndemonstracao: ${ok} certos, ${fail} falhados`);
if (fail) process.exit(1);
