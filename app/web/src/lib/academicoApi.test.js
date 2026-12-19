import { describe, expect, it } from 'vitest';
import { criarAluno, listarAlunos, matricular, mensagemAcademica, sugerirAnoLectivo, validarAluno, validarAnoLectivo, validarTurma } from './academicoApi';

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

describe('módulo académico', () => {
  it('sugere o ano lectivo pela data (a partir de Agosto já é o seguinte)', () => {
    expect(sugerirAnoLectivo(new Date(2026, 11, 19))).toEqual({ nome: '2026/2027', inicio: '2026-09-01', fim: '2027-07-31' });
    expect(sugerirAnoLectivo(new Date(2027, 2, 1)).nome).toBe('2026/2027');
  });

  it('valida antes de ir à rede', () => {
    expect(validarAnoLectivo({ nome: '26/27', inicio: '2026-09-01', fim: '2027-07-01' })).toMatch(/2026\/2027/);
    expect(validarAnoLectivo({ nome: '2026/2027', inicio: '2027-09-01', fim: '2027-07-01' })).toMatch(/depois/);
    expect(validarAnoLectivo({ nome: '2026/2027', inicio: '2026-09-01', fim: '2027-07-01' })).toBeNull();
    expect(validarTurma({ nome: '', classe: '7.ª' })).toMatch(/nome/);
    expect(validarTurma({ nome: '7.ª A', classe: ' ' })).toMatch(/classe/);
    expect(validarAluno({ nome: 'A' })).toMatch(/nome/);
  });

  it('a procura de alunos filtra pela escola e não deixa partir o filtro', async () => {
    const c = cliente();
    await listarAlunos('esc', { procura: 'Ana,(x)%' }, c);
    expect(c.chamadas).toContainEqual(['from', 'alunos']);
    expect(c.chamadas).toContainEqual(['eq', 'escola_id', 'esc']);
    const or = c.chamadas.find(([n]) => n === 'or');
    expect(or[1]).not.toMatch(/[(),]x|%x/);
    expect(or[1]).toMatch(/^nome\.ilike\.%Ana/);
  });

  it('cria e matricula sempre com a escola da sessão', async () => {
    const c = cliente({ data: { id: 'x' }, error: null });
    await criarAluno('esc', { nome: ' Rui ', numero: ' ' }, c);
    expect(c.chamadas).toContainEqual(['insert', { escola_id: 'esc', nome: 'Rui', numero: null, data_nascimento: null, genero: null, telefone: null }]);
    await matricular('esc', { alunoId: 'a', turmaId: 't', anoLectivoId: 'y' }, c);
    expect(c.chamadas).toContainEqual(['insert', { escola_id: 'esc', aluno_id: 'a', turma_id: 't', ano_lectivo_id: 'y', numero_na_turma: null }]);
  });

  it('um erro da base de dados é lançado', async () => {
    const c = cliente({ data: null, error: new Error('falhou') });
    await expect(criarAluno('esc', { nome: 'Rui' }, c)).rejects.toThrow('falhou');
  });

  it('traduz os erros da base de dados', () => {
    expect(mensagemAcademica(new Error('duplicate key value violates unique constraint "matriculas_uma_activa_por_ano"'))).toMatch(/já tem uma matrícula/);
    expect(mensagemAcademica(new Error('violates foreign key constraint'))).toMatch(/não pertencem/);
    expect(mensagemAcademica(new Error('new row violates row-level security policy'))).toMatch(/permissão/);
    expect(mensagemAcademica(undefined)).toMatch(/Tente outra vez/);
  });
});

describe('ligações do módulo académico', () => {
  it('as turmas contam as matrículas activas pela chave da escola (sem ambiguidade no PostgREST)', async () => {
    const { listarTurmas } = await import('./academicoApi');
    const c = cliente();
    await listarTurmas('esc', 'ano', c);
    const select = c.chamadas.find(([n]) => n === 'select');
    expect(select[1]).toContain('matriculas!matriculas_turma_id_escola_id_fkey(count)');
    expect(c.chamadas).toContainEqual(['eq', 'matriculas.estado', 'activa']);
    expect(c.chamadas).toContainEqual(['eq', 'ano_lectivo_id', 'ano']);
  });

  it('matriculaActiva e alunosNaTurma', async () => {
    const { matriculaActiva, alunosNaTurma, validarEncarregado } = await import('./academicoApi');
    const aluno = { matriculas: [{ estado: 'anulada', ano_lectivo_id: 'y' }, { estado: 'activa', ano_lectivo_id: 'y', turma_id: 't' }] };
    expect(matriculaActiva(aluno, 'y').turma_id).toBe('t');
    expect(matriculaActiva(aluno, 'outro')).toBeNull();
    expect(alunosNaTurma({ matriculas: [{ count: 4 }] })).toBe(4);
    expect(alunosNaTurma({})).toBe(0);
    expect(validarEncarregado({ nome: 'Pai', email: 'x' })).toMatch(/email/);
    expect(validarEncarregado({ nome: 'Pai', email: '' })).toBeNull();
  });
});
