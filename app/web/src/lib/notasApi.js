// REDE — períodos, avaliações, notas e pautas (migração notas_e_pautas).
//
// Quem vê e quem lança é decidido pela RLS: o professor só lança na disciplina que lecciona, a
// família só vê o que foi publicado, e com o período fechado nada muda. As médias calculam-se aqui,
// sobre as notas que a pessoa pode ver.
import { supabase } from '@/lib/supabaseClient';

const ok = ({ data, error }) => { if (error) throw error; return data; };
const umaLinha = (data, msg) => { if (!data?.length) throw new Error(msg); return data[0]; };

export const TIPOS_AVALIACAO = { teste: 'Teste', trabalho: 'Trabalho', oral: 'Oral', exame: 'Exame', outro: 'Outro' };
export const ESCALAS = [20, 10, 100];
export const TRIMESTRES = ['1.º Trimestre', '2.º Trimestre', '3.º Trimestre'];

// --- Cálculos -----------------------------------------------------------------------------------------

const arred = (n) => Math.round(n * 10) / 10;

/**
 * Média ponderada de um aluno num conjunto de avaliações, na escala de 0 a 20. As faltas e as
 * avaliações sem nota ficam de fora (não contam como zero). Sem nenhuma nota: null.
 */
export function mediaPonderada(avaliacoes, notasDoAluno) {
  let soma = 0;
  let pesos = 0;
  for (const av of avaliacoes) {
    const n = notasDoAluno.find((x) => x.avaliacao_id === av.id);
    if (!n || n.falta || n.valor === null || n.valor === undefined) continue;
    const peso = Number(av.peso) || 1;
    soma += (Number(n.valor) / (Number(av.escala) || 20)) * 20 * peso;
    pesos += peso;
  }
  return pesos ? arred(soma / pesos) : null;
}

/** Positiva em Angola e em Portugal: 10 ou mais em 20. */
export const positiva = (media) => media !== null && media >= 10;

/**
 * A pauta de uma turma num período: uma linha por aluno, com a média de cada disciplina e a média
 * geral (das disciplinas com nota).
 */
export function calcularPauta(alunos, leccionacoes, avaliacoes, notas) {
  return alunos.map((aluno) => {
    const doAluno = notas.filter((n) => n.aluno_id === aluno.id);
    const medias = {};
    for (const l of leccionacoes) {
      medias[l.id] = mediaPonderada(avaliacoes.filter((a) => a.turma_disciplina_id === l.id), doAluno);
    }
    const comNota = Object.values(medias).filter((m) => m !== null);
    const geral = comNota.length ? arred(comNota.reduce((s, m) => s + m, 0) / comNota.length) : null;
    const negativas = comNota.filter((m) => !positiva(m)).length;
    return { aluno, medias, geral, negativas };
  });
}

/** Validação de uma nota escrita no ecrã: '' (sem nota), 'F' (falta) ou um número na escala. */
export function lerNota(texto, escala = 20) {
  const t = String(texto ?? '').trim().replace(',', '.');
  if (!t) return { vazio: true };
  if (/^f(alta)?$/i.test(t)) return { falta: true, valor: null };
  const n = Number(t);
  if (!Number.isFinite(n) || n < 0 || n > escala) return { erro: `A nota vai de 0 a ${escala}.` };
  if (Math.round(n * 100) !== n * 100) return { erro: 'No máximo duas casas decimais.' };
  return { valor: n, falta: false };
}

export function validarAvaliacao({ nome, peso, escala }) {
  const n = String(nome || '').trim();
  if (n.length < 2 || n.length > 80) return 'Dê um nome à avaliação (2 a 80 letras).';
  const p = Number(peso);
  if (!(p > 0 && p <= 10)) return 'O peso vai de 0,1 a 10.';
  if (!ESCALAS.includes(Number(escala))) return 'A escala é 10, 20 ou 100.';
  return null;
}

