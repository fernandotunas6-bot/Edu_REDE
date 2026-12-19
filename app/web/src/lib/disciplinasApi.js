// REDE — disciplinas e quem as lecciona em cada turma (migração disciplinas_e_leccionacao).
//
// Como no academicoApi, a escola vai em cada consulta como filtro, mas quem protege é a RLS: as
// disciplinas e a leccionação vêem-se na escola da pessoa e mudam-se com `gerir_turmas`; a base de
// dados recusa um professor que não seja da equipa da escola.
import { supabase } from '@/lib/supabaseClient';

const ok = ({ data, error }) => { if (error) throw error; return data; };
const umaLinha = (data, msg) => { if (!data?.length) throw new Error(msg); return data[0]; };
const textoOuNull = (v) => (typeof v === 'string' ? v.trim() || null : v ?? null);

export function validarDisciplina({ nome, sigla }) {
  const n = String(nome || '').trim();
  if (n.length < 2 || n.length > 80) return 'Escreva o nome da disciplina (2 a 80 letras).';
  if (sigla && String(sigla).trim().length > 10) return 'A sigla tem no máximo 10 letras.';
  return null;
}

export function validarCarga(carga) {
  if (carga === '' || carga === null || carga === undefined) return null;
  const n = Number(carga);
  if (!Number.isInteger(n) || n < 1 || n > 40) return 'A carga horária é um número de 1 a 40 tempos por semana.';
  return null;
}

export async function listarDisciplinas(escolaId, client = supabase) {
  return ok(await client.from('disciplinas').select('*').eq('escola_id', escolaId).order('nome')) || [];
}

export async function criarDisciplina(escolaId, { nome, sigla }, client = supabase) {
  return ok(await client.from('disciplinas')
    .insert({ escola_id: escolaId, nome: String(nome).trim(), sigla: textoOuNull(sigla) })
    .select().single());
}

export async function actualizarDisciplina(disciplinaId, campos, client = supabase) {
  const limpo = {};
  if ('nome' in campos) limpo.nome = String(campos.nome).trim();
  if ('sigla' in campos) limpo.sigla = textoOuNull(campos.sigla);
  if ('activa' in campos) limpo.activa = !!campos.activa;
  return umaLinha(ok(await client.from('disciplinas').update(limpo).eq('id', disciplinaId).select()),
    'Não foi possível mudar esta disciplina.');
}

export async function apagarDisciplina(disciplinaId, client = supabase) {
  umaLinha(ok(await client.from('disciplinas').delete().eq('id', disciplinaId).select('id')), 'Não foi possível apagar esta disciplina.');
}

/** As disciplinas das turmas de um ano lectivo, com o nome da disciplina e da turma. */
export async function listarLeccionacao(escolaId, anoLectivoId, client = supabase) {
  if (!anoLectivoId) return [];
  return ok(await client.from('turma_disciplinas')
    .select('*, disciplinas(nome, sigla), turmas!inner(nome, classe, ano_lectivo_id)')
    .eq('escola_id', escolaId)
    .eq('turmas.ano_lectivo_id', anoLectivoId)) || [];
}

/** O que a pessoa da sessão lecciona (todas as escolas e anos; filtra-se no ecrã). */
export async function minhasDisciplinas(userId, escolaId, client = supabase) {
  if (!userId) return [];
  return ok(await client.from('turma_disciplinas')
    .select('*, disciplinas(nome, sigla), turmas!inner(nome, classe, turno, ano_lectivo_id)')
    .eq('escola_id', escolaId)
    .eq('professor_id', userId)) || [];
}

export async function juntarDisciplinaATurma(escolaId, { turmaId, disciplinaId, professorId = null, carga = null }, client = supabase) {
  return ok(await client.from('turma_disciplinas').insert({
    escola_id: escolaId, turma_id: turmaId, disciplina_id: disciplinaId,
    professor_id: professorId || null, carga_horaria: carga === '' || carga === null ? null : Number(carga),
  }).select().single());
}

export async function mudarLeccionacao(id, { professorId, carga }, client = supabase) {
  const campos = {};
  if (professorId !== undefined) campos.professor_id = professorId || null;
  if (carga !== undefined) campos.carga_horaria = carga === '' || carga === null ? null : Number(carga);
  return umaLinha(ok(await client.from('turma_disciplinas').update(campos).eq('id', id).select()),
    'Não foi possível mudar esta atribuição.');
}

export async function tirarDisciplinaDaTurma(id, client = supabase) {
  umaLinha(ok(await client.from('turma_disciplinas').delete().eq('id', id).select('id')), 'Não foi possível tirar a disciplina da turma.');
}

/** Quem pode leccionar (professores e direcção), com nome; só para quem tem `gerir_turmas`. */
export async function listarProfessores(escolaId, client = supabase) {
  return ok(await client.rpc('professores_da_escola', { p_escola: escolaId })) || [];
}

export function mensagemDisciplinas(err) {
  const m = String(err?.message || '');
  if (/disciplinas_nome_unico/.test(m)) return 'Já existe uma disciplina com esse nome nesta escola.';
  if (/turma_disciplinas_turma_id_disciplina_id_key/.test(m)) return 'Essa disciplina já está nesta turma.';
  if (/não é da equipa desta escola/.test(m)) return 'Essa pessoa não é da equipa desta escola.';
  if (/check constraint/i.test(m)) return 'Algum valor está fora dos limites.';
  if (/row-level security|permission denied/i.test(m)) return 'Não tem permissão para isso nesta escola.';
  if (/foreign key/i.test(m)) return 'Esses dados não pertencem a esta escola.';
  return m || 'Algo correu mal. Tente outra vez.';
}
