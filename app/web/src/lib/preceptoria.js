// Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).

/**
 * A Preceptoria: os alunos por igreja (migração 20261207100000_escola_preceptoria). Cada aluno tem uma igreja do
 * registo das igrejas, o nome de outra que não está no registo, ou nenhuma. O registo (campos, distritos, igrejas e
 * pastores) é o de lib/churchRegistryApi.js.
 */
import { supabase } from '@/lib/supabaseClient';
import { matchesQuery } from '@/lib/churchRegistryApi';

const MIGRACAO = 'A Preceptoria ainda não está na base de dados (migração 20261207100000_escola_preceptoria por aplicar).';

async function rpc(nome, args) {
  const { data, error } = await supabase.rpc(nome, args);
  if (error) {
    const msg = error.message || '';
    if (error.code === 'PGRST202' || error.code === '42883' || /could not find the function/i.test(msg)) throw new Error(MIGRACAO);
    if (error.code === '42501' && !/[áéíóúãõç]/i.test(msg)) throw new Error('Sem permissão para a Preceptoria.');
    throw new Error(msg || 'Não foi possível falar com a base de dados.');
  }
  return data;
}

/** Os alunos, com a turma do ano activo e a igreja (sem a ficha toda). */
export const alunosDaPreceptoria = async () => (await rpc('escola_preceptoria_alunos')) || [];

/** Muda a igreja de um aluno: uma do registo (`igrejaId`), o nome de outra (`outra`), ou nenhuma. */
export const mudarIgrejaDoAluno = (alunoId, { igrejaId = null, outra = '' } = {}) =>
  rpc('escola_aluno_igreja', { p_aluno: alunoId, p_igreja: igrejaId || null, p_outra: igrejaId ? '' : String(outra || '').trim() });

/** A igreja de um aluno em texto (a do registo, ou a outra), ou ''. */
export function igrejaDoAluno(aluno, idx) {
  if (aluno?.igreja_id) return idx?.churchesById?.get(aluno.igreja_id)?.name || 'Igreja do registo';
  return aluno?.igreja_outra || '';
}

/** A situação de um aluno na Preceptoria: 'registo', 'outra' ou 'sem'. */
export const situacaoDaIgreja = (aluno) => (aluno?.igreja_id ? 'registo' : aluno?.igreja_outra ? 'outra' : 'sem');

const vazio = () => ({ alunos: 0, F: 0, M: 0 });
const somar = (conta, aluno) => {
  conta.alunos += 1;
  if (aluno.sexo === 'F' || aluno.sexo === 'M') conta[aluno.sexo] += 1;
  return conta;
};
const porNome = (a, b) => b.alunos - a.alunos || String(a.nome).localeCompare(String(b.nome), 'pt');

/**
 * Os alunos por igreja, por distrito e por campo, e os que não têm igreja. Por omissão, só os alunos activos.
 * `idx`: o índice do registo (indexRegistry). Devolve números prontos para o Resumo.
 */
export function alunosPorIgreja(alunos, idx, { todos = false } = {}) {
  const lista = (alunos || []).filter((a) => todos || a.estado === 'activo');
  const igrejas = new Map();
  const distritos = new Map();
  const campos = new Map();
  const outras = new Map();
  const totais = { alunos: 0, registo: 0, outra: 0, sem: 0, F: 0, M: 0 };
  for (const a of lista) {
    somar(totais, a);
    const situacao = situacaoDaIgreja(a);
    totais[situacao] += 1;
    if (situacao === 'outra') {
      const chave = a.igreja_outra.trim().toLocaleLowerCase('pt');
      const linha = outras.get(chave) || { nome: a.igreja_outra.trim(), ...vazio() };
      outras.set(chave, somar(linha, a));
      continue;
    }
    if (situacao !== 'registo') continue;
    const igreja = idx?.churchesById?.get(a.igreja_id);
    const linha = igrejas.get(a.igreja_id) || {
      id: a.igreja_id, nome: igreja?.name || 'Igreja do registo', cn: igreja?.cn || '',
      distrito: idx?.districtName(igreja?.district_id) || '', campo: idx?.fieldName(igreja?.field_id) || '', ...vazio(),
    };
    igrejas.set(a.igreja_id, somar(linha, a));
    const distritoId = igreja?.district_id || '';
    const d = distritos.get(distritoId) || { id: distritoId, nome: idx?.districtName(distritoId) || 'Sem distrito', campo: idx?.fieldName(igreja?.field_id) || '', igrejas: new Set(), ...vazio() };
    d.igrejas.add(a.igreja_id);
    distritos.set(distritoId, somar(d, a));
    const campoId = igreja?.field_id || '';
    const c = campos.get(campoId) || { id: campoId, nome: idx?.fieldName(campoId) || 'Sem campo', ...vazio() };
    campos.set(campoId, somar(c, a));
  }
  return {
    totais,
    porIgreja: [...igrejas.values()].sort(porNome),
    porDistrito: [...distritos.values()].map((d) => ({ ...d, igrejas: d.igrejas.size })).sort(porNome),
    porCampo: [...campos.values()].sort(porNome),
    outras: [...outras.values()].sort(porNome),
  };
}

/** Quantos alunos activos tem cada igreja do registo: Map(igreja → n), para a lista das igrejas. */
export function contagemPorIgreja(alunos) {
  const m = new Map();
  for (const a of alunos || []) if (a.estado === 'activo' && a.igreja_id) m.set(a.igreja_id, (m.get(a.igreja_id) || 0) + 1);
  return m;
}

/**
 * Filtra os alunos da lista: `texto` (nome, processo, turma ou igreja), `igreja` ('' todas, '__sem' sem igreja,
 * '__outra' outra igreja, ou o id de uma do registo), `turma` (o id) e `estado` ('activo' por omissão, '' todos).
 */
export function filtrarAlunos(alunos, idx, { texto = '', igreja = '', turma = '', estado = 'activo' } = {}) {
  return (alunos || []).filter((a) => {
    if (estado && a.estado !== estado) return false;
    if (turma && a.turma?.id !== turma) return false;
    if (igreja === '__sem' && situacaoDaIgreja(a) !== 'sem') return false;
    if (igreja === '__outra' && situacaoDaIgreja(a) !== 'outra') return false;
    if (igreja && !igreja.startsWith('__') && a.igreja_id !== igreja) return false;
    if (texto && !matchesQuery(`${a.nome} ${a.numero_processo} ${a.turma?.classe || ''} ${a.turma?.nome || ''} ${igrejaDoAluno(a, idx)}`, texto)) return false;
    return true;
  });
}
