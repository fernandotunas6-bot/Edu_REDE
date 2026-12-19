// Livraria Editora Adventista — Desenvolvido por Valentino Canguele
// © 2026 Valentino Canguele. Todos os direitos reservados. Proibido copiar, alterar ou redistribuir sem autorização escrita do autor.

import { describe, expect, it } from 'vitest';
import { RAZOES_DA_PORTA, abreSemSessao, esquecerPorta, lembrarPorta, portaLembrada, veredictoDaPorta } from './portaDaApp';

const armazem = () => {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
};

describe('veredictoDaPorta', () => {
  it('a mesma regra da Edge Function: a equipa e quem está na escola entram', () => {
    expect(veredictoDaPorta({ role: 'admin' })).toEqual({ ok: true });
    expect(veredictoDaPorta({ role: 'manager' })).toEqual({ ok: true });
    expect(veredictoDaPorta({ role: 'customer' })).toEqual({ ok: false, codigo: 'fora_da_escola' });
    expect(veredictoDaPorta().codigo).toBe('fora_da_escola');
    // quem está na escola entra; uma área vazia não chega
    expect(veredictoDaPorta({ role: 'customer', escola: { aluno: { id: 'a1' } } })).toEqual({ ok: true });
    expect(veredictoDaPorta({ role: 'customer', escola: { professor: { id: 'p1' } } })).toEqual({ ok: true });
    expect(veredictoDaPorta({ role: 'customer', escola: { aluno: null, professor: null, educandos: [] } }).codigo).toBe('fora_da_escola');
    expect(RAZOES_DA_PORTA.fora_da_escola.titulo).toBeTruthy();
  });
});

describe('abreSemSessao', () => {
  it('entrar, recuperar a palavra-passe e as regras abrem sem sessão; a loja não', () => {
    for (const c of ['/login', '/login/', '/forgot-password', '/reset-password', '/privacidade', '/termos']) {
      expect(abreSemSessao(c), c).toBe(true);
    }
    for (const c of ['/', '/shop', '/escola', '/admin', '/profile', '/loginx', '/colportor/candidatura']) expect(abreSemSessao(c), c).toBe(false);
  });
});

describe('a porta lembrada', () => {
  it('fica 30 dias para a mesma conta, e esquece-se', () => {
    const a = armazem();
    const agora = Date.UTC(2026, 11, 4);
    expect(portaLembrada('u1', agora, a)).toBe(false);
    lembrarPorta('u1', agora, a);
    expect(portaLembrada('u1', agora + 29 * 86400000, a)).toBe(true);
    expect(portaLembrada('u2', agora, a)).toBe(false);
    expect(portaLembrada('u1', agora + 31 * 86400000, a)).toBe(false);
    expect(portaLembrada(null, agora, a)).toBe(false);
    esquecerPorta(a);
    expect(portaLembrada('u1', agora, a)).toBe(false);
  });

  it('sem armazenamento, não lembra nem rebenta', () => {
    const partido = { getItem: () => { throw new Error('x'); }, setItem: () => { throw new Error('x'); }, removeItem: () => { throw new Error('x'); } };
    expect(portaLembrada('u1', Date.now(), partido)).toBe(false);
    expect(() => lembrarPorta('u1', Date.now(), partido)).not.toThrow();
    expect(() => esquecerPorta(partido)).not.toThrow();
  });
});
