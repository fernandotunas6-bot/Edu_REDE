// Livraria Editora Adventista — Desenvolvido por Valentino Canguele · 926 445 277 · valentinocanguele@gmail.com
// © 2026 Valentino Canguele. Todos os direitos reservados. Proibido copiar, alterar ou redistribuir sem autorização escrita do autor.

import { describe, expect, it } from 'vitest';
import { editoraAttention, mergeAttention } from './editoraAttention';

const TODAY = '2026-11-08';
const ids = (r) => r.items.map((i) => i.id);

describe('editoraAttention', () => {
  it('sem a permissão das finanças: nada', () => {
    expect(editoraAttention({ perms: { orders: true }, payroll: [{ period: '2026-10-01', net: 1 }], today: TODAY })).toEqual({ items: [], badges: {} });
  });

  it('as finanças: salários de meses fechados por pagar, e os do mês só a partir do dia 25', () => {
    const payroll = [
      { period: '2026-10-01', net: 150000, status: 'por_pagar' },
      { period: '2026-10-01', net: 90000, status: 'por_pagar' },
      { period: '2026-11-01', net: 120000, status: 'por_pagar' },
    ];
    const early = editoraAttention({ perms: { finance: true }, payroll, today: TODAY });
    expect(ids(early)).toEqual(['salarios-atrasados']);
    expect(early.items[0].title).toBe('2 salários de outubro de 2026 por pagar');
    expect(early.items[0].action).toEqual({ section: 'funcionarios', view: 'salarios' });
    expect(early.badges.funcionarios).toEqual({ count: 2, tone: 'warning' });
    const late = editoraAttention({ perms: { finance: true }, payroll: payroll.slice(2), today: '2026-11-26' });
    expect(late.items.map((i) => i.title)).toEqual(['Salários de novembro de 2026: 1 por pagar']);
  });
});

describe('mergeAttention', () => {
  it('junta pela urgência, mantendo a ordem dentro do mesmo nível', () => {
    const a = [{ id: 'a1', severity: 'warning' }, { id: 'a2', severity: 'info' }];
    const b = [{ id: 'b1', severity: 'critical' }, { id: 'b2', severity: 'warning' }];
    expect(mergeAttention(a, b).map((i) => i.id)).toEqual(['b1', 'a1', 'b2', 'a2']);
  });
});
