// Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).

import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  FORMULARIO_VAZIO, cargaSemanal, cursosDaClasse, enviarPreInscricao, erroDaPreInscricao, ofertaPorCiclo, precisaDeCurso,
} from './escolaPublica';

const CFB = { id: 'cfb', nome: 'Ciências Físicas e Biológicas', sigla: 'CFB' };
const CEJ = { id: 'cej', nome: 'Ciências Económicas e Jurídicas', sigla: 'CEJ' };
const C7 = { id: 'c7', nome: '7.ª Classe', ordem: 7, ciclo: 'i_ciclo', plano: [
  { curso_id: null, disciplina: 'Língua Portuguesa', sigla: 'LP', carga_semanal: 5 },
  { curso_id: null, disciplina: 'Matemática', sigla: 'MAT', carga_semanal: 5 },
] };
const C10 = { id: 'c10', nome: '10.ª Classe', ordem: 10, ciclo: 'ii_ciclo', plano: [
  { curso_id: null, disciplina: 'Língua Portuguesa', sigla: 'LP', carga_semanal: 4 },
  { curso_id: 'cfb', disciplina: 'Física', sigla: 'FIS', carga_semanal: 4, com_exame: true },
] };
const C1 = { id: 'c1', nome: '1.ª Classe', ordem: 1, ciclo: 'primario', plano: [] };
const OFERTA = { classes: [C10, C7, C1], cursos: [CFB, CEJ], precos: [{ classe_id: 'c7', propina: 15000, taxa_matricula: 5000 }] };

describe('ofertaPorCiclo', () => {
  it('um bloco por ciclo, pela ordem, com as classes ordenadas', () => {
    const blocos = ofertaPorCiclo(OFERTA);
    expect(blocos.map((b) => b.ciclo)).toEqual(['primario', 'i_ciclo', 'ii_ciclo']);
    expect(blocos[0].nome).toBe('Ensino primário');
  });

  it('o bloco do II ciclo traz os cursos; os outros não', () => {
    const blocos = ofertaPorCiclo(OFERTA);
    expect(blocos.find((b) => b.ciclo === 'ii_ciclo').cursos.map((c) => c.id)).toEqual(['cfb', 'cej']);
    expect(blocos.find((b) => b.ciclo === 'i_ciclo').cursos).toEqual([]);
  });

  it('separa as disciplinas comuns das de cada curso, e só os cursos com plano', () => {
    const c10 = ofertaPorCiclo(OFERTA).find((b) => b.ciclo === 'ii_ciclo').classes[0];
    expect(c10.comuns.map((d) => d.sigla)).toEqual(['LP']);
    expect(c10.porCurso).toHaveLength(1);
    expect(c10.porCurso[0].curso.sigla).toBe('CFB');
  });

  it('o preço da classe, quando a escola o mostra', () => {
    const blocos = ofertaPorCiclo(OFERTA);
    expect(blocos.find((b) => b.ciclo === 'i_ciclo').classes[0].preco.propina).toBe(15000);
    expect(blocos.find((b) => b.ciclo === 'primario').classes[0].preco).toBeNull();
  });

  it('sem oferta, nada', () => {
    expect(ofertaPorCiclo(null)).toEqual([]);
  });
});

describe('cursos', () => {
  it('os cursos com plano na classe; sem plano nenhum, todos', () => {
    expect(cursosDaClasse(C10, [CFB, CEJ]).map((c) => c.id)).toEqual(['cfb']);
    expect(cursosDaClasse({ ...C10, plano: [] }, [CFB, CEJ]).map((c) => c.id)).toEqual(['cfb', 'cej']);
    expect(cursosDaClasse(C7, [CFB])).toEqual([]);
  });

  it('a 13.ª classe só é dos cursos que chegam lá (os técnicos e o magistério)', () => {
    const INF = { id: 'inf', nome: 'Informática', tipo: 'tecnico', classe_final: 13 };
    const geral = { ...CFB, classe_final: 12 };
    const C13 = { id: 'c13', nome: '13.ª Classe', ordem: 13, ciclo: 'ii_ciclo', plano: [] };
    expect(cursosDaClasse(C13, [geral, INF]).map((c) => c.id)).toEqual(['inf']);
    expect(cursosDaClasse({ ...C10, plano: [] }, [geral, INF]).map((c) => c.id)).toEqual(['cfb', 'inf']);
  });

  it('o curso só se pede no II ciclo, e só se a escola tem cursos', () => {
    expect(precisaDeCurso(C10, [CFB])).toBe(true);
    expect(precisaDeCurso(C10, [])).toBe(false);
    expect(precisaDeCurso(C7, [CFB])).toBe(false);
  });

  it('a carga semanal soma', () => {
    expect(cargaSemanal(C7.plano)).toBe(10);
    expect(cargaSemanal([])).toBe(0);
  });
});

