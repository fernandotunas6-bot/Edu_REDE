import { describe, expect, it } from 'vitest';
import {
  criarDisciplina, juntarDisciplinaATurma, listarLeccionacao, mensagemDisciplinas, mudarLeccionacao, validarCarga, validarDisciplina,
} from './disciplinasApi';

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

describe('disciplinas', () => {
  it('valida antes de ir à rede', () => {
    expect(validarDisciplina({ nome: 'M' })).toMatch(/nome/);
    expect(validarDisciplina({ nome: 'Matemática', sigla: 'MUITO-COMPRIDA' })).toMatch(/sigla/);
    expect(validarDisciplina({ nome: 'Matemática', sigla: 'MAT' })).toBeNull();
    expect(validarCarga('')).toBeNull();
    expect(validarCarga('5')).toBeNull();
    for (const mau of ['0', '41', '2.5', 'x']) expect(validarCarga(mau), mau).toMatch(/1 a 40/);
  });

  it('cria sempre com a escola da sessão e limpa os campos', async () => {
    const c = cliente({ data: { id: 'd' }, error: null });
    await criarDisciplina('esc', { nome: ' Matemática ', sigla: ' ' }, c);
    expect(c.chamadas).toContainEqual(['insert', { escola_id: 'esc', nome: 'Matemática', sigla: null }]);
    await juntarDisciplinaATurma('esc', { turmaId: 't', disciplinaId: 'd', professorId: '', carga: '' }, c);
    expect(c.chamadas).toContainEqual(['insert', { escola_id: 'esc', turma_id: 't', disciplina_id: 'd', professor_id: null, carga_horaria: null }]);
  });

  it('a leccionação filtra pela escola e pelo ano da turma', async () => {
    const c = cliente();
    await listarLeccionacao('esc', 'y1', c);
    expect(c.chamadas).toContainEqual(['eq', 'escola_id', 'esc']);
    expect(c.chamadas).toContainEqual(['eq', 'turmas.ano_lectivo_id', 'y1']);
    expect(await listarLeccionacao('esc', null, c)).toEqual([]);
  });

  it('mudar só envia o que muda; tirar o professor é null', async () => {
    const c = cliente({ data: [{ id: 'l' }], error: null });
    await mudarLeccionacao('l', { professorId: '' }, c);
    expect(c.chamadas).toContainEqual(['update', { professor_id: null }]);
    await mudarLeccionacao('l', { carga: '4' }, c);
    expect(c.chamadas).toContainEqual(['update', { carga_horaria: 4 }]);
    await expect(mudarLeccionacao('l', { carga: '4' }, cliente({ data: [], error: null }))).rejects.toThrow(/Não foi possível/);
  });

  it('traduz os erros da base de dados', () => {
    expect(mensagemDisciplinas(new Error('duplicate key value violates unique constraint "disciplinas_nome_unico"'))).toMatch(/Já existe/);
    expect(mensagemDisciplinas(new Error('duplicate key "turma_disciplinas_turma_id_disciplina_id_key"'))).toMatch(/já está nesta turma/);
    expect(mensagemDisciplinas(new Error('Essa pessoa não é da equipa desta escola'))).toMatch(/não é da equipa/);
    expect(mensagemDisciplinas(new Error('new row violates row-level security policy'))).toMatch(/permissão/);
  });
});
