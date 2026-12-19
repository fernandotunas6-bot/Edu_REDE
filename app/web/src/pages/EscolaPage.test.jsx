// Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).

import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
vi.setConfig({ testTimeout: 30000 });

let auth = { ready: true, isAuthed: false, user: null };
const toast = vi.fn();
const api = {
  minhaArea: vi.fn(),
  boletim: vi.fn(),
  cobrancasDoAluno: vi.fn(),
  recibosDoAluno: vi.fn(),
  horario: vi.fn(),
  turma: vi.fn(),
  trimestres: vi.fn(),
  planoDaClasse: vi.fn(),
  atribuicoesDaTurma: vi.fn(),
  alunosDaTurma: vi.fn(),
  notasLancadas: vi.fn(),
  lancarNotas: vi.fn(),
  pauta: vi.fn(),
  aulasDaTurma: vi.fn(),
  justificarFalta: vi.fn(),
  portalDoAluno: vi.fn(),
  pedirJustificacao: vi.fn(),
  responderJustificacao: vi.fn(),
  osMeusAvisos: vi.fn(),
  pedidosDeJustificacao: vi.fn(),
  salaDaTurma: vi.fn(),
  trabalhosPendentes: vi.fn(),
};
// O que a escola publica no site (o cartão «Da escola» do resumo).
const site = { noticiasPublicas: vi.fn(), calendarioPublico: vi.fn() };
vi.mock('@/hooks/useAuth', () => ({ useAuth: () => auth }));
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast }) }));
vi.mock('@/components/Header.jsx', () => ({ default: () => null }));
vi.mock('@/components/Footer.jsx', () => ({ default: () => null }));
vi.mock('@/components/ShoppingCart.jsx', () => ({ default: () => null }));
vi.mock('react-helmet', () => ({ Helmet: () => null }));
vi.mock('@/lib/escolaApi', async (importOriginal) => {
  const real = await importOriginal();
  return { ...real, ...Object.fromEntries(Object.keys(api).map((k) => [k, (...a) => api[k](...a)])) };
});
vi.mock('@/lib/siteDaEscola', async (importOriginal) => {
  const real = await importOriginal();
  return { ...real, ...Object.fromEntries(Object.keys(site).map((k) => [k, (...a) => site[k](...a)])) };
});

const { default: EscolaPage } = await import('./EscolaPage');

let root;
let host;
const flush = () => act(async () => { await new Promise((r) => setTimeout(r, 0)); });
async function mount(url = '/escola') {
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => root.render(<MemoryRouter initialEntries={[url]}><EscolaPage /></MemoryRouter>));
  for (let i = 0; i < 6; i++) await flush();
}
const botao = (t) => [...document.querySelectorAll('button')].find((b) => b.textContent.trim().includes(t));
const separador = (t) => [...document.querySelectorAll('[role="tab"]')].find((b) => b.textContent.trim() === t);
const texto = () => document.body.textContent;
const clicar = async (el) => { await act(async () => el.click()); for (let i = 0; i < 4; i++) await flush(); };

