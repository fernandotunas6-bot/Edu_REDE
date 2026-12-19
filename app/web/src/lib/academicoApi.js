// REDE — anos lectivos, turmas, alunos, encarregados e matrículas (migração
// alunos_turmas_matriculas).
//
// Todas as consultas levam a escola da sessão (`useEscola().escola.id`) como filtro. Não é isso que
// protege: a RLS só devolve e só aceita linhas das escolas da pessoa, e as chaves compostas impedem
// ligar dados de escolas diferentes.
import { supabase } from '@/lib/supabaseClient';

const NOME_ANO = /^[0-9]{4}(\/[0-9]{4})?$/;

/** Sugestão para o ano lectivo que começa em `data` (Setembro em diante: este ano/o seguinte). */
export function sugerirAnoLectivo(data = new Date()) {
  const y = data.getFullYear();
  const inicio = data.getMonth() >= 7 ? y : y - 1;
  return { nome: `${inicio}/${inicio + 1}`, inicio: `${inicio}-09-01`, fim: `${inicio + 1}-07-31` };
}

export function validarAnoLectivo({ nome, inicio, fim }) {
  if (!NOME_ANO.test(String(nome || '').trim())) return 'O nome é o ano, por exemplo 2026/2027.';
  if (!inicio || !fim) return 'Indique o início e o fim.';
  if (fim <= inicio) return 'O fim tem de ser depois do início.';
  return null;
}

export function validarTurma({ nome, classe }) {
  if (!String(nome || '').trim()) return 'Dê um nome à turma, por exemplo «7.ª A».';
  if (!String(classe || '').trim()) return 'Indique a classe, por exemplo «7.ª».';
  return null;
}

export function validarAluno({ nome }) {
  if (String(nome || '').trim().length < 2) return 'Escreva o nome do aluno.';
  return null;
}

const ok = ({ data, error }) => { if (error) throw error; return data; };

export async function listarAnosLectivos(escolaId, client = supabase) {
  return ok(await client.from('anos_lectivos').select('*').eq('escola_id', escolaId).order('inicio', { ascending: false })) || [];
}

export async function criarAnoLectivo(escolaId, ano, client = supabase) {
  const { nome, inicio, fim, corrente = false } = ano;
  return ok(await client.from('anos_lectivos').insert({ escola_id: escolaId, nome: nome.trim(), inicio, fim, corrente }).select().single());
}

export async function listarTurmas(escolaId, anoLectivoId, client = supabase) {
  // matriculas tem duas chaves para turmas (escola e ano lectivo): diz-se qual, senão o PostgREST
  // recusa a consulta por ambígua. Conta só as matrículas activas.
  let consulta = client.from('turmas')
    .select('*, matriculas!matriculas_turma_id_escola_id_fkey(count)')
    .eq('escola_id', escolaId)
    .eq('matriculas.estado', 'activa');
  if (anoLectivoId) consulta = consulta.eq('ano_lectivo_id', anoLectivoId);
  return ok(await consulta.order('classe').order('nome')) || [];
}

export async function criarTurma(escolaId, turma, client = supabase) {
  const { anoLectivoId, nome, classe, turno = 'manha', sala = null, capacidade = null } = turma;
  return ok(await client.from('turmas').insert({
    escola_id: escolaId, ano_lectivo_id: anoLectivoId, nome: nome.trim(), classe: classe.trim(), turno, sala, capacidade,
  }).select().single());
}

/** Procura por nome ou número (sem distinguir maiúsculas). */
export async function listarAlunos(escolaId, { procura = '', limite = 50 } = {}, client = supabase) {
  let consulta = client.from('alunos')
    .select('*, aluno_encarregados(*), matriculas(id, estado, turma_id, ano_lectivo_id, numero_na_turma)')
    .eq('escola_id', escolaId);
  const termo = procura.trim().replace(/[%,()]/g, ' ');
  if (termo) consulta = consulta.or(`nome.ilike.%${termo}%,numero.ilike.%${termo}%`);
  return ok(await consulta.order('nome').limit(limite)) || [];
}

export async function criarAluno(escolaId, aluno, client = supabase) {
  const { nome, numero = null, data_nascimento = null, genero = null, telefone = null } = aluno;
  return ok(await client.from('alunos').insert({
    escola_id: escolaId, nome: nome.trim(), numero: numero?.trim() || null, data_nascimento: data_nascimento || null, genero: genero || null, telefone,
  }).select().single());
}

export function validarEncarregado({ nome, email }) {
  if (String(nome || '').trim().length < 2) return 'Escreva o nome do encarregado.';
  if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(String(email).trim())) return 'O email não parece certo.';
  return null;
}

