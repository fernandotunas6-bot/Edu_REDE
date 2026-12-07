// @vitest-environment node
// Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).

import { describe, expect, it } from 'vitest';
import {
  dataCurta, folhaDaCaixa, folhaDaTurma, folhaDasMatriculas, folhaDasTurmas, folhaDosAlunos, folhaDosDevedores, folhasDaPauta,
  folhaDoHorario, folhasDasCargas, folhasDasTurmas, formatarCelula, horaEmAngola, momento, nomeDoFicheiro, paraCsv, paraXlsx,
} from './escolaExportar';

// o .xlsx é um ZIP sem compressão: os XML das folhas leem-se tal e qual dentro dos bytes
const texto = async (blob) => new TextDecoder().decode(new Uint8Array(await blob.arrayBuffer()));
const folhaXml = (zip, n) => zip.split(`xl/worksheets/sheet${n}.xml<?xml`)[1].split('</worksheet>')[0];

const AGORA = new Date('2026-12-07T08:30:00Z'); // 09:30 em Angola
const T7A = { id: 't7a', nome: 'A', turno: 'manha', capacidade: 30, alunos: 2, sala: '12', classe: { nome: '7.ª Classe' }, curso: null, director: { nome: 'Rosa Kalunga' } };
const T10B = { id: 't10b', nome: 'B', turno: 'tarde', capacidade: 35, alunos: 34, sala: '', classe: { nome: '10.ª Classe' }, curso: { nome: 'Ciências Físicas e Biológicas' }, director: null };

describe('as peças das exportações', () => {
  it('o nome do ficheiro leva a data de Angola, sem acentos nem barras', () => {
    expect(nomeDoFicheiro('Alunos 2026/2027', 'xlsx', AGORA)).toBe('alunos-2026-2027-2026-12-07.xlsx');
    expect(nomeDoFicheiro('Matrículas — 1.º ciclo', 'csv', AGORA)).toBe('matriculas-1-ciclo-2026-12-07.csv');
    expect(nomeDoFicheiro('', 'csv', new Date('2026-12-07T23:30:00Z'))).toBe('lista-2026-12-08.csv');
  });

  it('as datas e as horas em Angola, e as células da impressão', () => {
    expect(dataCurta('2026-12-07')).toBe('07/12/2026');
    expect(dataCurta(null)).toBe('');
    expect(horaEmAngola('2026-12-07T08:30:00Z')).toBe('09:30');
    expect(momento(AGORA)).toBe('07/12/2026 às 09:30');
    expect(formatarCelula(15000, 'kz')).toMatch(/^15\s000 Kz$/u);
    expect(formatarCelula(12.5, 'nota')).toBe('12,5');
    expect(formatarCelula(null, 'nota')).toBe('');
    expect(formatarCelula(1234, 'numero')).toMatch(/^1\s?234$/u);
    expect(formatarCelula('7.ª A')).toBe('7.ª A');
  });
});

