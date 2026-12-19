import { describe, expect, it } from 'vitest';
import { calcularBoletim, calcularPauta, guardarNotas, lerNota, listarAvaliacoes, mediaPonderada, mensagemNotas, positiva, validarAvaliacao } from './notasApi';

/** Um cliente falso que regista a cadeia de chamadas do supabase-js. */
function cliente(resposta = { data: [], error: null }) {
  const chamadas = [];
  const cadeia = new Proxy({}, {
    get(_, nome) {
      if (nome === 'then') return (res) => res(resposta);
      return (...args) => { chamadas.push([nome, ...args]); return cadeia; };
    },
  });
  return { from: (t) => { chamadas.push(['from', t]); return cadeia; }, chamadas };
}

const av = (id, peso = 1, escala = 20, td = 'l1') => ({ id, peso, escala, turma_disciplina_id: td });

describe('médias', () => {
  it('pondera pelo peso e normaliza a escala para 0–20', () => {
    expect(mediaPonderada([av('a', 1), av('b', 3)], [{ avaliacao_id: 'a', valor: 12 }, { avaliacao_id: 'b', valor: 16 }])).toBe(15);
    expect(mediaPonderada([av('a', 1, 10), av('b', 1, 100)], [{ avaliacao_id: 'a', valor: 7 }, { avaliacao_id: 'b', valor: 55 }])).toBe(12.5);
  });

  it('faltas e avaliações sem nota não contam; sem notas, null', () => {
    expect(mediaPonderada([av('a'), av('b')], [{ avaliacao_id: 'a', valor: 14 }, { avaliacao_id: 'b', valor: null, falta: true }])).toBe(14);
    expect(mediaPonderada([av('a')], [])).toBeNull();
    expect(positiva(10)).toBe(true);
    expect(positiva(9.9)).toBe(false);
    expect(positiva(null)).toBe(false);
  });

  it('a pauta tem a média por disciplina, a geral e as negativas', () => {
    const [linha] = calcularPauta([{ id: 'x' }], [{ id: 'l1' }, { id: 'l2' }, { id: 'l3' }],
      [av('a', 1, 20, 'l1'), av('b', 1, 20, 'l2')],
      [{ aluno_id: 'x', avaliacao_id: 'a', valor: 8 }, { aluno_id: 'x', avaliacao_id: 'b', valor: 15 }]);
    expect(linha.medias).toEqual({ l1: 8, l2: 15, l3: null });
    expect(linha.geral).toBe(11.5);
    expect(linha.negativas).toBe(1);
  });
});

describe('boletim', () => {
  it('médias por período, anual (das médias dos períodos) e geral, só da turma do aluno', () => {
    const periodos = [{ id: 'p1' }, { id: 'p2' }];
    const lec = [{ id: 'l1', disciplinas: { nome: 'Matemática' } }, { id: 'l2', disciplinas: { nome: 'Biologia' } }];
    const avs = [
      { id: 'a', turma_disciplina_id: 'l1', periodo_id: 'p1', peso: 1, escala: 20 },
      { id: 'b', turma_disciplina_id: 'l1', periodo_id: 'p2', peso: 1, escala: 20 },
      { id: 'c', turma_disciplina_id: 'l2', periodo_id: 'p1', peso: 1, escala: 10 },
    ];
    const notas = [
      { aluno_id: 'x', avaliacao_id: 'a', valor: 10 }, { aluno_id: 'x', avaliacao_id: 'b', valor: 15 },
      { aluno_id: 'x', avaliacao_id: 'c', valor: 9 }, { aluno_id: 'outro', avaliacao_id: 'b', valor: 0 },
    ];
    const b = calcularBoletim('x', lec, periodos, avs, notas);
    expect(b.disciplinas.map((d) => d.nome)).toEqual(['Biologia', 'Matemática']);
    const mat = b.disciplinas[1];
    expect(mat.porPeriodo).toEqual({ p1: 10, p2: 15 });
    expect(mat.anual).toBe(12.5);
    expect(mat.avaliacoes.map((a) => a.nota?.valor)).toEqual([10, 15]);
    expect(b.disciplinas[0].porPeriodo).toEqual({ p1: 18, p2: null });
    expect(b.geralPorPeriodo).toEqual({ p1: 14, p2: 15 });
    expect(b.geralAnual).toBe(15.3);
  });
});

