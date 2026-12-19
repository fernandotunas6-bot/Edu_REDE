// Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).

/**
 * A Gestão Escolar na base de dados (migração 20261205100000_gestao_escolar, docs/GESTAO-ESCOLAR.md).
 *
 * As tabelas de referência (alunos, encarregados, turmas, professores, disciplinas, preços…) leem-se e escrevem-se
 * directamente, com as regras RLS. O movimento (matrículas, pagamentos, notas, aulas e faltas) passa sempre pelas
 * funções escola_*, que conferem a permissão e fazem tudo numa transacção. As mensagens de erro já vêm em português
 * da base de dados.
 */
import { supabase } from '@/lib/supabaseClient';

const MIGRACAO_EM_FALTA = 'A Gestão Escolar ainda não está na base de dados (migração 20261205100000_gestao_escolar por aplicar).';

function falhar(error) {
  const msg = error?.message || String(error || '');
  const code = error?.code || '';
  if (code === '42P01' || code === 'PGRST205' || code === 'PGRST202' || /could not find the (table|function)/i.test(msg)) {
    throw new Error(MIGRACAO_EM_FALTA);
  }
  if (code === '42501' && !/[áéíóúãõç]/i.test(msg)) throw new Error('Sem permissão para esta operação da escola.');
  throw new Error(msg || 'Não foi possível falar com a base de dados.');
}
const dados = ({ data, error }) => {
  if (error) falhar(error);
  return data;
};
const rpc = async (nome, args = {}) => dados(await supabase.rpc(nome, args));

async function todas(consulta) {
  const out = [];
  for (let de = 0; ; de += 1000) {
    const parte = dados(await consulta().range(de, de + 999));
    out.push(...(parte || []));
    if (!parte || parte.length < 1000) return out;
  }
}

/** Tira os campos vazios de texto que a base de dados guarda como '' e não como null. */
const limpo = (obj, campos) => Object.fromEntries(campos.filter((k) => k in obj).map((k) => [k, obj[k] ?? '']));

// ---------------------------------------------------------------------------------------------------------------
// Referência
// ---------------------------------------------------------------------------------------------------------------

/**
 * Tudo o que os ecrãs da escola usam para escolher: anos, classes, cursos, disciplinas, salas, escolas, a configuração
 * e se o KanGest manda.
 */
export async function carregarReferencia() {
  const [anos, classes, cursos, disciplinas, salasDaEscola, escolas, configuracao] = await Promise.all([
    todas(() => supabase.from('anos_lectivos').select('*').order('inicio', { ascending: false })),
    todas(() => supabase.from('classes').select('*').order('ordem')),
    todas(() => supabase.from('cursos').select('*').order('ordem').order('nome')),
    todas(() => supabase.from('disciplinas').select('*').order('nome')),
    // sem a migração das salas (20261213090000_gestao_academica), a sala escreve-se à mão, como antes
    salas().catch(() => []),
    todas(() => supabase.from('physical_stores').select('id, name, active').order('name')),
    supabase.from('escola_configuracoes').select('*').maybeSingle().then(dados),
  ]);
  // um KanGest a mandar na escola: o que vem dele fica só de leitura nos ecrãs (sem a migração, nenhum)
  const kangest = await rpc('escola_kangest_activo').then((v) => v === true, () => false);
  return { anos, classes, cursos, disciplinas, salas: salasDaEscola, escolas, configuracao, kangest };
}

export const guardarConfiguracao = async (mudancas) =>
  dados(await supabase.from('escola_configuracoes').update({ ...mudancas, updated: new Date().toISOString() }).eq('id', true).select().single());

export async function guardarAnoLectivo(ano) {
  const linha = { nome: ano.nome, inicio: ano.inicio, fim: ano.fim };
  if (ano.id) return dados(await supabase.from('anos_lectivos').update(linha).eq('id', ano.id).select().single());
  return dados(await supabase.from('anos_lectivos').insert(linha).select().single());
}

/** Torna um ano o activo (o que o painel abre por omissão). Primeiro desliga o que estava. */
export async function activarAnoLectivo(id) {
  dados(await supabase.from('anos_lectivos').update({ activo: false }).eq('activo', true).neq('id', id));
  return dados(await supabase.from('anos_lectivos').update({ activo: true }).eq('id', id).select().single());
}

export const trimestres = async (anoId) =>
  todas(() => supabase.from('trimestres').select('*').eq('ano_lectivo_id', anoId).order('numero'));

/** Abrir/fechar (`estado`) e publicar ou retirar as notas aos alunos e encarregados (`publicar`). */
export const definirTrimestre = (anoId, numero, { estado = null, publicar = null } = {}) =>
  rpc('escola_trimestre', { p_ano: anoId, p_numero: numero, p_estado: estado, p_publicar: publicar });