describe('as folhas das listas', () => {
  it('os alunos: a turma do ano, o estado e o encarregado principal', () => {
    const f = folhaDosAlunos({
      alunos: [
        { id: 'a1', numero_processo: '2026/001', nome: 'Ana Tchissola', sexo: 'F', data_nascimento: '2013-04-02', documento: '00123LA041', estado: 'activo', telefone: '', email: 'ana@exemplo.ao' },
        { id: 'a2', numero_processo: '2026/002', nome: 'Bruno Sapalo', estado: 'suspenso' },
      ],
      matriculas: { a1: { turma_id: 't7a' } },
      turmaPorId: new Map([['t7a', T7A]]),
      encarregados: { a1: { nome: 'Maria Tchissola', telefone: '+244 923 456 789' } },
      ano: { nome: '2026/2027' },
      filtro: 'Todos os estados',
    });
    expect(f.titulo).toBe('Alunos — 2026/2027');
    expect(f.subtitulo).toBe('Todos os estados · 2 alunos');
    expect(f.colunas.map((c) => c.titulo)).toContain('Turma em 2026/2027');
    expect(f.linhas[0]).toEqual([1, '2026/001', 'Ana Tchissola', 'F', '02/04/2013', '00123LA041', '7.ª Classe A · Manhã', 'Activo', 'Maria Tchissola', '+244 923 456 789', '', 'ana@exemplo.ao']);
    expect(f.linhas[1].slice(6, 10)).toEqual(['', 'Suspenso', '', '']);
  });

  it('as matrículas: o tipo curto, a data e o desconto só quando há', () => {
    const f = folhaDasMatriculas({
      matriculas: [
        { turma_id: 't7a', tipo: 'confirmacao', data: '2026-08-20', desconto_percentagem: 0, estado: 'activa', aluno: { nome: 'Ana', numero_processo: '1' } },
        { turma_id: 't7a', tipo: 'matricula', data: '2026-09-01', desconto_percentagem: '25', estado: 'anulada', aluno: { nome: 'Rui', numero_processo: '2' } },
      ],
      turmaPorId: new Map([['t7a', T7A]]),
      ano: { nome: '2026/2027' },
    });
    expect(f.linhas[0]).toEqual([1, '1', 'Ana', '7.ª Classe A · Manhã', 'Confirmação', '20/08/2026', null, 'Activa']);
    expect(f.linhas[1].slice(4)).toEqual(['Matrícula', '01/09/2026', 25, 'Anulada']);
  });

  it('as turmas, com os totais, e o livro com a lista nominal de cada uma', () => {
    const f = folhaDasTurmas({ turmas: [T7A, T10B], ano: { nome: '2026/2027' } });
    expect(f.linhas[1]).toEqual(['10.ª Classe B · Tarde', 'Ciências Físicas e Biológicas', '', 34, 35, 1, '']);
    expect(f.rodape).toEqual([['Total', '', '', 36, 65, 29, '']]);

    const livro = folhasDasTurmas({
      turmas: [T7A, T10B],
      ano: { nome: '2026/2027' },
      matriculas: [
        { turma_id: 't7a', estado: 'activa', aluno: { nome: 'Zeca', numero_processo: '9', sexo: 'M' } },
        { turma_id: 't7a', estado: 'anulada', aluno: { nome: 'Anulado', numero_processo: '8' } },
        { turma_id: 't7a', estado: 'concluida', aluno: { nome: 'Ana', numero_processo: '7', data_nascimento: '2013-01-05' } },
      ],
    });
    expect(livro).toHaveLength(3);
    expect(livro[1].nome).toBe('7.ª Classe A Manhã');
    expect(livro[1].titulo).toBe('Lista nominal — 7.ª Classe A · Manhã (2026/2027)');
    expect(livro[1].subtitulo).toBe('Director(a) de turma: Rosa Kalunga · Sala 12 · 2 alunos');
    expect(livro[1].linhas).toEqual([[1, '7', 'Ana', '', '05/01/2013', 'Concluída'], [2, '9', 'Zeca', 'M', '', 'Activa']]);
    expect(livro[2].linhas).toEqual([]);
    expect(folhaDaTurma({ turma: T10B, alunos: [] }).subtitulo).toBe('0 alunos');
  });

  it('os devedores, com o telefone do encarregado e os totais', () => {
    const f = folhaDosDevedores({
      devedores: [
        { id: 'a1', aluno: { nome: 'Ana', numero_processo: '1' }, vencido: 30000, total: 45000.5, quantas: 3, desde: '2026-10-10' },
        { id: 'a2', aluno: { nome: 'Rui', numero_processo: '2' }, vencido: 15000, total: 15000, quantas: 1, desde: '2026-11-10' },
      ],
      encarregados: { a2: { nome: 'Paulo', telefone: '+244 912 000 000' } },
      soVencidas: true,
      hoje: '2026-12-07',
    });
    expect(f.subtitulo).toBe('Só com dívida vencida · situação a 07/12/2026 · 2 alunos');
    expect(f.linhas[1]).toEqual([2, 'Rui', '2', 'Paulo', '+244 912 000 000', 15000, 15000, 1, '10/11/2026']);
    expect(f.rodape).toEqual([['', 'Total', '', '', '', 45000, 60000.5, 4, '']]);
  });

  it('a caixa do dia: pela ordem da entrada, os anulados fora do total, e o total de cada forma', () => {
    const f = folhaDaCaixa({
      dia: '2026-12-07',
      recibos: [
        { recibo: 'REC-2026-000003', recebido_em: '2026-12-07T10:05:00Z', metodo: 'multicaixa', referencia: 'MCX1', valor: 20000, aluno: { nome: 'Rui' } },
        { recibo: 'REC-2026-000002', recebido_em: '2026-12-07T09:00:00Z', metodo: 'numerario', valor: 5000, anulado: true, aluno: { nome: 'Eva' } },
        { recibo: 'REC-2026-000001', recebido_em: '2026-12-07T07:45:00Z', metodo: 'numerario', valor: 15000, origem: 'kangest', aluno: { nome: 'Ana' } },
      ],
    });
    expect(f.titulo).toBe('Caixa do dia 07/12/2026');
    expect(f.subtitulo).toBe('2 recibos · 1 anulado (fora do total)');
    expect(f.linhas.map((l) => l[0])).toEqual(['08:45', '10:00', '11:05']);
    expect(f.linhas[0][4]).toBe('Numerário · KanGest');
    expect(f.linhas[1][7]).toBe('Anulado');
    expect(f.rodape).toEqual([
      ['', '', 'Total do dia', '', '', '', 35000, ''],
      ['', '', 'Multicaixa Express', '', '', '', 20000, ''],
      ['', '', 'Numerário', '', '', '', 15000, ''],
    ]);
  });
});