/**
 * O boletim de um aluno no ano: para cada disciplina da turma, a média de cada período, a média
 * anual (a das médias dos períodos com nota) e as avaliações com a nota do aluno; e a média geral
 * de cada período e do ano. Só entra o que a pessoa pode ver (à família, o publicado).
 */
export function calcularBoletim(alunoId, leccionacoes, periodos, avaliacoes, notas) {
  const doAluno = notas.filter((n) => n.aluno_id === alunoId);
  const media = (xs) => {
    const v = xs.filter((m) => m !== null && m !== undefined);
    return v.length ? arred(v.reduce((s, m) => s + m, 0) / v.length) : null;
  };
  const disciplinas = leccionacoes.map((l) => {
    const daDisciplina = avaliacoes.filter((a) => a.turma_disciplina_id === l.id);
    const porPeriodo = Object.fromEntries(periodos.map((p) => [p.id, mediaPonderada(daDisciplina.filter((a) => a.periodo_id === p.id), doAluno)]));
    return {
      id: l.id,
      nome: l.disciplinas?.nome || '',
      sigla: l.disciplinas?.sigla || '',
      porPeriodo,
      anual: media(Object.values(porPeriodo)),
      avaliacoes: daDisciplina.map((a) => ({ ...a, nota: doAluno.find((n) => n.avaliacao_id === a.id) || null })),
    };
  }).sort((a, b) => a.nome.localeCompare(b.nome, 'pt'));
  const geralPorPeriodo = Object.fromEntries(periodos.map((p) => [p.id, media(disciplinas.map((d) => d.porPeriodo[p.id]))]));
  return { disciplinas, geralPorPeriodo, geralAnual: media(disciplinas.map((d) => d.anual)) };
}

// --- Períodos -----------------------------------------------------------------------------------------

export async function listarPeriodos(escolaId, anoLectivoId, client = supabase) {
  if (!anoLectivoId) return [];
  return ok(await client.from('periodos').select('*').eq('escola_id', escolaId).eq('ano_lectivo_id', anoLectivoId).order('ordem')) || [];
}

/** Os três trimestres do ano lectivo, de uma vez. */
export async function criarTrimestres(escolaId, anoLectivoId, client = supabase) {
  return ok(await client.from('periodos')
    .insert(TRIMESTRES.map((nome, i) => ({ escola_id: escolaId, ano_lectivo_id: anoLectivoId, nome, ordem: i + 1 })))
    .select()) || [];
}

export async function fecharPeriodo(periodoId, fechado, client = supabase) {
  return umaLinha(ok(await client.from('periodos').update({ fechado: !!fechado }).eq('id', periodoId).select()),
    'Não foi possível mudar este período.');
}

// --- Avaliações ---------------------------------------------------------------------------------------

export async function listarAvaliacoes(escolaId, { leccionacaoIds, periodoId }, client = supabase) {
  if (!leccionacaoIds?.length || !periodoId) return [];
  return ok(await client.from('avaliacoes').select('*')
    .eq('escola_id', escolaId).eq('periodo_id', periodoId).in('turma_disciplina_id', leccionacaoIds)
    .order('data', { ascending: true, nullsFirst: false }).order('created_at')) || [];
}

/** Todas as avaliações (de todos os períodos) de umas disciplinas na turma. */
export async function avaliacoesDasDisciplinas(escolaId, leccionacaoIds, client = supabase) {
  if (!leccionacaoIds?.length) return [];
  return ok(await client.from('avaliacoes').select('*')
    .eq('escola_id', escolaId).in('turma_disciplina_id', leccionacaoIds)
    .order('data', { ascending: true, nullsFirst: false }).order('created_at')) || [];
}

export async function criarAvaliacao(escolaId, { leccionacaoId, periodoId, nome, tipo = 'teste', peso = 1, escala = 20, data = null }, client = supabase) {
  return ok(await client.from('avaliacoes').insert({
    escola_id: escolaId, turma_disciplina_id: leccionacaoId, periodo_id: periodoId, nome: String(nome).trim(),
    tipo, peso: Number(peso), escala: Number(escala), data: data || null,
  }).select().single());
}

