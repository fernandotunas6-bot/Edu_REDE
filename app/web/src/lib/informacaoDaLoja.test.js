// Livraria Editora Adventista — Desenvolvido por Valentino Canguele · 926 445 277 · valentinocanguele@gmail.com
// © 2026 Valentino Canguele. Todos os direitos reservados. Proibido copiar, alterar ou redistribuir sem autorização escrita do autor.

import { describe, expect, it } from 'vitest';
import { FAQ_SECTIONS } from './faqData';
import { cidadesComLoja, contextoDaLoja, listaPt, metodosDePagamento, preencherTexto, prazosDeEntrega } from './informacaoDaLoja';
import { termsSections } from './termsPolicy';
import { SHIPPING_METHODS, descricaoDoEnvio } from './shipping';

// As lojas e os métodos como estão em produção a 2/12.
const LOJAS = [
  { name: 'Livraria Adventista — Huambo', province: 'Huambo', active: true },
  { name: 'Livraria Adventista — Catumbela', province: 'Benguela', active: true },
  { name: 'Livraria Adventista — Lubango', province: 'Huíla', active: true },
  { name: 'Livraria Adventista — Bié', province: 'Bié', active: false },
];
const METODOS = [
  { name: 'Pagamento na Entrega', enabled: true, shipping_methods: null },
  { name: 'Transferência Bancária', enabled: true },
  { name: 'Multicaixa Express', enabled: false },
  { name: 'Pagar no Balcão', enabled: true, shipping_methods: ['pickup'] },
];

describe('a informação da loja', () => {
  it('as cidades das lojas activas, sem as desligadas', () => {
    expect(cidadesComLoja(LOJAS)).toEqual(['Huambo', 'Catumbela', 'Lubango']);
    expect(cidadesComLoja([{ name: 'Loja Central', province: 'Huambo' }, { name: 'Outra', province: 'Huambo' }])).toEqual(['Huambo']);
  });

  it('os métodos ligados; o de balcão diz que é no levantamento', () => {
    expect(metodosDePagamento(METODOS)).toEqual(['Pagamento na Entrega', 'Transferência Bancária', 'Pagar no Balcão (no levantamento na loja)']);
  });

  it('os prazos: os da configuração, e os de omissão nos vazios', () => {
    expect(prazosDeEntrega({})).toEqual({ local: '5 a 7 dias úteis', outras: '7 a 14 dias úteis', expressa: '24 a 48 horas', devolucaoDias: 30 });
    expect(prazosDeEntrega({ shipping_days_local: ' 1 a 3 dias úteis ', returns_days: 15 })).toMatchObject({ local: '1 a 3 dias úteis', devolucaoDias: 15 });
    expect(prazosDeEntrega({ returns_days: 'x' }).devolucaoDias).toBe(30);
    expect(prazosDeEntrega({ returns_days: 0 }).devolucaoDias).toBe(0);
  });

  it('listaPt', () => {
    expect(listaPt([])).toBe('');
    expect(listaPt(['a'])).toBe('a');
    expect(listaPt(['a', 'b', 'c'])).toBe('a, b e c');
  });

  it('as perguntas frequentes já não falam de Luanda nem do Multicaixa Express, e não ficam marcadores', () => {
    const ctx = contextoDaLoja({ shipping_days_express: '24 a 48 horas' }, LOJAS, METODOS);
    const respostas = FAQ_SECTIONS.flatMap((s) => s.questions.map((q) => preencherTexto(q.answer.replaceAll('{free_threshold}', '20 000 Kz'), ctx)));
    const tudo = respostas.join(' ');
    expect(tudo).not.toMatch(/Luanda|Multicaixa|\{/);
    expect(tudo).toContain('5 a 7 dias úteis nas cidades com loja (Huambo, Catumbela e Lubango)');
    expect(tudo).toContain('Neste momento: Pagamento na Entrega, Transferência Bancária e Pagar no Balcão (no levantamento na loja).');
    expect(tudo).toContain('até 30 dias a contar da entrega');
  });

  it('sem lojas nem métodos (a carregar), frases que ainda fazem sentido', () => {
    expect(preencherTexto('A {cidades_com_loja}; {metodos_pagamento}.', contextoDaLoja({}, [], []))).toBe('A nas cidades com loja; os que aparecem no checkout.');
  });

  it('os termos e o checkout usam a mesma configuração', () => {
    const devolucoes = termsSections({ returns_days: 14 }).find((x) => x.id === 'devolucoes');
    expect(JSON.stringify(devolucoes)).toContain('Tem 14 dias a contar da entrega');
    expect(descricaoDoEnvio(SHIPPING_METHODS.express, { shipping_days_express: '48 horas' })).toBe('Prioridade — 48 horas nas cidades com loja');
    expect(descricaoDoEnvio(SHIPPING_METHODS.delivery, {})).toBe('Receba na sua morada');
    expect(JSON.stringify(SHIPPING_METHODS)).not.toContain('Luanda');
  });
});