export async function guardarDisciplina(d) {
  const linha = { nome: d.nome, sigla: d.sigla || '', activa: d.activa !== false };
  if (d.id) return dados(await supabase.from('disciplinas').update(linha).eq('id', d.id).select().single());
  return dados(await supabase.from('disciplinas').insert(linha).select().single());
}

export const planoCurricular = async () =>
  todas(() => supabase.from('plano_curricular').select('*').order('ordem'));

/** Um curso do ensino médio (migração 20261210090000_cursos_do_ensino_medio): criar ou mudar. */
export async function guardarCurso(c) {
  const vagas = String(c.vagas ?? '').trim();
  const linha = {
    nome: c.nome, sigla: c.sigla || '', activo: c.activo !== false,
    tipo: c.tipo || 'geral', classe_final: Number(c.classe_final) === 13 ? 13 : 12,
    descricao: c.descricao || '', saidas: c.saidas || '', vagas: vagas ? Number(vagas) : null,
    coordenador_id: c.coordenador_id || null, ordem: Number(c.ordem || 0),
  };
  if (c.id) return dados(await supabase.from('cursos').update(linha).eq('id', c.id).select().single());
  return dados(await supabase.from('cursos').insert(linha).select().single());
}

/** Apaga um curso sem turmas nem pré-inscrições por tratar (o plano dele sai com ele): { curso, disciplinas_do_plano }. */
export const apagarCurso = (id) => rpc('escola_apagar_curso', { p_curso: id });

/** De cada curso: as turmas e os alunos do ano, as turmas de sempre, as disciplinas no plano e as pré-inscrições por tratar. */
export const resumoDosCursos = (anoId) => rpc('escola_cursos_resumo', { p_ano: anoId || null });

/** A escala e as regras de transição de uma classe (pesos de MAC/NPP/NPT, nota mínima, negativas permitidas). */
export async function guardarClasse(c) {
  // Só o que veio: a oferta (Plano curricular) e as regras de avaliação (Regras de avaliação) gravam-se cada uma no seu
  // ecrã; sem a migração de uma coluna, a classe não a traz e ela não se manda.
  const numero = (k) => (k in c ? { [k]: Number(c[k]) } : {});
  const linha = {
    ...numero('nota_maxima'), ...numero('nota_minima'), ...numero('max_negativas'),
    ...numero('peso_mac'), ...numero('peso_npp'), ...numero('peso_npt'),
    ...numero('casas_mt'), ...numero('faltas_limite'), ...numero('recurso_max'),
    ...('peso_exame' in c ? { peso_exame: c.peso_exame === '' || c.peso_exame === null ? null : Number(c.peso_exame) } : {}),
    ...('mfd_inteira' in c ? { mfd_inteira: c.mfd_inteira !== false } : {}),
    ...('nuclear_reprova' in c ? { nuclear_reprova: c.nuclear_reprova !== false } : {}),
    ...('recurso_modo' in c ? { recurso_modo: c.recurso_modo === 'cf' ? 'cf' : 'exame' } : {}),
    ...('na_oferta' in c ? { na_oferta: c.na_oferta !== false } : {}),
  };
  return dados(await supabase.from('classes').update(linha).eq('id', c.id).select().single());
}

export const datasDoTrimestre = async (id, inicio, fim) =>
  dados(await supabase.from('trimestres').update({ inicio: inicio || null, fim: fim || null }).eq('id', id).select().single());

export async function guardarNoPlano(p) {
  const linha = {
    classe_id: p.classe_id, curso_id: p.curso_id || null, disciplina_id: p.disciplina_id,
    carga_semanal: Number(p.carga_semanal || 0), com_exame: !!p.com_exame, nuclear: !!p.nuclear, ordem: Number(p.ordem || 0),
  };
  if (p.id) return dados(await supabase.from('plano_curricular').update(linha).eq('id', p.id).select().single());
  return dados(await supabase.from('plano_curricular').insert(linha).select().single());
}
export const tirarDoPlano = async (id) => dados(await supabase.from('plano_curricular').delete().eq('id', id));

// ---------------------------------------------------------------------------------------------------------------
// Professores e turmas
// ---------------------------------------------------------------------------------------------------------------

export const professores = async () => todas(() => supabase.from('professores').select('*').order('nome'));

export async function guardarProfessor(p) {
  const linha = { ...limpo(p, ['nome', 'telefone', 'email', 'habilitacoes']), activo: p.activo !== false, updated: new Date().toISOString() };
  // a carga máxima (tempos por semana; 0 = sem limite) só vai quando o formulário a traz (migração 20261213090000)
  if ('carga_maxima' in p) linha.carga_maxima = Math.max(0, Math.min(60, Number(p.carga_maxima || 0)));
  if (p.id) return dados(await supabase.from('professores').update(linha).eq('id', p.id).select().single());
  return dados(await supabase.from('professores').insert(linha).select().single());
}

