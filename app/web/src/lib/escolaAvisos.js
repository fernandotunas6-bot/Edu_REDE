// Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).

/**
 * Os avisos aos encarregados (migração 20261206150000_escola_avisos, docs/GESTAO-ESCOLAR.md §10), como o painel os
 * mostra: o tipo, o estado (por enviar, enviado e por onde, não saiu) e as contagens. A base de dados escreve-os e a
 * Edge Function envia-os; aqui só se lê.
 */

export const TIPOS_DE_AVISO = {
  propina_a_vencer: { label: 'Propina a vencer', tom: 'blue' },
  propina_vencida: { label: 'Propina em atraso', tom: 'amber' },
  notas_publicadas: { label: 'Notas publicadas', tom: 'green' },
  faltas: { label: 'Faltas', tom: 'red' },
  trabalho_em_atraso: { label: 'Trabalho por entregar', tom: 'amber' },
};

const ERROS_DA_SMS = {
  daily_limit: 'teto diário atingido',
  invalid_phone: 'número inválido',
  already_sent: 'já tinha saído',
};

/** Por onde saiu: «Email · SMS · Push · Sino», com o que falhou dito à parte. */
export function resumoDosCanais(canais = {}) {
  const c = canais || {};
  const saiu = [];
  const falhou = [];
  if (c.email === 'enviado') saiu.push('Email');
  else if (c.email) falhou.push('email');
  if (c.sms === 'enviada') saiu.push('SMS');
  else if (c.sms) falhou.push(`SMS (${ERROS_DA_SMS[c.sms] || c.sms})`);
  if (Number(c.push) > 0) saiu.push(Number(c.push) > 1 ? `Push (${c.push})` : 'Push');
  if (c.sino) saiu.push('Sino do site');
  return { saiu: saiu.join(' · '), falhou: falhou.join(', ') };
}

/** O estado de um aviso: { chave, label, tom, detalhe }. */
export function estadoDoAviso(aviso) {
  if (!aviso?.enviado_em) {
    return { chave: 'por_enviar', label: 'Por enviar', tom: 'amber', detalhe: 'Sai entre as 7 h e as 21 h, nos 5 minutos seguintes.' };
  }
  const { saiu, falhou } = resumoDosCanais(aviso.canais);
  if (!saiu) {
    return { chave: 'nao_saiu', label: 'Não saiu', tom: 'red', detalhe: [aviso.erro, falhou && `Falhou: ${falhou}.`].filter(Boolean).join(' ') || 'Nenhum canal disponível.' };
  }
  return { chave: 'enviado', label: 'Enviado', tom: 'green', detalhe: [saiu, falhou && `Falhou: ${falhou}.`].filter(Boolean).join(' — ') };
}

/** Quantos por estado e por tipo, para os números do topo. */
export function contarAvisos(avisos = []) {
  const n = { total: avisos.length, por_enviar: 0, enviado: 0, nao_saiu: 0, tipos: {} };
  for (const a of avisos) {
    n[estadoDoAviso(a).chave]++;
    n.tipos[a.tipo] = (n.tipos[a.tipo] || 0) + 1;
  }
  return n;
}

/** «06/12/2026 14:05», na hora de Angola. */
export function quandoDoAviso(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString('pt-AO', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Africa/Luanda' });
}
