// Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).

/**
 * O portal da família em «A minha escola» (Fase C, docs/GESTAO-ESCOLAR.md §16): as contas do resumo, da assiduidade e
 * dos avisos, sobre o que devolve escola_portal (migração 20261209090000_portal_da_familia).
 */
import { emFalta, kz, resumoDaDivida } from '@/lib/escola';
import { textoDosPendentes } from '@/lib/salaDeAula';

/** Os separadores do aluno, pela ordem em que aparecem. `notas` é o que os avisos das notas abrem. */
export const ABAS_DO_ALUNO = ['resumo', 'sala', 'notas', 'faltas', 'propinas', 'horario', 'percurso', 'professores'];

export const ESTADOS_DO_PEDIDO = {
  pendente: { label: 'À espera de resposta', tone: 'amber' },
  aceite: { label: 'Justificação aceite', tone: 'green' },
  recusada: { label: 'Justificação recusada', tone: 'red' },
};

/** A percentagem das aulas a que o aluno foi (as faltas justificadas também são faltas); null sem aulas registadas. */
export function taxaDePresenca(a) {
  const aulas = Number(a?.aulas || 0);
  if (!aulas) return null;
  const ausencias = Number(a.faltas || 0) + Number(a.justificadas || 0);
  return Math.max(0, Math.round(((aulas - ausencias) / aulas) * 100));
}

/** Pode pedir-se a justificação: uma falta sem justificar e sem um pedido à espera (um recusado pode pedir-se outra vez). */
export const podePedirJustificacao = (registo) => registo?.estado === 'falta' && registo.pedido?.estado !== 'pendente';

/** As faltas por justificar e sem pedido à espera. */
export const faltasPorJustificar = (registos = []) => registos.filter(podePedirJustificacao);

/** As faltas com o pedido de justificação à espera do director de turma. */
export const pedidosPendentes = (registos = []) => registos.filter((r) => r.estado === 'falta' && r.pedido?.estado === 'pendente');

/** O dia da semana de uma data AAAA-MM-DD, como o horário o guarda: 1 = segunda … 7 = domingo. */
export function diaDaSemana(iso) {
  const d = new Date(`${String(iso).slice(0, 10)}T12:00:00Z`).getUTCDay();
  return d === 0 ? 7 : d;
}

/** As aulas de um dia, pela hora (o que devolve escola_horario). */
export const aulasDoDia = (horario = [], iso) => horario
  .filter((h) => Number(h.dia_semana) === diaDaSemana(iso))
  .sort((a, b) => String(a.inicio).localeCompare(String(b.inicio)));

/** A próxima propina por pagar que ainda não venceu (a mais próxima), com o que falta pagar. */
export function proximoVencimento(cobrancas = [], hoje) {
  const c = cobrancas
    .filter((x) => (x.estado === 'por_pagar' || x.estado === 'parcial') && x.vencimento && x.vencimento >= hoje)
    .sort((a, b) => a.vencimento.localeCompare(b.vencimento))[0];
  return c ? { descricao: c.descricao, vencimento: c.vencimento, valor: emFalta(c) } : null;
}

const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;

/**
 * O que pede atenção, para o topo do resumo: as propinas vencidas, as faltas por justificar, os pedidos à espera e os
 * trabalhos da sala por entregar. Cada alerta diz o separador onde se resolve. `cobrancas` e `trabalhos` podem faltar
 * (ainda a ler).
 */
export function alertasDoAluno({ portal, cobrancas = null, hoje, trabalhos = null }) {
  const out = [];
  if (cobrancas) {
    const { vencido } = resumoDaDivida(cobrancas, hoje);
    if (vencido > 0) out.push({ tom: 'red', aba: 'propinas', texto: `${kz(vencido)} em propinas já venceram.` });
  }
  const registos = portal?.assiduidade?.registos || [];
  const porJustificar = faltasPorJustificar(registos).length;
  if (porJustificar) {
    out.push({
      tom: 'amber',
      aba: 'faltas',
      texto: `${plural(porJustificar, 'falta', 'faltas')} por justificar.${portal?.avisos ? ' Se houve motivo, peça a justificação.' : ''}`,
    });
  }
  const pendentes = pedidosPendentes(registos).length;
  if (pendentes) {
    out.push({
      tom: 'blue',
      aba: 'faltas',
      texto: `${plural(pendentes, 'pedido de justificação', 'pedidos de justificação')} à espera do director de turma.`,
    });
  }
  // Os trabalhos da sala de aula por entregar (escola_sala_pendentes): vermelho se algum já passou do prazo.
  if (trabalhos?.length) {
    out.push({ tom: trabalhos.some((t) => t.atrasado) ? 'red' : 'blue', aba: 'sala', texto: textoDosPendentes(trabalhos) });
  }
  return out;
}

/** As iniciais de um nome (o primeiro e o último), para o cartão do educando. */
export function iniciais(nome) {
  const partes = String(nome || '').trim().split(/\s+/).filter(Boolean);
  if (!partes.length) return '?';
  return (partes[0][0] + (partes.length > 1 ? partes.at(-1)[0] : '')).toUpperCase();
}

/** A média com uma casa decimal, como no boletim: «13,4». */
export const media = (v) => (v === null || v === undefined || v === '' ? '' : Number(v).toLocaleString('pt-AO', { minimumFractionDigits: 1, maximumFractionDigits: 1 }));
