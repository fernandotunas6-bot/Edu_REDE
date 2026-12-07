// Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).

// Nomes, estados e contas da Gestão Escolar, sem rede: os ecrãs do painel, a página «A minha escola» e os testes leem
// daqui. As regras que contam (quem pode, o que se paga, como se calcula a nota) estão na base de dados
// (migração 20261205100000_gestao_escolar); aqui só se mostra e se confere antes de enviar.

import { arredondar } from '@/lib/motorDeAvaliacao';

export const TURNOS = { manha: 'Manhã', tarde: 'Tarde', noite: 'Noite' };

export const TIPOS_DE_MATRICULA = {
  matricula: 'Matrícula (aluno novo)',
  confirmacao: 'Confirmação (continua na escola)',
  transferencia: 'Transferência (vem de outra escola)',
};

export const ESTADOS_DO_ALUNO = {
  activo: { label: 'Activo', tone: 'green' },
  suspenso: { label: 'Suspenso', tone: 'amber' },
  transferido: { label: 'Transferido', tone: 'muted' },
  desistente: { label: 'Desistente', tone: 'muted' },
  concluido: { label: 'Concluiu', tone: 'blue' },
};

export const ESTADOS_DA_MATRICULA = {
  activa: { label: 'Activa', tone: 'green' },
  anulada: { label: 'Anulada', tone: 'red' },
  concluida: { label: 'Concluída', tone: 'blue' },
};

export const ESTADOS_DA_COBRANCA = {
  por_pagar: { label: 'Por pagar', tone: 'amber' },
  parcial: { label: 'Paga em parte', tone: 'amber' },
  paga: { label: 'Paga', tone: 'green' },
  isenta: { label: 'Isenta', tone: 'blue' },
  anulada: { label: 'Anulada', tone: 'muted' },
};

export const TIPOS_DE_COBRANCA = {
  matricula: 'Matrícula',
  confirmacao: 'Confirmação',
  propina: 'Propina',
  multa: 'Multa',
  uniforme: 'Uniforme',
  material: 'Material',
  exame: 'Exame',
  outro: 'Outro',
};

export const METODOS_DE_PAGAMENTO = {
  numerario: 'Numerário',
  transferencia: 'Transferência',
  multicaixa: 'Multicaixa Express',
  tpa: 'TPA (cartão)',
  deposito: 'Depósito',
  outro: 'Outro',
};

/** Formas de pagamento que precisam do número do comprovativo (a base de dados recusa sem ele). */
export const PRECISA_DE_REFERENCIA = new Set(['transferencia', 'deposito', 'multicaixa']);

export const PARENTESCOS = {
  pai: 'Pai', mae: 'Mãe', tutor: 'Tutor(a)', avo: 'Avô / Avó', tio: 'Tio / Tia', irmao: 'Irmão / Irmã',
  encarregado: 'Encarregado(a)', outro: 'Outro',
};

export const DIAS_DA_SEMANA = { 1: 'Segunda', 2: 'Terça', 3: 'Quarta', 4: 'Quinta', 5: 'Sexta', 6: 'Sábado' };

/** Os tipos de sala (migração 20261213090000_gestao_academica, `salas.tipo`). */
export const TIPOS_DE_SALA = {
  sala: 'Sala de aula', laboratorio: 'Laboratório', informatica: 'Sala de informática', biblioteca: 'Biblioteca',
  ginasio: 'Ginásio / pavilhão', auditorio: 'Auditório', oficina: 'Oficina', outra: 'Outra',
};

export const ESTADOS_DE_PRESENCA = {
  presente: { label: 'Presente', tone: 'green' },
  falta: { label: 'Falta', tone: 'red' },
  falta_justificada: { label: 'Falta justificada', tone: 'blue' },
  atraso: { label: 'Atraso', tone: 'amber' },
};

