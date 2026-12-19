// Livraria Editora Adventista — Desenvolvido por Valentino Canguele · 926 445 277 · valentinocanguele@gmail.com
// © 2026 Valentino Canguele. Todos os direitos reservados. Proibido copiar, alterar ou redistribuir sem autorização escrita do autor.

import React from 'react';
import { createRoot } from 'react-dom/client';
import { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import AdminOverview, { upToDateAreas } from './AdminOverview';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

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

const render = (props) => act(() => root.render(<AdminOverview userName="Ana" onNavigate={() => {}} {...props} />));
const botoes = () => [...host.querySelectorAll('button')].map((b) => b.textContent.trim());

describe('Início do painel da escola', () => {
  it('os avisos das finanças entram no «Precisa de atenção», e o «Ver» abre a vista certa', () => {
    const onNavigate = vi.fn();
    render({
      perms: { finance: true },
      onNavigate,
      extraAttention: [
        { id: 'salarios', severity: 'warning', title: 'Salários de Novembro por pagar', detail: '3 funcionários', action: { section: 'funcionarios', view: 'salarios' } },
      ],
    });
    expect(host.textContent).toContain('Precisa de atenção');
    expect(host.textContent).toContain('Salários de Novembro por pagar');
    const ver = [...host.querySelectorAll('button')].find((b) => b.textContent.includes('Ver'));
    act(() => ver.click());
    expect(onNavigate).toHaveBeenCalledWith('funcionarios', { filter: undefined, view: 'salarios' });
  });

  it('os avisos de secções que saíram com as vendas (Editora, encomendas) não aparecem', () => {
    render({
      perms: { finance: true },
      extraAttention: [{ id: 'producao-etapas-atrasadas', severity: 'critical', title: 'Etapas atrasadas', detail: '', action: { section: 'producao', view: 'etapas' } }],
    });
    expect(host.textContent).not.toContain('Etapas atrasadas');
    expect(host.textContent).toContain('Tudo em dia');
  });

  it('atalhos só para o que a pessoa pode abrir: pagamentos e facturas para as finanças', () => {
    render({ perms: { reports: true, payments: true, salesReports: true, finance: true } });
    const b = botoes();
    expect(b).toEqual(expect.arrayContaining(['Pagamentos e caixa', 'Métodos de pagamento', 'Documentos e facturas (KanGest)', 'Entradas e saídas', 'Funcionários']));
    expect(host.textContent).not.toMatch(/Adicionar produto|Encomendas|Produção da Editora/);
  });

  it('sem permissões, só o «Ver o site»', () => {
    render({ perms: {} });
    expect(botoes()).toEqual([]);
    expect(host.querySelector('a[href="/"]').textContent).toContain('Ver o site');
  });

  it('«Tudo em dia» diz só o que a pessoa vê', () => {
    expect(upToDateAreas({})).toBe('');
    expect(upToDateAreas({ finance: true })).toBe('nos salários');
    expect(upToDateAreas({ reports: true, finance: true })).toBe('nos pagamentos nem nos salários');
  });
});
