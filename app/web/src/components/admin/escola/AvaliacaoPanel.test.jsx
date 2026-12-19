// Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).

import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} };
vi.setConfig({ testTimeout: 30000 });

const api = { guardarClasse: vi.fn() };
vi.mock('@/lib/escolaApi', async (importOriginal) => {
  const real = await importOriginal();
  return { ...real, guardarClasse: (...a) => api.guardarClasse(...a) };
});

const { default: AvaliacaoPanel } = await import('./AvaliacaoPanel');

const regras = { peso_mac: 1, peso_npp: 1, peso_npt: 1, casas_mt: 2, mfd_inteira: true, peso_exame: null, max_negativas: 2, nuclear_reprova: true, faltas_limite: 0, recurso_max: 2, recurso_modo: 'exame' };
const C6 = { id: 'c6', nome: '6.ª Classe', ordem: 6, ciclo: 'primario', nota_maxima: 10, nota_minima: 5, ...regras, max_negativas: 0 };
const C7 = { id: 'c7', nome: '7.ª Classe', ordem: 7, ciclo: 'i_ciclo', nota_maxima: 20, nota_minima: 10, ...regras };
const C8 = { id: 'c8', nome: '8.ª Classe', ordem: 8, ciclo: 'i_ciclo', nota_maxima: 20, nota_minima: 10, ...regras, faltas_limite: 6, recurso_max: 0, peso_exame: 0.5 };

let root;
let host;
let correr;
const flush = () => act(async () => { await new Promise((r) => setTimeout(r, 0)); });
async function mount(perms = { escolaPedagogico: true }) {
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  const referencia = { classes: [C6, C7, C8], cursos: [], disciplinas: [], configuracao: { peso_exame: 0.4 } };
  await act(async () => root.render(<MemoryRouter><AvaliacaoPanel referencia={referencia} perms={perms} correr={correr} recarregar={vi.fn()} /></MemoryRouter>));
  for (let i = 0; i < 3; i++) await flush();
}
const texto = () => document.body.textContent;
const linha = (nome) => [...document.querySelectorAll('tbody tr')].find((tr) => tr.querySelector('td p')?.textContent === nome);
const porRotulo = (r) => document.querySelector(`[aria-label="${r}"]`);
const botao = (t, dentro = document) => [...dentro.querySelectorAll('button')].find((b) => b.textContent.trim() === t);
const clicar = async (el) => { await act(async () => el.click()); for (let i = 0; i < 4; i++) await flush(); };
const dialogo = () => document.querySelector('[role="dialog"]');
const campo = (rotulo) => {
  const label = [...dialogo().querySelectorAll('label')].find((l) => l.textContent.trim().startsWith(rotulo));
  return document.getElementById(label.htmlFor);
};
async function escrever(el, valor) {
  const proto = el.tagName === 'SELECT' ? window.HTMLSelectElement.prototype : window.HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, valor);
  await act(async () => { el.dispatchEvent(new Event(el.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true })); });
}

beforeEach(() => {
  api.guardarClasse.mockReset().mockResolvedValue({});
  correr = vi.fn(async (fn) => { const out = await fn(); return out ?? true; });
});
afterEach(() => {
  act(() => root?.unmount());
  host?.remove();
  document.body.innerHTML = '';
});