export async function criarEncarregado(escolaId, alunoId, enc, client = supabase) {
  const { nome, parentesco = null, telefone = null, email = null, principal = false } = enc;
  return ok(await client.from('aluno_encarregados').insert({
    escola_id: escolaId, aluno_id: alunoId, nome: nome.trim(), parentesco: parentesco?.trim() || null,
    telefone: telefone?.trim() || null, email: email?.trim() || null, principal,
  }).select().single());
}

/** A matrícula activa do aluno no ano lectivo, ou null. */
export function matriculaActiva(aluno, anoLectivoId) {
  return (aluno?.matriculas || []).find((m) => m.estado === 'activa' && m.ano_lectivo_id === anoLectivoId) || null;
}

/** O número de alunos activos de uma turma, como vem de listarTurmas. */
export const alunosNaTurma = (turma) => turma?.matriculas?.[0]?.count ?? 0;

export async function matricular(escolaId, { alunoId, turmaId, anoLectivoId, numeroNaTurma = null }, client = supabase) {
  return ok(await client.from('matriculas').insert({
    escola_id: escolaId, aluno_id: alunoId, turma_id: turmaId, ano_lectivo_id: anoLectivoId, numero_na_turma: numeroNaTurma,
  }).select().single());
}

/** Só os campos que o ecrã edita; o resto (escola, conta) não muda por aqui. */
const CAMPOS_ALUNO = ['nome', 'numero', 'data_nascimento', 'genero', 'telefone', 'morada', 'documento', 'activo'];
const CAMPOS_TURMA = ['nome', 'classe', 'turno', 'sala', 'capacidade', 'director_turma'];
const so = (obj, campos) => Object.fromEntries(Object.entries(obj).filter(([k]) => campos.includes(k)));
const umaLinha = (data, msg) => { if (!data?.length) throw new Error(msg); return data[0]; };

export async function actualizarAluno(alunoId, campos, client = supabase) {
  const limpo = so(campos, CAMPOS_ALUNO);
  for (const k of ['numero', 'telefone', 'morada', 'documento', 'data_nascimento', 'genero']) {
    if (k in limpo && typeof limpo[k] === 'string') limpo[k] = limpo[k].trim() || null;
  }
  if ('nome' in limpo) limpo.nome = String(limpo.nome).trim();
  return umaLinha(ok(await client.from('alunos').update(limpo).eq('id', alunoId).select()), 'Não foi possível mudar este aluno.');
}

export async function actualizarTurma(turmaId, campos, client = supabase) {
  return umaLinha(ok(await client.from('turmas').update(so(campos, CAMPOS_TURMA)).eq('id', turmaId).select()), 'Não foi possível mudar esta turma.');
}

export async function apagarTurma(turmaId, client = supabase) {
  umaLinha(ok(await client.from('turmas').delete().eq('id', turmaId).select('id')), 'Não foi possível apagar esta turma.');
}

export async function anularMatricula(matriculaId, client = supabase) {
  return umaLinha(ok(await client.from('matriculas').update({ estado: 'anulada' }).eq('id', matriculaId).eq('estado', 'activa').select()),
    'Esta matrícula já não está activa.');
}

/** Fecha a matrícula activa e abre outra na turma nova, de uma vez (public.mudar_de_turma). */
export async function mudarDeTurma(matriculaId, turmaId, client = supabase) {
  return ok(await client.rpc('mudar_de_turma', { p_matricula: matriculaId, p_turma: turmaId }));
}

/** A mensagem que se mostra para os erros da base de dados deste módulo. */
export function mensagemAcademica(err) {
  const m = String(err?.message || '');
  if (/matriculas_uma_activa_por_ano/.test(m)) return 'Este aluno já tem uma matrícula activa neste ano lectivo.';
  if (/matriculas_numero_na_turma/.test(m)) return 'Esse número já está a ser usado nesta turma.';
  if (/anos_lectivos_um_corrente/.test(m)) return 'Já há um ano lectivo corrente nesta escola.';
  if (/anos_lectivos_escola_id_nome_key/.test(m)) return 'Já existe um ano lectivo com esse nome.';
  if (/turmas_ano_lectivo_id_nome_key/.test(m)) return 'Já existe uma turma com esse nome neste ano lectivo.';
  if (/alunos_escola_id_numero_key/.test(m)) return 'Já existe um aluno com esse número nesta escola.';
  if (/row-level security|permission denied/i.test(m)) return 'Não tem permissão para isso nesta escola.';
  if (/tem alunos matriculados|já está nessa turma|Só uma matrícula activa|desta escola e do mesmo ano|não encontrada/.test(m)) return m;
  if (/foreign key/i.test(m)) return 'Esses dados não pertencem a esta escola.';
  return m || 'Algo correu mal. Tente outra vez.';
}