/** As turmas de um ano, com a classe, o curso, o director e quantos alunos activos têm. */
export async function turmasDoAno(anoId) {
  const [turmas, matriculas] = await Promise.all([
    todas(() => supabase.from('turmas')
      .select('*, classe:classes(*), curso:cursos(id, nome), director:professores(id, nome)')
      .eq('ano_lectivo_id', anoId)),
    todas(() => supabase.from('matriculas').select('turma_id').eq('ano_lectivo_id', anoId).eq('estado', 'activa')),
  ]);
  const ocupados = matriculas.reduce((m, r) => m.set(r.turma_id, (m.get(r.turma_id) || 0) + 1), new Map());
  return turmas
    .map((t) => ({ ...t, alunos: ocupados.get(t.id) || 0 }))
    .sort((a, b) => (a.classe?.ordem ?? 0) - (b.classe?.ordem ?? 0) || String(a.nome).localeCompare(String(b.nome), 'pt'));
}

/**
 * A sala de uma turma ou de um tempo do horário: escolhida da lista (`sala_id`), a base de dados põe-lhe o nome; sem
 * sala, vão as duas vazias (senão o nome antigo voltava a ligar a sala). Sem a lista (`sala_id` ausente), vai só o nome.
 */
function comSala(x) {
  if (!('sala_id' in x)) return { sala: x.sala || '' };
  return x.sala_id ? { sala_id: x.sala_id } : { sala_id: null, sala: '' };
}

export async function guardarTurma(t) {
  const linha = {
    ano_lectivo_id: t.ano_lectivo_id, classe_id: t.classe_id, curso_id: t.curso_id || null, escola_id: t.escola_id || null,
    nome: t.nome, turno: t.turno || 'manha', ...comSala(t), capacidade: Number(t.capacidade || 40),
    director_id: t.director_id || null,
  };
  if (t.id) return dados(await supabase.from('turmas').update(linha).eq('id', t.id).select().single());
  return dados(await supabase.from('turmas').insert(linha).select().single());
}

/** Uma turma com a classe (escala e pesos) e o curso: o que a grelha de notas precisa. */
export const turma = async (turmaId) => dados(await supabase.from('turmas')
  .select('*, classe:classes(*), curso:cursos(id, nome), director:professores(id, nome)')
  .eq('id', turmaId).single());

/** As linhas do plano curricular de uma classe (todas as dos cursos; a escolha faz-se em disciplinasDaTurma). */
export const planoDaClasse = async (classeId) =>
  todas(() => supabase.from('plano_curricular').select('*').eq('classe_id', classeId).order('ordem'));

export const atribuicoesDaTurma = async (turmaId) =>
  todas(() => supabase.from('atribuicoes').select('*, disciplina:disciplinas(id, nome), professor:professores(id, nome)').eq('turma_id', turmaId));

/** Quem dá uma disciplina numa turma (sem professor: tira a atribuição). */
export async function atribuir(turmaId, disciplinaId, professorId) {
  if (!professorId) return dados(await supabase.from('atribuicoes').delete().eq('turma_id', turmaId).eq('disciplina_id', disciplinaId));
  return dados(await supabase.from('atribuicoes')
    .upsert({ turma_id: turmaId, disciplina_id: disciplinaId, professor_id: professorId }, { onConflict: 'turma_id,disciplina_id' })
    .select().single());
}

export const horario = (turmaId) => rpc('escola_horario', { p_turma: turmaId });

export async function guardarHorario(h) {
  const linha = { turma_id: h.turma_id, disciplina_id: h.disciplina_id, dia_semana: Number(h.dia_semana), inicio: h.inicio, fim: h.fim, ...comSala(h) };
  if (h.id) return dados(await supabase.from('horarios').update(linha).eq('id', h.id).select().single());
  return dados(await supabase.from('horarios').insert(linha).select().single());
}
export const apagarHorario = async (id) => dados(await supabase.from('horarios').delete().eq('id', id));
export const horariosDaTurma = async (turmaId) =>
  todas(() => supabase.from('horarios').select('*').eq('turma_id', turmaId).order('dia_semana').order('inicio'));

// ---------------------------------------------------------------------------------------------------------------
// A gestão académica (migração 20261213090000_gestao_academica): salas, apagar, copiar turmas e as cargas horárias
// ---------------------------------------------------------------------------------------------------------------

/** As salas da escola (de aula, laboratórios, informática…), por nome. */
export async function salas() {
  return todas(() => supabase.from('salas').select('*').order('nome'));
}

export async function guardarSala(s) {
  const linha = {
    nome: String(s.nome || '').trim(), tipo: s.tipo || 'sala', capacidade: Number(s.capacidade || 40),
    activa: s.activa !== false, escola_id: s.escola_id || null, observacoes: s.observacoes || '',
  };
  if (s.id) return dados(await supabase.from('salas').update(linha).eq('id', s.id).select().single());
  return dados(await supabase.from('salas').insert(linha).select().single());
}

