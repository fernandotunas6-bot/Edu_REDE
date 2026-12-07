// Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).

// A gestão académica no painel (docs/GESTAO-ESCOLAR.md §20): as matrículas do ano, as salas, as cargas horárias, e
// apagar e copiar nas turmas, nos professores e nas disciplinas.
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} };
vi.setConfig({ testTimeout: 30000 });

const api = {
  matriculasDoAnoComAlunos: vi.fn(), turmasDoAno: vi.fn(), alunos: vi.fn(), precosDoAno: vi.fn(), matriculasDoAluno: vi.fn(),
  anularMatricula: vi.fn(), matricular: vi.fn(), mudarDeTurma: vi.fn(),
  cargasHorarias: vi.fn(), guardarSala: vi.fn(), apagarSala: vi.fn(),
  professores: vi.fn(), guardarTurma: vi.fn(), apagarTurma: vi.fn(), copiarTurmas: vi.fn(), guardarProfessor: vi.fn(), apagarProfessor: vi.fn(),
  planoCurricular: vi.fn(), apagarDisciplina: vi.fn(),
};
vi.mock('@/lib/escolaApi', async (importOriginal) => {
  const real = await importOriginal();
  return { ...real, ...Object.fromEntries(Object.keys(api).map((k) => [k, (...a) => api[k](...a)])) };
});

const { default: MatriculasPanel } = await import('./MatriculasPanel');
const { default: SalasPanel } = await import('./SalasPanel');
const { default: CargasPanel } = await import('./CargasPanel');
const { default: TurmasPanel } = await import('./TurmasPanel');
const { default: PlanoPanel } = await import('./PlanoPanel');

const ANO = { id: 'y2', nome: '2026/2027', activo: true, inicio: '2026-09-01', fim: '2027-07-31' };
const ANO_ANTES = { id: 'y1', nome: '2025/2026', activo: false, inicio: '2025-09-01', fim: '2026-07-31' };
const C7 = { id: 'c7', nome: '7.ª Classe', ordem: 7, ciclo: 'i_ciclo' };
const C8 = { id: 'c8', nome: '8.ª Classe', ordem: 8, ciclo: 'i_ciclo' };
const SALA1 = { id: 's1', nome: 'Sala 1', tipo: 'sala', capacidade: 30, activa: true, escola_id: null, observacoes: '' };
const LAB = { id: 's2', nome: 'Laboratório', tipo: 'laboratorio', capacidade: 24, activa: true, escola_id: null, observacoes: 'Tem projector' };
const REF = {
  anos: [ANO, ANO_ANTES], classes: [C7, C8], cursos: [], salas: [SALA1, LAB], escolas: [{ id: 'sede', name: 'Sede', active: true }],
  disciplinas: [{ id: 'd1', nome: 'Matemática', sigla: 'MAT', activa: true }, { id: 'd2', nome: 'Robótica', sigla: '', activa: true }],
  configuracao: { peso_exame: 0.4 }, kangest: true,
};
const T7A = { id: 't7a', nome: 'A', turno: 'manha', classe_id: 'c7', classe: C7, capacidade: 35, alunos: 2, sala: 'Sala 1', sala_id: 's1', ano_lectivo_id: 'y2' };
const T7B = { id: 't7b', nome: 'B', turno: 'tarde', classe_id: 'c7', classe: C7, capacidade: 30, alunos: 0, sala: 'Pavilhão', sala_id: null, ano_lectivo_id: 'y2' };
const T8K = { id: 't8k', nome: 'K', turno: 'manha', classe_id: 'c8', classe: C8, capacidade: 40, alunos: 1, sala: 'Sala 1', sala_id: 's1', ano_lectivo_id: 'y2', kangest_id: 10 };

let root;
let host;
let correr;
const flush = () => act(async () => { await new Promise((r) => setTimeout(r, 0)); });
async function mount(el) {
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => root.render(<MemoryRouter>{el}</MemoryRouter>));
  for (let i = 0; i < 6; i++) await flush();
}
const texto = () => document.body.textContent;
const botao = (t, dentro = document) => [...dentro.querySelectorAll('button')].find((b) => b.textContent.trim() === t);
const botaoPorRotulo = (r) => document.querySelector(`button[aria-label="${r}"]`);
const clicar = async (el) => { await act(async () => el.click()); for (let i = 0; i < 4; i++) await flush(); };
const dialogo = () => document.querySelector('[role="dialog"]');
const campo = (rotulo, dentro = dialogo()) => {
  const label = [...dentro.querySelectorAll('label')].find((l) => l.textContent.trim().startsWith(rotulo));
  return document.getElementById(label.htmlFor);
};
async function escrever(el, valor) {
  const proto = el.tagName === 'TEXTAREA' ? window.HTMLTextAreaElement.prototype : el.tagName === 'SELECT' ? window.HTMLSelectElement.prototype : window.HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, valor);
  await act(async () => { el.dispatchEvent(new Event(el.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true })); });
}