describe('as cargas horárias e o horário', () => {
  it('as quatro folhas do mapa: turmas, disciplinas, professores (com o que passa do máximo) e salas', () => {
    const [turmas, disciplinas, professores, salas] = folhasDasCargas({
      ano: { nome: '2026/2027' },
      turmas: [{
        nome: '7.ª Classe A', turno: 'manha', curso: null, sala: 'S1', alunos: 30, capacidade: 32, carga: 30, marcados: 26, sem_professor: 1,
        disciplinas: [{ nome: 'Matemática', carga: 5, marcados: 5, professor: 'Ana' }, { nome: 'Física', carga: 3, marcados: 1, professor: null }],
      }],
      professores: [
        { nome: 'Ana', activo: true, turmas: 3, disciplinas: ['Matemática', 'Física'], atribuida: 26, marcados: 20, carga_maxima: 24 },
        { nome: 'Rui', activo: false, turmas: 0, disciplinas: [], atribuida: 0, marcados: 0, carga_maxima: 0 },
      ],
      salas: [{ nome: 'S1', tipo: 'laboratorio', capacidade: 28, ocupados: 30, turmas: [{ nome: '7.ª A', nao_cabe: true }, { nome: '8.ª B' }] }],
    });
    expect(turmas.titulo).toBe('Cargas horárias — 2026/2027: turmas');
    expect(turmas.linhas).toEqual([['7.ª Classe A · Manhã', '', 'S1', 30, 32, 30, 26, 4, 1]]);
    expect(disciplinas.linhas[1]).toEqual(['7.ª Classe A · Manhã', 'Física', 3, 1, 'sem professor']);
    expect(professores.linhas).toEqual([
      ['Ana', 'Sim', 3, 'Matemática, Física', 26, 20, 24, 2],
      ['Rui', 'Não', 0, '', 0, 0, 0, null],
    ]);
    expect(salas.linhas).toEqual([['S1', 'Laboratório', 28, 30, '7.ª A (não cabe), 8.ª B']]);
  });

  it('o horário em grelha: um tempo por linha, um dia por coluna, a sala só quando é outra', () => {
    const f = folhaDoHorario({
      turma: { nome: 'A', turno: 'manha', classe: { nome: '7.ª Classe' }, sala: 'S1', director: { nome: 'Rosa' } },
      ano: { nome: '2026/2027' },
      horario: [
        { dia_semana: 1, inicio: '07:50', fim: '08:35', disciplina: 'Física', professor: 'Rui', sala: 'Lab' },
        { dia_semana: 1, inicio: '07:00', fim: '07:45', disciplina: 'Matemática', professor: 'Ana', sala: 'S1' },
        { dia_semana: 3, inicio: '07:00', fim: '07:45', disciplina: 'Educação Física' },
      ],
    });
    expect(f.titulo).toBe('Horário — 7.ª Classe A · Manhã (2026/2027)');
    expect(f.subtitulo).toBe('Sala S1 · Director(a) de turma: Rosa');
    expect(f.colunas.map((c) => c.titulo)).toEqual(['Tempo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta']);
    expect(f.linhas).toEqual([
      ['07:00–07:45', 'Matemática (Ana)', '', 'Educação Física', '', ''],
      ['07:50–08:35', 'Física (Rui) · Sala Lab', '', '', '', ''],
    ]);
  });
});

