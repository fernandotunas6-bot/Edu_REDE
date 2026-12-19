// Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).

// O estado da escola num olhar (docs/GESTAO-ESCOLAR.md §21): os pontos de cada módulo, o que falta, as ligações para
// onde se muda (só as que a conta pode abrir) e cada KanGest ligado.
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
vi.setConfig({ testTimeout: 30000 });

const api = { estadoDaEscola: vi.fn() };
vi.mock('@/lib/escolaApi', async (importOriginal) => {
  const real = await importOriginal();
  return { ...real, estadoDaEscola: (...a) => api.estadoDaEscola(...a) };
});

const { default: EstadoPanel, haQuanto, itensDoEstado } = await import('./EstadoPanel');

const AGORA = Date.parse('2026-12-07T12:00:00Z');
const horasAntes = (h) => new Date(AGORA - h * 3600000).toISOString();

/** Uma escola toda configurada (sem KanGest). */
const pronta = () => ({
  ano: { id: 'y2', nome: '2026/2027', inicio: '2026-09-01', fim: '2027-07-31', activo: true },
  anos: 2,
  trimestres: { total: 3, com_datas: 3, fechados: 1, publicados: 1 },
  configuracao: {
    nome_da_escola: 'Colégio Adventista', dia_de_vencimento: 10, multa_percentagem: 10, multa_tolerancia_dias: 5,
    peso_exame: 0.4, avisos_propinas: true, avisos_notas: true, avisos_faltas: false, avisos_sms: true,
  },
  classes: { total: 13, na_oferta: 6, ii_ciclo_na_oferta: 0 },
  plano: { disciplinas_activas: 12, classes_sem_plano: [] },
  cursos: { activos: 0, sem_plano: [] },
  precos: { classes_sem_preco: [] },
  salas: { activas: 4, lugares: 140 },
  professores: { activos: 8, com_conta: 5, acima_do_maximo: 0 },
  turmas: { total: 4, alunos: 90, lugares: 140, cheias: 0, sem_director: 0, sem_sala: 0, sem_horario: 0, disciplinas_sem_professor: 0 },
  alunos: { activos: 90, matriculas: 90, sem_matricula: 0, sem_encarregado: 0 },
  pre_inscricoes: { pendentes: 0 },
  kangest: { manda: false, postos: [] },
});
const item = (grupos, id) => grupos.flatMap((g) => g.itens).find((i) => i.id === id);

describe('haQuanto', () => {
  it('diz há quanto tempo, em minutos, horas ou dias', () => {
    expect(haQuanto(null, AGORA)).toBe('nunca');
    expect(haQuanto(new Date(AGORA - 20000).toISOString(), AGORA)).toBe('agora mesmo');
    expect(haQuanto(new Date(AGORA - 25 * 60000).toISOString(), AGORA)).toBe('há 25 min');
    expect(haQuanto(horasAntes(5), AGORA)).toBe('há 5 h');
    expect(haQuanto(horasAntes(24 * 4), AGORA)).toBe('há 4 dias');
  });
});