export const SITUACOES = {
  transita: { label: 'Transita', tone: 'green' },
  nao_transita: { label: 'Não transita', tone: 'red' },
  incompleto: { label: 'Notas por lançar', tone: 'amber' },
  sem_disciplinas: { label: 'Sem disciplinas', tone: 'muted' },
};

/**
 * Os tipos de curso do ensino médio (o II ciclo do ensino secundário): o geral vai da 10.ª à 12.ª classe; o
 * técnico-profissional e a formação de professores (magistério) vão até à 13.ª.
 */
export const TIPOS_DE_CURSO = {
  geral: { label: 'Ensino geral', classeFinal: 12, tone: 'blue' },
  tecnico: { label: 'Técnico-profissional', classeFinal: 13, tone: 'amber' },
  magisterio: { label: 'Formação de professores', classeFinal: 13, tone: 'green' },
};

/** As classes de um curso, por extenso: «10.ª à 12.ª classe». */
export const classesDoCurso = (curso) => `10.ª à ${Number(curso?.classe_final) === 13 ? '13' : '12'}.ª classe`;

/** A sigla de uma disciplina nas pautas: «Língua Portuguesa» → «LP», «Educação Moral e Cívica» → «EMC». */
export const siglaDaDisciplina = (nome = '') =>
  String(nome).split(/\s+/).filter((p) => p.length > 2 || /^[A-Z]/.test(p)).map((p) => p[0]).join('').toUpperCase().slice(0, 4) || String(nome).slice(0, 4);

/** O título de uma pauta (escola_pauta), no papel e no Excel: «Pauta do 1.º trimestre — 7.ª A (2026/2027)». */
export const tituloDaPauta = ({ turma, trimestre }) =>
  `Pauta ${trimestre ? `do ${trimestre}.º trimestre` : 'final'} — ${turma.classe} ${turma.nome} (${turma.ano_lectivo})`;

/** Kwanzas como na tesouraria: «15 000 Kz». */
export function kz(valor) {
  return `${Number(valor || 0).toLocaleString('pt-AO', { minimumFractionDigits: 0, maximumFractionDigits: 2 })} Kz`;
}

/** Uma nota para mostrar: «13», «12,5», ou «—» quando ainda não há. */
export function formatarNota(valor) {
  if (valor === null || valor === undefined || valor === '') return '—';
  const n = Number(valor);
  if (!Number.isFinite(n)) return '—';
  return n.toLocaleString('pt-AO', { maximumFractionDigits: 2 });
}

/**
 * O que a pessoa escreveu numa célula de nota: `{ valor }` (número ou null se vazio) ou `{ erro }`.
 * Aceita vírgula decimal («12,5»). As mesmas regras da base de dados: 0 a `maxima`, duas casas no máximo.
 */
export function lerNota(texto, maxima = 20) {
  const t = String(texto ?? '').trim().replace(',', '.');
  if (t === '') return { valor: null };
  if (!/^\d{1,2}(\.\d{1,2})?$/.test(t)) return { erro: 'Escreva um número (ex.: 12 ou 12,5).' };
  const n = Number(t);
  if (n < 0 || n > maxima) return { erro: `A nota vai de 0 a ${maxima}.` };
  return { valor: n };
}

/**
 * A média do trimestre como a base de dados a calcula (private.escola_mt): média ponderada de MAC, NPP e NPT com os
 * pesos e as casas decimais da classe (2 por omissão); null enquanto faltar uma componente com peso. Serve para
 * mostrar a MT na grelha antes de gravar. As outras contas do ano estão em lib/motorDeAvaliacao.js.
 */
export function mediaDoTrimestre({ mac, npp, npt }, pesos = { mac: 1, npp: 1, npt: 1 }, casas = 2) {
  const comp = [[mac, Number(pesos.mac ?? 1)], [npp, Number(pesos.npp ?? 1)], [npt, Number(pesos.npt ?? 1)]];
  if (comp.some(([v, p]) => p > 0 && (v === null || v === undefined || v === ''))) return null;
  const soma = comp.reduce((s, [, p]) => s + p, 0);
  if (!(soma > 0)) return null;
  const total = comp.reduce((s, [v, p]) => s + (p > 0 ? Number(v) * p : 0), 0);
  return arredondar(total / soma, Number(casas ?? 2));
}

