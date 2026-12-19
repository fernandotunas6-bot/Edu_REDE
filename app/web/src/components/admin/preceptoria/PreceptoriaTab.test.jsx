// Livraria Editora Adventista — Desenvolvido por Valentino Canguele · 926 445 277 · valentinocanguele@gmail.com
// © 2026 Valentino Canguele. Todos os direitos reservados. Proibido copiar, alterar ou redistribuir sem autorização escrita do autor.

import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';

// O primeiro render (Radix no jsdom) pode passar dos 5 s numa máquina carregada.
vi.setConfig({ testTimeout: 30000 });

const REG = {
  provinces: [{ id: 'hua', name: 'Huambo', sort_order: 1 }, { id: 'bie', name: 'Bié', sort_order: 2 }],
  municipalities: [{ id: 'm-hua', name: 'Huambo', province: 'hua' }, { id: 'm-cui', name: 'Cuito', province: 'bie' }],
  fields: [{ id: 'f1', name: 'Missão Centro', short_name: 'MC', kind: 'missao', active: true, notes: '' }],
  districts: [
    { id: 'd1', name: 'Distrito Centro', field_id: 'f1', province_id: 'hua', municipality_id: 'm-hua', active: true, notes: '' },
    { id: 'd2', name: 'Distrito Centro', field_id: 'f1', province_id: 'bie', municipality_id: 'm-cui', active: true, notes: '' },
  ],
  churches: [
    { id: 'c1', cn: '001', name: 'Central Huambo', kind: 'igreja', district_id: 'd1', field_id: 'f1', province_id: 'hua', municipality_id: 'm-hua', delegate_name: '', delegate_pastor_id: 'p1', active: true },
    { id: 'c2', cn: '250', name: 'Central Cuito', kind: 'igreja', district_id: 'd2', field_id: 'f1', province_id: 'bie', municipality_id: 'm-cui', delegate_name: 'Ancião X', delegate_pastor_id: null, active: true },
  ],
  pastors: [
    { id: 'p1', title: 'Pr.', name: 'Gomes João', role: 'pastor_distrital', field_id: 'f1', province_id: 'hua', posting: '', phone: '928000000', email: '', status: 'activo', notes: '' },
    { id: 'p2', title: 'Pr.', name: 'Domingos Suquina', role: 'professor', field_id: 'f1', province_id: 'hua', posting: 'ISPAB – Bongo', phone: '', email: '', status: 'activo', notes: '' },
  ],
  assignments: [{ id: 'a1', pastor_id: 'p1', district_id: 'd1', kind: 'titular', start_date: '2026-01-01', end_date: null, notes: '' }],
};

// Os alunos da Preceptoria: com igreja do registo (c1), outra igreja, sem igreja, e um que já saiu.
const ALUNOS = [
  { id: 'a1', numero_processo: '2026/00001', nome: 'Ana Ngola', sexo: 'F', estado: 'activo', igreja_id: 'c1', igreja_outra: '', turma: { id: 't1', nome: 'A', classe: '7.ª Classe', ordem: 7 } },
  { id: 'a2', numero_processo: '2026/00002', nome: 'Bruno Kalei', sexo: 'M', estado: 'activo', igreja_id: 'c1', igreja_outra: '', turma: { id: 't1', nome: 'A', classe: '7.ª Classe', ordem: 7 } },
  { id: 'a3', numero_processo: '2026/00003', nome: 'Carla Sapalo', sexo: 'F', estado: 'activo', igreja_id: null, igreja_outra: 'Igreja do Bairro', turma: null },
  { id: 'a4', numero_processo: '2026/00004', nome: 'Dário Chilala', sexo: 'M', estado: 'activo', igreja_id: null, igreja_outra: '', turma: { id: 't2', nome: 'B', classe: '8.ª Classe', ordem: 8 } },
  { id: 'a5', numero_processo: '2025/00009', nome: 'Elsa Antigo', sexo: 'F', estado: 'transferido', igreja_id: null, igreja_outra: '', turma: null },
];