describe('itensDoEstado', () => {
  it('uma escola pronta: tudo certo, sem cursos (não tem o II ciclo)', () => {
    const g = itensDoEstado(pronta(), AGORA);
    expect(g.map((x) => x.titulo)).toEqual(['Ano lectivo e definições', 'Oferta e plano curricular', 'Professores, turmas e salas', 'Alunos', 'Ligação ao KanGest']);
    const todos = g.flatMap((x) => x.itens);
    expect(todos.filter((i) => i.estado === 'falta' || i.estado === 'aviso')).toEqual([]);
    expect(item(g, 'cursos')).toBeUndefined();
    expect(item(g, 'definicoes').detalhe).toBe('Propinas a vencer a dia 10, multa de 10% após 5 dias; exame com 40% na nota final.');
    expect(item(g, 'avisos').detalhe).toBe('Avisam-se propinas, notas, também por SMS.');
    expect(item(g, 'kangest')).toMatchObject({ estado: 'info', seccao: 'kangest' });
  });

  it('sem ano lectivo: falta criá-lo, e saem os pontos do ano', () => {
    const e = { ...pronta(), ano: null, anos: 0 };
    const g = itensDoEstado(e, AGORA);
    expect(item(g, 'ano')).toMatchObject({ estado: 'falta', detalhe: 'Crie o primeiro ano lectivo.' });
    for (const id of ['trimestres', 'precos', 'turmas', 'cargas', 'matriculas']) expect(item(g, id)).toBeUndefined();
    expect(item(itensDoEstado({ ...e, anos: 2 }, AGORA), 'ano').detalhe).toBe('Nenhum ano está activo: active o ano em curso.');
  });

  it('o que falta e o que se deve ver em cada módulo', () => {
    const e = pronta();
    e.trimestres.com_datas = 1;
    e.configuracao.avisos_propinas = false;
    e.configuracao.avisos_notas = false;
    e.classes.ii_ciclo_na_oferta = 3;
    e.plano.classes_sem_plano = ['10.ª Classe', '11.ª Classe', '12.ª Classe', '13.ª Classe', '9.ª Classe', '8.ª Classe'];
    e.precos.classes_sem_preco = ['7.ª Classe'];
    e.salas.activas = 0;
    e.professores.acima_do_maximo = 2;
    Object.assign(e.turmas, { cheias: 1, sem_director: 2, sem_sala: 1, sem_horario: 1, disciplinas_sem_professor: 3 });
    Object.assign(e.alunos, { sem_matricula: 1, sem_encarregado: 4 });
    e.pre_inscricoes.pendentes = 2;
    const g = itensDoEstado(e, AGORA);
    expect(item(g, 'trimestres')).toMatchObject({ estado: 'aviso', detalhe: '1 de 3 com datas · 1 fechado · 1 publicado às famílias.' });
    expect(item(g, 'avisos')).toMatchObject({ estado: 'aviso', detalhe: 'Os avisos às famílias estão todos desligados.' });
    expect(item(g, 'plano')).toMatchObject({ estado: 'aviso', detalhe: 'Sem disciplinas no plano: 10.ª Classe, 11.ª Classe, 12.ª Classe, 13.ª Classe e mais 2.' });
    expect(item(g, 'cursos')).toMatchObject({ estado: 'aviso', vista: 'cursos', detalhe: 'A escola tem o II ciclo e ainda não tem cursos.' });
    expect(item(g, 'precos')).toMatchObject({ estado: 'falta', titulo: 'Preços de 2026/2027', vista: 'tesouraria' });
    expect(item(g, 'salas').estado).toBe('aviso');
    expect(item(g, 'professores').detalhe).toBe('8 professores activos, 5 com conta no site; 2 acima da carga máxima.');
    expect(item(g, 'turmas')).toMatchObject({ estado: 'aviso', detalhe: '4 turmas, 90 alunos em 140 lugares · 1 cheia · 2 sem director de turma · 1 sem sala.' });
    expect(item(g, 'cargas')).toMatchObject({ estado: 'aviso', vista: 'cargas', detalhe: '3 disciplinas sem professor · 1 turma sem horário.' });
    expect(item(g, 'matriculas').detalhe).toBe('90 matrículas activas; 1 aluno activo sem matrícula neste ano.');
    expect(item(g, 'encarregados').estado).toBe('aviso');
    expect(item(g, 'pre-inscricoes').detalhe).toBe('2 pedidos por tratar.');
  });

  it('os cursos: com plano, ou sem plano próprio', () => {
    const e = { ...pronta(), cursos: { activos: 2, sem_plano: ['Enfermagem'] } };
    expect(item(itensDoEstado(e, AGORA), 'cursos')).toMatchObject({ estado: 'aviso', detalhe: '2 cursos activos; sem plano próprio: Enfermagem.' });
    e.cursos.sem_plano = [];
    expect(item(itensDoEstado(e, AGORA), 'cursos')).toMatchObject({ estado: 'ok', detalhe: '2 cursos activos, todos com plano.' });
  });

  it('o KanGest: um posto por linha, com o erro, a sincronização atrasada e quem manda', () => {
    const e = pronta();
    e.kangest = {
      manda: true,
      postos: [
        { nome: 'Secretaria', estado: 'activo', manda_escola: true, campus: 'Sede', ultima_sinc: horasAntes(2), ultimo_erro: '', versao_programa: '1.4.14' },
        { nome: 'Tesouraria', estado: 'activo', manda_escola: false, campus: '', ultima_sinc: horasAntes(1), ultimo_erro: 'Sem rede', versao_programa: '' },
        { nome: 'Novo', estado: 'por_emparelhar', manda_escola: false, campus: '', ultima_sinc: null, ultimo_erro: '', versao_programa: '' },
      ],
    };
    let g = itensDoEstado(e, AGORA);
    expect(item(g, 'kangest-Secretaria')).toMatchObject({ estado: 'ok', detalhe: 'Sincronizou há 2 h · manda na escola · campus Sede · versão 1.4.14.' });
    expect(item(g, 'kangest-Tesouraria')).toMatchObject({ estado: 'falta', detalhe: 'Sincronizou há 1 h · não manda na escola. Último erro: Sem rede' });
    expect(item(g, 'kangest-Novo')).toMatchObject({ estado: 'aviso', detalhe: 'Por emparelhar.' });
    expect(item(g, 'kangest-manda')).toBeUndefined();

    // o que manda há mais de um dia sem sincronizar
    e.kangest.postos[0].ultima_sinc = horasAntes(30);
    g = itensDoEstado(e, AGORA);
    expect(item(g, 'kangest-Secretaria')).toMatchObject({ estado: 'aviso', detalhe: 'Sincronizou há 30 h · manda na escola · campus Sede · versão 1.4.14.' });

    // nenhum manda: diz-se onde se faz a escola
    e.kangest.postos = e.kangest.postos.slice(1).map((p) => ({ ...p, manda_escola: false }));
    g = itensDoEstado(e, AGORA);
    expect(item(g, 'kangest-manda')).toMatchObject({ estado: 'info', titulo: 'Quem manda na escola' });
  });
});