/** Apaga uma sala: as turmas e os tempos do horário que a tinham ficam sem sala (o nome escrito fica). */
export const apagarSala = async (id) => dados(await supabase.from('salas').delete().eq('id', id));

/** Apaga uma disciplina que nunca se usou (sai do plano curricular): { disciplina, do_plano }. */
export const apagarDisciplina = (id) => rpc('escola_apagar_disciplina', { p_disciplina: id });

/** Apaga um professor sem turmas nem aulas. Devolve o nome. */
export const apagarProfessor = (id) => rpc('escola_apagar_professor', { p_professor: id });

/** Apaga uma turma do site sem matrículas nem aulas (com as atribuições e o horário). Devolve o nome. */
export const apagarTurma = (id) => rpc('escola_apagar_turma', { p_turma: id });

/**
 * Copia as turmas de um ano para outro (as que o ano já tem ficam), com o director e os professores se `professores`
 * (só a área pedagógica os copia): { turmas, atribuicoes, ja_havia }.
 */
export const copiarTurmas = (deAno, paraAno, professores = true) =>
  rpc('escola_copiar_turmas', { p_de: deAno, p_para: paraAno, p_professores: !!professores });

/** O mapa das cargas horárias de um ano: { turmas, professores, salas } (o plano, o horário, as atribuições). */
export const cargasHorarias = (anoId) => rpc('escola_cargas_horarias', { p_ano: anoId });

// ---------------------------------------------------------------------------------------------------------------
// Alunos, encarregados e matrículas
// ---------------------------------------------------------------------------------------------------------------

const CAMPOS_DO_ALUNO = ['nome', 'documento', 'naturalidade', 'provincia', 'municipio', 'morada', 'telefone', 'email',
  'necessidades_especiais', 'observacoes'];

export const alunos = async () =>
  todas(() => supabase.from('alunos').select('*').order('nome'));

export async function guardarAluno(a) {
  const linha = {
    ...limpo(a, CAMPOS_DO_ALUNO),
    data_nascimento: a.data_nascimento || null,
    sexo: a.sexo || null,
    escola_id: a.escola_id || null,
    estado: a.estado || 'activo',
  };
  if (a.numero_processo && !a.id) linha.numero_processo = a.numero_processo;
  if (a.id) return dados(await supabase.from('alunos').update(linha).eq('id', a.id).select().single());
  return dados(await supabase.from('alunos').insert(linha).select().single());
}

/** Os encarregados de um aluno, com o parentesco. */
export async function encarregadosDoAluno(alunoId) {
  const linhas = await todas(() => supabase.from('aluno_encarregados')
    .select('parentesco, principal, encarregado:encarregados(*)').eq('aluno_id', alunoId));
  return linhas.map((l) => ({ ...l.encarregado, parentesco: l.parentesco, principal: l.principal }));
}

/**
 * O encarregado principal de cada aluno (ou o primeiro, se nenhum for o principal), para as listas exportadas:
 * { [aluno_id]: { nome, telefone, email, parentesco } }.
 */
export async function encarregadosPrincipais() {
  const linhas = await todas(() => supabase.from('aluno_encarregados')
    .select('aluno_id, parentesco, principal, encarregado:encarregados(nome, telefone, email)')
    .order('aluno_id').order('encarregado_id'));
  const out = {};
  for (const l of linhas) {
    if (l.encarregado && (!out[l.aluno_id] || l.principal)) out[l.aluno_id] = { ...l.encarregado, parentesco: l.parentesco };
  }
  return out;
}

/** Cria ou actualiza o encarregado e liga-o ao aluno. */
export async function guardarEncarregado(alunoId, e) {
  // recebe_avisos só vem de uma ficha já gravada (migração 20261206150000_escola_avisos); a nova fica com o da base (sim)
  const linha = { ...limpo(e, ['nome', 'telefone', 'telefone_alternativo', 'email', 'documento', 'profissao', 'morada', 'recebe_avisos']), updated: new Date().toISOString() };
  const enc = e.id
    ? dados(await supabase.from('encarregados').update(linha).eq('id', e.id).select().single())
    : dados(await supabase.from('encarregados').insert(linha).select().single());
  if (e.principal) {
    dados(await supabase.from('aluno_encarregados').update({ principal: false }).eq('aluno_id', alunoId).neq('encarregado_id', enc.id));
  }
  dados(await supabase.from('aluno_encarregados').upsert(
    { aluno_id: alunoId, encarregado_id: enc.id, parentesco: e.parentesco || 'encarregado', principal: !!e.principal },
    { onConflict: 'aluno_id,encarregado_id' },
  ));
  return enc;
}

export const desligarEncarregado = async (alunoId, encarregadoId) =>
  dados(await supabase.from('aluno_encarregados').delete().eq('aluno_id', alunoId).eq('encarregado_id', encarregadoId));