const api = vi.hoisted(() => ({ loadRegistry: vi.fn(), saveRecord: vi.fn(), assignPastor: vi.fn() }));
vi.mock('@/lib/churchRegistryApi', async (importOriginal) => ({ ...(await importOriginal()), ...api }));
const preceptoria = vi.hoisted(() => ({ alunosDaPreceptoria: vi.fn(), mudarIgrejaDoAluno: vi.fn() }));
vi.mock('@/lib/preceptoria', async (importOriginal) => ({ ...(await importOriginal()), ...preceptoria }));
let chaves = new Set(['manage_church_registry']);
vi.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ isAdmin: false, hasPermission: (k) => chaves.has(k) }) }));
const toast = vi.fn();
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast }) }));

const { default: PreceptoriaTab } = await import('./PreceptoriaTab');
const { default: AlunosDaPreceptoria } = await import('./AlunosDaPreceptoria');
const { default: DistrictsPanel } = await import('@/components/admin/igreja/DistrictsPanel');
const { default: PastorsPanel } = await import('@/components/admin/igreja/PastorsPanel');
const { indexRegistry } = await import('@/lib/churchRegistryApi');

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
let root;
let host;
async function mount(node) {
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => root.render(node));
  return host;
}
afterEach(() => {
  act(() => root?.unmount());
  host?.remove();
  document.body.innerHTML = '';
  vi.clearAllMocks();
  chaves = new Set(['manage_church_registry']);
});
const escolher = async (select, valor) => act(async () => {
  Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(select, valor);
  select.dispatchEvent(new Event('change', { bubbles: true }));
});
const button = (el, title) => el.querySelector(`button[title="${title}"]`);

describe('PreceptoriaTab', () => {
  it('só o registo das igrejas: o resumo por província, sem os alunos', async () => {
    api.loadRegistry.mockResolvedValue(REG);
    const el = await mount(<PreceptoriaTab />);
    // O título está no cabeçalho do painel (lib/adminSections.js); aqui diz se pode editar.
    expect(el.textContent).toContain('Pode editar o registo das igrejas.');
    expect(el.textContent).toContain('Distritos (2)');
    expect(el.textContent).toContain('Importar');
    expect(el.textContent).not.toContain('Os alunos por igreja');
    expect(preceptoria.alunosDaPreceptoria).not.toHaveBeenCalled();
    const rows = [...el.querySelectorAll('tbody tr')].map((tr) => tr.textContent);
    expect(rows[0]).toContain('Huambo');
    expect(rows[1]).toContain('Bié');
    expect(el.textContent).toMatch(/distritos activos sem pastor titular/);
  });

  it('o preceptor vê os alunos por igreja, distrito e campo, e os que não têm igreja', async () => {
    chaves = new Set(['escola_preceptoria']);
    api.loadRegistry.mockResolvedValue(REG);
    preceptoria.alunosDaPreceptoria.mockResolvedValue(ALUNOS);
    const el = await mount(<PreceptoriaTab />);
    expect(el.textContent).toContain('Os alunos por igreja');
    // 4 activos: 2 na Central Huambo, 1 noutra igreja, 1 sem igreja (o transferido não conta)
    const numeros = [...el.querySelectorAll('button p.text-2xl, div > p.text-2xl')].map((p) => p.textContent);
    expect(numeros.slice(0, 4)).toEqual(['4', '2', '1', '1']);
    const linhas = [...el.querySelectorAll('tbody tr')].map((tr) => tr.textContent);
    expect(linhas.some((t) => t.includes('Missão Centro') && t.includes('2') && t.includes('1 F · 1 M'))).toBe(true);
    expect(linhas.some((t) => t.includes('Central Huambo') && t.includes('ver os alunos'))).toBe(true);
    expect(linhas.some((t) => t.includes('Igreja do Bairro'))).toBe(true);
    // o separador Alunos avisa dos que não têm igreja
    expect(el.textContent).toContain('Alunos');
  });

  it('a secretaria vê os alunos mas o registo é só de leitura', async () => {
    chaves = new Set(['escola_secretaria']);
    api.loadRegistry.mockResolvedValue(REG);
    preceptoria.alunosDaPreceptoria.mockResolvedValue(ALUNOS);
    const el = await mount(<PreceptoriaTab />);
    expect(el.textContent).toContain('só de leitura');
    expect(el.textContent).toContain('Os alunos por igreja');
    expect(el.textContent).not.toContain('Importar');
  });

  it('migração por aplicar: explica em vez de rebentar', async () => {
    api.loadRegistry.mockRejectedValue(new Error('O registo da Igreja ainda não está na base de dados (migração 20261107100000_registo_igreja por aplicar).'));
    const el = await mount(<PreceptoriaTab />);
    expect(el.textContent).toContain('Não foi possível ler o registo das igrejas');
    expect(el.textContent).toContain('20261107100000');
  });
});