describe('Regras de avaliação', () => {
  it('mostra as regras de cada classe, com o exame da escola quando a classe não tem o seu', async () => {
    await mount();
    expect(linha('7.ª Classe').textContent).toContain('0–20 · ≥ 10');
    expect(linha('7.ª Classe').textContent).toContain('1/1/1 · 2 casas');
    expect(linha('7.ª Classe').textContent).toContain('40%o da escola');
    expect(linha('7.ª Classe').textContent).toContain('até 2 negativasnenhuma nuclear');
    expect(linha('7.ª Classe').textContent).toContain('sem limite');
    expect(linha('8.ª Classe').textContent).toContain('50%');
    expect(linha('8.ª Classe').textContent).toContain('reprova com 6');
    expect(linha('8.ª Classe').textContent).toContain('Sem recurso');
    expect(linha('6.ª Classe').textContent).toContain('0–10 · ≥ 5');
  });

  it('o simulador faz as contas com as regras da classe escolhida', async () => {
    await mount();
    for (const n of [1, 2, 3]) {
      await escrever(porRotulo(`MAC do ${n}.º trimestre`), '8');
      await escrever(porRotulo(`NPP do ${n}.º trimestre`), '9');
      await escrever(porRotulo(`NPT do ${n}.º trimestre`), '9');
    }
    expect(porRotulo('MT do 1.º trimestre').textContent).toBe('8,67');
    const resultado = () => porRotulo('Resultado do simulador').textContent;
    expect(resultado()).toContain('MFD9');
    expect(resultado()).toContain('Não transita');
    expect(resultado()).toContain('negativa numa disciplina nuclear');
    expect(resultado()).toContain('pode ir a recurso');
    await escrever(porRotulo('Recurso'), '12');
    expect(resultado()).toContain('CF antes do recurso9');
    expect(resultado()).toContain('CF12');
    expect(resultado()).toContain('Transita');
    await escrever(porRotulo('Faltas injustificadas'), '7');
    expect(resultado()).toContain('Dentro do limite');
    // a 8.ª tem limite de 6 faltas e não tem recurso
    await escrever(document.querySelector('section[aria-labelledby="simulador-titulo"] select'), 'c8');
    expect(resultado()).toContain('A mais');
    expect(resultado()).toContain('faltas a mais');
    expect(porRotulo('Recurso')).toBeNull();
  });

  it('muda as regras de uma classe', async () => {
    await mount();
    await clicar(porRotulo('Editar as regras da 7.ª Classe'));
    expect(dialogo().textContent).toContain('Regras da 7.ª Classe');
    await escrever(campo('Casas decimais da MT'), '1');
    await escrever(campo('MFD'), '1');
    await escrever(campo('Peso do exame'), '0.3');
    await escrever(campo('Faltas que reprovam'), '10');
    await escrever(campo('A nota do recurso'), 'cf');
    await clicar(botao('Gravar as regras'));
    expect(api.guardarClasse).toHaveBeenCalledTimes(1);
    expect(api.guardarClasse).toHaveBeenCalledWith(expect.objectContaining({
      id: 'c7', casas_mt: 1, mfd_inteira: false, peso_exame: '0.3', faltas_limite: '10', recurso_modo: 'cf', nota_maxima: 20,
    }));
    expect(correr).toHaveBeenCalledWith(expect.any(Function), 'Regras da 7.ª Classe gravadas', { recarregarReferencia: true });
    expect(dialogo()).toBeNull();
  });

  it('grava as mesmas regras em todas as classes do ciclo', async () => {
    await mount();
    await clicar(porRotulo('Editar as regras da 7.ª Classe'));
    const aoCiclo = [...dialogo().querySelectorAll('label')].find((l) => l.textContent.includes('todas as classes do I ciclo')).querySelector('input');
    await act(async () => aoCiclo.click());
    await clicar(botao('Gravar as regras'));
    expect(api.guardarClasse.mock.calls.map(([c]) => c.id)).toEqual(['c7', 'c8']);
    expect(api.guardarClasse.mock.calls[1][0]).toMatchObject({ id: 'c8', faltas_limite: 0, recurso_max: 2 });
    expect(correr).toHaveBeenCalledWith(expect.any(Function), 'Regras gravadas nas 2 classes do I ciclo', { recarregarReferencia: true });
  });

  it('a secretaria vê, mas não muda', async () => {
    await mount({ escolaSecretaria: true });
    expect(porRotulo('Editar as regras da 7.ª Classe')).toBeNull();
    expect(texto()).toContain('Só a área pedagógica e a direcção mudam as regras.');
    expect(texto()).toContain('Simulador');
  });
});
