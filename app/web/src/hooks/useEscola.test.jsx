import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let auth = { user: null, ready: true };
vi.mock('@/hooks/useAuth', () => ({ useAuth: () => auth }));

const { EscolaProvider, useEscola } = await import('./useEscola');
const { default: SeletorDeEscola } = await import('@/components/SeletorDeEscola');

const A = { id: 'a', nome: 'Escola A', papeis: ['professor'], permissoes: ['lancar_notas'] };
const B = { id: 'b', nome: 'Escola B', papeis: ['direccao'], permissoes: ['lancar_notas', 'confirmar_pagamentos'] };

let root;
let host;
let visto;
function Espia() {
  visto = useEscola();
  return null;
}
async function montar(carregar) {
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => root.render(<EscolaProvider carregar={carregar}><Espia /><SeletorDeEscola /></EscolaProvider>));
}

beforeEach(() => { localStorage.clear(); auth = { user: null, ready: true }; });
afterEach(() => { act(() => root?.unmount()); host?.remove(); });

describe('useEscola', () => {
  it('sem sessão não pergunta nada e não há escola', async () => {
    const carregar = vi.fn();
    await montar(carregar);
    expect(carregar).not.toHaveBeenCalled();
    expect(visto.estado).toBe('sem-sessao');
    expect(visto.escola).toBeNull();
    expect(visto.pode('lancar_notas')).toBe(false);
  });

  it('com sessão carrega as escolas, escolhe a primeira e responde ao pode()', async () => {
    auth = { user: { id: 'u1' }, ready: true };
    await montar(vi.fn().mockResolvedValue([A, B]));
    expect(visto.estado).toBe('pronta');
    expect(visto.escola.id).toBe('a');
    expect(visto.pode('lancar_notas')).toBe(true);
    expect(visto.pode('confirmar_pagamentos')).toBe(false);
    // com duas escolas, o seletor deixa trocar, e a escolha fica guardada
    const select = host.querySelector('select[aria-label="Escola"]');
    expect([...select.options].map((o) => o.textContent)).toEqual(['Escola A', 'Escola B']);
    await act(async () => { select.value = 'b'; select.dispatchEvent(new Event('change', { bubbles: true })); });
    expect(visto.escola.id).toBe('b');
    expect(visto.pode('confirmar_pagamentos')).toBe(true);
    expect(localStorage.getItem('rede-escola')).toBe('b');
  });

  it('a escola guardada que já não é da pessoa é ignorada', async () => {
    localStorage.setItem('rede-escola', 'escola-de-outro');
    auth = { user: { id: 'u1' }, ready: true };
    await montar(vi.fn().mockResolvedValue([B]));
    expect(visto.escola.id).toBe('b');
    // com uma só escola, mostra o nome sem seletor
    expect(host.querySelector('select')).toBeNull();
    expect(host.querySelector('[data-escola-actual]').textContent).toBe('Escola B');
  });

  it('sem escolas diz que não tem; com erro diz que falhou', async () => {
    auth = { user: { id: 'u1' }, ready: true };
    await montar(vi.fn().mockResolvedValue([]));
    expect(visto.estado).toBe('sem-escola');
    expect(host.textContent).toBe('');
    act(() => root.unmount());
    await montar(vi.fn().mockRejectedValue(new Error('sem rede')));
    expect(visto.estado).toBe('erro');
    expect(visto.escola).toBeNull();
  });
});