const ANO = { id: 'y1', nome: '2026/2027', inicio: '2026-09-01', fim: '2027-07-31' };
const SEM_EQUIPA = { secretaria: false, tesouraria: false, pedagogico: false, direccao: false };
const MATRICULA = { id: 'm1', turma_id: 't1', turma: 'A', classe: '7.ª Classe', ano: '2026/2027' };
const BOLETIM = {
  matricula_id: 'm1',
  aluno: { id: 'a1', nome: 'Pedro Ngola', numero_processo: '2026/00001' },
  turma: { id: 't1', nome: 'A', turno: 'manha', classe: '7.ª Classe', curso: null },
  ano_lectivo: '2026/2027',
  estado: 'activa',
  escala: { maxima: 20, minima: 10 },
  trimestres_publicados: [1],
  disciplinas: [
    { disciplina_id: 'd1', disciplina: 'Matemática', com_exame: false, mt1: 13, mt2: null, mt3: null, mfd: null, exame: null, cf: null, aprovado: null },
    { disciplina_id: 'd2', disciplina: 'Língua Portuguesa', com_exame: false, mt1: 8, mt2: null, mt3: null, mfd: null, exame: null, cf: null, aprovado: null },
  ],
  faltas: { injustificadas: 2, justificadas: 1, atrasos: 0 },
  resultado: { situacao: 'incompleto', negativas: 0, media: null },
};
/** O que escola_portal devolve do Pedro: uma falta por justificar, outra com o pedido à espera, um atraso. */
const PORTAL = {
  aluno: { id: 'a1', nome: 'Pedro Ngola', numero_processo: '2026/00001', estado: 'activo' },
  matricula: { ...MATRICULA, estado: 'activa', turno: 'manha', sala: '3', curso: null, ano_activo: true, director: 'Marta Chissola' },
  professores: [{ disciplina: 'Matemática', professor: 'Marta Chissola' }, { disciplina: 'Língua Portuguesa', professor: null }],
  assiduidade: {
    aulas: 20, faltas: 2, justificadas: 1, atrasos: 1,
    por_disciplina: [
      { disciplina: 'Língua Portuguesa', aulas: 10, faltas: 1, justificadas: 1, atrasos: 0 },
      { disciplina: 'Matemática', aulas: 10, faltas: 1, justificadas: 0, atrasos: 1 },
    ],
    registos: [
      { aula_id: 'au1', data: '2026-11-20', tempo: 2, disciplina: 'Matemática', estado: 'falta', justificacao: '', pedido: null },
      { aula_id: 'au2', data: '2026-11-18', tempo: 1, disciplina: 'Língua Portuguesa', estado: 'falta', justificacao: '',
        pedido: { texto: 'Consulta no hospital.', estado: 'pendente', resposta: '', pedido_em: '2026-11-18T19:00:00Z', respondido_em: null } },
      { aula_id: 'au3', data: '2026-11-10', tempo: 3, disciplina: 'Língua Portuguesa', estado: 'falta_justificada', justificacao: 'Doença', pedido: null },
      { aula_id: 'au4', data: '2026-11-05', tempo: 1, disciplina: 'Matemática', estado: 'atraso', justificacao: '', pedido: null },
    ],
  },
  percurso: [
    { matricula_id: 'm1', ano: '2026/2027', classe: '7.ª Classe', turma: 'A', estado: 'activa', actual: true, resultado: { situacao: 'incompleto', media: null } },
    { matricula_id: 'm0', ano: '2025/2026', classe: '6.ª Classe', turma: 'B', estado: 'concluida', actual: false, resultado: { situacao: 'transita', media: 7.25 } },
  ],
  avisos: { recebe: true },
};
const PEDRO = { id: 'a1', nome: 'Pedro Ngola', numero_processo: '2026/00001', parentesco: 'pai', matricula: MATRICULA };
const COBRANCAS = [
  { id: 'c1', descricao: 'Propina de Outubro', valor: 15000, valor_pago: 0, vencimento: '2026-10-10', estado: 'por_pagar' },
  { id: 'c2', descricao: 'Taxa de matrícula', valor: 5000, valor_pago: 5000, vencimento: '2026-09-01', estado: 'paga' },
];
const escreverNoTexto = async (el, valor) => {
  const set = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, 'value').set;
  await act(async () => { set.call(el, valor); el.dispatchEvent(new Event('input', { bubbles: true })); });
};

beforeEach(() => {
  Object.values(api).forEach((f) => f.mockReset());
  Object.values(site).forEach((f) => f.mockReset());
  site.noticiasPublicas.mockResolvedValue([]);
  site.calendarioPublico.mockResolvedValue([]);
  api.portalDoAluno.mockResolvedValue(PORTAL);
  api.horario.mockResolvedValue([]);
  api.pedidosDeJustificacao.mockResolvedValue([]);
  api.salaDaTurma.mockResolvedValue({ turma_id: 't1', pode_publicar: [], alunos: [], publicacoes: [] });
  api.trabalhosPendentes.mockResolvedValue([]);
  toast.mockReset();
  auth = { ready: true, isAuthed: false, user: null };
});
afterEach(() => {
  act(() => root?.unmount());
  host?.remove();
  document.body.innerHTML = '';
});

