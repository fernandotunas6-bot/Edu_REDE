// Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).

import { describe, expect, it } from 'vitest';
import {
  dataPorExtenso, disciplinasDaTurma, doKanGest, emDivida, formatarNota, hojeEmAngola, idade, kz, lerNota, mediaDoTrimestre, nomeDaTurma,
  normalizar, ordenarAnos, repartirPagamento, resumoDaDivida, telefoneAngolano, temAreaNaEscola, totaisDaCaixa,
} from './escola';

describe('lerNota', () => {
  it('aceita vírgula ou ponto, vazio é «por lançar»', () => {
    expect(lerNota('12,5')).toEqual({ valor: 12.5 });
    expect(lerNota(' 14 ')).toEqual({ valor: 14 });
    expect(lerNota('')).toEqual({ valor: null });
    expect(lerNota(null)).toEqual({ valor: null });
  });
  it('recusa o que a base de dados recusaria', () => {
    expect(lerNota('21').erro).toMatch(/0 a 20/);
    expect(lerNota('11', 10).erro).toMatch(/0 a 10/);
    expect(lerNota('12,555').erro).toBeTruthy();
    expect(lerNota('-1').erro).toBeTruthy();
    expect(lerNota('doze').erro).toBeTruthy();
  });
});

describe('mediaDoTrimestre', () => {
  it('média simples por omissão, arredondada a duas casas', () => {
    expect(mediaDoTrimestre({ mac: 12, npp: 13, npt: 14 })).toBe(13);
    expect(mediaDoTrimestre({ mac: 10, npp: 11, npt: 11 })).toBe(10.67);
  });
  it('com os pesos da classe; uma componente sem peso pode faltar', () => {
    expect(mediaDoTrimestre({ mac: 10, npp: 20, npt: 20 }, { mac: 2, npp: 1, npt: 1 })).toBe(15);
    expect(mediaDoTrimestre({ mac: 18, npp: null, npt: 12 }, { mac: 1, npp: 0, npt: 1 })).toBe(15);
  });
  it('null enquanto falta uma componente com peso', () => {
    expect(mediaDoTrimestre({ mac: 12, npp: '', npt: 14 })).toBeNull();
    expect(mediaDoTrimestre({ mac: 12, npp: 13, npt: undefined })).toBeNull();
  });
});

describe('dívidas e pagamentos', () => {
  const cobrancas = [
    { id: 'c3', descricao: 'Propina de Novembro', valor: 15000, valor_pago: 0, vencimento: '2026-11-10', estado: 'por_pagar' },
    { id: 'c1', descricao: 'Taxa de matrícula', valor: 5000, valor_pago: 5000, vencimento: '2026-09-01', estado: 'paga' },
    { id: 'c2', descricao: 'Propina de Outubro', valor: 15000, valor_pago: 5000, vencimento: '2026-10-10', estado: 'parcial' },
    { id: 'c4', descricao: 'Propina de Dezembro', valor: 15000, valor_pago: 0, vencimento: '2026-12-10', estado: 'por_pagar' },
    { id: 'c5', descricao: 'Uniforme', valor: 8000, valor_pago: 0, vencimento: '2026-10-01', estado: 'isenta' },
  ];

  it('emDivida: só as por pagar e as pagas em parte, da mais antiga para a mais recente', () => {
    expect(emDivida(cobrancas).map((c) => c.id)).toEqual(['c2', 'c3', 'c4']);
  });

  it('resumoDaDivida separa o vencido do que ainda vai vencer', () => {
    expect(resumoDaDivida(cobrancas, '2026-12-05')).toEqual({ total: 40000, vencido: 25000, quantas: 3 });
  });

  it('repartirPagamento paga primeiro o que venceu primeiro, como a base de dados', () => {
    const r = repartirPagamento(20000, cobrancas);
    expect(r.partes).toEqual([
      { cobranca_id: 'c2', descricao: 'Propina de Outubro', valor: 10000, completa: true },
      { cobranca_id: 'c3', descricao: 'Propina de Novembro', valor: 10000, completa: false },
    ]);
    expect(r.sobra).toBe(0);
    expect(r.divida).toBe(40000);
  });

  it('repartirPagamento só nas escolhidas, e diz o que sobra', () => {
    const r = repartirPagamento(20000, cobrancas, ['c4']);
    expect(r.partes).toEqual([{ cobranca_id: 'c4', descricao: 'Propina de Dezembro', valor: 15000, completa: true }]);
    expect(r.sobra).toBe(5000);
  });

  it('totaisDaCaixa não conta os recibos anulados', () => {
    expect(totaisDaCaixa([
      { valor: 15000, metodo: 'numerario' }, { valor: 5000, metodo: 'numerario' }, { valor: 30000, metodo: 'transferencia' },
      { valor: 99999, metodo: 'numerario', anulado: true },
    ])).toEqual({ total: 50000, porMetodo: { numerario: 20000, transferencia: 30000 }, quantos: 3 });
  });
});

