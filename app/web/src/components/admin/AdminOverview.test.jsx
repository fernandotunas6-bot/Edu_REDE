// Livraria Editora Adventista — Desenvolvido por Valentino Canguele · 926 445 277 · valentinocanguele@gmail.com
// © 2026 Valentino Canguele. Todos os direitos reservados. Proibido copiar, alterar ou redistribuir sem autorização escrita do autor.

import React from 'react';
import { createRoot } from 'react-dom/client';
import { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import AdminOverview, { upToDateAreas } from './AdminOverview';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

// «Vendas de hoje» lê painel_gestao(); aqui basta saber se aparece (VendasDeHoje.test.jsx testa o cartão)
vi.mock('@/components/gestao/usePainelGestao', () => ({
  usePainelGestao: () => ({
    estado: 'ao-vivo',
    erro: '',
    dados: {
      agora: '2026-11-30T20:05:00', ve_tudo: true,
      resumo: { hoje: 165455, hoje_vendas: 1, mes: 165455, mes_vendas: 1 },
      lojas: [{ id: 'hua', nome: 'Livraria Adventista — Huambo', hoje: 165455 }],
      ultimas: [{ quando: '2026-11-30T19:10:47', alvo: 'hua', loja: 'Livraria Adventista — Huambo', canal: 'balcao', numero: 'FR N2026/1', total: 165455, artigos: 6 }],
    },
  }),
}));

let host;
let root;
beforeEach(() => {
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

const render = (props) => act(() => root.render(
  <AdminOverview userName="Ana" orders={[]} books={[]} lowStockBooks={[]} onNavigate={() => {}} onOpenOrders={() => {}}
    onEditBook={() => {}} onAddProduct={() => {}} {...props} />,
));
const buttons = () => [...host.querySelectorAll('button')];

describe('Início: as finanças', () => {
  it('os avisos das finanças entram no «Precisa de atenção», pela urgência, e o «Ver» abre a vista certa', () => {
    const onNavigate = vi.fn();
    render({
      perms: { finance: true },
      onNavigate,
      extraAttention: [
        { id: 'salarios-do-mes', severity: 'info', title: 'Salários de novembro de 2026: 1 por pagar', detail: 'Kz 120 000,00', action: { section: 'funcionarios', view: 'salarios' } },
        { id: 'salarios-atrasados', severity: 'warning', title: '2 salários de outubro de 2026 por pagar', detail: 'Kz 240 000,00', action: { section: 'funcionarios', view: 'salarios' } },
      ],
    });
    const list = host.querySelector('section[aria-labelledby="painel-atencao"]');
    expect(list.textContent).toContain('Precisa de atenção (2)');
    const rows = [...list.querySelectorAll('li')];
    expect(rows[0].textContent).toContain('2 salários de outubro de 2026 por pagar');
    act(() => rows[0].querySelector('button').click());
    expect(onNavigate).toHaveBeenCalledWith('funcionarios', { filter: undefined, view: 'salarios' });
  });

  it('atalhos para os Funcionários e as Entradas e saídas, para quem os pode abrir', () => {
    const onNavigate = vi.fn();
    render({ perms: { finance: true }, onNavigate });
    const labels = buttons().map((b) => b.textContent.trim());
    expect(labels).toEqual(expect.arrayContaining(['Funcionários', 'Entradas e saídas']));
    expect(labels).not.toContain('Produção da Editora');
    act(() => buttons().find((b) => b.textContent.includes('Entradas e saídas')).click());
    expect(onNavigate).toHaveBeenCalledWith('financas');
    render({ perms: { staff: true }, onNavigate });
    const only = buttons().map((b) => b.textContent.trim());
    expect(only).toContain('Funcionários');
    expect(only).not.toContain('Entradas e saídas');
  });

  it('«Tudo em dia» diz só o que a pessoa vê', () => {
    render({ perms: { finance: true } });
    expect(host.querySelector('[role="status"]').textContent).toBe(' Tudo em dia: nada atrasado nos salários.');
    expect(upToDateAreas({ orders: true, catalog: true })).toBe('nas encomendas, nos pagamentos nem na loja da escola');
    expect(upToDateAreas({ orders: true, catalog: true, finance: true }))
      .toBe('nas encomendas, nos pagamentos, na loja da escola nem nos salários');
    expect(upToDateAreas({})).toBe('');
  });
});

describe('Início: sem as vendas da Livraria', () => {
  it('nem quem vê os relatórios tem o cartão das vendas de hoje (o Painel de Gestão saiu)', () => {
    render({ perms: { reports: true, orders: true } });
    expect(host.querySelector('[data-vendas-hoje]')).toBeNull();
  });

  it('os números das encomendas dizem que são só da loja online', () => {
    render({ perms: { orders: true, reports: true } });
    const textos = host.textContent;
    expect(textos).toContain('Loja online (30 dias)');
    expect(textos).toContain('Mais vendidos online (30 dias)');
    expect(textos).toMatch(/Loja online · \S+, até dia \d+/);
  });
});