describe('AlunosDaPreceptoria', () => {
  const idx = indexRegistry(REG);
  const lista = (props = {}) => (
    <AlunosDaPreceptoria alunos={ALUNOS} reg={REG} idx={idx} onMudou={vi.fn()} {...props} />
  );

  it('os activos, com a turma e a igreja; filtra os sem igreja', async () => {
    const el = await mount(lista());
    let linhas = [...el.querySelectorAll('tbody tr')].map((tr) => tr.textContent);
    expect(linhas).toHaveLength(4);
    expect(linhas.find((t) => t.includes('Ana Ngola'))).toContain('7.ª Classe A');
    expect(linhas.find((t) => t.includes('Ana Ngola'))).toContain('Central Huambo');
    expect(linhas.find((t) => t.includes('Carla Sapalo'))).toContain('fora do registo');
    expect(linhas.find((t) => t.includes('Dário Chilala'))).toContain('sem igreja');
    await escolher(el.querySelector('select[aria-label="Igreja"]'), '__sem');
    linhas = [...el.querySelectorAll('tbody tr')].map((tr) => tr.textContent);
    expect(linhas).toHaveLength(1);
    expect(linhas[0]).toContain('Dário Chilala');
  });

  it('abre já filtrada pela igreja (do Resumo ou da lista das igrejas)', async () => {
    const el = await mount(lista({ filtroInicial: { igreja: 'c1' } }));
    const linhas = [...el.querySelectorAll('tbody tr')].map((tr) => tr.textContent);
    expect(linhas.map((t) => t.includes('Central Huambo'))).toEqual([true, true]);
  });

  it('muda a igreja de um aluno para uma do registo', async () => {
    preceptoria.mudarIgrejaDoAluno.mockResolvedValue({});
    const onMudou = vi.fn();
    const el = await mount(lista({ onMudou }));
    const dario = [...el.querySelectorAll('tbody tr')].find((tr) => tr.textContent.includes('Dário Chilala'));
    await act(async () => [...dario.querySelectorAll('button')].find((b) => b.textContent.includes('Mudar')).click());
    const dialog = document.body.querySelector('[role="dialog"]');
    expect(dialog.textContent).toContain('A igreja de Dário Chilala');
    const [, igrejas] = dialog.querySelectorAll('select');
    await escolher(igrejas, 'c2');
    await act(async () => [...dialog.querySelectorAll('button')].find((b) => b.textContent === 'Guardar').click());
    expect(preceptoria.mudarIgrejaDoAluno).toHaveBeenCalledWith('a4', { igrejaId: 'c2' });
    expect(onMudou).toHaveBeenCalled();
  });

  it('vários alunos de uma vez, para outra igreja fora do registo', async () => {
    preceptoria.mudarIgrejaDoAluno.mockResolvedValue({});
    const el = await mount(lista());
    const marcar = async (nome) => {
      const tr = [...el.querySelectorAll('tbody tr')].find((t) => t.textContent.includes(nome));
      await act(async () => tr.querySelector('button[role="checkbox"]').click());
    };
    await marcar('Ana Ngola');
    await marcar('Bruno Kalei');
    await act(async () => [...el.querySelectorAll('button')].find((b) => b.textContent.includes('Igreja dos 2 escolhidos')).click());
    const dialog = document.body.querySelector('[role="dialog"]');
    await escolher(dialog.querySelector('select'), 'outra');
    const input = dialog.querySelector('input:not([placeholder])');
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, 'Igreja Central do Lobito');
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await act(async () => [...dialog.querySelectorAll('button')].find((b) => b.textContent === 'Guardar').click());
    expect(preceptoria.mudarIgrejaDoAluno.mock.calls).toEqual([
      ['a1', { outra: 'Igreja Central do Lobito' }],
      ['a2', { outra: 'Igreja Central do Lobito' }],
    ]);
  });
});