describe('A minha escola', () => {
  it('sem conta, pede para entrar', async () => {
    await mount();
    expect(texto()).toContain('entre na sua conta');
    expect(botao('Entrar')).toBeTruthy();
    expect(api.minhaArea).not.toHaveBeenCalled();
  });

  it('conta sem ligação: explica como pedir à secretaria; a equipa tem o atalho para o painel', async () => {
    auth = { ready: true, isAuthed: true, user: { id: 'u1' } };
    api.minhaArea.mockResolvedValue({ ano_lectivo: ANO, equipa: { ...SEM_EQUIPA, secretaria: true }, professor: null, aluno: null, educandos: [] });
    await mount();
    expect(texto()).toContain('ainda não está ligada à escola');
    expect(document.querySelector('a[href="/admin?tab=escola"]')).toBeTruthy();
  });

  it('o encarregado vê o boletim do educando (só o trimestre publicado) e as propinas', async () => {
    auth = { ready: true, isAuthed: true, user: { id: 'u1' } };
    api.minhaArea.mockResolvedValue({ ano_lectivo: ANO, equipa: SEM_EQUIPA, professor: null, aluno: null, educandos: [PEDRO] });
    api.boletim.mockResolvedValue(BOLETIM);
    api.cobrancasDoAluno.mockResolvedValue(COBRANCAS);
    api.recibosDoAluno.mockResolvedValue([{ id: 'r1', recibo: 'REC-2026-000001', valor: 5000, metodo: 'numerario', recebido_em: '2026-09-02T09:00:00Z', anulado: false }]);
    await mount();

    // Abre no resumo; o boletim só se pede no separador das notas.
    expect(separador('Resumo').getAttribute('aria-selected')).toBe('true');
    expect(api.boletim).not.toHaveBeenCalled();
    await clicar(separador('Notas'));
    expect(api.boletim).toHaveBeenCalledWith('m1');
    expect(texto()).toContain('Pedro Ngola');
    expect(texto()).toContain('Matemática');
    // o 2.º e o 3.º trimestres ainda não foram publicados: aparecem como «·»
    expect(texto()).toContain('trimestre ainda não publicado');
    expect(texto()).toContain('Faltas injustificadas: 2');

    await clicar(separador('Propinas'));
    expect(api.cobrancasDoAluno).toHaveBeenCalledWith('a1');
    expect(texto()).toContain('Propina de Outubro');
    expect(texto()).not.toContain('Taxa de matrícula'); // paga: não aparece nas por pagar
    expect(texto()).toContain('REC-2026-000001');
  });

  it('a ligação de um aviso abre o educando certo, nas propinas', async () => {
    auth = { ready: true, isAuthed: true, user: { id: 'u1' } };
    api.minhaArea.mockResolvedValue({
      ano_lectivo: ANO, equipa: SEM_EQUIPA, professor: null, aluno: null,
      educandos: [
        { id: 'a1', nome: 'Pedro Ngola', numero_processo: '2026/00001', parentesco: 'pai', matricula: MATRICULA },
        { id: 'a2', nome: 'Rita Ngola', numero_processo: '2026/00002', parentesco: 'pai', matricula: { ...MATRICULA, id: 'm2' } },
      ],
    });
    api.boletim.mockResolvedValue(BOLETIM);
    api.cobrancasDoAluno.mockResolvedValue([
      { id: 'c9', descricao: 'Propina de novembro de 2026', valor: 15000, valor_pago: 0, vencimento: '2026-11-10', estado: 'por_pagar' },
    ]);
    api.recibosDoAluno.mockResolvedValue([]);
    await mount('/escola?aluno=a2&aba=propinas');
    expect(api.cobrancasDoAluno).toHaveBeenCalledWith('a2');
    expect(api.boletim).not.toHaveBeenCalled();
    expect(texto()).toContain('Rita Ngola');
    expect(texto()).toContain('Propina de novembro de 2026');
    expect(separador('Propinas').getAttribute('aria-selected')).toBe('true');
  });

  it('o resumo diz o que pede atenção, e cada alerta abre o separador onde se resolve', async () => {
    auth = { ready: true, isAuthed: true, user: { id: 'u1' } };
    api.minhaArea.mockResolvedValue({ ano_lectivo: ANO, equipa: SEM_EQUIPA, professor: null, aluno: null, educandos: [PEDRO] });
    api.cobrancasDoAluno.mockResolvedValue(COBRANCAS);
    await mount();

    expect(api.portalDoAluno).toHaveBeenCalledWith('a1');
    expect(texto()).toContain('Direcção de turma: Marta Chissola');
    const alertas = [...document.querySelectorAll('[aria-label="Pede atenção"] button')].map((b) => b.textContent);
    expect(alertas).toHaveLength(3);
    expect(alertas[0]).toMatch(/15\s000 Kz em propinas já venceram\./);
    expect(alertas[1]).toBe('1 falta por justificar. Se houve motivo, peça a justificação.');
    expect(alertas[2]).toBe('1 pedido de justificação à espera do director de turma.');
    // 20 aulas, 2 faltas e 1 justificada: 85 % de presença.
    expect(texto()).toContain('85 %');

    await clicar(botao('1 falta por justificar'));
    expect(separador('Faltas').getAttribute('aria-selected')).toBe('true');
    expect(texto()).toContain('Por disciplina');
    expect(texto()).toContain('«Consulta no hospital.»');
    expect(texto()).toContain('À espera de resposta');
  });

  it('o encarregado pede a justificação de uma falta, e o portal volta a ler-se', async () => {
    auth = { ready: true, isAuthed: true, user: { id: 'u1' } };
    api.minhaArea.mockResolvedValue({ ano_lectivo: ANO, equipa: SEM_EQUIPA, professor: null, aluno: null, educandos: [PEDRO] });
    api.cobrancasDoAluno.mockResolvedValue([]);
    api.pedirJustificacao.mockResolvedValue({ estado: 'pendente' });
    await mount('/escola?aluno=a1&aba=faltas');

    // Só a falta sem pedido tem o botão (a do pedido à espera e a justificada não).
    const pedir = [...document.querySelectorAll('button')].filter((b) => b.textContent === 'Pedir a justificação');
    expect(pedir).toHaveLength(1);
    await clicar(pedir[0]);
    expect(texto()).toContain('Justificar a falta de');
    const enviar = botao('Enviar o pedido');
    expect(enviar.disabled).toBe(true);
    await escreverNoTexto(document.querySelector('[role="dialog"] textarea'), 'Esteve doente, com febre.');
    await clicar(botao('Enviar o pedido'));
    expect(api.pedirJustificacao).toHaveBeenCalledWith('au1', 'm1', 'Esteve doente, com febre.');
    expect(toast).toHaveBeenCalledWith(expect.objectContaining({ title: 'Pedido enviado ao director de turma.' }));
    expect(api.portalDoAluno).toHaveBeenCalledTimes(2);
  });

  it('o percurso mostra cada ano com o resultado, e abre o boletim desse ano', async () => {
    auth = { ready: true, isAuthed: true, user: { id: 'u1' } };
    api.minhaArea.mockResolvedValue({ ano_lectivo: ANO, equipa: SEM_EQUIPA, professor: null, aluno: null, educandos: [PEDRO] });
    api.cobrancasDoAluno.mockResolvedValue([]);
    api.boletim.mockResolvedValue({ ...BOLETIM, matricula_id: 'm0', ano_lectivo: '2025/2026' });
    await mount('/escola?aluno=a1&aba=percurso');

    expect(texto()).toContain('2025/2026');
    expect(texto()).toContain('Transita');
    expect(texto()).toContain('7,3');
    const linha = [...document.querySelectorAll('tr')].find((tr) => tr.textContent.includes('2025/2026'));
    await clicar([...linha.querySelectorAll('button')].find((b) => b.textContent === 'Ver o boletim'));
    expect(api.boletim).toHaveBeenCalledWith('m0');

    await clicar(separador('Professores'));
    expect(texto()).toContain('Direcção de turma · 7.ª Classe A');
    expect(texto()).toContain('Ainda por atribuir');
  });

  it('o encarregado desliga os avisos da escola', async () => {
    auth = { ready: true, isAuthed: true, user: { id: 'u1' } };
    api.minhaArea.mockResolvedValue({ ano_lectivo: ANO, equipa: SEM_EQUIPA, professor: null, aluno: null, educandos: [PEDRO] });
    api.cobrancasDoAluno.mockResolvedValue([]);
    api.osMeusAvisos.mockResolvedValue(false);
    await mount();

    const interruptor = document.getElementById('recebe-avisos');
    expect(interruptor.getAttribute('aria-checked')).toBe('true');
    await clicar(interruptor);
    expect(api.osMeusAvisos).toHaveBeenCalledWith(false);
    expect(toast).toHaveBeenCalledWith(expect.objectContaining({ title: 'Deixa de receber os avisos da escola.' }));
  });

  it('o aviso de um pedido abre ao director de turma as faltas da turma, onde aceita ou recusa', async () => {
    auth = { ready: true, isAuthed: true, user: { id: 'u2' } };
    api.minhaArea.mockResolvedValue({
      ano_lectivo: ANO, equipa: SEM_EQUIPA, aluno: null,
      educandos: [{ ...PEDRO, id: 'a9', nome: 'Filho da Professora' }],
      professor: {
        id: 'p1', nome: 'Marta Chissola',
        aulas: [{ turma_id: 't0', turma: 'B', classe: '5.ª Classe', turno: 'tarde', disciplina_id: 'd1', disciplina: 'Matemática' }],
        direccao_de_turma: [{ turma_id: 't1', turma: 'A', classe: '7.ª Classe' }],
      },
    });
    api.turma.mockResolvedValue({ id: 't1', nome: 'A', ano_lectivo_id: 'y1', classe_id: 'c7', classe: { id: 'c7', nome: '7.ª Classe', nota_maxima: 20, nota_minima: 10 } });
    api.trimestres.mockResolvedValue([]);
    api.aulasDaTurma.mockResolvedValue([{
      id: 'au2', data: '2026-11-18', tempo: 1, disciplina: { id: 'd2', nome: 'Língua Portuguesa' },
      presencas: [{ matricula_id: 'm1', estado: 'falta', justificacao: '' }, { matricula_id: 'm2', estado: 'falta', justificacao: '' }],
    }]);
    api.alunosDaTurma.mockResolvedValue([{ matricula_id: 'm1', nome: 'Pedro Ngola' }, { matricula_id: 'm2', nome: 'Rita Lukeny' }]);
    const doPedro = { aula_id: 'au2', matricula_id: 'm1', texto: 'Consulta no hospital.', pedido_em: '2026-11-18T19:00:00Z',
      presenca: { aula: { data: '2026-11-18', tempo: 1, disciplina: { nome: 'Língua Portuguesa' } } } };
    const daRita = { ...doPedro, matricula_id: 'm2', texto: 'Ficou em casa.' };
    api.pedidosDeJustificacao.mockResolvedValue([doPedro, daRita]);
    api.responderJustificacao.mockResolvedValue({ estado: 'aceite' });
    await mount('/escola?turma=t1&aba=faltas');

    // A área do professor (não o educando), na turma do pedido, no separador das faltas.
    expect(separador('Faltas da turma').getAttribute('aria-selected')).toBe('true');
    expect(api.pedidosDeJustificacao).toHaveBeenCalledWith(['m1', 'm2']);
    expect(texto()).toContain('Pedidos de justificação');
    expect(texto()).toContain('«Consulta no hospital.»');
    expect(document.querySelectorAll('tr')).toHaveLength(3);
    expect(texto()).toContain('Pedido do encarregado');

    const pedidoDo = (nome) => document.querySelector(`li[aria-label="Pedido de ${nome}"]`);
    await clicar([...pedidoDo('Pedro Ngola').querySelectorAll('button')].find((b) => b.textContent === 'Aceitar'));
    expect(api.responderJustificacao).toHaveBeenCalledWith('au2', 'm1', true);
    expect(toast).toHaveBeenCalledWith(expect.objectContaining({ title: 'Falta justificada' }));

    await clicar([...pedidoDo('Rita Lukeny').querySelectorAll('button')].find((b) => b.textContent === 'Recusar'));
    expect(texto()).toContain('Recusar a justificação de Rita Lukeny');
    await escreverNoTexto(document.querySelector('[role="dialog"] textarea'), 'Sem atestado nem contacto da família.');
    await clicar([...document.querySelectorAll('[role="dialog"] button')].find((b) => b.textContent === 'Recusar'));
    expect(api.responderJustificacao).toHaveBeenLastCalledWith('au2', 'm2', false, 'Sem atestado nem contacto da família.');
    expect(toast).toHaveBeenCalledWith(expect.objectContaining({ title: 'Justificação recusada' }));
  });

  it('o professor lança as notas da sua disciplina e grava só as linhas mudadas', async () => {
    auth = { ready: true, isAuthed: true, user: { id: 'u2' } };
    api.minhaArea.mockResolvedValue({
      ano_lectivo: ANO, equipa: SEM_EQUIPA, aluno: null, educandos: [],
      professor: {
        id: 'p1', nome: 'Ana Professora',
        aulas: [{ turma_id: 't1', turma: 'A', classe: '7.ª Classe', turno: 'manha', disciplina_id: 'd1', disciplina: 'Matemática' }],
        direccao_de_turma: [],
      },
    });
    api.turma.mockResolvedValue({ id: 't1', nome: 'A', ano_lectivo_id: 'y1', classe_id: 'c7', curso_id: null, classe: { id: 'c7', nome: '7.ª Classe', nota_maxima: 20, nota_minima: 10, peso_mac: 1, peso_npp: 1, peso_npt: 1 } });
    api.trimestres.mockResolvedValue([{ numero: 1, estado: 'aberto', notas_publicadas: false }, { numero: 2, estado: 'aberto' }, { numero: 3, estado: 'aberto' }]);
    api.planoDaClasse.mockResolvedValue([{ classe_id: 'c7', curso_id: null, disciplina_id: 'd1', ordem: 1 }]);
    api.atribuicoesDaTurma.mockResolvedValue([{ disciplina_id: 'd1', disciplina: { id: 'd1', nome: 'Matemática' }, professor: { id: 'p1', nome: 'Ana Professora' } }]);
    api.alunosDaTurma.mockResolvedValue([
      { matricula_id: 'm1', estado: 'activa', id: 'a1', nome: 'Pedro Ngola', numero_processo: '2026/00001' },
      { matricula_id: 'm2', estado: 'activa', id: 'a2', nome: 'Rita Lukeny', numero_processo: '2026/00002' },
    ]);
    api.notasLancadas.mockResolvedValue({ m2: { mac: 15, npp: 14, npt: 16, observacao: '' } });
    api.lancarNotas.mockResolvedValue(1);
    await mount();

    expect(texto()).toContain('7.ª Classe A · Matemática');
    // A turma abre na sala de aula; as notas estão no separador ao lado.
    expect(separador('Sala de aula').getAttribute('aria-selected')).toBe('true');
    expect(api.salaDaTurma).toHaveBeenCalledWith('t1', null);
    await clicar(separador('Lançar notas'));
    expect(api.notasLancadas).toHaveBeenCalledWith('t1', 'd1', 1);
    // a MT da Rita já vem calculada (15+14+16)/3 = 15
    expect(texto()).toContain('15');

    const escrever = async (rotulo, valor) => {
      const el = document.querySelector(`input[aria-label="${rotulo}"]`);
      const set = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
      await act(async () => { set.call(el, valor); el.dispatchEvent(new Event('input', { bubbles: true })); });
    };
    await escrever('MAC de Pedro Ngola', '12');
    await escrever('NPP de Pedro Ngola', '11,5');
    await escrever('NPT de Pedro Ngola', '13');
    expect(texto()).toContain('1 por gravar');
    await clicar(botao('Gravar notas'));
    expect(api.lancarNotas).toHaveBeenCalledWith('t1', 'd1', 1, [{ matricula_id: 'm1', mac: 12, npp: 11.5, npt: 13, observacao: '' }]);
    expect(toast).toHaveBeenCalledWith(expect.objectContaining({ title: '1 aluno gravado' }));
  });

  it('uma nota fora da escala não se grava', async () => {
    auth = { ready: true, isAuthed: true, user: { id: 'u2' } };
    api.minhaArea.mockResolvedValue({
      ano_lectivo: ANO, equipa: SEM_EQUIPA, aluno: null, educandos: [],
      professor: { id: 'p1', nome: 'Ana', aulas: [{ turma_id: 't1', turma: 'A', classe: '3.ª Classe', disciplina_id: 'd1', disciplina: 'Matemática' }], direccao_de_turma: [] },
    });
    api.turma.mockResolvedValue({ id: 't1', nome: 'A', ano_lectivo_id: 'y1', classe_id: 'c3', classe: { id: 'c3', nome: '3.ª Classe', nota_maxima: 10, nota_minima: 5 } });
    api.trimestres.mockResolvedValue([{ numero: 1, estado: 'aberto' }]);
    api.planoDaClasse.mockResolvedValue([]);
    api.atribuicoesDaTurma.mockResolvedValue([{ disciplina_id: 'd1', disciplina: { id: 'd1', nome: 'Matemática' }, professor: null }]);
    api.alunosDaTurma.mockResolvedValue([{ matricula_id: 'm1', estado: 'activa', id: 'a1', nome: 'Pedro Ngola', numero_processo: '1' }]);
    api.notasLancadas.mockResolvedValue({});
    await mount('/escola?turma=t1&aba=notas');

    const el = document.querySelector('input[aria-label="MAC de Pedro Ngola"]');
    const set = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
    await act(async () => { set.call(el, '12'); el.dispatchEvent(new Event('input', { bubbles: true })); });
    expect(el.getAttribute('aria-invalid')).toBe('true');
    await clicar(botao('Gravar notas'));
    expect(api.lancarNotas).not.toHaveBeenCalled();
    expect(toast).toHaveBeenCalledWith(expect.objectContaining({ title: 'Há notas por corrigir', description: 'A nota vai de 0 a 10.' }));
  });
});