describe('erroDaPreInscricao', () => {
  const BOM = {
    ...FORMULARIO_VAZIO, aluno_nome: 'Ana Ngola', data_nascimento: '2014-03-02', classe_id: 'c7',
    encarregado_nome: 'Maria Ngola', encarregado_telefone: '923456789', consentimento: true,
  };
  const ctx = { classes: [C7, C10], cursos: [CFB, CEJ], hoje: '2026-12-06' };

  it('um formulário completo passa', () => {
    expect(erroDaPreInscricao(BOM, ctx)).toBe('');
    expect(erroDaPreInscricao({ ...BOM, classe_id: 'c10', curso_id: 'cfb' }, ctx)).toBe('');
  });

  it('diz o primeiro problema, pela ordem do formulário', () => {
    expect(erroDaPreInscricao({ ...BOM, aluno_nome: 'Al' }, ctx)).toMatch(/nome completo do aluno/);
    expect(erroDaPreInscricao({ ...BOM, data_nascimento: '' }, ctx)).toMatch(/data de nascimento/);
    expect(erroDaPreInscricao({ ...BOM, data_nascimento: '2027-01-01' }, ctx)).toMatch(/Data de nascimento inválida/);
    expect(erroDaPreInscricao({ ...BOM, data_nascimento: '2025-12-06' }, ctx)).toMatch(/Data de nascimento inválida/);
    expect(erroDaPreInscricao({ ...BOM, classe_id: '' }, ctx)).toMatch(/classe/);
    expect(erroDaPreInscricao({ ...BOM, classe_id: 'c10' }, ctx)).toMatch(/curso/);
    expect(erroDaPreInscricao({ ...BOM, classe_id: 'c10', curso_id: 'cej' }, ctx)).toMatch(/curso/);
    expect(erroDaPreInscricao({ ...BOM, tipo: 'transferencia' }, ctx)).toMatch(/escola e a classe anteriores/);
    expect(erroDaPreInscricao({ ...BOM, tipo: 'transferencia', escola_anterior: 'Escola n.º 12, 6.ª' }, ctx)).toBe('');
    expect(erroDaPreInscricao({ ...BOM, encarregado_nome: '' }, ctx)).toMatch(/encarregado de educação/);
    expect(erroDaPreInscricao({ ...BOM, encarregado_telefone: '12345' }, ctx)).toMatch(/Telefone/);
    expect(erroDaPreInscricao({ ...BOM, encarregado_telefone: '223456789' }, ctx)).toMatch(/Telefone/);
    expect(erroDaPreInscricao({ ...BOM, encarregado_email: 'nao-e-email' }, ctx)).toMatch(/Email/);
    expect(erroDaPreInscricao({ ...BOM, consentimento: false }, ctx)).toMatch(/aceite/);
  });

  it('o telefone pode vir com o 244 e espaços', () => {
    expect(erroDaPreInscricao({ ...BOM, encarregado_telefone: '+244 923 456 789' }, ctx)).toBe('');
  });
});

describe('enviarPreInscricao', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('envia o telefone no formato da escola e tira o curso fora do II ciclo', async () => {
    const fetch = vi.fn(async () => ({ ok: true, status: 200, json: async () => ({ message: 'ok', numero: 'PI-2026-00001' }) }));
    vi.stubGlobal('fetch', fetch);
    const out = await enviarPreInscricao({ ...FORMULARIO_VAZIO, classe_id: 'c7', curso_id: 'cfb', encarregado_telefone: '923456789' }, [C7], [CFB]);
    expect(out.numero).toBe('PI-2026-00001');
    const [url, init] = fetch.mock.calls[0];
    expect(url).toMatch(/\/escola\/pre-inscricao$/);
    const corpo = JSON.parse(init.body);
    expect(corpo.encarregado_telefone).toBe('+244 923 456 789');
    expect(corpo.curso_id).toBe('');
  });

  it('a mensagem do servidor chega ao encarregado', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, status: 400, json: async () => ({ message: 'As pré-inscrições estão fechadas de momento.' }) })));
    await expect(enviarPreInscricao(FORMULARIO_VAZIO)).rejects.toThrow(/fechadas/);
  });

  it('sem rede, um aviso claro', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('Failed to fetch'); }));
    await expect(enviarPreInscricao(FORMULARIO_VAZIO)).rejects.toThrow(/Sem ligação/);
  });
});
