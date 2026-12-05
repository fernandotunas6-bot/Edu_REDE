import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { activeTabEscola } from '@/lib/mobileNav';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

vi.mock('@/lib/modoSite', () => ({ MODO_SITE: 'escola', MODO_ESCOLA: true, modoDoSite: () => 'escola' }));
vi.mock('@/hooks/use-mobile', () => ({ useIsMobile: () => true }));
vi.mock('@/hooks/useCart', () => ({ useCart: () => ({ cartItems: [] }) }));
vi.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ user: null, isAuthed: false }) }));

const { default: MobileBottomNav } = await import('@/components/MobileBottomNav');

let root;
let host;
async function mount(path) {
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => root.render(<MemoryRouter initialEntries={[path]}><MobileBottomNav /></MemoryRouter>));
}

afterEach(() => {
  act(() => root?.unmount());
  host?.remove();
});

describe('barra do telemóvel no site da escola', () => {
  it('leva às secções da escola, sem carrinho nem categorias', async () => {
    await mount('/cursos/informatica');
    const nav = document.querySelector('nav[aria-label="Navegação principal"]');
    const textos = [...nav.querySelectorAll('a, button')].map((a) => a.textContent.trim());
    expect(textos).toEqual(['Início', 'Cursos', 'Notícias', 'Horários', 'Transportes']);
    expect(nav.querySelector('a[aria-current="page"]').textContent).toBe('Cursos');
    expect(nav.textContent).not.toMatch(/Carrinho|Categorias/);
  });

  it('marca o separador certo', () => {
    expect(activeTabEscola('/')).toBe('inicio');
    expect(activeTabEscola('/noticias/x')).toBe('noticias');
    expect(activeTabEscola('/horarios')).toBe('horarios');
    expect(activeTabEscola('/cursosx')).toBeNull();
    expect(activeTabEscola('/contactos')).toBeNull();
  });
});
