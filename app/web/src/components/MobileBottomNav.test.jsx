// Livraria Editora Adventista — Desenvolvido por Valentino Canguele · 926 445 277 · valentinocanguele@gmail.com
// © 2026 Valentino Canguele. Todos os direitos reservados. Proibido copiar, alterar ou redistribuir sem autorização escrita do autor.

import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let mobile = true;
vi.mock('@/hooks/use-mobile', () => ({ useIsMobile: () => mobile }));
let authed = false;
vi.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ user: authed ? { id: 'u1' } : null, isAuthed: authed }) }));
const loadNotifications = vi.fn(async () => [
  { id: 'a', kind: 'community', read_at: null },
  { id: 'b', kind: 'community', read_at: null },
  { id: 'c', kind: 'support', read_at: null },
  { id: 'd', kind: 'community', read_at: '2026-11-07T10:00:00Z' },
]);
vi.mock('@/lib/communityApi', () => ({ loadNotifications, markAllNotificationsRead: vi.fn(), markNotificationRead: vi.fn() }));
const { resetNotificationsStore } = await import('@/hooks/useNotifications');

const { default: MobileBottomNav } = await import('./MobileBottomNav');

let root;
let host;
async function mount(path) {
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => root.render(<MemoryRouter initialEntries={[path]}><MobileBottomNav /></MemoryRouter>));
}
const nav = () => document.querySelector('nav[aria-label="Navegação principal"]');
const button = (text) => [...document.querySelectorAll('nav button, nav a')].find((b) => b.textContent.includes(text));

beforeEach(() => { mobile = true; authed = false; loadNotifications.mockClear(); resetNotificationsStore(); });
afterEach(() => { act(() => root?.unmount()); host?.remove(); });

describe('MobileBottomNav', () => {
  it('mostra Início, Comunidade, Avisos e Conta, sem carrinho nem categorias', async () => {
    await mount('/');
    expect(nav()).toBeTruthy();
    const labels = [...nav().querySelectorAll('a')].map((a) => a.textContent.trim());
    expect(labels).toEqual(['Início', 'Comunidade', 'Avisos', 'Conta']);
    expect(nav().textContent).not.toMatch(/Carrinho|Categorias/);
    expect(button('Início').getAttribute('aria-current')).toBe('page');
  });

  it('os Avisos abrem as notificações da conta e ficam activos lá', async () => {
    await mount('/profile?tab=notifications');
    expect(button('Avisos').getAttribute('href')).toBe('/profile?tab=notifications');
    expect(button('Avisos').getAttribute('aria-current')).toBe('page');
    expect(button('Conta').getAttribute('aria-current')).toBeNull();
  });

  it('conta os avisos por ler e os da comunidade com a conta aberta', async () => {
    authed = true;
    await mount('/');
    await act(async () => {});
    expect(button('Avisos').getAttribute('aria-label')).toBe('Avisos, 3 por ler');
    expect(button('Comunidade').getAttribute('aria-label')).toMatch(/2 avisos por ler/);
  });

  it('não aparece no computador nem nos ecrãs de tarefa', async () => {
    mobile = false;
    await mount('/');
    expect(nav()).toBeNull();
    act(() => root.unmount()); host.remove();
    mobile = true;
    await mount('/admin');
    expect(nav()).toBeNull();
  });
});