beforeEach(() => {
  Object.values(api).forEach((f) => f.mockReset());
  correr = vi.fn(async (fn) => { const out = await fn(); return out ?? true; });
  api.turmasDoAno.mockResolvedValue([T7A, T7B, T8K]);
  api.matriculasDoAnoComAlunos.mockResolvedValue([
    { id: 'm1', aluno_id: 'a1', turma_id: 't7a', estado: 'activa', tipo: 'matricula', data: '2026-09-02', desconto_percentagem: 0, aluno: { id: 'a1', nome: 'Ana Kiala', numero_processo: '2026/0001' } },
    { id: 'm2', aluno_id: 'a2', turma_id: 't7a', estado: 'activa', tipo: 'confirmacao', data: '2026-09-03', desconto_percentagem: 50, aluno: { id: 'a2', nome: 'Bruno Mateus', numero_processo: '2025/0010' } },
    { id: 'm3', aluno_id: 'a3', turma_id: 't8k', estado: 'activa', tipo: 'confirmacao', data: '2026-09-04', kangest_id: 5, aluno: { id: 'a3', nome: 'Carla Domingos', numero_processo: '2024/0003', kangest_id: 9 } },
    { id: 'm4', aluno_id: 'a4', turma_id: 't7b', estado: 'anulada', tipo: 'matricula', data: '2026-09-05', aluno: { id: 'a4', nome: 'Dino Saldanha', numero_processo: '2026/0004' } },
  ]);
  api.alunos.mockResolvedValue([
    { id: 'a1', nome: 'Ana Kiala', numero_processo: '2026/0001', estado: 'activo' },
    { id: 'a4', nome: 'Dino Saldanha', numero_processo: '2026/0004', estado: 'activo' },
    { id: 'a5', nome: 'Eva Tchissola', numero_processo: '2025/0020', estado: 'activo' },
    { id: 'a6', nome: 'Félix Antigo', numero_processo: '2020/0001', estado: 'transferido' },
    { id: 'a7', nome: 'Gil do KanGest', numero_processo: '2026/0100', estado: 'activo', kangest_id: 70 },
  ]);
  api.precosDoAno.mockResolvedValue([{ classe_id: 'c7', propina: 15000, taxa_matricula: 10000, taxa_confirmacao: 5000 }]);
  api.matriculasDoAluno.mockResolvedValue([{ id: 'velha', ano_lectivo_id: 'y1', estado: 'concluida' }]);
  api.anularMatricula.mockResolvedValue(3);
  api.matricular.mockResolvedValue('nova');
  api.cargasHorarias.mockResolvedValue({
    turmas: [
      { id: 't7a', nome: '7.ª Classe A', turno: 'manha', sala: 'Sala 1', capacidade: 35, alunos: 2, carga: 8, marcados: 8, sem_professor: 0, curso: null,
        disciplinas: [{ id: 'd1', nome: 'Matemática', carga: 5, marcados: 5, professor: 'Marta Chissola' }, { id: 'd3', nome: 'Física', carga: 3, marcados: 3, professor: 'Marta Chissola' }] },
      { id: 't7b', nome: '7.ª Classe B', turno: 'tarde', sala: 'Pavilhão', capacidade: 30, alunos: 0, carga: 8, marcados: 2, sem_professor: 2, curso: null,
        disciplinas: [{ id: 'd1', nome: 'Matemática', carga: 5, marcados: 2, professor: null }, { id: 'd3', nome: 'Física', carga: 3, marcados: 0, professor: null }] },
    ],
    professores: [
      { id: 'p1', nome: 'Marta Chissola', activo: true, carga_maxima: 6, atribuida: 8, marcados: 8, turmas: 1, disciplinas: ['Física', 'Matemática'] },
      { id: 'p2', nome: 'Paulo Livre', activo: true, carga_maxima: 0, atribuida: 0, marcados: 0, turmas: 0, disciplinas: [] },
    ],
    salas: [
      { id: 's1', nome: 'Sala 1', tipo: 'sala', capacidade: 30, activa: true, ocupados: 8, turmas: [{ id: 't7a', nome: '7.ª Classe A', alunos: 2, capacidade: 35, nao_cabe: true }] },
      { id: 's2', nome: 'Laboratório', tipo: 'laboratorio', capacidade: 24, activa: true, ocupados: 0, turmas: [] },
    ],
  });
  api.guardarSala.mockResolvedValue({ id: 's9' });
  api.apagarSala.mockResolvedValue(null);
  api.professores.mockResolvedValue([
    { id: 'p1', nome: 'Marta Chissola', activo: true, carga_maxima: 6, email: '', telefone: '', habilitacoes: '' },
    { id: 'p2', nome: 'Paulo Livre', activo: true, carga_maxima: 0, email: '', telefone: '', habilitacoes: '' },
  ]);
  api.guardarTurma.mockResolvedValue({ id: 't7a' });
  api.apagarTurma.mockResolvedValue('7.ª Classe B');
  api.copiarTurmas.mockResolvedValue({ turmas: 3, atribuicoes: 7, ja_havia: 1 });
  api.guardarProfessor.mockImplementation(async (p) => ({ ...p }));
  api.apagarProfessor.mockResolvedValue('Paulo Livre');
  api.planoCurricular.mockResolvedValue([]);
  api.apagarDisciplina.mockResolvedValue({ disciplina: 'Robótica', do_plano: 2 });
});
afterEach(() => {
  act(() => root?.unmount());
  host?.remove();
  document.body.innerHTML = '';
});