describe('a pauta', () => {
  const base = {
    turma: { nome: 'A', turno: 'manha', classe: '9.ª Classe', ano_lectivo: '2025/2026' },
    escala: { maxima: 20, minima: 10 },
    disciplinas: [{ id: 'lp', nome: 'Língua Portuguesa', com_exame: true }, { id: 'mat', nome: 'Matemática', com_exame: false }],
  };

  it('do trimestre: a MT de cada disciplina, e o MAC, a NPP e a NPT no detalhe', () => {
    const [pauta, detalhe, legenda] = folhasDaPauta({
      ...base, trimestre: 2,
      alunos: [{ numero: 1, nome: 'Ana', notas: { lp: { mac: 12, npp: 14, npt: 13, mt: 13 }, mat: { mac: 9, npp: null, npt: null, mt: null } } }],
    });
    expect(pauta.nome).toBe('2.º trimestre');
    expect(pauta.titulo).toBe('Pauta do 2.º trimestre — 9.ª Classe A (2025/2026)');
    expect(pauta.colunas.map((c) => c.titulo)).toEqual(['N.º', 'Nome', 'LP', 'M']);
    expect(pauta.linhas).toEqual([[1, 'Ana', 13, null]]);
    expect(detalhe.linhas).toEqual([[1, 'Ana', 'Língua Portuguesa', 12, 14, 13, 13], [1, 'Ana', 'Matemática', 9, null, null, null]]);
    expect(legenda.linhas).toEqual([['LP', 'Língua Portuguesa', 'Sim'], ['M', 'Matemática', '']]);
  });

  it('final: a CF, a média, a situação com o motivo e as disciplinas do recurso', () => {
    const [pauta, detalhe] = folhasDaPauta({
      ...base, trimestre: null, regras: { escala: 20, positiva: 10, max_negativas: 2 },
      alunos: [
        { numero: 1, nome: 'Ana', notas: { lp: { mfd: 14, exame: 12, cf: 13 }, mat: { mfd: 15, cf: 15 } }, resultado: { situacao: 'transita', media: 14 } },
        {
          numero: 2, nome: 'Rui',
          notas: { lp: { mfd: 7, exame: 6, cf: 10, cf_antes: 7, recurso: 10 }, mat: { mfd: 8, cf: 8, faltas: 12, faltas_a_mais: true } },
          resultado: { situacao: 'nao_transita', motivo: 'faltas', recurso: ['mat'] },
        },
      ],
    });
    expect(pauta.colunas.map((c) => c.titulo)).toEqual(['N.º', 'Nome', 'LP', 'M', 'Média', 'Situação', 'Motivo', 'Recurso a']);
    expect(pauta.linhas[0]).toEqual([1, 'Ana', 13, 15, 14, 'Transita', '', '']);
    expect(pauta.linhas[1]).toEqual([2, 'Rui', 10, 8, null, 'Não transita', 'faltas a mais', 'M']);
    expect(detalhe.linhas[2]).toEqual([2, 'Rui', 'Língua Portuguesa', 7, 6, 7, 10, 10, null, '']);
    expect(detalhe.linhas[3]).toEqual([2, 'Rui', 'Matemática', 8, null, null, null, 8, 12, 'Sim']);
  });
});