export async function publicarAvaliacao(avaliacaoId, publicada, client = supabase) {
  return umaLinha(ok(await client.from('avaliacoes').update({ publicada: !!publicada }).eq('id', avaliacaoId).select()),
    'Não foi possível mudar esta avaliação.');
}

export async function apagarAvaliacao(avaliacaoId, client = supabase) {
  umaLinha(ok(await client.from('avaliacoes').delete().eq('id', avaliacaoId).select('id')), 'Não foi possível apagar esta avaliação.');
}

// --- Notas --------------------------------------------------------------------------------------------

export async function listarNotas(escolaId, avaliacaoIds, client = supabase) {
  if (!avaliacaoIds?.length) return [];
  return ok(await client.from('notas').select('*').eq('escola_id', escolaId).in('avaliacao_id', avaliacaoIds)) || [];
}

/**
 * Guarda as notas de uma avaliação escritas no ecrã: `linhas` é { alunoId: texto }. As vazias que
 * já tinham nota são apagadas; as outras gravam-se de uma vez (upsert por avaliação e aluno).
 * Devolve { gravadas, apagadas } ou lança o primeiro erro de validação.
 */
export async function guardarNotas(escolaId, avaliacao, linhas, notasActuais, client = supabase) {
  const gravar = [];
  const apagar = [];
  for (const [alunoId, texto] of Object.entries(linhas)) {
    const lida = lerNota(texto, avaliacao.escala);
    if (lida.erro) throw new Error(lida.erro);
    const actual = notasActuais.find((n) => n.aluno_id === alunoId && n.avaliacao_id === avaliacao.id);
    if (lida.vazio) {
      if (actual) apagar.push(actual.id);
      continue;
    }
    const igual = actual && !!actual.falta === lida.falta && (lida.falta || Number(actual.valor) === lida.valor);
    if (igual) continue;
    gravar.push({ escola_id: escolaId, avaliacao_id: avaliacao.id, aluno_id: alunoId, valor: lida.valor, falta: lida.falta });
  }
  if (gravar.length) ok(await client.from('notas').upsert(gravar, { onConflict: 'avaliacao_id,aluno_id' }).select('id'));
  if (apagar.length) ok(await client.from('notas').delete().in('id', apagar).select('id'));
  return { gravadas: gravar.length, apagadas: apagar.length };
}

/** Os alunos com matrícula activa na turma, pelo número na turma e depois pelo nome. */
export async function alunosDaTurma(escolaId, turmaId, client = supabase) {
  if (!turmaId) return [];
  const linhas = ok(await client.from('matriculas')
    .select('numero_na_turma, alunos!matriculas_aluno_id_escola_id_fkey(id, nome, numero)')
    .eq('escola_id', escolaId).eq('turma_id', turmaId).eq('estado', 'activa')) || [];
  return linhas
    .filter((l) => l.alunos)
    .map((l) => ({ ...l.alunos, numero_na_turma: l.numero_na_turma }))
    .sort((a, b) => (a.numero_na_turma ?? 999) - (b.numero_na_turma ?? 999) || a.nome.localeCompare(b.nome, 'pt'));
}

export function mensagemNotas(err) {
  const m = String(err?.message || '');
  if (/período está fechado|Há notas lançadas|passa a escala|não está matriculado|mesmo ano lectivo|A nota vai de|casas decimais/.test(m)) return m;
  if (/periodos_ano_lectivo_id_ordem_key/.test(m)) return 'Esse período já existe neste ano lectivo.';
  if (/row-level security|permission denied/i.test(m)) return 'Não tem permissão para isso nesta turma.';
  if (/foreign key/i.test(m)) return 'Esses dados não pertencem a esta escola.';
  return m || 'Algo correu mal. Tente outra vez.';
}
