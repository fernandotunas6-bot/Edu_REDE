// Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).

import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
vi.setConfig({ testTimeout: 30000 });

const api = { pauta: vi.fn(), lancarRecursos: vi.fn() };
vi.mock('@/lib/escolaApi', async (importOriginal) => {
  const real = await importOriginal();
  return { ...real, pauta: (...a) => api.pauta(...a), lancarRecursos: (...a) => api.lancarRecursos(...a) };
});
const toast = vi.fn();
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast }) }));

const { default: LancarRecursos } = await import('./LancarRecursos');

const TURMA = { id: 't1', classe: { nota_maxima: 20, nota_minima: 10, recurso_max: 2, recurso_modo: 'exame' } };
const LP = { id: 'lp', nome: 'Língua Portuguesa' };
const aluno = (numero, nome, nota, recurso) => ({ numero, matricula_id: `m-${nome}`, nome, numero_processo: `P${numero}`, notas: { lp: nota }, resultado: { recurso } });

let root;
let host;
const flush = () => act(async () => { await new Promise((r) => setTimeout(r, 0)); });
async function mount(trimestre3 = { estado: 'fechado' }) {
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => root.render(<LancarRecursos turma={TURMA} disciplina={LP} trimestre3={trimestre3} />));
  for (let i = 0; i < 4; i++) await flush();
}
const texto = () => document.body.textContent;
const entrada = (nome) => document.querySelector(`input[aria-label="Recurso de ${nome}"]`);
async function escrever(el, valor) {
  Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set.call(el, valor);
  await act(async () => { el.dispatchEvent(new Event('input', { bubbles: true })); });
}
const gravar = () => [...document.querySelectorAll('button')].find((b) => b.textContent.startsWith('Gravar'));

beforeEach(() => {
  api.pauta.mockReset().mockResolvedValue({
    alunos: [
      aluno(1, 'Ana', { cf: 15, cf_antes: 15 }, null),
      aluno(2, 'Beto', { cf: 8, cf_antes: 8 }, ['lp']),
      aluno(3, 'Duarte', { cf: 12, cf_antes: 9, recurso: 12 }, ['mat', 'lp']),
      aluno(4, 'Eva', { cf: 7, cf_antes: 7 }, ['mat']),
    ],
  });
  api.lancarRecursos.mockReset().mockResolvedValue(1);
  toast.mockReset();
});
afterEach(() => {
  act(() => root?.unmount());
  host?.remove();
  document.body.innerHTML = '';
});

describe('O exame de recurso', () => {
  it('antes de fechado o 3.º trimestre, só o aviso', async () => {
    await mount({ estado: 'aberto' });
    expect(texto()).toContain('depois de fechado o 3.º trimestre');
    expect(api.pauta).not.toHaveBeenCalled();
  });

  it('só os alunos que vão a recurso a esta disciplina, ou que já o têm', async () => {
    await mount();
    expect(api.pauta).toHaveBeenCalledWith('t1', null);
    const nomes = [...document.querySelectorAll('tbody tr')].map((tr) => tr.querySelectorAll('td')[1].querySelector('span').textContent);
    expect(nomes).toEqual(['Beto', 'Duarte']);
    expect(entrada('Duarte').value).toBe('12');
    expect(texto()).toContain('entra no lugar do exame');
  });

  it('grava só os mudados, e nota vazia tira o recurso', async () => {
    await mount();
    await escrever(entrada('Beto'), '11,5');
    await escrever(entrada('Duarte'), '');
    await act(async () => gravar().click());
    await flush();
    expect(api.lancarRecursos).toHaveBeenCalledWith('t1', 'lp', [{ matricula_id: 'm-Beto', nota: 11.5 }, { matricula_id: 'm-Duarte', nota: null }]);
    expect(toast).toHaveBeenCalledWith({ title: '2 recursos gravados' });
    expect(api.pauta).toHaveBeenCalledTimes(2);
  });

  it('uma nota fora da escala não segue', async () => {
    await mount();
    await escrever(entrada('Beto'), '25');
    await act(async () => gravar().click());
    expect(api.lancarRecursos).not.toHaveBeenCalled();
    expect(toast).toHaveBeenCalledWith(expect.objectContaining({ title: 'Há notas por corrigir' }));
  });

  it('sem ninguém em recurso, diz quem vai', async () => {
    api.pauta.mockResolvedValue({ alunos: [aluno(1, 'Ana', { cf: 15, cf_antes: 15 }, null)] });
    await mount();
    expect(texto()).toContain('Ninguém vai a recurso a Língua Portuguesa. Vai quem acaba o ano com 1 a 2 negativas');
  });
});
