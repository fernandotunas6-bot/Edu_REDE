// Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).

import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
vi.setConfig({ testTimeout: 30000 });

let chaves = new Set();
const toast = vi.fn();
const api = {
  carregarReferencia: vi.fn(),
  alunos: vi.fn(),
  matriculasDoAno: vi.fn(),
  turmasDoAno: vi.fn(),
  cobrancasEmDivida: vi.fn(),
  registarPagamento: vi.fn(),
  cobrancasDoAluno: vi.fn(),
  recibosDoAluno: vi.fn(),
  preInscricoes: vi.fn(),
  tratarPreInscricao: vi.fn(),
  converterPreInscricao: vi.fn(),
  alunoPorId: vi.fn(),
  encarregadosDoAluno: vi.fn(),
  matriculasDoAluno: vi.fn(),
  avisosAosEncarregados: vi.fn(),
  gerarAvisos: vi.fn(),
};
vi.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ isAdmin: false, hasPermission: (k) => chaves.has(k), user: { id: 'u' } }) }));
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast }) }));
vi.mock('@/lib/escolaApi', async (importOriginal) => {
  const real = await importOriginal();
  return { ...real, ...Object.fromEntries(Object.keys(api).map((k) => [k, (...a) => api[k](...a)])) };
});

const { default: EscolaTab } = await import('./EscolaTab');

let root;
let host;
const flush = () => act(async () => { await new Promise((r) => setTimeout(r, 0)); });
async function mount() {
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => root.render(<MemoryRouter><EscolaTab /></MemoryRouter>));
  for (let i = 0; i < 6; i++) await flush();
}
const botao = (t) => [...document.querySelectorAll('button')].find((b) => b.textContent.trim() === t || b.textContent.trim().startsWith(t));
const texto = () => document.body.textContent;
const clicar = async (el) => { await act(async () => el.click()); for (let i = 0; i < 4; i++) await flush(); };

const REF = {
  anos: [{ id: 'y0', nome: '2025/2026', inicio: '2025-09-01', fim: '2026-07-31', activo: false }, { id: 'y1', nome: '2026/2027', inicio: '2026-09-01', fim: '2027-07-31', activo: true }],
  classes: [{ id: 'c7', nome: '7.ª Classe', ordem: 7, ciclo: 'i_ciclo', nota_maxima: 20, nota_minima: 10 }],
  cursos: [],
  disciplinas: [{ id: 'd1', nome: 'Matemática' }],
  escolas: [{ id: 'loja-1', name: 'Campus Central', active: true }],
  configuracao: { nome_da_escola: 'Colégio Adventista', multa_percentagem: 10, multa_tolerancia_dias: 0 },
};

const PRE = {
  id: 'p1', numero: 'PI-2026-00001', estado: 'pendente', created: '2026-12-06T10:00:00Z', ano_lectivo_id: 'y1', classe_id: 'c7',
  curso_id: null, escola_id: 'loja-1', tipo: 'novo', aluno_nome: 'Ana Ngola', data_nascimento: '2014-03-02', sexo: 'F',
  escola_anterior: '', necessidades_especiais: '', encarregado_nome: 'Maria Ngola', encarregado_telefone: '+244 923 456 789',
  encarregado_email: '', parentesco: 'mae', observacoes: 'Tem um irmão na escola.', nota_interna: '',
};

beforeEach(() => {
  Object.values(api).forEach((f) => f.mockReset());
  toast.mockReset();
  chaves = new Set();
  api.carregarReferencia.mockResolvedValue(REF);
  api.alunos.mockResolvedValue([
    { id: 'a1', nome: 'Pedro Ngola', numero_processo: '2026/00001', estado: 'activo' },
    { id: 'a2', nome: 'Rita Lukeny', numero_processo: '2026/00002', estado: 'activo' },
  ]);
  api.matriculasDoAno.mockResolvedValue({ a1: { id: 'm1', turma_id: 't1', estado: 'activa' } });
  api.turmasDoAno.mockResolvedValue([{ id: 't1', nome: 'A', turno: 'manha', classe_id: 'c7', classe: REF.classes[0], alunos: 1, capacidade: 40 }]);
  api.preInscricoes.mockResolvedValue([PRE, { ...PRE, id: 'p2', numero: 'PI-2026-00002', aluno_nome: 'Velho Pedido', estado: 'recusada' }]);
  api.tratarPreInscricao.mockResolvedValue(null);
  api.encarregadosDoAluno.mockResolvedValue([]);
  api.matriculasDoAluno.mockResolvedValue([]);
});
afterEach(() => {
  act(() => root?.unmount());
  host?.remove();
  document.body.innerHTML = '';
});