/** O que falta pagar de uma cobrança. */
export const emFalta = (c) => Math.max(0, Number(c.valor || 0) - Number(c.valor_pago || 0));

/**
 * Um registo que veio do KanGest da escola (alunos, matrículas, facturas), enquanto um KanGest manda na escola
 * (`referencia.kangest`): no site fica só de leitura, e muda-se, factura-se e recebe-se no KanGest (migração
 * 20261206090000_kangest_escola; docs/GESTAO-ESCOLAR.md §8).
 */
export const doKanGest = (registo, referencia) => !!(registo?.kangest_id && referencia?.kangest);

/** As cobranças em dívida (por pagar ou em parte), da mais antiga para a mais recente. */
export function emDivida(cobrancas = []) {
  return cobrancas
    .filter((c) => c.estado === 'por_pagar' || c.estado === 'parcial')
    .sort((a, b) => String(a.vencimento).localeCompare(String(b.vencimento)) || String(a.created || '').localeCompare(String(b.created || '')));
}

/** Total em dívida e quanto já venceu (até `hoje`, AAAA-MM-DD). */
export function resumoDaDivida(cobrancas = [], hoje = new Date().toISOString().slice(0, 10)) {
  const abertas = emDivida(cobrancas);
  const total = abertas.reduce((s, c) => s + emFalta(c), 0);
  const vencido = abertas.filter((c) => String(c.vencimento) < hoje).reduce((s, c) => s + emFalta(c), 0);
  return { total: Math.round(total * 100) / 100, vencido: Math.round(vencido * 100) / 100, quantas: abertas.length };
}

/**
 * Como a base de dados reparte um pagamento (escola_registar_pagamento): pelas cobranças escolhidas (ou todas as em
 * dívida), primeiro as que venceram primeiro. Para o ecrã mostrar o que o recibo vai pagar antes de confirmar.
 */
export function repartirPagamento(valor, cobrancas = [], escolhidas = null) {
  let resta = Math.round(Number(valor || 0) * 100) / 100;
  const lista = emDivida(cobrancas).filter((c) => !escolhidas || escolhidas.includes(c.id));
  const partes = [];
  for (const c of lista) {
    if (resta <= 0) break;
    const parte = Math.min(resta, emFalta(c));
    partes.push({ cobranca_id: c.id, descricao: c.descricao, valor: Math.round(parte * 100) / 100, completa: parte >= emFalta(c) });
    resta = Math.round((resta - parte) * 100) / 100;
  }
  const divida = lista.reduce((s, c) => s + emFalta(c), 0);
  return { partes, sobra: resta, divida: Math.round(divida * 100) / 100 };
}

/** «7.ª Classe A · Manhã». */
export function nomeDaTurma(t) {
  if (!t) return '';
  const classe = t.classe?.nome || t.classe || '';
  const turno = TURNOS[t.turno] ? ` · ${TURNOS[t.turno]}` : '';
  return `${classe} ${t.nome || ''}`.trim() + turno;
}

/** Os anos lectivos do mais recente para o mais antigo, com o activo primeiro. */
export function ordenarAnos(anos = []) {
  return [...anos].sort((a, b) => Number(!!b.activo) - Number(!!a.activo) || String(b.inicio).localeCompare(String(a.inicio)));
}

/** A data de hoje, AAAA-MM-DD, na hora de Angola (UTC+1, sem horário de verão). */
export function hojeEmAngola(agora = new Date()) {
  return new Date(agora.getTime() + 60 * 60 * 1000).toISOString().slice(0, 10);
}

/** «5 de dezembro de 2026». */
export function dataPorExtenso(iso) {
  if (!iso) return '';
  return new Date(`${String(iso).slice(0, 10)}T12:00:00Z`).toLocaleDateString('pt-AO', { day: 'numeric', month: 'long', year: 'numeric' });
}