describe('disciplinasDaTurma', () => {
  const disciplinas = [{ id: 'lp', nome: 'Língua Portuguesa' }, { id: 'mat', nome: 'Matemática' }, { id: 'fis', nome: 'Física' }, { id: 'er', nome: 'Educação Religiosa' }];
  const turma = { id: 't', classe_id: '10', curso_id: 'cfb' };

  it('o plano da classe e do curso da turma; a linha do curso ganha à comum; junta as atribuídas fora do plano', () => {
    const plano = [
      { classe_id: '10', curso_id: null, disciplina_id: 'lp', ordem: 1, com_exame: false, nuclear: true, carga_semanal: 4 },
      { classe_id: '10', curso_id: null, disciplina_id: 'mat', ordem: 2, com_exame: false, carga_semanal: 4 },
      { classe_id: '10', curso_id: 'cfb', disciplina_id: 'mat', ordem: 2, com_exame: true, carga_semanal: 5 },
      { classe_id: '10', curso_id: 'outro', disciplina_id: 'fis', ordem: 3 },
    ];
    const atribuicoes = [{ disciplina_id: 'mat', professor: { id: 'p1', nome: 'Ana' } }, { disciplina_id: 'er', professor: { id: 'p2', nome: 'Rui' } }];
    const r = disciplinasDaTurma(turma, plano, atribuicoes, disciplinas);
    expect(r.map((d) => d.id)).toEqual(['lp', 'mat', 'er']);
    expect(r[1]).toMatchObject({ nome: 'Matemática', com_exame: true, carga_semanal: 5, professor: { nome: 'Ana' } });
    expect(r[0]).toMatchObject({ nuclear: true, professor: null, no_plano: true });
    expect(r[2]).toMatchObject({ nome: 'Educação Religiosa', no_plano: false, ordem: 999 });
  });

  it('sem a lista de referência, o nome vem da atribuição', () => {
    const r = disciplinasDaTurma(turma, [], [{ disciplina_id: 'mat', disciplina: { id: 'mat', nome: 'Matemática' }, professor: null }]);
    expect(r).toHaveLength(1);
    expect(r[0].nome).toBe('Matemática');
  });
});

describe('formatos', () => {
  it('kz e formatarNota em português de Angola', () => {
    expect(kz(15000).replace(/\s/g, ' ')).toBe('15 000 Kz');
    expect(kz(null)).toBe('0 Kz');
    expect(formatarNota(12.5)).toBe('12,5');
    expect(formatarNota(null)).toBe('—');
    expect(formatarNota('')).toBe('—');
  });

  it('telefoneAngolano', () => {
    expect(telefoneAngolano('923456789')).toBe('+244 923 456 789');
    expect(telefoneAngolano('+244 923-456-789')).toBe('+244 923 456 789');
    expect(telefoneAngolano('00244923456789')).toBe('+244 923 456 789');
    expect(telefoneAngolano('')).toBe('');
    expect(telefoneAngolano('92345')).toBeNull();
  });

  it('nomeDaTurma, idade, datas', () => {
    expect(nomeDaTurma({ nome: 'A', turno: 'manha', classe: { nome: '7.ª Classe' } })).toBe('7.ª Classe A · Manhã');
    expect(nomeDaTurma(null)).toBe('');
    expect(idade('2014-12-06', '2026-12-05')).toBe(11);
    expect(idade('2014-12-05', '2026-12-05')).toBe(12);
    expect(hojeEmAngola(new Date('2026-12-05T23:30:00Z'))).toBe('2026-12-06');
    expect(dataPorExtenso('2026-12-05')).toMatch(/5 de dezembro de 2026/i);
  });

  it('ordenarAnos põe o activo primeiro e depois o mais recente', () => {
    const anos = [{ nome: '2025/2026', inicio: '2025-09-01' }, { nome: '2026/2027', inicio: '2026-09-01' }, { nome: '2024/2025', inicio: '2024-09-01', activo: true }];
    expect(ordenarAnos(anos).map((a) => a.nome)).toEqual(['2024/2025', '2026/2027', '2025/2026']);
  });

  it('normalizar ignora acentos e maiúsculas', () => {
    expect(normalizar('  João Ngola ')).toBe('joao ngola');
  });

  it('temAreaNaEscola: professor, aluno ou encarregado; a equipa sozinha não', () => {
    expect(temAreaNaEscola(null)).toBe(false);
    expect(temAreaNaEscola({ equipa: { secretaria: true }, educandos: [] })).toBe(false);
    expect(temAreaNaEscola({ professor: { id: 'p' }, educandos: [] })).toBe(true);
    expect(temAreaNaEscola({ educandos: [{ id: 'a' }] })).toBe(true);
  });
});

describe('doKanGest', () => {
  it('só enquanto um KanGest manda na escola, e só o que veio dele', () => {
    expect(doKanGest({ kangest_id: 7 }, { kangest: true })).toBe(true);
    expect(doKanGest({ kangest_id: 7 }, { kangest: false })).toBe(false);
    expect(doKanGest({ kangest_id: null }, { kangest: true })).toBe(false);
    expect(doKanGest(null, { kangest: true })).toBe(false);
    expect(doKanGest({ kangest_id: 7 }, undefined)).toBe(false);
  });
});
