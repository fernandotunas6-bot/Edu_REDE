// Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).

import { describe, expect, it } from 'vitest';
import {
  alertasDoAluno, aulasDoDia, diaDaSemana, faltasPorJustificar, iniciais, media, pedidosPendentes, podePedirJustificacao,
  proximoVencimento, taxaDePresenca,
} from './portalDaFamilia';

const falta = (extra = {}) => ({ aula_id: 'a', data: '2026-10-05', tempo: 1, disciplina: 'LP', estado: 'falta', justificacao: '', pedido: null, ...extra });

describe('a assiduidade', () => {
  it('a presença conta as faltas justificadas como faltas, e sem aulas não há percentagem', () => {
    expect(taxaDePresenca({ aulas: 40, faltas: 1, justificadas: 1, atrasos: 3 })).toBe(95);
    expect(taxaDePresenca({ aulas: 3, faltas: 1, justificadas: 0 })).toBe(67);
    expect(taxaDePresenca({ aulas: 0, faltas: 0 })).toBeNull();
    expect(taxaDePresenca(null)).toBeNull();
  });

  it('só uma falta sem pedido à espera se pode justificar (a recusada pede-se outra vez)', () => {
    expect(podePedirJustificacao(falta())).toBe(true);
    expect(podePedirJustificacao(falta({ pedido: { estado: 'recusada' } }))).toBe(true);
    expect(podePedirJustificacao(falta({ pedido: { estado: 'pendente' } }))).toBe(false);
    expect(podePedirJustificacao(falta({ estado: 'falta_justificada' }))).toBe(false);
    expect(podePedirJustificacao(falta({ estado: 'atraso' }))).toBe(false);
  });

  it('as faltas por justificar e os pedidos à espera', () => {
    const registos = [falta(), falta({ pedido: { estado: 'pendente' } }), falta({ estado: 'falta_justificada', pedido: { estado: 'aceite' } }), falta({ estado: 'atraso' })];
    expect(faltasPorJustificar(registos)).toHaveLength(1);
    expect(pedidosPendentes(registos)).toHaveLength(1);
  });
});

describe('o horário do dia', () => {
  it('o dia da semana como o horário o guarda (segunda = 1, domingo = 7)', () => {
    expect(diaDaSemana('2026-12-07')).toBe(1);
    expect(diaDaSemana('2026-12-12')).toBe(6);
    expect(diaDaSemana('2026-12-06')).toBe(7);
  });

  it('as aulas de um dia, pela hora', () => {
    const horario = [
      { dia_semana: 1, inicio: '07:50', disciplina: 'LP' }, { dia_semana: 1, inicio: '07:00', disciplina: 'MAT' },
      { dia_semana: 3, inicio: '09:00', disciplina: 'FIS' },
    ];
    expect(aulasDoDia(horario, '2026-12-07').map((h) => h.disciplina)).toEqual(['MAT', 'LP']);
    expect(aulasDoDia(horario, '2026-12-06')).toEqual([]);
  });
});

describe('as propinas e os alertas', () => {
  const cobrancas = [
    { descricao: 'Novembro', valor: 30000, valor_pago: 10000, estado: 'parcial', vencimento: '2026-11-10' },
    { descricao: 'Dezembro', valor: 30000, valor_pago: 0, estado: 'por_pagar', vencimento: '2026-12-10' },
    { descricao: 'Janeiro', valor: 30000, valor_pago: 0, estado: 'por_pagar', vencimento: '2027-01-10' },
    { descricao: 'Outubro', valor: 30000, valor_pago: 30000, estado: 'paga', vencimento: '2026-10-10' },
  ];

  it('a próxima propina a vencer, com o que falta', () => {
    expect(proximoVencimento(cobrancas, '2026-12-06')).toEqual({ descricao: 'Dezembro', vencimento: '2026-12-10', valor: 30000 });
    expect(proximoVencimento(cobrancas, '2027-02-01')).toBeNull();
  });

  it('os alertas: o vencido, as faltas por justificar (com o convite ao encarregado) e os pedidos à espera', () => {
    const portal = { avisos: { recebe: true }, assiduidade: { registos: [falta(), falta(), falta({ pedido: { estado: 'pendente' } })] } };
    const alertas = alertasDoAluno({ portal, cobrancas, hoje: '2026-12-06' });
    expect(alertas.map((a) => a.aba)).toEqual(['propinas', 'faltas', 'faltas']);
    expect(alertas[0].texto).toMatch(/^20\s000 Kz em propinas já venceram\.$/);
    expect(alertas[1].texto).toBe('2 faltas por justificar. Se houve motivo, peça a justificação.');
    expect(alertas[2].texto).toBe('1 pedido de justificação à espera do director de turma.');
  });

  it('o aluno (sem a escolha dos avisos) não é convidado a pedir; sem nada, sem alertas', () => {
    const portal = { avisos: null, assiduidade: { registos: [falta()] } };
    expect(alertasDoAluno({ portal, hoje: '2026-12-06' })[0].texto).toBe('1 falta por justificar.');
    expect(alertasDoAluno({ portal: { assiduidade: { registos: [] } }, cobrancas: [], hoje: '2026-12-06' })).toEqual([]);
  });
});

describe('os textos', () => {
  it('as iniciais e a média', () => {
    expect(iniciais('Ana Maria Kiala')).toBe('AK');
    expect(iniciais('pedro')).toBe('P');
    expect(iniciais('')).toBe('?');
    expect(media(13.43)).toBe('13,4');
    expect(media(null)).toBe('');
  });
});
