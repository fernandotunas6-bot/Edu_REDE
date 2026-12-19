// Livraria Editora Adventista — Desenvolvido por Valentino Canguele · 926 445 277 · valentinocanguele@gmail.com
// © 2026 Valentino Canguele. Todos os direitos reservados. Proibido copiar, alterar ou redistribuir sem autorização escrita do autor.

// "Precisa de atenção" das finanças: o que o Início deve pôr à frente de quem paga (lib/adminAttention.js faz o mesmo
// para as encomendas e o catálogo), e o número ao lado dos Funcionários na navegação: os salários de meses já fechados
// por pagar, e os do mês corrente a partir do dia 25. Cada aviso leva à vista onde se resolve.
//
// Edu_REDE — Gestão Escolar: a produção da Editora e os fornecedores dela saíram do painel; ficaram os salários.
//
// Função pura (os dados entram, a lista sai), para se poder testar com datas fixas.

import { monthLabel, monthStart, todayLuanda } from '@/lib/production';
import { kwanza } from '@/lib/money';

export const EDITORA_RULES = Object.freeze({
  payrollFromDay: 25,     // os salários do mês corrente lembram-se a partir deste dia
});

const plural = (n, one, many) => (n === 1 ? one : many);
const SEVERITY_ORDER = { critical: 0, warning: 1, info: 2 };

/**
 * @param {object} data
 * @param {object} data.perms   adminPermissions(): finance
 * @param {Array}  data.payroll linhas de salário por pagar (period, net) — só as finanças as lêem
 * @returns {{ items: { id, severity, title, detail, action: { section, view } }[], badges: object }}
 */
export function editoraAttention({ perms = {}, payroll = [], today = todayLuanda(), rules = EDITORA_RULES } = {}) {
  const items = [];
  const badges = {};

  if (perms.finance) {
    const month = monthStart(today);
    const due = payroll.filter((l) => (l.status || 'por_pagar') === 'por_pagar');
    const past = due.filter((l) => String(l.period).slice(0, 10) < month);
    const current = due.filter((l) => String(l.period).slice(0, 10) === month);
    const sum = (lines) => lines.reduce((s, l) => s + (Number(l.net) || 0), 0);
    if (past.length) {
      badges.funcionarios = { count: past.length, tone: 'warning' };
      const months = [...new Set(past.map((l) => String(l.period).slice(0, 10)))].sort();
      items.push({
        id: 'salarios-atrasados',
        severity: 'warning',
        title: `${past.length} ${plural(past.length, 'salário', 'salários')} de ${months.map((m) => monthLabel(m).toLowerCase()).join(', ')} por pagar`,
        detail: `${kwanza(sum(past))} no total. Pague ou anule cada linha em Funcionários → Salários.`,
        action: { section: 'funcionarios', view: 'salarios' },
      });
    }
    if (current.length && Number(today.slice(8, 10)) >= rules.payrollFromDay) {
      items.push({
        id: 'salarios-do-mes',
        severity: 'info',
        title: `Salários de ${monthLabel(month).toLowerCase()}: ${current.length} por pagar`,
        detail: `${kwanza(sum(current))} até ao fim do mês.`,
        action: { section: 'funcionarios', view: 'salarios' },
      });
    }
  }

  return { items: items.sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity]), badges };
}

/** Junta duas listas de atenção pela ordem de urgência (a de cada uma mantém-se dentro do mesmo nível). */
export function mergeAttention(...lists) {
  return lists.flat().map((item, i) => ({ item, i }))
    .sort((a, b) => (SEVERITY_ORDER[a.item.severity] - SEVERITY_ORDER[b.item.severity]) || a.i - b.i)
    .map(({ item }) => item);
}
