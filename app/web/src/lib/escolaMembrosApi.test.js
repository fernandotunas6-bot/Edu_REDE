import { describe, expect, it, vi } from 'vitest';
import { adicionarMembro, actualizarMembro, limparPermissoes, listarMembros, mensagemDeErro, retirarMembro, validarNovoMembro } from './escolaMembrosApi';

describe('membros da escola', () => {
  it('lista pela função da base de dados, com a escola', async () => {
    const rpc = vi.fn().mockResolvedValue({ data: [{ id: 'm1' }], error: null });
    expect(await listarMembros('a', { rpc })).toEqual([{ id: 'm1' }]);
    expect(rpc).toHaveBeenCalledWith('membros_da_escola', { p_escola: 'a' });
  });

  it('as permissões enviadas: só as conhecidas e ligadas; nenhuma para direcção, encarregados e alunos', () => {
    expect(limparPermissoes('professor', { lancar_notas: true, ver_pautas: false, inventada: true, gerir_alunos: 'true' })).toEqual({ lancar_notas: true });
    expect(limparPermissoes('direccao', { lancar_notas: true })).toEqual({});
    expect(limparPermissoes('encarregado', { gerir_alunos: true })).toEqual({});
    expect(limparPermissoes('reitor', { lancar_notas: true })).toEqual({});
  });

  it('valida o formulário antes de ir à rede', () => {
    expect(validarNovoMembro({ email: 'nao-e-email', papel: 'professor' })).toMatch(/email/);
    expect(validarNovoMembro({ email: 'a@b.ao', papel: 'reitor' })).toMatch(/papel/);
    expect(validarNovoMembro({ email: ' a@b.ao ', papel: 'aluno' })).toBeNull();
  });

  it('acrescenta pelo email, sem espaços e com as permissões limpas', async () => {
    const rpc = vi.fn().mockResolvedValue({ data: 'novo-id', error: null });
    await adicionarMembro({ escolaId: 'a', email: ' p@escola.ao ', papel: 'professor', permissoes: { lancar_notas: true, x: true } }, { rpc });
    expect(rpc).toHaveBeenCalledWith('adicionar_membro_por_email', { p_escola: 'a', p_email: 'p@escola.ao', p_papel: 'professor', p_permissoes: { lancar_notas: true } });
  });

  it('mudar ou retirar sem linha devolvida (a RLS escondeu-a) é um erro, não um sucesso calado', async () => {
    const vazio = { from: () => ({ update: () => ({ eq: () => ({ select: async () => ({ data: [], error: null }) }) }), delete: () => ({ eq: () => ({ select: async () => ({ data: [], error: null }) }) }) }) };
    await expect(actualizarMembro('m1', { activo: false }, vazio)).rejects.toThrow(/Não foi possível/);
    await expect(retirarMembro('m1', vazio)).rejects.toThrow(/Não foi possível/);
  });

  it('as mensagens de erro: as da base em português passam; as técnicas ficam genéricas', () => {
    expect(mensagemDeErro(new Error('Não há nenhuma conta com esse email: a pessoa tem de criar conta primeiro'))).toMatch(/criar conta/);
    expect(mensagemDeErro(new Error('new row violates row-level security policy'))).toBe('Não tem permissão para isso nesta escola.');
    expect(mensagemDeErro(new Error('violates check constraint "x"'))).toMatch(/não são válidos/);
    expect(mensagemDeErro(null)).toMatch(/Tente outra vez/);
  });
});