/** Procura um encarregado pelo telefone (para ligar irmãos ao mesmo encarregado). */
export async function procurarEncarregado(telefone) {
  return dados(await supabase.from('encarregados').select('*').eq('telefone', telefone).limit(1)).at(0) || null;
}

/** Liga a conta do site (pelo email) ao aluno, encarregado ou professor. Email vazio desliga. */
export const ligarConta = (tipo, id, email) => rpc('escola_ligar_conta', { p_tipo: tipo, p_id: id, p_email: email || '' });

export async function matriculasDoAluno(alunoId) {
  return todas(() => supabase.from('matriculas')
    .select('*, ano:anos_lectivos(id, nome, activo), turma:turmas(id, nome, turno, classe:classes(id, nome))')
    .eq('aluno_id', alunoId).order('data', { ascending: false }));
}

/** Os alunos de uma turma (as matrículas não anuladas), por ordem alfabética. */
export async function alunosDaTurma(turmaId) {
  const linhas = await todas(() => supabase.from('matriculas')
    .select('id, estado, aluno:alunos(id, nome, numero_processo, sexo, data_nascimento)').eq('turma_id', turmaId).neq('estado', 'anulada'));
  return linhas
    .map((m) => ({ matricula_id: m.id, estado: m.estado, ...m.aluno }))
    .sort((a, b) => String(a.nome).localeCompare(String(b.nome), 'pt'));
}

/** As matrículas de um ano (não anuladas): { [aluno_id]: { id, turma_id, estado, tipo } }. */
export async function matriculasDoAno(anoId) {
  const linhas = await todas(() => supabase.from('matriculas').select('id, aluno_id, turma_id, estado, tipo')
    .eq('ano_lectivo_id', anoId).neq('estado', 'anulada'));
  return Object.fromEntries(linhas.map((m) => [m.aluno_id, m]));
}

/** Todas as matrículas de um ano (também as anuladas), com o aluno: a vista «Matrículas». */
export async function matriculasDoAnoComAlunos(anoId) {
  return todas(() => supabase.from('matriculas')
    .select('id, aluno_id, turma_id, estado, tipo, data, desconto_percentagem, resultado, kangest_id, aluno:alunos(id, nome, numero_processo, kangest_id, sexo, data_nascimento)')
    .eq('ano_lectivo_id', anoId).order('data', { ascending: false }));
}

export const matricular = ({ alunoId, turmaId, tipo = 'matricula', desconto = 0, motivoDesconto = '', data = null }) =>
  rpc('escola_matricular', {
    p_aluno: alunoId, p_turma: turmaId, p_tipo: tipo, p_desconto: Number(desconto || 0),
    p_motivo_desconto: motivoDesconto || '', ...(data ? { p_data: data } : {}),
  });
export const anularMatricula = (id, motivo) => rpc('escola_anular_matricula', { p_matricula: id, p_motivo: motivo });
export const mudarDeTurma = (id, turmaId) => rpc('escola_mudar_turma', { p_matricula: id, p_turma: turmaId });

// ---------------------------------------------------------------------------------------------------------------
// Tesouraria
// ---------------------------------------------------------------------------------------------------------------

export const precosDoAno = async (anoId) => todas(() => supabase.from('precos').select('*').eq('ano_lectivo_id', anoId));

export async function guardarPreco(p) {
  return dados(await supabase.from('precos').upsert({
    ano_lectivo_id: p.ano_lectivo_id, classe_id: p.classe_id, propina: Number(p.propina || 0),
    taxa_matricula: Number(p.taxa_matricula || 0), taxa_confirmacao: Number(p.taxa_confirmacao || 0),
  }, { onConflict: 'ano_lectivo_id,classe_id' }).select().single());
}

/** Todas as cobranças em dívida (por pagar ou em parte), com o aluno: a lista de devedores da tesouraria. */
export const cobrancasEmDivida = async () =>
  todas(() => supabase.from('cobrancas').select('*, aluno:alunos(id, nome, numero_processo)')
    .in('estado', ['por_pagar', 'parcial']).order('vencimento'));

export const cobrancasDoAluno = async (alunoId) =>
  todas(() => supabase.from('cobrancas').select('*').eq('aluno_id', alunoId).order('vencimento').order('created'));

export const recibosDoAluno = async (alunoId) =>
  todas(() => supabase.from('pagamentos_escolares').select('*, linhas:pagamento_cobrancas(valor, cobranca:cobrancas(descricao))')
    .eq('aluno_id', alunoId).order('recebido_em', { ascending: false }));

/** Os recibos de um dia (AAAA-MM-DD, hora de Angola), para a caixa da tesouraria. */
export async function recibosDoDia(dia) {
  const inicio = new Date(`${dia}T00:00:00+01:00`).toISOString();
  const fim = new Date(new Date(`${dia}T00:00:00+01:00`).getTime() + 86_400_000).toISOString();
  return todas(() => supabase.from('pagamentos_escolares').select('*, aluno:alunos(id, nome, numero_processo)')
    .gte('recebido_em', inicio).lt('recebido_em', fim).order('recebido_em', { ascending: false }));
}

