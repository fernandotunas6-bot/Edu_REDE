// Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).

import { describe, expect, it } from 'vitest';
import { TIPOS_DE_AVISO, contarAvisos, estadoDoAviso, quandoDoAviso, resumoDosCanais } from './escolaAvisos';

describe('resumoDosCanais', () => {
  it('o que saiu e o que falhou', () => {
    expect(resumoDosCanais({ email: 'enviado', sms: 'enviada', push: 2, sino: true })).toEqual({ saiu: 'Email · SMS · Push (2) · Sino do site', falhou: '' });
    expect(resumoDosCanais({ email: 'falhou', sms: 'daily_limit', push: 0, sino: true })).toEqual({ saiu: 'Sino do site', falhou: 'email, SMS (teto diário atingido)' });
    expect(resumoDosCanais(null)).toEqual({ saiu: '', falhou: '' });
  });
});

describe('estadoDoAviso', () => {
  it('por enviar, enviado e não saiu', () => {
    expect(estadoDoAviso({ enviado_em: null }).chave).toBe('por_enviar');
    const enviado = estadoDoAviso({ enviado_em: '2026-12-06T10:00:00Z', canais: { email: 'enviado', sms: 'invalid_phone' }, erro: '' });
    expect(enviado).toMatchObject({ chave: 'enviado', tom: 'green' });
    expect(enviado.detalhe).toBe('Email — Falhou: SMS (número inválido).');
    const perdido = estadoDoAviso({ enviado_em: '2026-12-06T10:00:00Z', canais: {}, erro: 'O encarregado não recebe avisos.' });
    expect(perdido).toMatchObject({ chave: 'nao_saiu', tom: 'red', detalhe: 'O encarregado não recebe avisos.' });
    expect(estadoDoAviso({ enviado_em: '2026-12-06T10:00:00Z', canais: {}, erro: '' }).detalhe).toBe('Nenhum canal disponível.');
  });
});

describe('contarAvisos', () => {
  it('por estado e por tipo', () => {
    const n = contarAvisos([
      { tipo: 'faltas', enviado_em: null },
      { tipo: 'faltas', enviado_em: 'x', canais: { sino: true } },
      { tipo: 'propina_vencida', enviado_em: 'x', canais: {} },
    ]);
    expect(n).toEqual({ total: 3, por_enviar: 1, enviado: 1, nao_saiu: 1, tipos: { faltas: 2, propina_vencida: 1 } });
  });
});

describe('TIPOS_DE_AVISO e quandoDoAviso', () => {
  it('os cinco tipos da base de dados', () => {
    expect(Object.keys(TIPOS_DE_AVISO)).toEqual(['propina_a_vencer', 'propina_vencida', 'notas_publicadas', 'faltas', 'trabalho_em_atraso']);
  });

  it('a hora é a de Luanda', () => {
    expect(quandoDoAviso('2026-12-06T13:05:00Z')).toMatch(/06\/12\/2026.*14:05/);
    expect(quandoDoAviso('')).toBe('');
    expect(quandoDoAviso('não é data')).toBe('');
  });
});