describe('Gestão escolar no painel', () => {
  it('a secretaria abre nos alunos do ano activo, com a turma de cada um', async () => {
    chaves = new Set(['escola_secretaria']);
    await mount();
    expect(api.matriculasDoAno).toHaveBeenCalledWith('y1');
    expect(texto()).toContain('Pedro Ngola');
    expect(texto()).toContain('7.ª Classe A · Manhã');
    expect(botao('Novo aluno')).toBeTruthy();
    // a secretaria não vê a tesouraria
    expect(texto()).not.toContain('Tesouraria');
  });

  it('o filtro «sem matrícula» mostra quem falta matricular', async () => {
    chaves = new Set(['escola_secretaria']);
    await mount();
    const sel = document.querySelector('select[aria-label="Turma"]');
    await act(async () => { sel.value = '-'; sel.dispatchEvent(new Event('change', { bubbles: true })); });
    expect(texto()).toContain('Rita Lukeny');
    expect(texto()).not.toContain('Pedro Ngola');
  });

  it('só a tesouraria: vê os alunos sem os poder criar, e a tesouraria com os devedores', async () => {
    chaves = new Set(['escola_tesouraria']);
    api.cobrancasEmDivida.mockResolvedValue([
      { id: 'c1', aluno_id: 'a1', aluno: { nome: 'Pedro Ngola', numero_processo: '2026/00001' }, valor: 15000, valor_pago: 0, vencimento: '2026-10-10', estado: 'por_pagar' },
      { id: 'c2', aluno_id: 'a1', aluno: { nome: 'Pedro Ngola', numero_processo: '2026/00001' }, valor: 15000, valor_pago: 0, vencimento: '2099-11-10', estado: 'por_pagar' },
    ]);
    await mount();
    expect(botao('Novo aluno')).toBeFalsy();
    await clicar(botao('Tesouraria'));
    await clicar(botao('Devedores'));
    expect(texto()).toContain('Pedro Ngola');
    expect(texto().replace(/\s/g, ' ')).toContain('Vencido: 15 000 Kz');
  });

  it('sem a migração, diz o que falta em vez de rebentar', async () => {
    chaves = new Set(['escola_direccao']);
    api.carregarReferencia.mockRejectedValue(new Error('A Gestão Escolar ainda não está na base de dados (migração 20261205100000_gestao_escolar por aplicar).'));
    await mount();
    expect(texto()).toContain('Não foi possível abrir a gestão escolar');
    expect(texto()).toContain('migração 20261205100000_gestao_escolar');
  });

  it('com o KanGest a mandar na escola: as facturas dele vêem-se mas recebem-se lá', async () => {
    chaves = new Set(['escola_tesouraria', 'escola_direccao']);
    api.carregarReferencia.mockResolvedValue({ ...REF, kangest: true });
    api.alunos.mockResolvedValue([{ id: 'a1', nome: 'Pedro Ngola', numero_processo: '2026/0001', estado: 'activo', kangest_id: 100 }]);
    api.cobrancasDoAluno.mockResolvedValue([
      { id: 'k1', aluno_id: 'a1', descricao: 'Propina de setembro de 2026', valor: 15000, valor_pago: 10000, vencimento: '2026-09-10', estado: 'parcial', kangest_id: 7000, kangest_numero: 'FT A/12' },
    ]);
    api.recibosDoAluno.mockResolvedValue([]);
    await mount();
    await clicar(botao('Tesouraria'));
    const caixa = document.querySelector('input[placeholder^="Procurar aluno"]');
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(caixa, 'Pedro');
      caixa.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await clicar([...document.querySelectorAll('li button')].find((b) => b.textContent.includes('Pedro Ngola')));
    expect(texto()).toContain('Factura FT A/12 · KanGest');
    expect(texto()).toContain('As facturas do KanGest da escola recebem-se lá');
    expect(document.querySelector('[aria-label="Escolher Propina de setembro de 2026"]')).toBeNull();
    expect(botao('Isentar')).toBeFalsy();
    expect(botao('Lançar cobrança')).toBeFalsy();
    expect(botao('Receber pagamento').disabled).toBe(true);
  });

  it('a secretaria vê as pré-inscrições em aberto, marca a contactada e passa a aluno', async () => {
    chaves = new Set(['escola_secretaria']);
    api.converterPreInscricao.mockResolvedValue('a9');
    api.alunoPorId.mockResolvedValue({ id: 'a9', nome: 'Ana Ngola', numero_processo: '2026/00009', estado: 'activo' });
    await mount();
    await clicar(botao('Pré-inscrições'));
    expect(api.preInscricoes).toHaveBeenCalled();
    expect(texto()).toContain('Ana Ngola');
    expect(texto()).toContain('+244 923 456 789');
    // em aberto por omissão: a recusada não aparece
    expect(texto()).not.toContain('Velho Pedido');
    await clicar(botao('Ana Ngola'));
    expect(texto()).toContain('Tem um irmão na escola.');
    expect(document.querySelector('a[href="https://wa.me/244923456789"]')).toBeTruthy();
    await clicar(botao('Contactada'));
    expect(api.tratarPreInscricao).toHaveBeenCalledWith('p1', 'contactada', '');
    await clicar(botao('Ana Ngola'));
    await clicar(botao('Passar a aluno'));
    expect(api.converterPreInscricao).toHaveBeenCalledWith('p1');
    expect(api.alunoPorId).toHaveBeenCalledWith('a9');
    expect(api.turmasDoAno).toHaveBeenCalledWith('y1');
  });

  it('com o KanGest a mandar na escola, não se passa a aluno no site', async () => {
    chaves = new Set(['escola_secretaria']);
    api.carregarReferencia.mockResolvedValue({ ...REF, kangest: true });
    await mount();
    await clicar(botao('Pré-inscrições'));
    expect(texto()).toContain('Pré-inscrições do site», onde a secretaria matricula o aluno');
    await clicar(botao('Ana Ngola'));
    expect(botao('Aceitar')).toBeTruthy();
    expect(botao('Passar a aluno')).toBeFalsy();
  });

  it('os avisos aos encarregados: o que saiu, por onde, e o que não saiu', async () => {
    chaves = new Set(['escola_tesouraria']);
    api.carregarReferencia.mockResolvedValue({
      ...REF,
      configuracao: { ...REF.configuracao, avisos_propinas: true, avisos_propinas_dias: 3, avisos_notas: true, avisos_faltas: false, avisos_sms: false },
    });
    const base = { aluno: { id: 'a1', nome: 'Pedro Ngola', numero_processo: '2026/00001' }, link: '/escola', erro: '' };
    api.avisosAosEncarregados.mockResolvedValue([
      { ...base, id: 'v1', tipo: 'propina_vencida', titulo: 'Propina em atraso · Pedro Ngola', texto: 'Propina de outubro de 2026 de Pedro Ngola: 15 000 Kz por pagar desde 10/10/2026.', criado: '2026-10-11T07:07:00Z', enviado_em: '2026-10-11T07:10:00Z', canais: { email: 'enviado', push: 1, sino: true }, encarregado: { nome: 'Maria Ngola', telefone: '+244 923 456 789' } },
      { ...base, id: 'v2', tipo: 'faltas', titulo: 'Falta · Pedro Ngola', texto: 'Pedro Ngola faltou a 1 aula no dia 10/10/2026: Matemática.', criado: '2026-10-10T16:37:00Z', enviado_em: '2026-10-10T16:40:00Z', canais: {}, erro: 'O encarregado não recebe avisos.', encarregado: { nome: 'Tomás Tio', telefone: '+244 923 555 666' } },
      { ...base, id: 'v3', tipo: 'notas_publicadas', titulo: 'Notas do 1.º trimestre · Pedro Ngola', texto: 'Já saíram as notas do 1.º trimestre de Pedro Ngola (7.ª Classe, turma A). Sem negativas.', criado: '2026-12-06T21:30:00Z', enviado_em: null, canais: {}, encarregado: { nome: 'Maria Ngola', telefone: '+244 923 456 789' } },
    ]);
    await mount();
    await clicar(botao('Avisos'));
    expect(api.avisosAosEncarregados).toHaveBeenCalledWith({ dias: 30 });
    expect(texto()).toContain('A escola avisa: propinas (3 dias antes e no dia seguinte ao vencimento), notas publicadas.');
    expect(texto()).toContain('a SMS está desligada');
    expect(texto()).toContain('Propina em atraso');
    expect(texto()).toContain('Email · Push · Sino do site');
    expect(texto()).toContain('Não saiu');
    expect(texto()).toContain('O encarregado não recebe avisos.');
    expect(texto()).toContain('Por enviar');
    // só a direcção prepara os avisos à mão
    expect(botao('Preparar já: propinas')).toBeFalsy();
  });

  it('a direcção prepara já os avisos das faltas de hoje', async () => {
    chaves = new Set(['escola_direccao']);
    api.avisosAosEncarregados.mockResolvedValue([]);
    api.gerarAvisos.mockResolvedValue(2);
    await mount();
    await clicar(botao('Avisos'));
    expect(texto()).toContain('Ainda não houve avisos nos últimos 30 dias.');
    await clicar(botao('Preparar já: faltas de hoje'));
    expect(api.gerarAvisos).toHaveBeenCalledWith('faltas');
    expect(toast).toHaveBeenCalledWith({ title: '2 avisos novos por enviar' });
    expect(api.avisosAosEncarregados).toHaveBeenCalledTimes(2);
  });

  it('sem a migração dos avisos, diz o que falta', async () => {
    chaves = new Set(['escola_secretaria']);
    api.avisosAosEncarregados.mockRejectedValue(Object.assign(new Error('relation "public.escola_avisos" does not exist'), { code: '42P01' }));
    await mount();
    await clicar(botao('Avisos'));
    expect(texto()).toContain('migração 20261206150000_escola_avisos por aplicar');
  });

  it('a tesouraria não vê as pré-inscrições', async () => {
    chaves = new Set(['escola_tesouraria']);
    await mount();
    expect(botao('Pré-inscrições')).toBeFalsy();
    expect(api.preInscricoes).not.toHaveBeenCalled();
  });
});
