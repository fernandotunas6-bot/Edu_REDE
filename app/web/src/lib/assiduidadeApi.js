// REDE — assiduidade: a chamada do professor, as faltas do aluno e as justificações (migração assiduidade).
//
// A escola vai em cada consulta como filtro, mas quem protege é a RLS: o professor marca faltas só nas
// disciplinas que lecciona; a família vê as do seu educando e pede a justificação (RPC
// pedir_justificacao); o director de turma, a secretaria (gerir_alunos) e a direcção decidem-na
// (decidir_justificacao). A base de dados recusa faltas no futuro e alunos que não estão na turma.
import { supabase } from '@/lib/supabaseClient';

const ok = ({ data, error }) => { if (error) throw error; return data; };

export const TIPOS_FALTA = { falta: 'Falta', atraso: 'Atraso' };
export const ESTADOS_FALTA = {
  por_justificar: 'Por justificar',
  pedida: 'Justificação pedida',
  justificada: 'Justificada',
  recusada: 'Recusada',
};
/** O que o professor marca na chamada, por aluno. */
export const MARCAS = ['presente', 'falta', 'atraso'];

/** A data de hoje em AAAA-MM-DD, no fuso do navegador. */
export function hoje(agora = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `${agora.getFullYear()}-${p(agora.getMonth() + 1)}-${p(agora.getDate())}`;
}

export function validarJustificacao(texto) {
  const t = String(texto || '').trim();
  if (t.length < 5 || t.length > 500) return 'Escreva o motivo (5 a 500 letras).';
  return null;
}

export function validarChamada({ leccionacaoId, data, tempo }, dataDeHoje = hoje()) {
  if (!leccionacaoId) return 'Escolha a turma e a disciplina.';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(data || ''))) return 'Escolha a data da aula.';
  if (data > dataDeHoje) return 'Não se marcam faltas no futuro.';
  const t = Number(tempo);
  if (!Number.isInteger(t) || t < 1 || t > 12) return 'O tempo vai de 1 a 12.';
  return null;
}

/**
 * O que gravar para a chamada ficar como as marcas: faltas novas, mudanças de tipo e faltas a tirar.
 * Só se tira uma falta ainda por justificar (a base de dados recusa as outras; aqui nem se tentam).
 */
export function planoDaChamada(marcas, faltasDaAula) {
  const actuais = new Map(faltasDaAula.map((f) => [f.aluno_id, f]));
  const inserir = [];
  const mudar = [];
  const tirar = [];
  const presas = [];
  for (const [alunoId, marca] of Object.entries(marcas)) {
    const f = actuais.get(alunoId);
    if (marca === 'presente') {
      if (!f) continue;
      if (f.estado === 'por_justificar') tirar.push(f.id); else presas.push(alunoId);
    } else if (!f) {
      inserir.push({ aluno_id: alunoId, tipo: marca });
    } else if (f.tipo !== marca) {
      mudar.push({ id: f.id, tipo: marca });
    }
  }
  return { inserir, mudar, tirar, presas };
}

/** As marcas iniciais da chamada: quem já tem falta nesta aula fica com ela; os outros, presentes. */
export function marcasIniciais(alunos, faltasDaAula) {
  const porAluno = new Map(faltasDaAula.map((f) => [f.aluno_id, f.tipo]));
  return Object.fromEntries(alunos.map((a) => [a.id, porAluno.get(a.id) || 'presente']));
}

