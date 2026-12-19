// Livraria Editora Adventista — Desenvolvido por Valentino Canguele · 926 445 277 · valentinocanguele@gmail.com
// © 2026 Valentino Canguele. Todos os direitos reservados. Proibido copiar, alterar ou redistribuir sem autorização escrita do autor.

import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let auth = {};
vi.mock('@/hooks/useAuth', () => ({ useAuth: () => auth }));
vi.mock('@/hooks/useAuthDialog', () => ({ useAuthDialog: () => ({ openAuth: () => {} }) }));
vi.mock('@/components/UserAvatar', () => ({ default: () => <span /> }));

const { UserMenu } = await import('./UserMenu');

let root;
let host;
async function openMenu() {
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => root.render(<MemoryRouter><UserMenu /></MemoryRouter>));
  const trigger = host.querySelector('button[aria-label="Menu da conta"]');
  await act(async () => {
    trigger.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0, ctrlKey: false, pointerType: 'mouse' }));
  });
  return document.body.querySelector('[role="menu"]');
}
afterEach(() => { act(() => root?.unmount()); host?.remove(); document.body.innerHTML = ''; });

const user = { id: 'u1', name: 'Ana', email: 'ana@exemplo.ao' };
const links = (menu) => [...menu.querySelectorAll('a')].map((a) => `${a.textContent.trim()} → ${a.getAttribute('href')}`);

describe('menu da conta, por contexto', () => {
  it('cliente: só a conta, com as vistas no endereço', async () => {
    auth = { user, isAdmin: false, canAccessAdmin: false, hasPermission: () => false, logout: () => {} };
    const menu = await openMenu();
    expect(menu.textContent).toContain('A minha conta');
    expect(links(menu)).toContain('Definições → /profile?tab=settings');
    expect(menu.textContent).not.toMatch(/Encomendas|Sugestões/);
    expect(menu.textContent).not.toContain('Equipa');
    expect(menu.textContent).not.toContain('Colportagem');
  });

  it('gestor: o painel e só as secções que pode abrir', async () => {
    auth = { user, isAdmin: false, canAccessAdmin: true, hasPermission: (k) => k === 'manage_finance', logout: () => {} };
    const menu = await openMenu();
    expect(menu.textContent).toContain('Painel da equipa');
    const l = links(menu);
    expect(l).toContain('Entradas e saídas → /admin?tab=financas');
    expect(l).toContain('Funcionários → /admin?tab=funcionarios');
    expect(l.some((x) => x.includes('/admin?tab=orders') || x.includes('/admin?tab=apps'))).toBe(false);
  });
});