describe('DistrictsPanel', () => {
  const idx = indexRegistry(REG);
  it('mostra os dois "Distrito Centro" com província, titular e igrejas', async () => {
    const el = await mount(<DistrictsPanel reg={REG} idx={idx} canEdit run={vi.fn()} />);
    const rows = [...el.querySelectorAll('tbody tr')].map((tr) => tr.textContent);
    expect(rows).toHaveLength(2);
    expect(rows.join('\n')).toContain('Pr. Gomes João');
    expect(rows.join('\n')).toContain('sem titular');
  });

  it('transferir abre a escolha de pastor e chama a função da base de dados', async () => {
    const run = vi.fn(async (fn) => fn());
    const el = await mount(<DistrictsPanel reg={REG} idx={idx} canEdit run={run} />);
    const huambo = [...el.querySelectorAll('tbody tr')].find((tr) => tr.textContent.includes('Huambo'));
    await act(async () => button(huambo, 'Transferir / atribuir pastor').click());
    const dialog = document.body.querySelector('[role="dialog"]');
    expect(dialog.textContent).toContain('Pastores de Distrito Centro');
    const select = [...dialog.querySelectorAll('select')][0];
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set;
      setter.call(select, 'p2');
      select.dispatchEvent(new Event('change', { bubbles: true }));
    });
    const atribuir = [...dialog.querySelectorAll('button')].find((b) => b.textContent === 'Atribuir');
    await act(async () => atribuir.click());
    expect(api.assignPastor).toHaveBeenCalledWith(expect.objectContaining({ districtId: 'd1', pastorId: 'p2', kind: 'titular' }));
  });

  it('sem permissão de edição não há botões', async () => {
    const el = await mount(<DistrictsPanel reg={REG} idx={idx} canEdit={false} run={vi.fn()} />);
    expect(el.textContent).not.toContain('Novo distrito');
    expect(button(el, 'Editar')).toBeNull();
  });
});

describe('PastorsPanel', () => {
  const idx = indexRegistry(REG);
  it('mostra o distrito ou o local de serviço', async () => {
    const el = await mount(<PastorsPanel reg={REG} idx={idx} canEdit run={vi.fn()} />);
    const text = el.textContent;
    expect(text).toContain('Distrito Centro');
    expect(text).toContain('ISPAB – Bongo');
    expect(text).toContain('Professor / Pastor');
  });

  it('guardar limpa o telefone (+244, espaços)', async () => {
    const run = vi.fn(async (fn) => fn());
    const el = await mount(<PastorsPanel reg={REG} idx={idx} canEdit run={run} />);
    const row = [...el.querySelectorAll('tbody tr')].find((tr) => tr.textContent.includes('Suquina'));
    await act(async () => button(row, 'Editar').click());
    const dialog = document.body.querySelector('[role="dialog"]');
    const phone = dialog.querySelector('input[inputmode="tel"]');
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
      setter.call(phone, '+244 923 456 789');
      phone.dispatchEvent(new Event('input', { bubbles: true }));
    });
    const guardar = [...dialog.querySelectorAll('button')].find((b) => b.textContent === 'Guardar');
    await act(async () => guardar.click());
    expect(api.saveRecord).toHaveBeenCalledWith('pastor', expect.objectContaining({ id: 'p2', phone: '923456789' }));
  });
});