describe('Matrículas do ano', () => {
  const montar = (perms = { escolaSecretaria: true }) =>
    mount(<MatriculasPanel referencia={REF} ano={ANO} perms={perms} correr={correr} />);

  it('mostra os números, a ocupação por classe e as activas por omissão', async () => {
    await montar();
    expect(api.matriculasDoAnoComAlunos).toHaveBeenCalledWith('y2');
    expect(texto()).toContain('Matrículas activas3');
    expect(texto()).toContain('105 lugares em 3 turmas');
    expect(texto()).toContain('Lugares livres102');
    expect(texto()).toContain('1 anuladas');
    // por classe: a 7.ª tem 2 turmas, 2 alunos e 65 lugares (3%)
    const classe7 = [...document.querySelectorAll('tbody tr')].find((tr) => tr.textContent.startsWith('7.ª Classe'));
    expect(classe7.textContent).toBe('7.ª Classe22653%');
    // a lista: as activas, por nome; a anulada não aparece
    expect(texto()).toContain('Ana Kiala');
    expect(texto()).not.toContain('Dino Saldanha');
    expect(texto()).toContain('desconto 50%');
  });

  it('a secretaria anula com motivo; os alunos do KanGest não se mexem aqui', async () => {
    await montar();
    expect(texto()).toContain('O KanGest manda nesta escola');
    const linhaCarla = [...document.querySelectorAll('tbody tr')].find((tr) => tr.textContent.includes('Carla Domingos'));
    expect(linhaCarla.textContent).toContain('KanGest');
    expect(botao('Anular', linhaCarla)).toBeUndefined();
    const linhaAna = [...document.querySelectorAll('tbody tr')].find((tr) => tr.textContent.includes('Ana Kiala'));
    await clicar(botao('Anular', linhaAna));
    expect(dialogo().textContent).toContain('Anular a matrícula de Ana Kiala');
    await escrever(dialogo().querySelector('textarea'), 'Mudou de província');
    await clicar(botao('Anular matrícula', dialogo()));
    expect(api.anularMatricula).toHaveBeenCalledWith('m1', 'Mudou de província');
  });

  it('matricular: só os alunos activos sem matrícula no ano (nem do KanGest); quem já esteve confirma', async () => {
    await montar();
    await clicar(botao('Matricular'));
    const nomes = [...dialogo().querySelectorAll('tbody tr')].map((tr) => tr.children[1].textContent);
    // a Ana já tem; o Dino foi anulado (pode voltar); o Félix saiu; o Gil vem do KanGest
    expect(nomes).toEqual(['Dino Saldanha', 'Eva Tchissola']);
    const linhaEva = [...dialogo().querySelectorAll('tbody tr')].find((tr) => tr.textContent.includes('Eva'));
    await clicar(botao('Escolher', linhaEva));
    expect(api.matriculasDoAluno).toHaveBeenCalledWith('a5');
    expect(dialogo().textContent).toContain('Matricular Eva Tchissola');
    expect(campo('Tipo').value).toBe('confirmacao');
    await escrever(campo('Turma'), 't7a');
    await clicar(botao('Matricular', dialogo()));
    expect(api.matricular).toHaveBeenCalledWith(expect.objectContaining({ alunoId: 'a5', turmaId: 't7a', tipo: 'confirmacao' }));
  });

  it('quem não é da secretaria só vê', async () => {
    await montar({ escolaTesouraria: true });
    expect(texto()).toContain('Ana Kiala');
    expect(botao('Matricular')).toBeUndefined();
    expect(botao('Anular')).toBeUndefined();
  });
});

