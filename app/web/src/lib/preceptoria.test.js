// Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).

import { describe, expect, it } from 'vitest';
import { indexRegistry } from '@/lib/churchRegistryApi';
import { alunosPorIgreja, contagemPorIgreja, filtrarAlunos, igrejaDoAluno, situacaoDaIgreja } from '@/lib/preceptoria';

const REG = {
  fields: [{ id: 'f1', name: 'Missão Centro' }, { id: 'f2', name: 'Missão Sul' }],
  districts: [{ id: 'd1', name: 'Huambo Centro', field_id: 'f1' }, { id: 'd2', name: 'Lubango', field_id: 'f2' }],
  churches: [
    { id: 'c1', cn: '001', name: 'Central Huambo', district_id: 'd1', field_id: 'f1', active: true },
    { id: 'c2', cn: '002', name: 'Bairro Académico', district_id: 'd1', field_id: 'f1', active: true },
    { id: 'c3', cn: '100', name: 'Central Lubango', district_id: 'd2', field_id: 'f2', active: true },
  ],
  pastors: [], assignments: [], provinces: [], municipalities: [],
};
const idx = indexRegistry(REG);
const aluno = (id, sexo, igreja_id = null, igreja_outra = '', extra = {}) => ({
  id, nome: `Aluno ${id}`, numero_processo: `2026/${id}`, sexo, estado: 'activo', igreja_id, igreja_outra, turma: null, ...extra,
});
const ALUNOS = [
  aluno('1', 'F', 'c1'), aluno('2', 'M', 'c1'), aluno('3', 'F', 'c2'), aluno('4', 'M', 'c3'),
  aluno('5', 'F', null, 'Igreja Católica'), aluno('6', 'M', null, ' igreja católica '), aluno('7', 'F'),
  aluno('8', 'M', 'c1', '', { estado: 'transferido' }),
];

describe('a igreja de um aluno', () => {
  it('a do registo, a outra, ou nenhuma', () => {
    expect(igrejaDoAluno(ALUNOS[0], idx)).toBe('Central Huambo');
    expect(igrejaDoAluno(ALUNOS[4], idx)).toBe('Igreja Católica');
    expect(igrejaDoAluno(ALUNOS[6], idx)).toBe('');
    expect(ALUNOS.slice(3, 7).map(situacaoDaIgreja)).toEqual(['registo', 'outra', 'outra', 'sem']);
  });
});

describe('alunosPorIgreja', () => {
  const r = alunosPorIgreja(ALUNOS, idx);
  it('só os activos, por situação e por sexo', () => {
    expect(r.totais).toEqual({ alunos: 7, registo: 4, outra: 2, sem: 1, F: 4, M: 3 });
  });

  it('por igreja, distrito e campo, dos que têm mais para os que têm menos', () => {
    expect(r.porIgreja.map((i) => [i.nome, i.alunos, i.F, i.M])).toEqual([
      ['Central Huambo', 2, 1, 1], ['Bairro Académico', 1, 1, 0], ['Central Lubango', 1, 0, 1],
    ]);
    expect(r.porIgreja[0]).toMatchObject({ distrito: 'Huambo Centro', campo: 'Missão Centro', cn: '001' });
    expect(r.porDistrito.map((d) => [d.nome, d.igrejas, d.alunos])).toEqual([['Huambo Centro', 2, 3], ['Lubango', 1, 1]]);
    expect(r.porCampo.map((c) => [c.nome, c.alunos])).toEqual([['Missão Centro', 3], ['Missão Sul', 1]]);
  });

  it('as outras igrejas juntam-se pelo nome, sem olhar a maiúsculas nem espaços', () => {
    expect(r.outras).toEqual([expect.objectContaining({ nome: 'Igreja Católica', alunos: 2 })]);
  });

  it('com todos, também os que já saíram', () => {
    expect(alunosPorIgreja(ALUNOS, idx, { todos: true }).totais.alunos).toBe(8);
  });

  it('quantos alunos activos tem cada igreja', () => {
    expect([...contagemPorIgreja(ALUNOS)]).toEqual([['c1', 2], ['c2', 1], ['c3', 1]]);
  });
});

describe('filtrarAlunos', () => {
  const ids = (f) => filtrarAlunos(ALUNOS, idx, f).map((a) => a.id);
  it('por igreja, sem igreja e outra igreja', () => {
    expect(ids({ igreja: 'c1' })).toEqual(['1', '2']);
    expect(ids({ igreja: '__sem' })).toEqual(['7']);
    expect(ids({ igreja: '__outra' })).toEqual(['5', '6']);
    expect(ids({ igreja: 'c1', estado: '' })).toEqual(['1', '2', '8']);
  });

  it('pelo texto: o nome, o processo ou a igreja (sem acentos)', () => {
    expect(ids({ texto: 'academico' })).toEqual(['3']);
    expect(ids({ texto: '2026/4' })).toEqual(['4']);
  });
});
