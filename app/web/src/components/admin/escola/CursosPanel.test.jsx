// Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).

import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
// A caixa de escolha do Radix mede-se com o ResizeObserver, que o jsdom não tem.
globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} };
vi.setConfig({ testTimeout: 30000 });

const api = { resumoDosCursos: vi.fn(), professores: vi.fn(), guardarCurso: vi.fn(), apagarCurso: vi.fn() };
vi.mock('@/lib/escolaApi', async (importOriginal) => {
  const real = await importOriginal();
  return { ...real, ...Object.fromEntries(Object.keys(api).map((k) => [k, (...a) => api[k](...a)])) };
});

const { default: CursosPanel } = await import('./CursosPanel');

const CFB = {
  id: 'cfb', nome: 'Ciências Físicas e Biológicas', sigla: 'CFB', tipo: 'geral', classe_final: 12, coordenador_id: 'p1',
  vagas: 80, ordem: 1, descricao: 'Ciências da vida.', saidas: 'Medicina', activo: true,
};
const INF = { id: 'inf', nome: 'Informática', sigla: 'INF', tipo: 'tecnico', classe_final: 13, coordenador_id: null, vagas: null, ordem: 2, descricao: '', saidas: '', activo: true };
const VELHO = { id: 'velho', nome: 'Curso Antigo', sigla: 'CA', tipo: 'geral', classe_final: 12, coordenador_id: null, vagas: null, ordem: 3, descricao: '', saidas: '', activo: false };
const ANO = { id: 'y1', nome: '2026/2027', activo: true };

let root;
let host;
let correr;
const flush = () => act(async () => { await new Promise((r) => setTimeout(r, 0)); });
async function mount(perms = { escolaPedagogico: true }) {
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  const referencia = { cursos: [VELHO, INF, CFB], classes: [], disciplinas: [] };
  await act(async () => root.render(
    <MemoryRouter><CursosPanel referencia={referencia} ano={ANO} perms={perms} correr={correr} recarregar={vi.fn()} /></MemoryRouter>,
  ));
  for (let i = 0; i < 6; i++) await flush();
}
const texto = () => document.body.textContent;
const botaoPorRotulo = (r) => document.querySelector(`button[aria-label="${r}"]`);
const botao = (t, dentro = document) => [...dentro.querySelectorAll('button')].find((b) => b.textContent.trim() === t);
const clicar = async (el) => { await act(async () => el.click()); for (let i = 0; i < 4; i++) await flush(); };
const dialogo = () => document.querySelector('[role="dialog"]');
const campo = (rotulo) => {
  const label = [...dialogo().querySelectorAll('label')].find((l) => l.textContent.trim().startsWith(rotulo));
  return document.getElementById(label.htmlFor);
};
async function escrever(el, valor) {
  const proto = el.tagName === 'TEXTAREA' ? window.HTMLTextAreaElement.prototype : el.tagName === 'SELECT' ? window.HTMLSelectElement.prototype : window.HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, valor);
  await act(async () => { el.dispatchEvent(new Event(el.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true })); });
}

beforeEach(() => {
  Object.values(api).forEach((f) => f.mockReset());
  correr = vi.fn(async (fn, sucesso) => { const out = await fn(); return out ?? true; });
  api.resumoDosCursos.mockResolvedValue([
    { curso_id: 'cfb', turmas: 2, turmas_todas: 5, alunos: 61, disciplinas: 9, pre_inscricoes: 0 },
    { curso_id: 'inf', turmas: 0, turmas_todas: 0, alunos: 0, disciplinas: 1, pre_inscricoes: 3 },
    { curso_id: 'velho', turmas: 0, turmas_todas: 0, alunos: 0, disciplinas: 0, pre_inscricoes: 0 },
  ]);
  api.professores.mockResolvedValue([{ id: 'p1', nome: 'Paulo Coordenador', activo: true }, { id: 'p2', nome: 'Rosa Antiga', activo: false }]);
  api.guardarCurso.mockResolvedValue({ id: 'novo' });
  api.apagarCurso.mockResolvedValue({ curso: 'Curso Antigo', disciplinas_do_plano: 0 });
});
afterEach(() => {
  act(() => root?.unmount());
  host?.remove();
  document.body.innerHTML = '';
});

