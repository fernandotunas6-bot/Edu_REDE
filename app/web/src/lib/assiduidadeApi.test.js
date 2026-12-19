import { describe, expect, it } from 'vitest';
import {
  guardarChamada, hoje, marcasIniciais, mensagemAssiduidade, planoDaChamada, resumirFaltas, validarChamada, validarJustificacao,
} from './assiduidadeApi';

/** Um cliente falso que regista a cadeia de chamadas do supabase-js. */
function cliente(resposta = { data: [{ id: 'n' }], error: null }) {
  const chamadas = [];
  const cadeia = new Proxy({}, {
    get(_, nome) {
      if (nome === 'then') return (res) => res(resposta);
      return (...args) => { chamadas.push([nome, ...args]); return cadeia; };
    },
  });
  return { from: (t) => { chamadas.push(['from', t]); return cadeia; }, chamadas };
}

const falta = (id, aluno, tipo = 'falta', estado = 'por_justificar', td = 'l1') => ({ id, aluno_id: aluno, tipo, estado, turma_disciplina_id: td });

describe('chamada', () => {
  it('hoje é AAAA-MM-DD local', () => {
    expect(hoje(new Date(2026, 0, 5))).toBe('2026-01-05');
  });

  it('valida a aula: disciplina, data não futura e tempo 1–12', () => {
    expect(validarChamada({ leccionacaoId: 'l1', data: '2026-12-01', tempo: 2 }, '2026-12-19')).toBeNull();
    expect(validarChamada({ data: '2026-12-01', tempo: 1 }, '2026-12-19')).toMatch(/turma/);
    expect(validarChamada({ leccionacaoId: 'l1', data: '2026-12-20', tempo: 1 }, '2026-12-19')).toMatch(/futuro/);
    expect(validarChamada({ leccionacaoId: 'l1', data: '2026-12-01', tempo: 13 }, '2026-12-19')).toMatch(/tempo/);
    expect(validarChamada({ leccionacaoId: 'l1', data: '', tempo: 1 }, '2026-12-19')).toMatch(/data/);
  });

  it('as marcas iniciais vêm das faltas da aula; os outros estão presentes', () => {
    expect(marcasIniciais([{ id: 'a' }, { id: 'b' }], [falta('f', 'b', 'atraso')])).toEqual({ a: 'presente', b: 'atraso' });
  });

  it('o plano insere, muda o tipo e só tira faltas por justificar', () => {
    const actuais = [falta('f1', 'b'), falta('f2', 'c', 'falta', 'pedida'), falta('f3', 'd'), falta('f4', 'e', 'atraso')];
    const plano = planoDaChamada({ a: 'falta', b: 'presente', c: 'presente', d: 'falta', e: 'falta', z: 'presente' }, actuais);
    expect(plano.inserir).toEqual([{ aluno_id: 'a', tipo: 'falta' }]);
    expect(plano.tirar).toEqual(['f1']);
    expect(plano.presas).toEqual(['c']);
    expect(plano.mudar).toEqual([{ id: 'f4', tipo: 'falta' }]);
  });

  it('guardarChamada grava a aula com a escola e o tempo como número', async () => {
    const c = cliente();
    const r = await guardarChamada('e1', { leccionacaoId: 'l1', data: '2026-12-01', tempo: '3' }, { a: 'atraso' }, [], c);
    expect(r).toEqual({ marcadas: 1, mudadas: 0, tiradas: 0, presas: [] });
    const insert = c.chamadas.find(([n]) => n === 'insert');
    expect(insert[1]).toEqual([{ aluno_id: 'a', tipo: 'atraso', escola_id: 'e1', turma_disciplina_id: 'l1', data: '2026-12-01', tempo: 3 }]);
  });

  it('um erro da base de dados chega a quem chama', async () => {
    const c = cliente({ data: null, error: { message: 'O aluno não está matriculado nesta turma' } });
    await expect(guardarChamada('e1', { leccionacaoId: 'l1', data: '2026-12-01', tempo: 1 }, { a: 'falta' }, [], c)).rejects.toBeTruthy();
  });
});

describe('justificações e resumo', () => {
  it('o motivo tem 5 a 500 letras', () => {
    expect(validarJustificacao('Doente')).toBeNull();
    expect(validarJustificacao('  ab ')).toMatch(/motivo/);
    expect(validarJustificacao('x'.repeat(501))).toMatch(/motivo/);
  });

  it('resume por disciplina, das mais faltas para as menos, e no total', () => {
    const lec = [{ id: 'l1', disciplinas: { nome: 'Matemática' } }, { id: 'l2', disciplinas: { nome: 'Biologia' } }];
    const { linhas, total } = resumirFaltas([
      falta('1', 'a', 'falta', 'justificada', 'l2'), falta('2', 'a', 'falta', 'por_justificar', 'l2'),
      falta('3', 'a', 'atraso', 'recusada', 'l1'), falta('4', 'a', 'falta', 'pedida', 'l1'), falta('5', 'a', 'falta', 'por_justificar', 'l2'),
    ], lec);
    expect(linhas.map((l) => l.nome)).toEqual(['Biologia', 'Matemática']);
    expect(linhas[0]).toMatchObject({ faltas: 3, atrasos: 0, justificadas: 1, porResolver: 2 });
    expect(linhas[1]).toMatchObject({ faltas: 1, atrasos: 1, justificadas: 0, porResolver: 1 });
    expect(total).toEqual({ faltas: 4, atrasos: 1, justificadas: 1, porResolver: 3 });
  });

  it('mensagens de erro em português claro', () => {
    expect(mensagemAssiduidade({ message: 'Não se marcam faltas no futuro' })).toMatch(/futuro/);
    expect(mensagemAssiduidade({ message: 'new row violates row-level security policy' })).toMatch(/permissão/);
    expect(mensagemAssiduidade({ message: 'duplicate key value violates unique constraint "faltas_turma_disciplina_id_aluno_id_data_tempo_key"' })).toMatch(/já tem falta/);
  });
});