/**
 * As disciplinas de uma turma, como a base de dados as conta (private.escola_disciplinas_da_turma): as do plano da
 * classe (as do curso da turma ganham às gerais) e as que têm professor atribuído. `plano` são linhas de
 * plano_curricular da classe; `atribuicoes` vêm com `disciplina` e `professor`; `disciplinas` é a lista de referência.
 */
export function disciplinasDaTurma(turma, plano = [], atribuicoes = [], disciplinas = []) {
  if (!turma) return [];
  const porId = new Map(disciplinas.map((d) => [d.id, d]));
  const doPlano = new Map();
  for (const p of plano) {
    if (p.classe_id && p.classe_id !== turma.classe_id) continue;
    if (p.curso_id && p.curso_id !== turma.curso_id) continue;
    const ja = doPlano.get(p.disciplina_id);
    if (!ja || (!ja.curso_id && p.curso_id)) doPlano.set(p.disciplina_id, p);
  }
  const professorDe = new Map(atribuicoes.map((a) => [a.disciplina_id, a.professor || null]));
  const ids = new Set([...doPlano.keys(), ...professorDe.keys()]);
  return [...ids]
    .map((id) => {
      const p = doPlano.get(id);
      const d = porId.get(id) || atribuicoes.find((a) => a.disciplina_id === id)?.disciplina || { id, nome: '' };
      return {
        id, nome: d.nome, sigla: d.sigla || '',
        ordem: p ? Number(p.ordem || 0) : 999, com_exame: !!p?.com_exame, nuclear: !!p?.nuclear,
        carga_semanal: p ? Number(p.carga_semanal || 0) : 0, no_plano: !!p,
        professor: professorDe.get(id) || null,
      };
    })
    .sort((a, b) => a.ordem - b.ordem || String(a.nome).localeCompare(String(b.nome), 'pt'));
}

/** «+244 923 456 789» a partir do que a pessoa escreveu (9 algarismos, com ou sem o 244). Vazio fica vazio. */
export function telefoneAngolano(texto) {
  const so = String(texto ?? '').replace(/\D/g, '').replace(/^00/, '');
  if (!so) return '';
  const nove = so.length === 12 && so.startsWith('244') ? so.slice(3) : so;
  if (nove.length !== 9) return null;
  return `+244 ${nove.slice(0, 3)} ${nove.slice(3, 6)} ${nove.slice(6)}`;
}

/** Idade em anos completos numa data (AAAA-MM-DD). */
export function idade(nascimento, em = new Date().toISOString().slice(0, 10)) {
  if (!nascimento) return null;
  const [a, m, d] = String(nascimento).slice(0, 10).split('-').map(Number);
  const [ha, hm, hd] = String(em).slice(0, 10).split('-').map(Number);
  return ha - a - (hm < m || (hm === m && hd < d) ? 1 : 0);
}

/** Total dos recibos não anulados, e por forma de pagamento: { total, porMetodo: { numerario: …, … }, quantos }. */
export function totaisDaCaixa(recibos = []) {
  const validos = recibos.filter((r) => !r.anulado);
  const porMetodo = {};
  for (const r of validos) porMetodo[r.metodo] = Math.round(((porMetodo[r.metodo] || 0) + Number(r.valor || 0)) * 100) / 100;
  const total = validos.reduce((s, r) => s + Number(r.valor || 0), 0);
  return { total: Math.round(total * 100) / 100, porMetodo, quantos: validos.length };
}

/** Procura sem acentos nem maiúsculas: «joao» encontra «João». */
export function normalizar(texto) {
  return String(texto ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
}

/** Verdadeiro se a conta tem alguma coisa a ver na «A minha escola» (é professor, aluno ou encarregado). */
export const temAreaNaEscola = (area) => !!(area && (area.professor || area.aluno || area.educandos?.length));
