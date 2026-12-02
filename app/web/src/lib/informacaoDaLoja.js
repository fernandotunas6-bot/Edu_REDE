// Livraria Editora Adventista — Desenvolvido por Valentino Canguele · 926 445 277 · valentinocanguele@gmail.com
// © 2026 Valentino Canguele. Todos os direitos reservados. Proibido copiar, alterar ou redistribuir sem autorização escrita do autor.

/**
 * O que se diz ao cliente sobre entregas, pagamentos e devoluções, a partir da configuração e não de texto escrito à
 * mão: os prazos (Configurações → Envio), as cidades com loja (as lojas activas), os métodos de pagamento ligados e o
 * prazo das devoluções. As perguntas frequentes, a página Envios e devoluções, o checkout, os termos e o assistente
 * dizem todos o mesmo.
 *
 * Antes, quatro sítios prometiam «5 a 7 dias úteis em Luanda» e «expressa em 24 a 48 horas em Luanda» (a livraria não
 * tem loja em Luanda) e o «Multicaixa Express», que está desligado.
 *
 * supabase/functions/app/chatKnowledge.ts repete estas regras para o assistente (a Edge Function não importa o site):
 * o chatKnowledge.test.ts compara os dois.
 */

/** Os prazos que valem enquanto a loja não escreve os seus (os que o site sempre mostrou). */
export const PRAZOS_POR_OMISSAO = {
  local: '5 a 7 dias úteis',
  outras: '7 a 14 dias úteis',
  expressa: '24 a 48 horas',
  devolucaoDias: 30,
};

const texto = (v, max = 60) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);

/** Os prazos da configuração, com os de omissão nos campos vazios. */
export function prazosDeEntrega(settings = {}) {
  const dias = Number.parseInt(settings?.returns_days, 10);
  return {
    local: texto(settings?.shipping_days_local) || PRAZOS_POR_OMISSAO.local,
    outras: texto(settings?.shipping_days_other) || PRAZOS_POR_OMISSAO.outras,
    expressa: texto(settings?.shipping_days_express) || PRAZOS_POR_OMISSAO.expressa,
    devolucaoDias: Number.isFinite(dias) && dias >= 0 && dias <= 365 ? dias : PRAZOS_POR_OMISSAO.devolucaoDias,
  };
}

/** «a», «a e b», «a, b e c». */
export function listaPt(itens) {
  const l = (itens || []).filter(Boolean);
  if (l.length <= 1) return l.join('');
  return `${l.slice(0, -1).join(', ')} e ${l.at(-1)}`;
}

/**
 * As cidades das lojas activas: o que vem depois do travessão no nome («Livraria Adventista — Huambo» → «Huambo»), ou
 * a província. Sem repetições, pela ordem das lojas.
 */
export function cidadesComLoja(lojas) {
  const nomes = [];
  for (const l of lojas || []) {
    if (!l || l.active === false) continue;
    const partes = String(l.name || '').split(/\s+[—–-]\s+/);
    const cidade = texto(partes.length > 1 ? partes.at(-1) : l.province, 40);
    if (cidade && !nomes.includes(cidade)) nomes.push(cidade);
  }
  return nomes;
}

/** Os métodos de pagamento ligados, em texto: o de levantamento diz que é só na loja. */
export function metodosDePagamento(metodos) {
  return (metodos || [])
    .filter((m) => m && m.enabled !== false && texto(m.name, 80))
    .map((m) => {
      const so = Array.isArray(m.shipping_methods) ? m.shipping_methods : [];
      return so.length === 1 && so[0] === 'pickup' ? `${texto(m.name, 80)} (no levantamento na loja)` : texto(m.name, 80);
    });
}

/** O contexto dos textos: { prazos, cidades, metodos }. */
export function contextoDaLoja(settings = {}, lojas = [], metodos = []) {
  return { prazos: prazosDeEntrega(settings), cidades: cidadesComLoja(lojas), metodos: metodosDePagamento(metodos) };
}

/**
 * Preenche um texto com {prazo_local}, {prazo_outras}, {prazo_expressa}, {devolucao_dias}, {cidades_com_loja}
 * («nas cidades com loja (Huambo, Catumbela e Lubango)») e {metodos_pagamento}. Os outros marcadores ficam.
 */
export function preencherTexto(t, ctx) {
  const { prazos, cidades = [], metodos = [] } = ctx || {};
  const p = prazos || PRAZOS_POR_OMISSAO;
  return String(t ?? '')
    .replaceAll('{prazo_local}', p.local)
    .replaceAll('{prazo_outras}', p.outras)
    .replaceAll('{prazo_expressa}', p.expressa)
    .replaceAll('{devolucao_dias}', String(p.devolucaoDias))
    .replaceAll('{cidades_com_loja}', cidades.length ? `nas cidades com loja (${listaPt(cidades)})` : 'nas cidades com loja')
    .replaceAll('{metodos_pagamento}', metodos.length ? listaPt(metodos) : 'os que aparecem no checkout');
}
