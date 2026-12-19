import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} };

vi.mock('@/components/Header.jsx', () => ({ default: () => null }));
vi.mock('@/components/Footer.jsx', () => ({ default: () => null }));
vi.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ ready: true, isAuthed: true, user: { id: 'u1' } }) }));
let escolaCtx;
vi.mock('@/hooks/useEscola', () => ({ useEscola: () => escolaCtx }));
const api = {
  listarMembros: vi.fn(), adicionarMembro: vi.fn(), actualizarMembro: vi.fn(), retirarMembro: vi.fn(),
};
vi.mock('@/lib/escolaMembrosApi', async (orig) => ({ ...(await orig()), ...api }));
const acad = {
  listarAnosLectivos: vi.fn().mockResolvedValue([]), listarTurmas: vi.fn().mockResolvedValue([]), listarAlunos: vi.fn().mockResolvedValue([]),
};
vi.mock('@/lib/academicoApi', async (orig) => ({ ...(await orig()), ...acad }));
const disc = {
  listarDisciplinas: vi.fn().mockResolvedValue([]), listarLeccionacao: vi.fn().mockResolvedValue([]),
  listarProfessores: vi.fn().mockResolvedValue([]), minhasDisciplinas: vi.fn().mockResolvedValue([]),
  mudarLeccionacao: vi.fn().mockResolvedValue({}), juntarDisciplinaATurma: vi.fn().mockResolvedValue({}),
};
vi.mock('@/lib/disciplinasApi', async (orig) => ({ ...(await orig()), ...disc }));
const notas = {
  listarPeriodos: vi.fn().mockResolvedValue([]), criarTrimestres: vi.fn().mockResolvedValue([]), fecharPeriodo: vi.fn().mockResolvedValue({}),
  alunosDaTurma: vi.fn().mockResolvedValue([]), listarAvaliacoes: vi.fn().mockResolvedValue([]), listarNotas: vi.fn().mockResolvedValue([]),
  guardarNotas: vi.fn().mockResolvedValue({ gravadas: 1, apagadas: 0 }), criarAvaliacao: vi.fn().mockResolvedValue({}),
  avaliacoesDasDisciplinas: vi.fn().mockResolvedValue([]),
};
vi.mock('@/lib/notasApi', async (orig) => ({ ...(await orig()), ...notas }));
const assid = {
  listarFaltas: vi.fn().mockResolvedValue([]), guardarChamada: vi.fn().mockResolvedValue({ marcadas: 1, mudadas: 0, tiradas: 0, presas: [] }),
  pedirJustificacao: vi.fn().mockResolvedValue({}), decidirJustificacao: vi.fn().mockResolvedValue({}),
};
vi.mock('@/lib/assiduidadeApi', async (orig) => ({ ...(await orig()), ...assid }));
const com = {
  listarComunicados: vi.fn().mockResolvedValue([]), enviarComunicado: vi.fn().mockResolvedValue({}),
  marcarComoLido: vi.fn().mockResolvedValue(), apagarComunicado: vi.fn().mockResolvedValue(), seguirComunicados: vi.fn(() => () => {}),
};
vi.mock('@/lib/comunicadosApi', async (orig) => ({ ...(await orig()), ...com }));

const { default: EscolaPage } = await import('./EscolaPage');

let root;
let host;
async function montar() {
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => root.render(<MemoryRouter><EscolaPage /></MemoryRouter>));
}
afterEach(() => {
  act(() => root?.unmount()); host?.remove(); vi.clearAllMocks();
  acad.listarAnosLectivos.mockResolvedValue([]); acad.listarTurmas.mockResolvedValue([]); acad.listarAlunos.mockResolvedValue([]);
  for (const f of ['listarDisciplinas', 'listarLeccionacao', 'listarProfessores', 'minhasDisciplinas']) disc[f].mockResolvedValue([]);
  for (const f of ['listarPeriodos', 'alunosDaTurma', 'listarAvaliacoes', 'listarNotas', 'avaliacoesDasDisciplinas']) notas[f].mockResolvedValue([]);
  assid.listarFaltas.mockResolvedValue([]); com.listarComunicados.mockResolvedValue([]); com.seguirComunicados.mockImplementation(() => () => {});
});

/** Abre um separador do Radix (responde a mousedown, não a click). */
async function abrir(nome) {
  const tab = [...host.querySelectorAll('[role="tab"]')].find((t) => t.textContent.replace(/\d+$/, '') === nome);
  await act(async () => {
    tab.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, button: 0 }));
    tab.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });
}
const separadores = () => [...host.querySelectorAll('[role="tab"]')].map((t) => t.textContent);

const ctx = (escola, perms = []) => ({
  estado: escola ? 'pronta' : 'sem-escola', escola, escolas: escola ? [escola] : [], escolher: () => {},
  pode: (k) => perms.includes(k),
});

