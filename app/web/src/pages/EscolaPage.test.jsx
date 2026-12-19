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
});

/** Abre um separador do Radix (responde a mousedown, não a click). */
async function abrir(nome) {
  const tab = [...host.querySelectorAll('[role="tab"]')].find((t) => t.textContent === nome);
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
    expect(separadores()).toEqual(['Turmas', 'Disciplinas']);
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
    expect(separadores()).toEqual(['Alunos', 'As minhas turmas', 'Turmas', 'Disciplinas', 'Membros']);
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
    expect(separadores()).toEqual(['Alunos', 'As minhas turmas', 'Turmas', 'Disciplinas']);
    // não cria alunos
    expect(host.querySelector('form[aria-label="Novo aluno"]')).toBeNull();
    expect(host.querySelector('[aria-label="Membros da escola"]')).toBeNull();
    expect(api.listarMembros).not.toHaveBeenCalled();
  });

  it('o encarregado não vê as disciplinas nem as minhas turmas', async () => {
    escolaCtx = ctx({ id: 'a', nome: 'Escola A', papeis: ['encarregado'], permissoes: [] }, []);
    await montar();
    expect(separadores()).toEqual(['Turmas']);
    expect(disc.listarDisciplinas).not.toHaveBeenCalled();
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
});
