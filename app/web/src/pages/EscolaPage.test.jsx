import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} };

vi.mock('@/components/Header.jsx', () => ({ default: () => null }));
vi.mock('@/components/Footer.jsx', () => ({ default: () => null }));
vi.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ ready: true, isAuthed: true }) }));
let escolaCtx;
vi.mock('@/hooks/useEscola', () => ({ useEscola: () => escolaCtx }));
const api = {
  listarMembros: vi.fn(), adicionarMembro: vi.fn(), actualizarMembro: vi.fn(), retirarMembro: vi.fn(),
};
vi.mock('@/lib/escolaMembrosApi', async (orig) => ({ ...(await orig()), ...api }));

const { default: EscolaPage } = await import('./EscolaPage');

let root;
let host;
async function montar() {
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => root.render(<MemoryRouter><EscolaPage /></MemoryRouter>));
}
afterEach(() => { act(() => root?.unmount()); host?.remove(); vi.clearAllMocks(); });

const ctx = (escola, perms = []) => ({
  estado: escola ? 'pronta' : 'sem-escola', escola, escolas: escola ? [escola] : [], escolher: () => {},
  pode: (k) => perms.includes(k),
});

describe('A minha escola', () => {
  it('sem escola, diz como entrar numa', async () => {
    escolaCtx = ctx(null);
    await montar();
    expect(host.textContent).toContain('Ainda não pertence a nenhuma escola');
  });

  it('o professor vê a escola e o papel, mas não os membros', async () => {
    escolaCtx = ctx({ id: 'a', nome: 'Escola A', papeis: ['professor'], permissoes: ['lancar_notas'] }, ['lancar_notas']);
    await montar();
    expect(host.querySelector('[data-escola-nome]').textContent).toBe('Escola A');
    expect(host.textContent).toContain('O seu papel: Professor');
    expect(host.querySelector('[aria-label="Membros da escola"]')).toBeNull();
    expect(api.listarMembros).not.toHaveBeenCalled();
  });

  it('a secretaria vê os membros; não pode pôr ninguém na direcção nem mexer nela, e só dá o que tem', async () => {
    escolaCtx = ctx({ id: 'a', nome: 'Escola A', papeis: ['secretaria'], permissoes: ['gerir_membros', 'gerir_alunos'] }, ['gerir_membros', 'gerir_alunos']);
    api.listarMembros.mockResolvedValue([
      { id: 'm1', nome: 'Diretora', email: 'd@a.ao', papel: 'direccao', permissoes: {}, activo: true },
      { id: 'm2', nome: 'Prof', email: 'p@a.ao', papel: 'professor', permissoes: { lancar_notas: true }, activo: true },
    ]);
    await montar();
    expect(api.listarMembros).toHaveBeenCalledWith('a');
    const papeis = [...host.querySelectorAll('select[aria-label="Papel"] option')].map((o) => o.value);
    expect(papeis).not.toContain('direccao');
    const perms = [...host.querySelectorAll('form button[role="switch"]')].map((b) => b.getAttribute('aria-label'));
    expect(perms).toEqual(['Membros', 'Alunos e encarregados']);
    const direccao = host.querySelector('[data-membro="d@a.ao"]');
    expect(direccao.querySelector('button')).toBeNull();
    expect(host.querySelector('[data-membro="p@a.ao"]').textContent).toContain('Lançar notas');
  });

  it('um email inválido não vai à rede', async () => {
    escolaCtx = ctx({ id: 'a', nome: 'Escola A', papeis: ['direccao'], permissoes: ['gerir_membros'] }, ['gerir_membros']);
    api.listarMembros.mockResolvedValue([]);
    await montar();
    await act(async () => host.querySelector('form[aria-label="Acrescentar membro"]').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })));
    expect(host.querySelector('[role="alert"]').textContent).toMatch(/email/);
    expect(api.adicionarMembro).not.toHaveBeenCalled();
  });
});