export const registarPagamento = ({ alunoId, valor, metodo, referencia = '', cobrancas = null, observacoes = '' }) =>
  rpc('escola_registar_pagamento', {
    p_aluno: alunoId, p_valor: Number(valor), p_metodo: metodo, p_referencia: referencia || '',
    p_cobrancas: cobrancas && cobrancas.length ? cobrancas : null, p_observacoes: observacoes || '',
  });
export const anularPagamento = (id, motivo) => rpc('escola_anular_pagamento', { p_pagamento: id, p_motivo: motivo });
export const lancarCobranca = ({ alunoId, tipo, descricao, valor, vencimento = null }) =>
  rpc('escola_lancar_cobranca', { p_aluno: alunoId, p_tipo: tipo, p_descricao: descricao, p_valor: Number(valor), ...(vencimento ? { p_vencimento: vencimento } : {}) });
export const isentarCobranca = (id, motivo) => rpc('escola_isentar_cobranca', { p_cobranca: id, p_motivo: motivo });
export const aplicarMultas = () => rpc('escola_aplicar_multas', {});

// ---------------------------------------------------------------------------------------------------------------
// Notas, pautas, aulas e faltas
// ---------------------------------------------------------------------------------------------------------------

/** As notas já lançadas de uma turma, disciplina e trimestre: { [matricula_id]: { mac, npp, npt, observacao } }. */
export async function notasLancadas(turmaId, disciplinaId, trimestre) {
  const linhas = await todas(() => supabase.from('notas').select('matricula_id, mac, npp, npt, observacao, matricula:matriculas!inner(turma_id)')
    .eq('disciplina_id', disciplinaId).eq('trimestre', trimestre).eq('matricula.turma_id', turmaId));
  return Object.fromEntries(linhas.map((n) => [n.matricula_id, { mac: n.mac, npp: n.npp, npt: n.npt, observacao: n.observacao }]));
}

/** Os exames já lançados de uma turma e disciplina: { [matricula_id]: nota }. */
export async function examesLancados(turmaId, disciplinaId) {
  const linhas = await todas(() => supabase.from('exames').select('matricula_id, nota, matricula:matriculas!inner(turma_id)')
    .eq('disciplina_id', disciplinaId).eq('matricula.turma_id', turmaId));
  return Object.fromEntries(linhas.map((e) => [e.matricula_id, e.nota]));
}

export const lancarNotas = (turmaId, disciplinaId, trimestre, notas) =>
  rpc('escola_lancar_notas', { p_turma: turmaId, p_disciplina: disciplinaId, p_trimestre: trimestre, p_notas: notas });
export const lancarExames = (turmaId, disciplinaId, notas) =>
  rpc('escola_lancar_exames', { p_turma: turmaId, p_disciplina: disciplinaId, p_notas: notas });

export const pauta = (turmaId, trimestre = null) => rpc('escola_pauta', { p_turma: turmaId, p_trimestre: trimestre });

/** O exame de recurso (migração 20261211090000): `[{ matricula_id, nota }]`, nota null apaga. */
export const lancarRecursos = (turmaId, disciplinaId, notas) =>
  rpc('escola_lancar_recursos', { p_turma: turmaId, p_disciplina: disciplinaId, p_notas: notas });
export const boletim = (matriculaId) => rpc('escola_boletim', { p_matricula: matriculaId });
export const fecharTurma = (turmaId) => rpc('escola_fechar_turma', { p_turma: turmaId });

export const registarAula = ({ turmaId, disciplinaId, data, tempo, sumario, presencas = [] }) =>
  rpc('escola_registar_aula', {
    p_turma: turmaId, p_disciplina: disciplinaId, p_data: data, p_tempo: Number(tempo), p_sumario: sumario || '', p_presencas: presencas,
  });
export const justificarFalta = (aulaId, matriculaId, justificacao) =>
  rpc('escola_justificar_falta', { p_aula: aulaId, p_matricula: matriculaId, p_justificacao: justificacao });

/** As aulas de uma turma (mais recentes primeiro), com as faltas de cada uma. */
export async function aulasDaTurma(turmaId, { limite = 60 } = {}) {
  return dados(await supabase.from('aulas')
    .select('*, disciplina:disciplinas(id, nome), presencas(matricula_id, estado, justificacao)')
    .eq('turma_id', turmaId).order('data', { ascending: false }).order('tempo', { ascending: false }).limit(limite));
}

// ---------------------------------------------------------------------------------------------------------------
// A área de cada conta
// ---------------------------------------------------------------------------------------------------------------

/** O que esta conta é na escola: { ano_lectivo, equipa, professor, aluno, educandos }. */
export const minhaArea = () => rpc('escola_minha_area');