describe('EstadoPanel', () => {
  let root;
  let host;
  const flush = () => act(async () => { await new Promise((r) => setTimeout(r, 0)); });
  async function mount(el) {
    host = document.createElement('div');
    document.body.appendChild(host);
    root = createRoot(host);
    await act(async () => root.render(<MemoryRouter>{el}</MemoryRouter>));
    for (let i = 0; i < 4; i++) await flush();
  }
  const linha = (id) => document.querySelector(`[data-item="${id}"]`);
  const ligacao = (id) => linha(id)?.querySelector('a')?.getAttribute('href') ?? null;

  beforeEach(() => { api.estadoDaEscola.mockReset(); });
  afterEach(() => {
    act(() => root.unmount());
    host.remove();
  });

  it('a escola pronta, com as ligações que a direcção pode abrir', async () => {
    api.estadoDaEscola.mockResolvedValue(pronta());
    await mount(<EstadoPanel ano={{ id: 'y2', nome: '2026/2027' }} perms={{ escolaDireccao: true }} />);
    expect(api.estadoDaEscola).toHaveBeenCalledWith('y2');
    expect(document.body.textContent).toContain('A escola está pronta.');
    expect(linha('ano').dataset.estado).toBe('ok');
    expect(ligacao('ano')).toBe('/admin?tab=escola&vista=direccao');
    expect(ligacao('precos')).toBe('/admin?tab=escola&vista=tesouraria');
    expect(ligacao('salas')).toBe('/admin?tab=escola&vista=salas');
    // as Configurações e o KanGest não são da direcção
    expect(ligacao('identidade')).toBeNull();
    expect(ligacao('kangest')).toBeNull();
  });

  it('a secretaria: o que falta conta-se, e só abre o que pode', async () => {
    const e = pronta();
    e.precos.classes_sem_preco = ['7.ª Classe'];
    e.alunos.sem_encarregado = 3;
    api.estadoDaEscola.mockResolvedValue(e);
    await mount(<EstadoPanel ano={null} perms={{ escolaSecretaria: true, settings: true }} />);
    expect(api.estadoDaEscola).toHaveBeenCalledWith(undefined);
    expect(document.body.textContent).toContain('1 ponto por fazer · 1 ponto a ver');
    expect(linha('precos').dataset.estado).toBe('falta');
    expect(ligacao('precos')).toBeNull(); // a tesouraria não é da secretaria
    expect(ligacao('ano')).toBeNull(); // nem o ano lectivo
    expect(ligacao('encarregados')).toBe('/admin?tab=escola&vista=alunos');
    expect(ligacao('identidade')).toBe('/admin?tab=settings&vista=brand');
    expect(ligacao('kangest')).toBe('/admin?tab=kangest');
  });

  it('o erro do servidor, e ver de novo', async () => {
    api.estadoDaEscola.mockRejectedValueOnce(new Error('Sem permissão.'));
    await mount(<EstadoPanel ano={{ id: 'y2' }} perms={{ escolaTesouraria: true }} />);
    expect(document.body.textContent).toContain('Sem permissão.');

    api.estadoDaEscola.mockReset();
    api.estadoDaEscola.mockResolvedValue({ ...pronta(), pre_inscricoes: { pendentes: 1 } });
    act(() => root.unmount());
    host.remove();
    await mount(<EstadoPanel ano={{ id: 'y2' }} perms={{ escolaTesouraria: true }} />);
    expect(document.body.textContent).toContain('1 ponto a ver');
    const ver = [...document.querySelectorAll('button')].find((b) => b.textContent.includes('Ver de novo'));
    api.estadoDaEscola.mockResolvedValue(pronta());
    await act(async () => ver.click());
    for (let i = 0; i < 4; i++) await flush();
    expect(api.estadoDaEscola).toHaveBeenCalledTimes(2);
    expect(document.body.textContent).toContain('A escola está pronta.');
  });
});