describe('A minha escola', () => {
  it('a tesouraria só com pagamentos vê as turmas, sem alunos nem membros', async () => {
    escolaCtx = ctx({ id: 'a', nome: 'Escola A', papeis: ['tesouraria'], permissoes: ['confirmar_pagamentos'] }, ['confirmar_pagamentos']);
    await montar();
    expect(separadores()).toEqual(['Comunicados', 'Turmas', 'Disciplinas']);
    expect(acad.listarAlunos).not.toHaveBeenCalled();
  });

  it('a direcção vê o ano corrente com as turmas, cria turmas e alunos, e matricula', async () => {
    escolaCtx = ctx({ id: 'a', nome: 'Escola A', papeis: ['direccao'], permissoes: ['gerir_membros', 'gerir_alunos', 'gerir_turmas'] },
      ['gerir_membros', 'gerir_alunos', 'gerir_turmas']);
    acad.listarAnosLectivos.mockResolvedValue([{ id: 'y0', nome: '2025/2026' }, { id: 'y1', nome: '2026/2027', corrente: true }]);
    acad.listarTurmas.mockResolvedValue([{ id: 't1', nome: '7.ª A', classe: '7.ª', turno: 'manha', capacidade: 30, matriculas: [{ count: 12 }] }]);
    acad.listarAlunos.mockResolvedValue([
      { id: 'a1', nome: 'Ana', numero: '1', aluno_encarregados: [{ id: 'e1', nome: 'Pai da Ana', principal: true }], matriculas: [{ estado: 'activa', ano_lectivo_id: 'y1', turma_id: 't1' }] },
      { id: 'a2', nome: 'Rui', aluno_encarregados: [], matriculas: [] },
    ]);
    api.listarMembros.mockResolvedValue([]);
    await montar();
    expect(separadores()).toEqual(['Comunicados', 'Assiduidade', 'Alunos', 'As minhas turmas', 'Notas', 'Turmas', 'Disciplinas', 'Membros']);
    expect(acad.listarTurmas).toHaveBeenCalledWith('a', 'y1');
    expect(host.querySelector('form[aria-label="Novo aluno"]')).not.toBeNull();
    expect(host.querySelector('[data-aluno="Ana"]').textContent).toContain('Matriculado em 7.ª A');
    expect(host.querySelector('[data-aluno="Ana"]').textContent).toContain('Encarregado: Pai da Ana');
    expect(host.querySelector('[data-aluno="Rui"]').textContent).toContain('Sem matrícula neste ano lectivo');
    // a ficha do Rui deixa matricular; a da Ana não (já está)
    const ficha = (nome) => host.querySelector(`[data-aluno="${nome}"] button[aria-expanded]`);
    await act(async () => ficha('Rui').click());
    expect(host.querySelector('form[aria-label="Matricular Rui"]')).not.toBeNull();
    await act(async () => ficha('Ana').click());
    expect(host.querySelector('form[aria-label="Matricular Ana"]')).toBeNull();
    // a Ana já está matriculada: muda de turma ou anula; e a ficha edita-se
    expect(host.querySelector('form[aria-label="Matrícula de Ana"]').textContent).toContain('Anular matrícula');
    expect(host.querySelector('form[aria-label="Editar Ana"]')).not.toBeNull();
    await abrir('Turmas');
    expect(host.querySelector('select[aria-label="Ano lectivo"]').value).toBe('y1');
    expect(host.querySelector('[data-turma="7.ª A"]').textContent).toContain('12/30 alunos');
    expect(host.querySelector('form[aria-label="Nova turma"]')).not.toBeNull();
    await act(async () => host.querySelector('[data-turma="7.ª A"] button[aria-expanded]').click());
    expect(host.querySelector('form[aria-label="Editar 7.ª A"]').textContent).toContain('Apagar turma');
  });

  it('uma turma sem nome não vai à rede', async () => {
    escolaCtx = ctx({ id: 'a', nome: 'Escola A', papeis: ['direccao'], permissoes: ['gerir_turmas'] }, ['gerir_turmas']);
    acad.listarAnosLectivos.mockResolvedValue([{ id: 'y1', nome: '2026/2027', corrente: true }]);
    await montar();
    await abrir('Turmas');
    await act(async () => host.querySelector('form[aria-label="Nova turma"]').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })));
    expect(host.querySelector('form[aria-label="Nova turma"] [role="alert"]').textContent).toMatch(/nome/);
  });

  it('sem escola, diz como entrar numa', async () => {
    escolaCtx = ctx(null);
    await montar();
    expect(host.textContent).toContain('Ainda não pertence a nenhuma escola');
  });

  it('o professor vê a escola, o papel, os alunos e as turmas, mas não os membros', async () => {
    escolaCtx = ctx({ id: 'a', nome: 'Escola A', papeis: ['professor'], permissoes: ['lancar_notas'] }, ['lancar_notas']);
    await montar();
    expect(host.querySelector('[data-escola-nome]').textContent).toBe('Escola A');
    expect(host.textContent).toContain('O seu papel: Professor');
    expect(separadores()).toEqual(['Comunicados', 'Assiduidade', 'Alunos', 'As minhas turmas', 'Notas', 'Turmas', 'Disciplinas']);
    // não cria alunos
    expect(host.querySelector('form[aria-label="Novo aluno"]')).toBeNull();
    expect(host.querySelector('[aria-label="Membros da escola"]')).toBeNull();
    expect(api.listarMembros).not.toHaveBeenCalled();
  });

  it('o encarregado vê o boletim e as turmas; não as disciplinas nem as minhas turmas', async () => {
    escolaCtx = ctx({ id: 'a', nome: 'Escola A', papeis: ['encarregado'], permissoes: [] }, []);
    await montar();
    expect(separadores()).toEqual(['Boletim', 'Comunicados', 'Assiduidade', 'Turmas']);
    expect(disc.listarDisciplinas).not.toHaveBeenCalled();
  });

  it('o boletim mostra cada educando com a média do último período com notas, e o resumo do ano', async () => {
    escolaCtx = ctx({ id: 'a', nome: 'Escola A', papeis: ['encarregado'], permissoes: [] }, []);
    acad.listarAnosLectivos.mockResolvedValue([{ id: 'y1', nome: '2026/2027', corrente: true }]);
    acad.listarAlunos.mockResolvedValue([
      { id: 'a1', nome: 'Ana Silva', numero: '12', matriculas: [{ estado: 'activa', ano_lectivo_id: 'y1', turma_id: 't1' }] },
      { id: 'a2', nome: 'Rui Silva', matriculas: [] },
    ]);
    notas.listarPeriodos.mockResolvedValue([
      { id: 'p1', nome: '1.º Trimestre', ordem: 1 }, { id: 'p2', nome: '2.º Trimestre', ordem: 2 }, { id: 'p3', nome: '3.º Trimestre', ordem: 3 },
    ]);
    disc.listarLeccionacao.mockResolvedValue([
      { id: 'l1', turma_id: 't1', disciplinas: { nome: 'Matemática', sigla: 'MAT' }, turmas: { nome: '7.ª A', classe: '7.ª' } },
      { id: 'l2', turma_id: 't1', disciplinas: { nome: 'Língua Portuguesa', sigla: 'LP' }, turmas: { nome: '7.ª A', classe: '7.ª' } },
      { id: 'l9', turma_id: 'outra', disciplinas: { nome: 'Física' }, turmas: { nome: '9.ª B', classe: '9.ª' } },
    ]);
    const avs = [
      { id: 'v1', turma_disciplina_id: 'l1', periodo_id: 'p1', nome: '1.º teste', tipo: 'teste', peso: 1, escala: 20 },
      { id: 'v2', turma_disciplina_id: 'l2', periodo_id: 'p1', nome: 'Redacção', tipo: 'trabalho', peso: 1, escala: 20 },
      { id: 'v3', turma_disciplina_id: 'l1', periodo_id: 'p2', nome: '2.º teste', tipo: 'teste', peso: 1, escala: 20 },
      { id: 'v4', turma_disciplina_id: 'l2', periodo_id: 'p2', nome: 'Oral', tipo: 'oral', peso: 1, escala: 20 },
    ];
    notas.avaliacoesDasDisciplinas.mockResolvedValue(avs);
    notas.listarNotas.mockResolvedValue([
      { avaliacao_id: 'v1', aluno_id: 'a1', valor: 12 }, { avaliacao_id: 'v2', aluno_id: 'a1', valor: 14 },
      { avaliacao_id: 'v3', aluno_id: 'a1', valor: 9 }, { avaliacao_id: 'v4', aluno_id: 'a1', valor: 17 },
    ]);
    await montar();
    expect(notas.avaliacoesDasDisciplinas).toHaveBeenCalledWith('a', ['l1', 'l2', 'l9']);
    const ana = host.querySelector('[data-boletim="Ana Silva"]');
    expect(ana.textContent).toContain('7.ª A · 7.ª');
    // O 2.º trimestre é o último com notas: média (9 + 17) / 2 = 13, mais 0 do que no 1.º (13).
    expect(ana.querySelector('[data-media-geral]').dataset.mediaGeral).toBe('13');
    expect(ana.querySelector('[data-evolucao]').textContent).toBe('0 valores');
    expect(ana.querySelector('[data-negativas]').textContent).toBe('1 (Matemática)');
    expect([...ana.querySelectorAll('[data-boletim-disciplina]')].map((d) => d.dataset.boletimDisciplina)).toEqual(['Língua Portuguesa', 'Matemática']);
    // Abrir uma disciplina mostra as avaliações do período.
    await act(async () => ana.querySelector('[data-boletim-disciplina="Matemática"] button').click());
    expect(ana.querySelector('[data-boletim-disciplina="Matemática"]').textContent).toContain('2.º teste');
    expect(ana.querySelector('[data-boletim-disciplina="Matemática"]').textContent).not.toContain('1.º teste');
    // O ano inteiro: a média das médias dos períodos.
    const anoInteiro = [...ana.querySelectorAll('button[aria-pressed]')].find((b) => b.textContent === 'Ano inteiro');
    await act(async () => anoInteiro.click());
    expect(ana.querySelector('[data-media-geral]').dataset.mediaGeral).toBe('13');
    expect(host.querySelector('[data-boletim="Rui Silva"]').textContent).toContain('Sem matrícula neste ano lectivo');
  });

  it('o professor vê as turmas que lecciona no ano corrente, e só as dele', async () => {
    escolaCtx = ctx({ id: 'a', nome: 'Escola A', papeis: ['professor'], permissoes: ['lancar_notas'] }, ['lancar_notas']);
    acad.listarAnosLectivos.mockResolvedValue([{ id: 'y1', nome: '2026/2027', corrente: true }]);
    disc.minhasDisciplinas.mockResolvedValue([
      { turma_id: 't2', carga_horaria: 4, disciplinas: { nome: 'Matemática' }, turmas: { nome: '7.ª B', classe: '7.ª', turno: 'tarde', ano_lectivo_id: 'y1' } },
      { turma_id: 't1', carga_horaria: 5, disciplinas: { nome: 'Matemática' }, turmas: { nome: '7.ª A', classe: '7.ª', turno: 'manha', ano_lectivo_id: 'y1' } },
      { turma_id: 't1', carga_horaria: null, disciplinas: { nome: 'Física' }, turmas: { nome: '7.ª A', classe: '7.ª', turno: 'manha', ano_lectivo_id: 'y1' } },
      { turma_id: 'velha', disciplinas: { nome: 'Matemática' }, turmas: { nome: '6.ª A', classe: '6.ª', turno: 'manha', ano_lectivo_id: 'y0' } },
    ]);
    await montar();
    await abrir('As minhas turmas');
    expect(disc.minhasDisciplinas).toHaveBeenCalledWith('u1', 'a');
    const turmas = [...host.querySelectorAll('[data-minha-turma]')].map((t) => t.dataset.minhaTurma);
    expect(turmas).toEqual(['7.ª A', '7.ª B']);
    expect(host.querySelector('[data-minha-turma="7.ª A"]').textContent).toContain('Física');
    expect(host.querySelector('[data-minha-turma="7.ª A"]').textContent).toContain('Matemática · 5 tempos');
  });

  it('a direcção cria disciplinas e atribui o professor na turma', async () => {
    escolaCtx = ctx({ id: 'a', nome: 'Escola A', papeis: ['direccao'], permissoes: ['gerir_turmas'] }, ['gerir_turmas']);
    acad.listarAnosLectivos.mockResolvedValue([{ id: 'y1', nome: '2026/2027', corrente: true }]);
    acad.listarTurmas.mockResolvedValue([{ id: 't1', nome: '7.ª A', classe: '7.ª', turno: 'manha', matriculas: [] }]);
    disc.listarDisciplinas.mockResolvedValue([
      { id: 'd1', nome: 'Matemática', sigla: 'MAT', activa: true }, { id: 'd2', nome: 'Física', activa: true }, { id: 'd3', nome: 'Latim', activa: false },
    ]);
    disc.listarLeccionacao.mockResolvedValue([{ id: 'l1', turma_id: 't1', disciplina_id: 'd1', professor_id: null, disciplinas: { nome: 'Matemática' } }]);
    disc.listarProfessores.mockResolvedValue([{ user_id: 'p1', nome: 'Prof. Mário' }]);
    await montar();
    await abrir('Disciplinas');
    expect(disc.listarLeccionacao).toHaveBeenCalledWith('a', 'y1');
    expect(host.querySelector('form[aria-label="Nova disciplina"]')).not.toBeNull();
    // Só as activas que a turma ainda não tem se podem acrescentar.
    const livres = [...host.querySelectorAll('select[aria-label="Disciplina a acrescentar"] option')].map((o) => o.textContent);
    expect(livres).toEqual(['Escolher disciplina…', 'Física']);
    const sel = host.querySelector('select[aria-label="Professor de Matemática"]');
    await act(async () => {
      sel.value = 'p1';
      sel.dispatchEvent(new Event('change', { bubbles: true }));
    });
    expect(disc.mudarLeccionacao).toHaveBeenCalledWith('l1', { professorId: 'p1' });
  });

  it('sem gerir_turmas, as disciplinas só se lêem', async () => {
    escolaCtx = ctx({ id: 'a', nome: 'Escola A', papeis: ['professor'], permissoes: ['lancar_notas'] }, ['lancar_notas']);
    acad.listarAnosLectivos.mockResolvedValue([{ id: 'y1', nome: '2026/2027', corrente: true }]);
    acad.listarTurmas.mockResolvedValue([{ id: 't1', nome: '7.ª A', classe: '7.ª', turno: 'manha', matriculas: [] }]);
    disc.listarDisciplinas.mockResolvedValue([{ id: 'd1', nome: 'Matemática', activa: true }]);
    disc.listarLeccionacao.mockResolvedValue([{ id: 'l1', turma_id: 't1', disciplina_id: 'd1', professor_id: 'u9', carga_horaria: 5, disciplinas: { nome: 'Matemática' } }]);
    await montar();
    await abrir('Disciplinas');
    expect(host.querySelector('form[aria-label="Nova disciplina"]')).toBeNull();
    expect(host.querySelector('select[aria-label="Professor de Matemática"]')).toBeNull();
    expect(host.querySelector('[data-leccionacao="Matemática"]').textContent).toContain('5 tempos');
    expect(disc.listarProfessores).not.toHaveBeenCalled();
  });

  it('o professor lança as notas da sua disciplina e vê a média; não vê a pauta da turma', async () => {
    escolaCtx = ctx({ id: 'a', nome: 'Escola A', papeis: ['professor'], permissoes: ['lancar_notas'] }, ['lancar_notas']);
    acad.listarAnosLectivos.mockResolvedValue([{ id: 'y1', nome: '2026/2027', corrente: true }]);
    acad.listarTurmas.mockResolvedValue([{ id: 't1', nome: '7.ª A', ano_lectivo_id: 'y1', director_turma: 'outro', matriculas: [] }]);
    notas.listarPeriodos.mockResolvedValue([{ id: 'p1', nome: '1.º Trimestre', ordem: 1, fechado: false }]);
    disc.listarLeccionacao.mockResolvedValue([
      { id: 'l1', turma_id: 't1', professor_id: 'u1', disciplinas: { nome: 'Matemática' }, turmas: { nome: '7.ª A' } },
      { id: 'l2', turma_id: 't1', professor_id: 'u9', disciplinas: { nome: 'Português' }, turmas: { nome: '7.ª A' } },
    ]);
    notas.alunosDaTurma.mockResolvedValue([{ id: 'a1', nome: 'Ana', numero_na_turma: 1 }, { id: 'a2', nome: 'Rui', numero_na_turma: 2 }]);
    notas.listarAvaliacoes.mockResolvedValue([
      { id: 'v1', nome: '1.º teste', tipo: 'teste', peso: 1, escala: 20, turma_disciplina_id: 'l1' },
      { id: 'v2', nome: '2.º teste', tipo: 'teste', peso: 3, escala: 20, turma_disciplina_id: 'l1' },
    ]);
    notas.listarNotas.mockResolvedValue([
      { avaliacao_id: 'v1', aluno_id: 'a1', valor: 12 }, { avaliacao_id: 'v2', aluno_id: 'a1', valor: 16 },
      { avaliacao_id: 'v1', aluno_id: 'a2', valor: null, falta: true },
    ]);
    await montar();
    await abrir('Notas');
    // Só a sua disciplina na lista, e sem o botão da pauta (não dirige a turma).
    expect([...host.querySelectorAll('select[aria-label="Turma e disciplina"] option')].map((o) => o.textContent)).toEqual(['7.ª A · Matemática']);
    expect(host.querySelector('[aria-label="Ver"]')).toBeNull();
    expect(notas.listarAvaliacoes).toHaveBeenCalledWith('a', { leccionacaoIds: ['l1'], periodoId: 'p1' });
    expect(host.querySelector('[data-aluno-nota="Ana"] [data-media]').textContent).toBe('15');
    expect(host.querySelector('[data-aluno-nota="Rui"] [data-media]').textContent).toBe('—');
    expect(host.querySelector('input[aria-label="1.º teste de Rui"]').value).toBe('F');
    const input = host.querySelector('input[aria-label="2.º teste de Rui"]');
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
    await act(async () => { setter.call(input, '25'); input.dispatchEvent(new Event('input', { bubbles: true })); });
    const botao = [...host.querySelectorAll('button')].find((b) => b.textContent === 'Guardar notas');
    expect(botao.disabled).toBe(true);
    await act(async () => { setter.call(input, '13,5'); input.dispatchEvent(new Event('input', { bubbles: true })); });
    expect(botao.disabled).toBe(false);
    await act(async () => botao.click());
    expect(notas.guardarNotas).toHaveBeenCalledWith('a', expect.objectContaining({ id: 'v2' }), { a2: '13,5' }, expect.any(Array));
  });

  it('com o período fechado, nada se edita', async () => {
    escolaCtx = ctx({ id: 'a', nome: 'Escola A', papeis: ['professor'], permissoes: ['lancar_notas'] }, ['lancar_notas']);
    acad.listarAnosLectivos.mockResolvedValue([{ id: 'y1', nome: '2026/2027', corrente: true }]);
    notas.listarPeriodos.mockResolvedValue([{ id: 'p1', nome: '1.º Trimestre', ordem: 1, fechado: true }]);
    disc.listarLeccionacao.mockResolvedValue([{ id: 'l1', turma_id: 't1', professor_id: 'u1', disciplinas: { nome: 'Matemática' }, turmas: { nome: '7.ª A' } }]);
    notas.alunosDaTurma.mockResolvedValue([{ id: 'a1', nome: 'Ana' }]);
    notas.listarAvaliacoes.mockResolvedValue([{ id: 'v1', nome: '1.º teste', tipo: 'teste', peso: 1, escala: 20 }]);
    notas.listarNotas.mockResolvedValue([{ avaliacao_id: 'v1', aluno_id: 'a1', valor: 9 }]);
    await montar();
    await abrir('Notas');
    expect(host.textContent).toContain('Fechado: as notas já não mudam');
    expect(host.querySelector('form[aria-label="Nova avaliação"]')).toBeNull();
    expect(host.querySelector('input[aria-label="1.º teste de Ana"]')).toBeNull();
    expect(host.querySelector('[data-aluno-nota="Ana"]').textContent).toContain('9');
  });

  it('a direcção cria os trimestres e vê a pauta da turma com as médias', async () => {
    escolaCtx = ctx({ id: 'a', nome: 'Escola A', papeis: ['direccao'], permissoes: ['gerir_turmas'] }, ['gerir_turmas']);
    acad.listarAnosLectivos.mockResolvedValue([{ id: 'y1', nome: '2026/2027', corrente: true }]);
    acad.listarTurmas.mockResolvedValue([{ id: 't1', nome: '7.ª A', ano_lectivo_id: 'y1', matriculas: [] }]);
    await montar();
    await abrir('Notas');
    const criar = [...host.querySelectorAll('button')].find((b) => b.textContent === 'Criar os três trimestres');
    notas.listarPeriodos.mockResolvedValue([{ id: 'p1', nome: '1.º Trimestre', ordem: 1, fechado: false }]);
    disc.listarLeccionacao.mockResolvedValue([
      { id: 'l1', turma_id: 't1', professor_id: 'u9', disciplinas: { nome: 'Matemática', sigla: 'MAT' }, turmas: { nome: '7.ª A' } },
      { id: 'l2', turma_id: 't1', professor_id: 'u8', disciplinas: { nome: 'Português', sigla: 'LP' }, turmas: { nome: '7.ª A' } },
    ]);
    await act(async () => criar.click());
    expect(notas.criarTrimestres).toHaveBeenCalledWith('a', 'y1');
    notas.alunosDaTurma.mockResolvedValue([{ id: 'a1', nome: 'Ana' }]);
    notas.listarAvaliacoes.mockResolvedValue([
      { id: 'v1', turma_disciplina_id: 'l1', peso: 1, escala: 20 }, { id: 'v2', turma_disciplina_id: 'l2', peso: 1, escala: 10 },
    ]);
    notas.listarNotas.mockResolvedValue([{ avaliacao_id: 'v1', aluno_id: 'a1', valor: 8 }, { avaliacao_id: 'v2', aluno_id: 'a1', valor: 7 }]);
    const pauta = [...host.querySelectorAll('button')].find((b) => b.textContent === 'Pauta da turma');
    await act(async () => pauta.click());
    const linha = host.querySelector('[data-pauta="Ana"]');
    expect([...linha.querySelectorAll('td')].map((td) => td.textContent)).toEqual(['Ana', '8', '14', '11', '1']);
  });

  it('a secretaria vê os membros; não pode pôr ninguém na direcção nem mexer nela, e só dá o que tem', async () => {
    escolaCtx = ctx({ id: 'a', nome: 'Escola A', papeis: ['secretaria'], permissoes: ['gerir_membros', 'gerir_alunos'] }, ['gerir_membros', 'gerir_alunos']);
    api.listarMembros.mockResolvedValue([
      { id: 'm1', nome: 'Diretora', email: 'd@a.ao', papel: 'direccao', permissoes: {}, activo: true },
      { id: 'm2', nome: 'Prof', email: 'p@a.ao', papel: 'professor', permissoes: { lancar_notas: true }, activo: true },
    ]);
    await montar();
    expect(api.listarMembros).toHaveBeenCalledWith('a');
    await abrir('Membros');
    const papeis = [...host.querySelectorAll('select[aria-label="Papel"] option')].map((o) => o.value);
    expect(papeis).not.toContain('direccao');
    const perms = [...host.querySelectorAll('form button[role="switch"]')].map((b) => b.getAttribute('aria-label'));
    expect(perms).toEqual(['Membros', 'Alunos e encarregados']);
    const direccao = host.querySelector('[data-membro="d@a.ao"]');
    expect(direccao.querySelector('button')).toBeNull();
    expect(host.querySelector('[data-membro="p@a.ao"]').textContent).toContain('Lançar notas');
  });

  it('um email inválido não vai à rede', async () => {
    escolaCtx = ctx({ id: 'a', nome: 'Escola A', papeis: ['direccao'], permissoes: ['gerir_membros'] }, ['gerir_membros']);
    api.listarMembros.mockResolvedValue([]);
    await montar();
    await abrir('Membros');
    await act(async () => host.querySelector('form[aria-label="Acrescentar membro"]').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })));
    expect(host.querySelector('[role="alert"]').textContent).toMatch(/email/);
    expect(api.adicionarMembro).not.toHaveBeenCalled();
  });
  it('os comunicados: o separador conta os por ler, abrir marca como lido, e segue a escola em tempo real', async () => {
    escolaCtx = ctx({ id: 'a', nome: 'Escola A', papeis: ['encarregado'], permissoes: [] }, []);
    com.listarComunicados.mockResolvedValue([
      { id: 'c1', titulo: 'Reunião de pais', corpo: 'Sexta às 15h', destino: 'familias', importante: true, created_at: '2026-12-10T10:00:00Z', comunicado_leituras: [] },
      { id: 'c2', titulo: 'Feriado', corpo: 'Não há aulas', destino: 'escola', importante: false, created_at: '2026-12-11T10:00:00Z', comunicado_leituras: [{ user_id: 'u1' }] },
    ]);
    await montar();
    expect(host.querySelector('[data-por-ler]').textContent).toBe('1');
    expect(com.seguirComunicados).toHaveBeenCalledWith('a', expect.any(Function));
    await abrir('Comunicados');
    // Família: não envia, não vê as leituras dos outros.
    expect(host.querySelector('form[aria-label="Novo comunicado"]')).toBeNull();
    expect([...host.querySelectorAll('[data-comunicado]')].map((l) => l.dataset.comunicado)).toEqual(['Reunião de pais', 'Feriado']);
    await act(async () => host.querySelector('[data-comunicado="Reunião de pais"] button').click());
    expect(com.marcarComoLido).toHaveBeenCalledWith('a', 'c1', 'u1');
    expect(host.textContent).toContain('Sexta às 15h');
    expect(host.querySelector('[data-leituras]')).toBeNull();
  });

  it('quem envia comunicados escolhe o destino; uma turma sem turma escolhida não vai à rede', async () => {
    escolaCtx = ctx({ id: 'a', nome: 'Escola A', papeis: ['secretaria'], permissoes: ['enviar_comunicados'] }, ['enviar_comunicados']);
    acad.listarAnosLectivos.mockResolvedValue([{ id: 'y1', nome: '2026/2027', corrente: true }]);
    acad.listarTurmas.mockResolvedValue([{ id: 't1', nome: '7.ª A', ano_lectivo_id: 'y1', matriculas: [] }]);
    await montar();
    await abrir('Comunicados');
    const form = host.querySelector('form[aria-label="Novo comunicado"]');
    expect([...form.querySelectorAll('select[aria-label="Destino"] option')].map((o) => o.value)).toEqual(['escola', 'equipa', 'familias', 'turma']);
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
    const setterArea = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set;
    const setterSel = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set;
    await act(async () => {
      setter.call(form.querySelector('input[aria-label="Título"]'), 'Visita de estudo');
      form.querySelector('input[aria-label="Título"]').dispatchEvent(new Event('input', { bubbles: true }));
      setterArea.call(form.querySelector('textarea'), 'Dia 20, ao museu.');
      form.querySelector('textarea').dispatchEvent(new Event('input', { bubbles: true }));
      setterSel.call(form.querySelector('select[aria-label="Destino"]'), 'turma');
      form.querySelector('select[aria-label="Destino"]').dispatchEvent(new Event('change', { bubbles: true }));
    });
    await act(async () => form.querySelector('button[type="submit"]').click());
    expect(com.enviarComunicado).not.toHaveBeenCalled();
    expect(form.querySelector('[role="alert"]').textContent).toMatch(/turma/);
    await act(async () => {
      setterSel.call(form.querySelector('select[aria-label="Turma do comunicado"]'), 't1');
      form.querySelector('select[aria-label="Turma do comunicado"]').dispatchEvent(new Event('change', { bubbles: true }));
    });
    await act(async () => form.querySelector('button[type="submit"]').click());
    expect(com.enviarComunicado).toHaveBeenCalledWith('a', expect.objectContaining({ titulo: 'Visita de estudo', destino: 'turma', turmaId: 't1' }));
  });

  it('o professor faz a chamada da sua aula: marca uma falta e grava', async () => {
    escolaCtx = ctx({ id: 'a', nome: 'Escola A', papeis: ['professor'], permissoes: ['gerir_assiduidade'] }, ['gerir_assiduidade']);
    acad.listarAnosLectivos.mockResolvedValue([{ id: 'y1', nome: '2026/2027', corrente: true }]);
    disc.minhasDisciplinas.mockResolvedValue([{ id: 'l1', turma_id: 't1', disciplinas: { nome: 'Matemática' }, turmas: { nome: '7.ª A', ano_lectivo_id: 'y1' } }]);
    notas.alunosDaTurma.mockResolvedValue([{ id: 'a1', nome: 'Ana', numero_na_turma: 1 }, { id: 'a2', nome: 'Rui', numero_na_turma: 2 }]);
    await montar();
    await abrir('Assiduidade');
    expect(host.querySelector('[aria-label="Justificações por decidir"]')).toBeNull();
    expect(assid.listarFaltas).toHaveBeenCalledWith('a', expect.objectContaining({ leccionacaoId: 'l1', tempo: '1' }));
    expect(host.querySelector('[data-total="presente"]').textContent).toContain('2');
    await act(async () => host.querySelector('button[aria-label="Falta: Rui"]').click());
    expect(host.querySelector('[data-chamada-aluno="Rui"]').dataset.marca).toBe('falta');
    await act(async () => [...host.querySelectorAll('button')].find((b) => b.textContent === 'Gravar chamada').click());
    expect(assid.guardarChamada).toHaveBeenCalledWith('a', expect.objectContaining({ leccionacaoId: 'l1', tempo: '1' }), { a1: 'presente', a2: 'falta' }, []);
  });

  it('a família vê as faltas do educando e pede a justificação; o motivo curto não vai à rede', async () => {
    escolaCtx = ctx({ id: 'a', nome: 'Escola A', papeis: ['encarregado'], permissoes: [] }, []);
    acad.listarAnosLectivos.mockResolvedValue([{ id: 'y1', nome: '2026/2027', corrente: true }]);
    acad.listarAlunos.mockResolvedValue([{ id: 'a1', nome: 'Ana Neto', matriculas: [] }]);
    assid.listarFaltas.mockResolvedValue([
      { id: 'f1', aluno_id: 'a1', turma_disciplina_id: 'l1', data: '2026-12-01', tempo: 2, tipo: 'falta', estado: 'por_justificar', turma_disciplinas: { disciplinas: { nome: 'Matemática' } } },
      { id: 'f2', aluno_id: 'a1', turma_disciplina_id: 'l1', data: '2026-11-20', tempo: 1, tipo: 'atraso', estado: 'justificada', turma_disciplinas: { disciplinas: { nome: 'Matemática' } } },
    ]);
    await montar();
    await abrir('Assiduidade');
    expect(assid.listarFaltas).toHaveBeenCalledWith('a', { alunoIds: ['a1'] });
    expect(host.querySelector('[data-total-familia="faltas"]').textContent).toContain('1');
    expect(host.querySelector('[data-total-familia="justificadas"]').textContent).toContain('1');
    const linha = host.querySelector('[data-falta="2026-12-01|2"]');
    await act(async () => [...linha.querySelectorAll('button')].find((b) => b.textContent === 'Pedir justificação').click());
    const area = linha.querySelector('textarea');
    const setterArea = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set;
    await act(async () => { setterArea.call(area, 'ok'); area.dispatchEvent(new Event('input', { bubbles: true })); });
    await act(async () => linha.querySelector('button[type="submit"]').click());
    expect(assid.pedirJustificacao).not.toHaveBeenCalled();
    await act(async () => { setterArea.call(area, 'Consulta médica'); area.dispatchEvent(new Event('input', { bubbles: true })); });
    await act(async () => linha.querySelector('button[type="submit"]').click());
    expect(assid.pedirJustificacao).toHaveBeenCalledWith('f1', 'Consulta médica');
    // A já justificada não tem o botão.
    expect(host.querySelector('[data-falta="2026-11-20|1"] button')).toBeNull();
  });

  it('o director de turma decide só as justificações das suas turmas', async () => {
    escolaCtx = ctx({ id: 'a', nome: 'Escola A', papeis: ['professor'], permissoes: [] }, []);
    acad.listarAnosLectivos.mockResolvedValue([{ id: 'y1', nome: '2026/2027', corrente: true }]);
    acad.listarTurmas.mockResolvedValue([{ id: 't1', nome: '7.ª A', ano_lectivo_id: 'y1', director_turma: 'u1', matriculas: [] }]);
    assid.listarFaltas.mockImplementation(async (_e, f) => (f?.estados ? [
      { id: 'f1', aluno_id: 'a1', data: '2026-12-01', tempo: 2, tipo: 'falta', estado: 'pedida', justificacao: 'Doente', alunos: { nome: 'Ana' }, turma_disciplinas: { turma_id: 't1', turmas: { nome: '7.ª A' }, disciplinas: { nome: 'Física' } } },
      { id: 'f2', aluno_id: 'a9', data: '2026-12-01', tempo: 1, tipo: 'falta', estado: 'pedida', justificacao: 'Chuva', alunos: { nome: 'Zé' }, turma_disciplinas: { turma_id: 't9', turmas: { nome: '9.ª B' }, disciplinas: { nome: 'Física' } } },
    ] : []));
    await montar();
    await abrir('Assiduidade');
    expect([...host.querySelectorAll('[data-justificacao]')].map((l) => l.dataset.justificacao)).toEqual(['Ana']);
    expect(host.querySelector('[data-pendentes]').textContent).toBe('1');
    await act(async () => [...host.querySelectorAll('[data-justificacao="Ana"] button')].find((b) => b.textContent.includes('Aceitar')).click());
    expect(assid.decidirJustificacao).toHaveBeenCalledWith('f1', true, undefined);
  });
});