export { temAreaNaEscola } from '@/lib/escola';

// ---------------------------------------------------------------------------------------------------------------
// O portal da família (Fase C, migração 20261209090000_portal_da_familia)
// ---------------------------------------------------------------------------------------------------------------

/** Tudo de um aluno para o portal: { aluno, matricula, professores, assiduidade, percurso, avisos }. */
export const portalDoAluno = (alunoId) => rpc('escola_portal', { p_aluno: alunoId });

/** O encarregado pede a justificação de uma falta; o director de turma recebe-a no sino. */
export const pedirJustificacao = (aulaId, matriculaId, texto) =>
  rpc('escola_pedir_justificacao', { p_aula: aulaId, p_matricula: matriculaId, p_texto: texto });

/** O director de turma (ou a secretaria, ou a área pedagógica) aceita ou recusa um pedido; recusar pede o porquê. */
export const responderJustificacao = (aulaId, matriculaId, aceitar, resposta = '') =>
  rpc('escola_responder_justificacao', { p_aula: aulaId, p_matricula: matriculaId, p_aceitar: aceitar, p_resposta: resposta });

/** O encarregado liga ou desliga os avisos da escola (propinas, notas, faltas). */
export const osMeusAvisos = (recebe) => rpc('escola_os_meus_avisos', { p_recebe: recebe });

/**
 * Os pedidos de justificação à espera de resposta dos alunos de uma turma (pelas matrículas), os mais antigos primeiro,
 * com o dia, o tempo e a disciplina da aula (pela falta: presencas → aulas), mesmo que a aula já seja antiga.
 */
export async function pedidosDeJustificacao(matriculaIds = []) {
  if (!matriculaIds.length) return [];
  return todas(() => supabase.from('escola_justificacoes')
    .select('aula_id, matricula_id, texto, pedido_em, presenca:presencas(aula:aulas(data, tempo, disciplina:disciplinas(nome)))')
    .in('matricula_id', matriculaIds)
    .eq('estado', 'pendente')
    .order('pedido_em'));
}

// ---------------------------------------------------------------------------------------------------------------
// Pré-inscrições do site (migração 20261206120000_escola_pre_inscricoes)
// ---------------------------------------------------------------------------------------------------------------

/** As pré-inscrições, das mais recentes para as mais antigas (a secretaria e a direcção lêem). */
export const preInscricoes = async () =>
  todas(() => supabase.from('escola_pre_inscricoes').select('*').order('created', { ascending: false }));

/** Muda o estado (pendente, contactada, aceite, recusada, desistiu) e, se vier, a nota interna. */
export const tratarPreInscricao = (id, estado, nota = null) =>
  rpc('escola_pre_inscricao_tratar', { p_id: id, p_estado: estado, p_nota: nota });

/** Passa a pré-inscrição a aluno, com o encarregado. Devolve o id do aluno. */
export const converterPreInscricao = (id) => rpc('escola_pre_inscricao_converter', { p_id: id });

/** A direcção apaga uma pré-inscrição recusada ou desistida (dados de menores: não se guardam sem razão). */
export async function apagarPreInscricao(id) {
  const apagadas = dados(await supabase.from('escola_pre_inscricoes').delete().eq('id', id).select('id'));
  if (!apagadas?.length) throw new Error('Só a direcção apaga, e só as pré-inscrições recusadas ou desistidas.');
}

/** Um aluno pelo id (para abrir a ficha logo a seguir a converter uma pré-inscrição). */
export const alunoPorId = async (id) => dados(await supabase.from('alunos').select('*').eq('id', id).single());

// ---------------------------------------------------------------------------------------------------------------
// Avisos aos encarregados (migração 20261206150000_escola_avisos)
// ---------------------------------------------------------------------------------------------------------------

/** Os avisos dos últimos `dias` dias, dos mais recentes para os mais antigos, com o aluno e o encarregado. */
export async function avisosAosEncarregados({ dias = 30 } = {}) {
  const desde = new Date(Date.now() - dias * 24 * 3600 * 1000).toISOString();
  return todas(() => supabase.from('escola_avisos')
    .select('id, tipo, titulo, texto, link, criado, enviado_em, canais, erro, aluno:alunos(id, nome, numero_processo), encarregado:encarregados(id, nome, telefone, email, profile_id, recebe_avisos)')
    .gte('criado', desde)
    .order('criado', { ascending: false }));
}

/** A direcção prepara já os avisos de hoje: 'propinas', 'faltas' ou 'trabalhos'. Devolve quantos ficaram por enviar. */
export const gerarAvisos = (tipo) => rpc('escola_gerar_avisos', { p_tipo: tipo });

// ---------------------------------------------------------------------------------------------------------------
// O estado da escola (migração 20261214090000_estado_da_escola)
// ---------------------------------------------------------------------------------------------------------------