/** Totais por disciplina (e no fim, o total): faltas, atrasos, justificadas, por resolver. */
export function resumirFaltas(faltas, leccionacoes = []) {
  const nomes = new Map(leccionacoes.map((l) => [l.id, l.disciplinas?.nome || 'Disciplina']));
  const porDisciplina = new Map();
  const total = { faltas: 0, atrasos: 0, justificadas: 0, porResolver: 0 };
  for (const f of faltas) {
    if (!porDisciplina.has(f.turma_disciplina_id)) {
      porDisciplina.set(f.turma_disciplina_id, {
        id: f.turma_disciplina_id, nome: nomes.get(f.turma_disciplina_id) || 'Disciplina', faltas: 0, atrasos: 0, justificadas: 0, porResolver: 0,
      });
    }
    const linha = porDisciplina.get(f.turma_disciplina_id);
    for (const alvo of [linha, total]) {
      if (f.tipo === 'atraso') alvo.atrasos += 1; else alvo.faltas += 1;
      if (f.estado === 'justificada') alvo.justificadas += 1;
      else if (f.estado !== 'recusada') alvo.porResolver += 1;
    }
  }
  const linhas = [...porDisciplina.values()].sort((a, b) => b.faltas - a.faltas || a.nome.localeCompare(b.nome, 'pt'));
  return { linhas, total };
}

const SELECCAO = '*, alunos!faltas_aluno_id_escola_id_fkey(id, nome, numero), turma_disciplinas!faltas_turma_disciplina_id_escola_id_fkey(id, turma_id, disciplinas(nome), turmas(nome))';

/** As faltas que a pessoa pode ver, filtradas por aula, alunos ou estado. As mais recentes primeiro. */
export async function listarFaltas(escolaId, { leccionacaoId, data, tempo, alunoIds, estados, limite = 500 } = {}, client = supabase) {
  let q = client.from('faltas').select(SELECCAO).eq('escola_id', escolaId);
  if (leccionacaoId) q = q.eq('turma_disciplina_id', leccionacaoId);
  if (data) q = q.eq('data', data);
  if (tempo) q = q.eq('tempo', Number(tempo));
  if (alunoIds?.length) q = q.in('aluno_id', alunoIds);
  if (estados?.length) q = q.in('estado', estados);
  return ok(await q.order('data', { ascending: false }).order('tempo').limit(limite)) || [];
}

/** Grava a chamada de uma aula. Devolve o que mudou e os alunos cuja falta já não se pode tirar. */
export async function guardarChamada(escolaId, { leccionacaoId, data, tempo }, marcas, faltasDaAula, client = supabase) {
  const plano = planoDaChamada(marcas, faltasDaAula);
  if (plano.inserir.length) {
    ok(await client.from('faltas').insert(plano.inserir.map((l) => ({
      ...l, escola_id: escolaId, turma_disciplina_id: leccionacaoId, data, tempo: Number(tempo),
    }))).select('id'));
  }
  for (const m of plano.mudar) {
    ok(await client.from('faltas').update({ tipo: m.tipo }).eq('id', m.id).select('id'));
  }
  if (plano.tirar.length) ok(await client.from('faltas').delete().in('id', plano.tirar).select('id'));
  return { marcadas: plano.inserir.length, mudadas: plano.mudar.length, tiradas: plano.tirar.length, presas: plano.presas };
}

export async function pedirJustificacao(faltaId, texto, client = supabase) {
  return ok(await client.rpc('pedir_justificacao', { p_falta: faltaId, p_texto: String(texto).trim() }));
}

export async function decidirJustificacao(faltaId, aceite, nota = null, client = supabase) {
  const n = typeof nota === 'string' ? nota.trim() || null : null;
  return ok(await client.rpc('decidir_justificacao', { p_falta: faltaId, p_aceite: !!aceite, p_nota: n }));
}

export function mensagemAssiduidade(err) {
  const m = String(err?.message || '');
  if (/futuro|não está matriculado|já foi decidida|Escreva o motivo|no máximo 300|Falta não encontrada/.test(m)) return m;
  if (/faltas_turma_disciplina_id_aluno_id_data_tempo_key|duplicate key/.test(m)) return 'Esse aluno já tem falta nesse tempo. Recarregue a chamada.';
  if (/row-level security|permission denied/i.test(m)) return 'Não tem permissão para isso nesta turma.';
  if (/foreign key/i.test(m)) return 'Esses dados não pertencem a esta escola.';
  return m || 'Algo correu mal. Tente outra vez.';
}
