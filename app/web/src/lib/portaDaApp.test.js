// Livraria Editora Adventista — Desenvolvido por Valentino Canguele
// © 2026 Valentino Canguele. Todos os direitos reservados. Proibido copiar, alterar ou redistribuir sem autorização escrita do autor.

import { describe, expect, it } from 'vitest';
import { RAZOES_DA_PORTA, abreSemSessao, esquecerPorta, lembrarPorta, portaLembrada, veredictoDaPorta } from './portaDaApp';

const armazem = () => {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
};

describe('veredictoDaPorta', () => {
  it('a mesma regra da Edge Function: a equipa e o colportor activo entram', () => {
    expect(veredictoDaPorta({ role: 'admin' })).toEqual({ ok: true });
    expect(veredictoDaPorta({ role: 'manager', ficha: { status: 'suspenso' } })).toEqual({ ok: true });
    expect(veredictoDaPorta({ role: 'customer', ficha: { status: 'activo' } })).toEqual({ ok: true });
    expect(veredictoDaPorta({ role: 'customer', ficha: null })).toEqual({ ok: false, codigo: 'nao_e_colportor' });
    expect(veredictoDaPorta({ role: 'customer', ficha: { status: 'recusado' } }).codigo).toBe('nao_e_colportor');
    expect(veredictoDaPorta({ role: 'customer', ficha: { status: 'em_analise' } }).codigo).toBe('candidatura');
    expect(veredictoDaPorta({ role: 'customer', ficha: { status: 'inactivo' } }).codigo).toBe('ficha_parada');
    expect(veredictoDaPorta().codigo).toBe('nao_e_colportor');
    // quem está na escola entra; uma área vazia não chega
    expect(veredictoDaPorta({ role: 'customer', escola: { aluno: { id: 'a1' } } })).toEqual({ ok: true });
    expect(veredictoDaPorta({ role: 'customer', escola: { professor: { id: 'p1' } } })).toEqual({ ok: true });
    expect(veredictoDaPorta({ role: 'customer', escola: { aluno: null, professor: null, educandos: [] } }).codigo).toBe('nao_e_colportor');
    for (const codigo of ['candidatura', 'ficha_parada', 'nao_e_colportor']) expect(RAZOES_DA_PORTA[codigo].titulo).toBeTruthy();
  });
});

describe('abreSemSessao', () => {
  it('entrar, recuperar a palavra-passe, as regras e a candidatura abrem sem sessão; a loja não', () => {
    for (const c of ['/login', '/login/', '/forgot-password', '/reset-password', '/privacidade', '/termos', '/colportor/candidatura', '/colportor/verificar/CPT-0007']) {
      expect(abreSemSessao(c), c).toBe(true);
    }
    for (const c of ['/', '/shop', '/colportor', '/admin', '/profile', '/loginx', '/colportor/candidaturas-falsas']) expect(abreSemSessao(c), c).toBe(false);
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