describe('escrever notas', () => {
  it('lê o que se escreve no ecrã', () => {
    expect(lerNota('')).toEqual({ vazio: true });
    expect(lerNota(' f ')).toEqual({ falta: true, valor: null });
    expect(lerNota('Falta')).toEqual({ falta: true, valor: null });
    expect(lerNota('13,5')).toEqual({ valor: 13.5, falta: false });
    expect(lerNota('21').erro).toMatch(/0 a 20/);
    expect(lerNota('8', 10)).toEqual({ valor: 8, falta: false });
    expect(lerNota('-1').erro).toBeTruthy();
    expect(lerNota('12.345').erro).toMatch(/duas casas/);
    expect(lerNota('abc').erro).toBeTruthy();
  });

  it('valida a avaliação', () => {
    expect(validarAvaliacao({ nome: 'T', peso: 1, escala: 20 })).toMatch(/nome/);
    expect(validarAvaliacao({ nome: 'Teste', peso: 0, escala: 20 })).toMatch(/peso/);
    expect(validarAvaliacao({ nome: 'Teste', peso: 1, escala: 15 })).toMatch(/escala/);
    expect(validarAvaliacao({ nome: 'Teste', peso: '2', escala: '20' })).toBeNull();
  });

  it('guarda só o que mudou: grava, apaga as vazias e ignora as iguais', async () => {
    const c = cliente({ data: [{ id: 'n' }], error: null });
    const actuais = [
      { id: 'n1', avaliacao_id: 'v', aluno_id: 'a1', valor: 12, falta: false },
      { id: 'n2', avaliacao_id: 'v', aluno_id: 'a2', valor: 9, falta: false },
      { id: 'n3', avaliacao_id: 'v', aluno_id: 'a3', valor: null, falta: true },
    ];
    const r = await guardarNotas('esc', { id: 'v', escala: 20 }, { a1: '12', a2: '', a3: 'F', a4: '17,5', a5: 'f' }, actuais, c);
    expect(r).toEqual({ gravadas: 2, apagadas: 1 });
    expect(c.chamadas).toContainEqual(['upsert', [
      { escola_id: 'esc', avaliacao_id: 'v', aluno_id: 'a4', valor: 17.5, falta: false },
      { escola_id: 'esc', avaliacao_id: 'v', aluno_id: 'a5', valor: null, falta: true },
    ], { onConflict: 'avaliacao_id,aluno_id' }]);
    expect(c.chamadas).toContainEqual(['in', 'id', ['n2']]);
  });

  it('uma nota inválida não vai à rede', async () => {
    const c = cliente();
    await expect(guardarNotas('esc', { id: 'v', escala: 10 }, { a1: '15' }, [], c)).rejects.toThrow(/0 a 10/);
    expect(c.chamadas).toEqual([]);
  });

  it('as avaliações filtram pela escola, período e disciplinas; sem elas não vai à rede', async () => {
    const c = cliente();
    await listarAvaliacoes('esc', { leccionacaoIds: ['l1'], periodoId: 'p' }, c);
    expect(c.chamadas).toContainEqual(['eq', 'escola_id', 'esc']);
    expect(c.chamadas).toContainEqual(['eq', 'periodo_id', 'p']);
    expect(c.chamadas).toContainEqual(['in', 'turma_disciplina_id', ['l1']]);
    const vazio = cliente();
    expect(await listarAvaliacoes('esc', { leccionacaoIds: [], periodoId: 'p' }, vazio)).toEqual([]);
    expect(vazio.chamadas).toEqual([]);
  });

  it('mostra as mensagens da base de dados em português', () => {
    expect(mensagemNotas(new Error('O período está fechado: as notas já não mudam'))).toMatch(/fechado/);
    expect(mensagemNotas(new Error('new row violates row-level security policy for table "notas"'))).toMatch(/permissão/);
  });
});