describe('Salas', () => {
  const montar = (perms = { escolaPedagogico: true }, recarregar = vi.fn()) =>
    mount(<SalasPanel referencia={REF} ano={ANO} perms={perms} correr={correr} recarregar={recarregar} />);

  it('lista as salas com a ocupação do ano e as turmas que não cabem', async () => {
    await montar();
    expect(api.cargasHorarias).toHaveBeenCalledWith('y2');
    expect(texto()).toContain('2 salas activas · 54 lugares');
    const sala1 = [...document.querySelectorAll('tbody tr')].find((tr) => tr.textContent.startsWith('Sala 1'));
    expect(sala1.textContent).toContain('7.ª Classe A · 35 não cabem em 30');
    expect(sala1.textContent).toContain('Sala de aula');
    expect(texto()).toContain('Tem projector');
  });

  it('cria, muda e apaga uma sala', async () => {
    const recarregar = vi.fn();
    await montar({ escolaSecretaria: true }, recarregar);
    await clicar(botao('Nova sala'));
    await escrever(campo('Nome'), 'Sala de Informática');
    await escrever(campo('Tipo'), 'informatica');
    await escrever(campo('Lugares'), '20');
    await clicar(botao('Criar sala', dialogo()));
    expect(api.guardarSala).toHaveBeenCalledWith(expect.objectContaining({ nome: 'Sala de Informática', tipo: 'informatica', capacidade: '20', activa: true }));
    expect(recarregar).toHaveBeenCalledTimes(1);

    const lab = [...document.querySelectorAll('tbody tr')].find((tr) => tr.textContent.startsWith('Laboratório'));
    await clicar(botao('Editar', lab));
    await clicar(botao('Apagar', dialogo()));
    expect(dialogo().textContent).toContain('Apagar a sala Laboratório?');
    await clicar(botao('Apagar a sala', dialogo()));
    expect(api.apagarSala).toHaveBeenCalledWith('s2');
  });

  it('a tesouraria não muda as salas', async () => {
    await montar({ escolaTesouraria: true });
    expect(botao('Nova sala')).toBeUndefined();
    expect(botao('Editar')).toBeUndefined();
  });
});

describe('Cargas horárias', () => {
  it('compara o plano com o horário, os professores com a carga máxima e as salas', async () => {
    await mount(<CargasPanel referencia={REF} ano={ANO} perms={{ escolaPedagogico: true }} correr={correr} />);
    expect(texto()).toContain('Horários completos1/2');
    expect(texto()).toContain('Disciplinas sem professor2');
    expect(texto()).toContain('Professores acima do máximo1');
    expect(texto()).toContain('Turmas que não cabem na sala1');
    const t7b = [...document.querySelectorAll('tbody tr')].find((tr) => tr.textContent.includes('7.ª Classe B'));
    expect(t7b.textContent).toContain('2 de 8');
    await clicar(t7b.querySelector('button'));
    expect(texto()).toContain('sem professor');

    await clicar(botao('Professores (2)'));
    const marta = [...document.querySelectorAll('tbody tr')].find((tr) => tr.textContent.includes('Marta'));
    expect(marta.textContent).toContain('2 a mais');
    expect(texto()).toContain('sem limite');

    await clicar(botao('Salas (2)'));
    expect(texto()).toContain('7.ª Classe A (não cabe)');
  });
});

