import { describe, expect, it, vi } from 'vitest';
import { CHAVE_ESCOLA_GUARDADA, escolaDaSessao, guardarEscola, lerEscolaGuardada, minhasEscolas } from './escolasApi';

const A = { id: 'a', nome: 'Escola A' };
const B = { id: 'b', nome: 'Escola B' };

describe('escolas da sessão', () => {
  it('minhasEscolas chama minhas_escolas e arruma a resposta', async () => {
    const rpc = vi.fn().mockResolvedValue({ data: [{ id: 'a', nome: 'Escola A', slug: 'escola-a', papeis: ['professor'], permissoes: null }], error: null });
    const escolas = await minhasEscolas({ rpc });
    expect(rpc).toHaveBeenCalledWith('minhas_escolas');
    expect(escolas).toEqual([{ id: 'a', nome: 'Escola A', slug: 'escola-a', logo_url: null, papeis: ['professor'], permissoes: [] }]);
  });

  it('um erro da base de dados não passa por lista vazia', async () => {
    const rpc = vi.fn().mockResolvedValue({ data: null, error: new Error('falhou') });
    await expect(minhasEscolas({ rpc })).rejects.toThrow('falhou');
  });

  it('a escola guardada vale se ainda for da pessoa; senão a primeira; sem escolas, nenhuma', () => {
    expect(escolaDaSessao([A, B], 'b')).toBe(B);
    expect(escolaDaSessao([A, B], 'de-outra-pessoa')).toBe(A);
    expect(escolaDaSessao([A, B], null)).toBe(A);
    expect(escolaDaSessao([], 'a')).toBeNull();
    expect(escolaDaSessao(undefined, 'a')).toBeNull();
  });

  it('guarda e esquece a escolha, e não rebenta sem armazenamento', () => {
    const mem = new Map();
    const storage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v), removeItem: (k) => mem.delete(k) };
    guardarEscola('b', storage);
    expect(mem.get(CHAVE_ESCOLA_GUARDADA)).toBe('b');
    expect(lerEscolaGuardada(storage)).toBe('b');
    guardarEscola(null, storage);
    expect(lerEscolaGuardada(storage)).toBeNull();
    const partido = { getItem: () => { throw new Error('privado'); }, setItem: () => { throw new Error('privado'); } };
    expect(lerEscolaGuardada(partido)).toBeNull();
    expect(() => guardarEscola('a', partido)).not.toThrow();
  });
});