/** O que está configurado e o que falta em cada módulo, e a ligação ao KanGest (sem ano: o activo). */
export const estadoDaEscola = (anoId = null) => rpc('escola_estado', { p_ano: anoId || null });

// ---------------------------------------------------------------------------------------------------------------
// A sala de aula (Fase D, migração 20261219100000_escola_sala_de_aula)
// ---------------------------------------------------------------------------------------------------------------

const BUCKET_DA_SALA = 'sala-de-aula';

/**
 * A sala de uma turma: { turma_id, pode_publicar: [disciplina_id], alunos, publicacoes: […] }. Com o aluno (o próprio
 * ou o encarregado), cada trabalho traz a entrega dele; ao professor, as contas das entregas.
 */
export const salaDaTurma = (turmaId, alunoId = null) => rpc('escola_sala', { p_turma: turmaId, p_aluno: alunoId || null });

/** Publica (sem id) ou altera um trabalho, um material ou um aviso. Devolve o id. */
export const publicarNaSala = ({ id = null, turmaId, disciplinaId, tipo, titulo, texto = '', anexos = [], prazo = null, pontos = null, fixada = false }) =>
  rpc('escola_sala_publicar', {
    p_id: id, p_turma: turmaId, p_disciplina: disciplinaId, p_tipo: tipo, p_titulo: titulo, p_texto: texto,
    p_anexos: anexos, p_prazo: tipo === 'trabalho' ? prazo : null, p_pontos: tipo === 'trabalho' && pontos ? Number(pontos) : null,
    p_fixada: !!fixada,
  });

export const arquivarNaSala = (id, arquivada = true) => rpc('escola_sala_arquivar', { p_id: id, p_arquivada: arquivada });

/** Apaga uma publicação sem entregas e tira do Storage os ficheiros do professor que ela tinha. */
export async function apagarDaSala(id) {
  const caminhos = await rpc('escola_sala_apagar', { p_id: id });
  if (caminhos?.length) await supabase.storage.from(BUCKET_DA_SALA).remove(caminhos).catch(() => null);
  return caminhos || [];
}

/** O aluno (ou o encarregado) guarda a resposta em rascunho (entregar falso) ou entrega-a. Devolve a entrega. */
export const entregarNaSala = ({ publicacaoId, alunoId, texto = '', anexos = [], entregar = true }) =>
  rpc('escola_sala_entregar', { p_publicacao: publicacaoId, p_aluno: alunoId, p_texto: texto, p_anexos: anexos, p_entregar: entregar });

/** O professor corrige (nota até aos pontos e comentário) ou pede para refazer (com o comentário a dizer o quê). */
export const corrigirNaSala = ({ publicacaoId, matriculaId, nota = null, comentario = '', refazer = false }) =>
  rpc('escola_sala_corrigir', {
    p_publicacao: publicacaoId, p_matricula: matriculaId,
    p_nota: nota === '' || nota === null || nota === undefined ? null : Number(String(nota).replace(',', '.')),
    p_comentario: comentario, p_refazer: refazer,
  });

/** As entregas de um trabalho, aluno a aluno (também os que não entregaram). */
export const entregasDoTrabalho = (publicacaoId) => rpc('escola_sala_entregas', { p_publicacao: publicacaoId });

/** Os trabalhos por entregar de um aluno, para o resumo do portal. */
export const trabalhosPendentes = (alunoId) => rpc('escola_sala_pendentes', { p_aluno: alunoId });

/** Envia um ficheiro para a sala (o caminho diz de quem é: lib/salaDeAula.js#caminhoDoFicheiro). */
export async function enviarFicheiroDaSala(caminho, ficheiro, tipo) {
  const { error } = await supabase.storage.from(BUCKET_DA_SALA).upload(caminho, ficheiro, {
    contentType: tipo || ficheiro.type || undefined,
    upsert: false,
  });
  if (error) {
    const recusado = /row-level security|unauthorized|403/i.test(error.message || '');
    throw new Error(recusado ? 'Sem permissão para enviar ficheiros para esta turma.' : error.message || 'Não foi possível enviar o ficheiro.');
  }
  return caminho;
}

/** Tira da sala ficheiros que já não servem (um anexo retirado antes de gravar). Não falha. */
export async function tirarFicheirosDaSala(caminhos = []) {
  if (!caminhos.length) return;
  await supabase.storage.from(BUCKET_DA_SALA).remove(caminhos).catch(() => null);
}

/** Uma ligação temporária (1 hora) para abrir um ficheiro da sala: o bucket é privado. */
export async function abrirFicheiroDaSala(caminho) {
  const { data, error } = await supabase.storage.from(BUCKET_DA_SALA).createSignedUrl(caminho, 3600);
  if (error || !data?.signedUrl) throw new Error('Não foi possível abrir o ficheiro (sem acesso, ou já não existe).');
  return data.signedUrl;
}