describe('Excel e CSV', () => {
  const turmas = folhaDasTurmas({ turmas: [T7A, T10B], ano: { nome: '2026/2027' } });
  const devedores = folhaDosDevedores({
    devedores: [{ id: 'a1', aluno: { nome: 'Ana <&> "Tchissola"', numero_processo: '1' }, vencido: 30000, total: 45000.5, quantas: 3, desde: '2026-10-10' }],
    hoje: '2026-12-07',
  });

  it('o livro: uma folha por lista, nomes válidos e sem repetir, o título em cima e os Kz com formato de dinheiro', async () => {
    const zip = await texto(paraXlsx([turmas, { ...turmas, nome: 'turmas' }, { ...devedores, nome: 'Dívidas: [antigas]/2026?' }], { escola: 'Colégio Adventista', agora: AGORA }));
    expect(zip).toContain('<sheet name="Turmas" sheetId="1"');
    expect(zip).toContain('<sheet name="turmas (2)" sheetId="2"');
    expect(zip).toContain('<sheet name="Dívidas   antigas  2026" sheetId="3"');

    const t = folhaXml(zip, 1);
    expect(t).toContain('<c r="A1" t="inlineStr" s="3"><is><t xml:space="preserve">Turmas — 2026/2027</t>');
    expect(t).toContain('Colégio Adventista · 2 turmas · exportado em 07/12/2026 às 09:30');
    expect(t).toContain('<c r="A4" t="inlineStr" s="3"><is><t xml:space="preserve">Turma</t>'); // o cabeçalho a negrito
    expect(t).toContain('<c r="D6"><v>34</v></c>'); // os números ficam números
    expect(t).toContain('<c r="D7" s="3"><v>36</v></c>'); // o total a negrito

    const d = folhaXml(zip, 3);
    expect(d).toContain('Ana &lt;&amp;&gt; &quot;Tchissola&quot;');
    expect(d).toContain('<c r="F5" s="1"><v>30000</v></c>'); // Kz
    expect(d).toContain('<c r="G6" s="4"><v>45000.5</v></c>'); // Kz a negrito no total
  });

  it('o CSV: só a primeira folha, com «;», vírgula decimal e o texto que o Excel leria como fórmula desarmado', () => {
    const f = { ...devedores, linhas: [[1, '=HYPERLINK("x")', '1', 'Maria', '+244 923 456 789', 1500.5, 2000, 1, '10/10/2026']] };
    const csv = paraCsv([f, turmas]);
    const linhas = csv.replace(/^﻿/, '').split('\r\n');
    expect(csv.startsWith('﻿')).toBe(true);
    expect(linhas[0]).toBe('N.º;Aluno;Processo;Encarregado;Telefone;Vencido;Total em dívida;Cobranças;Desde');
    expect(linhas[1]).toBe(`1;"'=HYPERLINK(""x"")";1;Maria;'+244 923 456 789;1500,5;2000;1;10/10/2026`);
    expect(linhas[2]).toBe(';Total;;;;30000;45000,5;3;');
    expect(linhas).toHaveLength(3);
  });
});