describe('Cursos do ensino médio', () => {
  it('lista os cursos pela ordem, com o tipo, as classes, a coordenação, as turmas, os alunos e o plano', async () => {
    await mount();
    expect(api.resumoDosCursos).toHaveBeenCalledWith('y1');
    const linhas = [...document.querySelectorAll('tbody tr')];
    expect(linhas.map((tr) => tr.querySelector('td p').textContent)).toEqual(['Ciências Físicas e Biológicas', 'Informática', 'Curso Antigo']);
    expect(linhas[0].textContent).toContain('Ensino geral');
    expect(linhas[0].textContent).toContain('10.ª à 12.ª classe');
    expect(linhas[0].textContent).toContain('Paulo Coordenador');
    expect(linhas[0].textContent).toContain('61 · 80 vagas');
    expect(linhas[1].textContent).toContain('Técnico-profissional');
    expect(linhas[1].textContent).toContain('10.ª à 13.ª classe');
    expect(linhas[1].textContent).toContain('3 pré-inscr.');
    expect(linhas[2].textContent).toContain('Desactivado');
    expect(linhas[0].querySelector('a').getAttribute('href')).toBe('/admin?tab=escola&vista=plano&curso=cfb');
    // Os números de cima: 2 activos (1 desactivado), as turmas e os alunos do ano, as pré-inscrições.
    expect(texto()).toContain('Cursos activos2');
    expect(texto()).toContain('1 desactivados');
    expect(texto()).toContain('Alunos em 2026/202761');
  });

  it('cria um curso técnico: o tipo leva a classe final à 13.ª', async () => {
    await mount();
    await clicar(botao('Novo curso'));
    expect(dialogo().textContent).toContain('Novo curso');
    await escrever(campo('Nome do curso'), 'Enfermagem Geral');
    await escrever(campo('Sigla'), 'ENF');
    await escrever(campo('Tipo'), 'tecnico');
    expect(campo('Vai até à').value).toBe('13');
    // A coordenação só oferece os professores activos.
    expect([...campo('Coordenação').options].map((o) => o.textContent)).toEqual(['— sem coordenação —', 'Paulo Coordenador']);
    await escrever(campo('Coordenação'), 'p1');
    await escrever(campo('Vagas na 10.ª classe'), '40');
    await escrever(campo('Descrição'), 'Cuidar de quem precisa.');
    await clicar(botao('Criar o curso'));
    expect(api.guardarCurso).toHaveBeenCalledWith(expect.objectContaining({
      nome: 'Enfermagem Geral', sigla: 'ENF', tipo: 'tecnico', classe_final: 13, coordenador_id: 'p1', vagas: '40',
      descricao: 'Cuidar de quem precisa.', activo: true, ordem: 4,
    }));
    expect(correr).toHaveBeenCalledWith(expect.any(Function), 'Curso Enfermagem Geral criado', { recarregarReferencia: true });
    expect(dialogo()).toBeNull();
  });

  it('edita um curso com o que ele tem', async () => {
    await mount();
    await clicar(botaoPorRotulo('Editar Ciências Físicas e Biológicas'));
    expect(campo('Nome do curso').value).toBe('Ciências Físicas e Biológicas');
    expect(campo('Vagas na 10.ª classe').value).toBe('80');
    expect(campo('Coordenação').value).toBe('p1');
    await escrever(campo('Saídas'), 'Medicina, Engenharias, Agronomia');
    await clicar(botao('Gravar'));
    expect(api.guardarCurso).toHaveBeenCalledWith(expect.objectContaining({ id: 'cfb', saidas: 'Medicina, Engenharias, Agronomia', vagas: 80 }));
  });

  it('apaga um curso sem turmas; um com turmas só se desactiva', async () => {
    await mount();
    await clicar(botaoPorRotulo('Apagar Curso Antigo'));
    expect(dialogo().textContent).toContain('Apagar Curso Antigo?');
    await clicar(botao('Apagar o curso', dialogo()));
    expect(api.apagarCurso).toHaveBeenCalledWith('velho');

    await clicar(botaoPorRotulo('Apagar Ciências Físicas e Biológicas'));
    expect(dialogo().textContent).toContain('tem 5 turmas: não se apaga');
    expect(botao('Apagar o curso', dialogo())).toBeUndefined();
    await clicar(botao('Desactivar', dialogo()));
    expect(api.guardarCurso).toHaveBeenCalledWith(expect.objectContaining({ id: 'cfb', activo: false }));
    expect(api.apagarCurso).toHaveBeenCalledTimes(1);
  });

  it('a secretaria vê os cursos mas não os muda', async () => {
    await mount({ escolaSecretaria: true });
    expect(texto()).toContain('Ciências Físicas e Biológicas');
    expect(botao('Novo curso')).toBeUndefined();
    expect(botaoPorRotulo('Apagar Curso Antigo')).toBeNull();
    expect(texto()).toContain('Só a área pedagógica cria, muda e apaga os cursos.');
  });
});
