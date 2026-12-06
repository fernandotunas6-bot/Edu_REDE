// Livraria Editora Adventista — Desenvolvido por Valentino Canguele
// © 2026 Valentino Canguele. Todos os direitos reservados. Proibido copiar, alterar ou redistribuir sem autorização escrita do autor.

import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// A porta da app: a escola (alunos, encarregados, professores) e a equipa usam a app (lib/portaDaApp.js).

let auth = { ready: true, user: null };
vi.mock('@/hooks/useAuth', () => ({ useAuth: () => auth }));
let semRede = false;
let perguntas = 0;
let area = null;
vi.mock('@/lib/escolaApi', () => ({
  minhaArea: async () => {
    perguntas += 1;
    if (semRede) throw new TypeError('Failed to fetch');
    return area;
  },
}));
vi.mock('@/lib/nativeApp', () => ({ pluginBrowser: async () => null }));

const { default: PortaDaApp } = await import('@/components/PortaDaApp');
const { lembrarPorta, portaLembrada } = await import('@/lib/portaDaApp');

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let root;
let host;
async function render(caminho = '/') {
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => { root.render(<MemoryRouter initialEntries={[caminho]}><PortaDaApp /></MemoryRouter>); });
  // A resposta da escola chega por um import dinâmico e uma promessa: deixa-se acabar.
  for (let i = 0; i < 3; i++) await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
  return host;
}

beforeEach(() => { localStorage.clear(); });
afterEach(() => {
  act(() => root?.unmount());
  host?.remove();
  auth = { ready: true, user: null };
  area = null;
  semRede = false;
  perguntas = 0;
});

const porta = (el) => el.querySelector('[data-porta-da-app]');

describe('PortaDaApp', () => {
  it('sem sessão, as boas-vindas com «Entrar» cobrem a loja; a página de entrada abre', async () => {
    let el = await render('/shop');
    expect(porta(el).textContent).toContain('A app da escola');
    expect(el.querySelector('[data-porta-entrar]').getAttribute('href')).toBe('/login?redirect=%2F');
    expect(porta(el).textContent).not.toContain('colportor');
    act(() => root.unmount());
    host.remove();
    el = await render('/login');
    expect(porta(el)).toBeNull();
  });

  it('antes de a sessão estar pronta não se mostra nada', async () => {
    auth = { ready: false, user: null };
    const el = await render('/');
    expect(porta(el)).toBeNull();
  });

  it('o encarregado (e o aluno, e o professor) passa, e fica lembrado neste aparelho', async () => {
    auth = { ready: true, user: { id: 'u7', role: 'customer' } };
    area = { aluno: null, professor: null, educandos: [{ id: 'a1', nome: 'Pedro' }] };
    const el = await render('/escola');
    expect(porta(el)).toBeNull();
    expect(portaLembrada('u7')).toBe(true);
  });

  it('a equipa passa sem perguntar à escola', async () => {
    auth = { ready: true, user: { id: 'u2', role: 'manager' } };
    const el = await render('/admin');
    expect(porta(el)).toBeNull();
    expect(perguntas).toBe(0);
  });

  it('quem não está na escola fica à porta, com a razão', async () => {
    auth = { ready: true, user: { id: 'u3', role: 'customer', email: 'cliente@exemplo.ao' } };
    const el = await render('/');
    expect(el.querySelector('[data-porta-razao]').dataset.portaRazao).toBe('fora_da_escola');
    expect(porta(el).textContent).toContain('cliente@exemplo.ao');
    expect(porta(el).textContent).toContain('Abrir o site no navegador');
    expect(porta(el).textContent).toContain('Peça à secretaria');
  });

  it('sem rede: quem já foi confirmado continua; os outros tentam outra vez', async () => {
    auth = { ready: true, user: { id: 'u4', role: 'customer' } };
    semRede = true;
    let el = await render('/escola');
    expect(porta(el).textContent).toContain('Ligue a Internet uma vez');
    const tentar = [...el.querySelectorAll('button')].find((b) => b.textContent.includes('Tentar outra vez'));
    semRede = false;
    area = { aluno: { id: 'a1' } };
    await act(async () => { tentar.click(); });
    for (let i = 0; i < 3; i++) await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
    expect(porta(el)).toBeNull();
    act(() => root.unmount());
    host.remove();
    // Confirmado antes: sem rede, a app abre na mesma.
    lembrarPorta('u5');
    auth = { ready: true, user: { id: 'u5', role: 'customer' } };
    semRede = true;
    el = await render('/escola');
    expect(porta(el)).toBeNull();
  });

  it('quem saiu da escola fica à porta, mesmo lembrado', async () => {
    lembrarPorta('u6');
    auth = { ready: true, user: { id: 'u6', role: 'customer' } };
    area = { aluno: null, professor: null, educandos: [] };
    const el = await render('/escola');
    expect(el.querySelector('[data-porta-razao]').dataset.portaRazao).toBe('fora_da_escola');
    expect(portaLembrada('u6')).toBe(false);
  });
});