describe('Turmas: salas, apagar, copiar e os professores', () => {
  const montar = (perms = { escolaPedagogico: true }) =>
    mount(<TurmasPanel referencia={REF} ano={ANO} perms={perms} correr={correr} />);
  const abrir = async (nome) => {
    const b = [...document.querySelectorAll('tbody button')].find((x) => x.textContent.startsWith(nome));
    await clicar(b);
  };

  it('copia as turmas de outro ano, com os professores', async () => {
    await montar();
    await clicar(botao('Copiar de outro ano'));
    expect(campo('Copiar de').value).toBe('y1');
    await clicar(botao('Copiar turmas', dialogo()));
    expect(api.copiarTurmas).toHaveBeenCalledWith('y1', 'y2', true);
    expect(correr.mock.calls.at(-1)[1]({ turmas: 3, atribuicoes: 7, ja_havia: 1 })).toBe('3 turmas copiadas · 7 professores atribuídos · 1 já existia');
  });

  it('a secretaria copia sem os professores', async () => {
    await montar({ escolaSecretaria: true });
    await clicar(botao('Copiar de outro ano'));
    expect(dialogo().textContent).toContain('atribui-os depois a área pedagógica');
    await clicar(botao('Copiar turmas', dialogo()));
    expect(api.copiarTurmas).toHaveBeenCalledWith('y1', 'y2', false);
  });

  it('a sala escolhe-se da lista; sem mexer nela, vai a que a turma tem', async () => {
    await montar();
    await abrir('7.ª Classe B');
    // a sala escrita fora da lista fica, se não se mexer nela
    expect(campo('Sala').value).toBe('');
    expect(dialogo().textContent).toContain('Escrita: Pavilhão (não está nas salas)');
    await clicar(botao('Gravar turma', dialogo()));
    const semMexer = api.guardarTurma.mock.calls[0][0];
    expect(semMexer.sala).toBe('Pavilhão');
    expect('sala_id' in semMexer).toBe(false);
    // escolhida a Sala 1, vai o sala_id, e avisa se a turma tem mais lugares do que a sala
    await escrever(campo('Sala'), 's1');
    await escrever(campo('Lugares'), '35');
    expect(dialogo().textContent).toContain('a sala Sala 1 só tem 30');
    await clicar(botao('Gravar turma', dialogo()));
    expect(api.guardarTurma.mock.calls[1][0]).toEqual(expect.objectContaining({ id: 't7b', sala_id: 's1' }));
  });

  it('apaga uma turma do site; a do KanGest só muda o curso e o director', async () => {
    await montar();
    await abrir('7.ª Classe B');
    await clicar(botao('Apagar turma', dialogo()));
    expect(dialogo().textContent).toContain('com matrículas (mesmo anuladas)');
    await clicar(botao('Apagar a turma', dialogo()));
    expect(api.apagarTurma).toHaveBeenCalledWith('t7b');
    expect(dialogo()).toBeNull();

    await abrir('8.ª Classe K');
    expect(dialogo().textContent).toContain('Esta turma vem do KanGest');
    expect(botao('Apagar turma', dialogo())).toBeUndefined();
    expect(campo('Sala').disabled).toBe(true);
    expect(campo('Nome da turma').disabled).toBe(true);
    expect(campo('Director de turma').disabled).toBe(false);
  });

  it('a carga máxima e apagar um professor', async () => {
    await montar();
    await clicar(botao('Professores'));
    const marta = [...document.querySelectorAll('tbody tr')].find((tr) => tr.textContent.includes('Marta'));
    expect(marta.textContent).toContain('6 tempos');
    const paulo = [...document.querySelectorAll('tbody tr')].find((tr) => tr.textContent.includes('Paulo'));
    await clicar(botao('Editar', paulo));
    await escrever(campo('Carga máxima'), '24');
    await clicar(botao('Gravar', dialogo()));
    expect(api.guardarProfessor).toHaveBeenCalledWith(expect.objectContaining({ id: 'p2', carga_maxima: '24' }));
    await clicar(botao('Apagar', dialogo()));
    expect(dialogo().textContent).toContain('Apagar Paulo Livre?');
    await clicar(botao('Apagar o professor', dialogo()));
    expect(api.apagarProfessor).toHaveBeenCalledWith('p2');
  });
});

describe('Plano curricular: apagar uma disciplina', () => {
  it('pede confirmação e diz de quantas classes saiu', async () => {
    const recarregar = vi.fn();
    await mount(<PlanoPanel referencia={REF} ano={ANO} perms={{ escolaPedagogico: true }} correr={correr} recarregar={recarregar} />);
    await clicar(botao('Disciplinas'));
    await clicar(botaoPorRotulo('Apagar Robótica'));
    expect(texto()).toContain('Apagar Robótica? Sai também do plano curricular.');
    await clicar(botao('Apagar a disciplina'));
    expect(api.apagarDisciplina).toHaveBeenCalledWith('d2');
    expect(correr.mock.calls.at(-1)[1]({ disciplina: 'Robótica', do_plano: 2 })).toBe('Robótica apagada (saiu do plano de 2 classes)');
    expect(recarregar).toHaveBeenCalled();
  });
});
