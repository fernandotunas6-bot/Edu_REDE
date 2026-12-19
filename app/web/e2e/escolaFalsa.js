// REDE — a escola falsa: o lado do Supabase dos módulos escolares, para os testes de ponta a ponta.
//
// Junta-se à loja falsa (e2e/lojaFalsa.js), que continua a responder ao resto (definições, perfis,
// telemetria). Responde às tabelas e funções da escola com dados de uma escola de exemplo e com a
// mesma ideia da RLS: a direcção vê tudo, o professor as suas turmas e disciplinas, a família só o
// seu aluno e só o que foi publicado. As regras a sério estão provadas contra as migrações em
// scripts/pglite/ (escolas, alunos, disciplinas, notas, assiduidade, comunicados); aqui prova-se que os ecrãs as mostram.
import { SUPABASE_FALSO } from './lojaFalsa.js';

const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': '*',
  'access-control-allow-methods': 'GET, POST, PATCH, DELETE, OPTIONS',
  'access-control-expose-headers': 'Content-Range',
};

const ESCOLA = '00000000-0000-4000-8000-00000000e5c0';
const ANO = 'ano-2026';
const id = (p, n) => `${p}-${n}`;

/** As contas com que os testes entram (perfis da loja falsa). */
export const DIRECTORA = { id: '00000000-0000-4000-8000-0000000e5c01', name: 'Teresa Mbala', email: 'direccao@escola.e2e.invalid', role: 'member' };
export const PROFESSOR = { id: '00000000-0000-4000-8000-0000000e5c02', name: 'João Kiala', email: 'professor@escola.e2e.invalid', role: 'member' };
export const ENCARREGADO = { id: '00000000-0000-4000-8000-0000000e5c03', name: 'Pedro Neto', email: 'encarregado@escola.e2e.invalid', role: 'member' };
const OUTRA_PROFESSORA = '00000000-0000-4000-8000-0000000e5c04';

const DISCIPLINAS = [
  ['mat', 'Matemática', 'MAT'], ['lp', 'Língua Portuguesa', 'LP'], ['fis', 'Física', 'FIS'], ['bio', 'Biologia', 'BIO'],
  ['his', 'História', 'HIS'], ['ing', 'Inglês', 'ING'], ['ef', 'Educação Física', 'EF'],
];
const NOMES = [
  'Ana Neto', 'Bruno Kiala', 'Carla Domingos', 'Daniel Sebastião', 'Edna Lopes', 'Fábio Cassoma',
  'Graça Manuel', 'Hélder Tavares', 'Isabel Mendes', 'Joaquim Pinto',
];

/** Uma nota «realista» e sempre a mesma para o mesmo aluno, disciplina e prova. */
function notaDe(aluno, disciplina, prova) {
  let h = 7;
  for (const c of `${aluno}|${disciplina}|${prova}`) h = (h * 31 + c.charCodeAt(0)) % 10007;
  const base = aluno === 0 ? 14 : 8 + (aluno % 5) * 2;
  return Math.max(4, Math.min(20, base + (h % 7) - 3 + (disciplina === 'mat' && aluno === 0 ? -5 : 0)));
}

function montarEscola() {
  const turmas = [
    { id: 't7a', nome: '7.ª A', classe: '7.ª', turno: 'manha', sala: '12', capacidade: 35, director_turma: OUTRA_PROFESSORA },
    { id: 't7b', nome: '7.ª B', classe: '7.ª', turno: 'tarde', sala: '14', capacidade: 35, director_turma: PROFESSOR.id },
    { id: 't8a', nome: '8.ª A', classe: '8.ª', turno: 'manha', sala: '21', capacidade: 35, director_turma: null },
  ].map((t) => ({ ...t, escola_id: ESCOLA, ano_lectivo_id: ANO }));
  const disciplinas = DISCIPLINAS.map(([k, nome, sigla]) => ({ id: k, escola_id: ESCOLA, nome, sigla, activa: true }));
  const leccionacao = [];
  for (const t of turmas) {
    for (const [k] of DISCIPLINAS) {
      const professor = k === 'mat' || (k === 'fis' && t.id === 't7a') ? PROFESSOR.id : OUTRA_PROFESSORA;
      leccionacao.push({ id: `${t.id}-${k}`, escola_id: ESCOLA, turma_id: t.id, disciplina_id: k, professor_id: professor, carga_horaria: k === 'mat' || k === 'lp' ? 5 : 3 });
    }
  }
  const alunos = NOMES.map((nome, i) => ({
    id: id('aluno', i), escola_id: ESCOLA, nome, numero: `2026-${String(i + 1).padStart(3, '0')}`, activo: true,
    data_nascimento: `2013-0${(i % 9) + 1}-1${i % 9}`, genero: i % 2 ? 'M' : 'F', user_id: null,
  }));
  const matriculas = alunos.map((a, i) => ({
    id: id('mat', i), escola_id: ESCOLA, aluno_id: a.id, turma_id: i < 8 ? 't7a' : 't7b', ano_lectivo_id: ANO,
    estado: 'activa', numero_na_turma: i < 8 ? i + 1 : i - 7,
  }));
  const encarregados = [{ id: 'enc-0', escola_id: ESCOLA, aluno_id: 'aluno-0', nome: ENCARREGADO.name, parentesco: 'Pai', user_id: ENCARREGADO.id, principal: true }];
  const periodos = [
    { id: 'p1', nome: '1.º Trimestre', ordem: 1, fechado: true },
    { id: 'p2', nome: '2.º Trimestre', ordem: 2, fechado: false },
    { id: 'p3', nome: '3.º Trimestre', ordem: 3, fechado: false },
  ].map((p) => ({ ...p, escola_id: ESCOLA, ano_lectivo_id: ANO }));
  const avaliacoes = [];
  const notas = [];
  for (const l of leccionacao.filter((x) => x.turma_id === 't7a')) {
    for (const [p, provas] of [['p1', ['1.º teste', 'Trabalho']], ['p2', ['2.º teste']]]) {
      provas.forEach((nome, j) => {
        const av = {
          id: `${l.id}-${p}-${j}`, escola_id: ESCOLA, turma_disciplina_id: l.id, periodo_id: p, nome,
          tipo: nome === 'Trabalho' ? 'trabalho' : 'teste', peso: nome === 'Trabalho' ? 1 : 2, escala: 20,
          data: p === 'p1' ? `2026-10-${10 + j * 7}` : '2027-02-05', publicada: p === 'p1' || l.disciplina_id !== 'ing',
        };
        avaliacoes.push(av);
        matriculas.filter((m) => m.turma_id === 't7a').forEach((m, i) => {
          notas.push({
            id: `n-${av.id}-${i}`, escola_id: ESCOLA, avaliacao_id: av.id, aluno_id: m.aluno_id,
            valor: i === 3 && j === 1 ? null : notaDe(i, l.disciplina_id, `${p}${j}`), falta: i === 3 && j === 1,
          });
        });
      });
    }
  }
  const falta = (n, aluno, lid, data, tempo, tipo, estado, extra = {}) => ({
    id: `f${n}`, escola_id: ESCOLA, aluno_id: aluno, turma_disciplina_id: lid, data, tempo, tipo, estado,
    justificacao: null, nota_da_escola: null, registada_por: PROFESSOR.id, ...extra,
  });
  const faltas = [
    falta(1, 'aluno-0', 't7a-mat', '2026-12-01', 2, 'falta', 'por_justificar'),
    falta(2, 'aluno-0', 't7a-lp', '2026-11-24', 1, 'falta', 'justificada', { justificacao: 'Consulta médica', nota_da_escola: 'Declaração recebida.' }),
    falta(3, 'aluno-0', 't7a-his', '2026-11-18', 3, 'atraso', 'por_justificar'),
    falta(4, 'aluno-8', 't7b-mat', '2026-12-02', 1, 'falta', 'pedida', { justificacao: 'Esteve com febre; levo o atestado amanhã.' }),
    falta(5, 'aluno-3', 't7a-fis', '2026-12-03', 4, 'falta', 'por_justificar'),
  ];
  const comunicado = (n, titulo, corpo, destino, autor, dias, extra = {}) => ({
    id: `c${n}`, escola_id: ESCOLA, titulo, corpo, destino, turma_id: null, importante: false, autor,
    created_at: new Date(Date.UTC(2026, 11, 18 - dias, 9, 30)).toISOString(), ...extra,
  });
  const comunicados = [
    comunicado(1, 'Reunião de encarregados — 1.º trimestre', 'Convidamos todos os encarregados para a reunião de entrega das avaliações, sexta-feira às 15h, no salão polivalente.',
      'familias', DIRECTORA.id, 0, { importante: true }),
    comunicado(2, 'Teste de Matemática na 7.ª A', 'O 2.º teste é na próxima terça-feira. Matéria: equações do 1.º grau e proporcionalidade directa.',
      'turma', PROFESSOR.id, 1, { turma_id: 't7a' }),
    comunicado(3, 'Conselho pedagógico', 'Reunião da equipa na quarta-feira às 14h, na sala dos professores.', 'equipa', DIRECTORA.id, 2),
    comunicado(4, 'Férias de Natal', 'As aulas terminam a 20 de Dezembro e recomeçam a 5 de Janeiro. Boas festas a todos!', 'escola', DIRECTORA.id, 3),
  ];
  const leituras = [
    { comunicado_id: 'c4', escola_id: ESCOLA, user_id: ENCARREGADO.id, lido_em: '2026-12-15T10:00:00Z' },
    { comunicado_id: 'c4', escola_id: ESCOLA, user_id: PROFESSOR.id, lido_em: '2026-12-15T11:00:00Z' },
    { comunicado_id: 'c1', escola_id: ESCOLA, user_id: PROFESSOR.id, lido_em: '2026-12-18T11:00:00Z' },
  ];
  return { turmas, disciplinas, leccionacao, alunos, matriculas, encarregados, periodos, avaliacoes, notas, faltas, comunicados, leituras };
}

const PERMISSOES_TODAS = ['confirmar_pagamentos', 'enviar_comunicados', 'gerir_alunos', 'gerir_assiduidade', 'gerir_escola', 'gerir_membros',
  'gerir_propinas', 'gerir_turmas', 'lancar_notas', 'ver_financas', 'ver_pautas'];

export class EscolaFalsa {
  constructor() {
    Object.assign(this, montarEscola());
    this.membros = [
      { user_id: DIRECTORA.id, papel: 'direccao', nome: DIRECTORA.name, email: DIRECTORA.email, permissoes: {} },
      { user_id: PROFESSOR.id, papel: 'professor', nome: PROFESSOR.name, email: PROFESSOR.email, permissoes: { lancar_notas: true, gerir_assiduidade: true } },
      { user_id: OUTRA_PROFESSORA, papel: 'professor', nome: 'Luísa Sambo', email: 'luisa@escola.e2e.invalid', permissoes: { lancar_notas: true } },
      { user_id: ENCARREGADO.id, papel: 'encarregado', nome: ENCARREGADO.name, email: ENCARREGADO.email, permissoes: {} },
    ];
    /** Escritas que chegaram (método, tabela, corpo), para os testes verificarem. */
    this.escritas = [];
  }

  /** Liga depois da loja falsa: as rotas registadas depois ganham, e o que não for da escola volta à loja. */
  async ligar(context) {
    await context.route(`${SUPABASE_FALSO}/rest/v1/**`, (route) => this.#responder(route));
    // O Realtime (comunicados): um websocket que aceita a ligação e responde às mensagens do Phoenix
    // com «ok», sem nunca empurrar mudanças. Sem isto o cliente tentaria o anfitrião falso sem parar.
    await context.routeWebSocket(/supabase\.e2e\.invalid\/realtime/, (ws) => {
      ws.onMessage((texto) => {
        try {
          const m = JSON.parse(String(texto));
          const resposta = Array.isArray(m)
            ? [m[0], m[1], m[2], 'phx_reply', { status: 'ok', response: { postgres_changes: [] } }]
            : { topic: m.topic, event: 'phx_reply', ref: m.ref, payload: { status: 'ok', response: { postgres_changes: [] } } };
          ws.send(JSON.stringify(resposta));
        } catch { /* mensagem que não é JSON: ignora */ }
      });
    });
  }

  #conta(request) {
    const token = String(request.headers().authorization || '').replace(/^Bearer\s+/i, '');
    try {
      return JSON.parse(Buffer.from(token.split('.')[1] || '', 'base64url').toString('utf8')).sub || null;
    } catch { return null; }
  }

  #vista(uid) {
    const m = this.membros.find((x) => x.user_id === uid);
    if (!m) return null;
    if (m.papel === 'direccao') return { papel: 'direccao', tudo: true, uid };
    if (m.papel === 'encarregado') {
      const meus = new Set(this.encarregados.filter((e) => e.user_id === uid).map((e) => e.aluno_id));
      return { papel: 'familia', alunos: meus, uid };
    }
    const lecciono = new Set(this.leccionacao.filter((l) => l.professor_id === uid).map((l) => l.id));
    const turmas = new Set([...this.leccionacao.filter((l) => lecciono.has(l.id)).map((l) => l.turma_id),
      ...this.turmas.filter((t) => t.director_turma === uid).map((t) => t.id)]);
    const dirijo = new Set(this.turmas.filter((t) => t.director_turma === uid).map((t) => t.id));
    return { papel: 'professor', lecciono, turmas, dirijo, uid };
  }

  #linhas(tabela, v) {
    const turmaDe = (lid) => this.leccionacao.find((l) => l.id === lid)?.turma_id;
    const alunosVisiveis = () => this.alunos.filter((a) => v.tudo
      || (v.papel === 'familia' && v.alunos.has(a.id))
      || (v.papel === 'professor' && this.matriculas.some((m) => m.aluno_id === a.id && m.estado === 'activa' && v.turmas.has(m.turma_id))));
    const avVisivel = (a) => v.tudo
      || (v.papel === 'professor' && v.lecciono.has(a.turma_disciplina_id))
      || (v.papel === 'familia' && a.publicada && this.matriculas.some((m) => v.alunos.has(m.aluno_id) && m.turma_id === turmaDe(a.turma_disciplina_id)));
    switch (tabela) {
      case 'anos_lectivos': return [{ id: ANO, escola_id: ESCOLA, nome: '2026/2027', inicio: '2026-09-01', fim: '2027-07-31', corrente: true }];
      case 'turmas': return this.turmas.map((t) => ({ ...t, matriculas: [{ count: this.matriculas.filter((m) => m.turma_id === t.id && m.estado === 'activa').length }] }));
      case 'disciplinas': return this.disciplinas;
      case 'periodos': return this.periodos;
      case 'turma_disciplinas': return this.leccionacao.map((l) => ({
        ...l,
        disciplinas: (({ nome, sigla }) => ({ nome, sigla }))(this.disciplinas.find((d) => d.id === l.disciplina_id)),
        turmas: (({ nome, classe, turno, ano_lectivo_id }) => ({ nome, classe, turno, ano_lectivo_id }))(this.turmas.find((t) => t.id === l.turma_id)),
      }));
      case 'alunos': return alunosVisiveis().map((a) => ({
        ...a,
        aluno_encarregados: this.encarregados.filter((e) => e.aluno_id === a.id),
        matriculas: this.matriculas.filter((m) => m.aluno_id === a.id),
      }));
      case 'matriculas': {
        const vis = new Set(alunosVisiveis().map((a) => a.id));
        return this.matriculas.filter((m) => vis.has(m.aluno_id)).map((m) => {
          const a = this.alunos.find((x) => x.id === m.aluno_id);
          return { ...m, alunos: { id: a.id, nome: a.nome, numero: a.numero } };
        });
      }
      case 'avaliacoes': return this.avaliacoes.filter(avVisivel);
      case 'notas': {
        const avs = new Map(this.avaliacoes.filter(avVisivel).map((a) => [a.id, a]));
        return this.notas.filter((n) => avs.has(n.avaliacao_id) && (v.papel !== 'familia' || v.alunos.has(n.aluno_id)));
      }
      case 'faltas': {
        const vis = (f) => v.tudo
          || (v.papel === 'familia' && v.alunos.has(f.aluno_id))
          || (v.papel === 'professor' && (v.lecciono.has(f.turma_disciplina_id) || v.dirijo.has(turmaDe(f.turma_disciplina_id))));
        return this.faltas.filter(vis).sort((a, b) => b.data.localeCompare(a.data)).map((f) => {
          const l = this.leccionacao.find((x) => x.id === f.turma_disciplina_id);
          const a = this.alunos.find((x) => x.id === f.aluno_id);
          return {
            ...f,
            alunos: { id: a.id, nome: a.nome, numero: a.numero },
            turma_disciplinas: {
              id: l.id, turma_id: l.turma_id,
              disciplinas: { nome: this.disciplinas.find((d) => d.id === l.disciplina_id).nome },
              turmas: { nome: this.turmas.find((t) => t.id === l.turma_id).nome },
            },
          };
        });
      }
      case 'comunicados': {
        const turmasDaFamilia = v.papel === 'familia'
          ? new Set(this.matriculas.filter((m) => v.alunos.has(m.aluno_id) && m.estado === 'activa').map((m) => m.turma_id)) : new Set();
        const vis = (c) => v.tudo || c.autor === v.uid || c.destino === 'escola'
          || (v.papel === 'professor' && (['equipa', 'familias'].includes(c.destino) || (c.destino === 'turma' && v.turmas.has(c.turma_id))))
          || (v.papel === 'familia' && (c.destino === 'familias' || (c.destino === 'turma' && turmasDaFamilia.has(c.turma_id))));
        return this.comunicados.filter(vis).map((c) => ({
          ...c,
          turmas: c.turma_id ? { nome: this.turmas.find((t) => t.id === c.turma_id).nome } : null,
          comunicado_leituras: this.leituras.filter((l) => l.comunicado_id === c.id && (v.tudo || c.autor === v.uid || l.user_id === v.uid))
            .map(({ user_id }) => ({ user_id })),
        }));
      }
      case 'comunicado_leituras': return this.leituras.filter((l) => v.tudo || l.user_id === v.uid);
      default: return null;
    }
  }

  /** O que muda o estado da escola falsa (para o ecrã seguinte o mostrar, como faria a base de dados). */
  #gravar(tabela, metodo, corpo, uid) {
    const linhas = Array.isArray(corpo) ? corpo : [corpo];
    if (metodo !== 'POST' || !corpo) return;
    if (tabela === 'comunicado_leituras') {
      for (const l of linhas) {
        if (!this.leituras.some((x) => x.comunicado_id === l.comunicado_id && x.user_id === uid)) {
          this.leituras.push({ ...l, user_id: uid, lido_em: new Date().toISOString() });
        }
      }
    } else if (tabela === 'comunicados') {
      for (const c of linhas) this.comunicados.unshift({ id: `c${this.comunicados.length + 1}`, ...c, autor: uid, created_at: new Date().toISOString() });
    } else if (tabela === 'faltas') {
      for (const f of linhas) this.faltas.push({ id: `f${this.faltas.length + 1}`, estado: 'por_justificar', justificacao: null, nota_da_escola: null, ...f });
    }
  }

  #rpc(nome, uid, args) {
    const v = this.#vista(uid);
    const meus = this.membros.filter((m) => m.user_id === uid);
    switch (nome) {
      case 'minhas_escolas':
        if (!meus.length) return [];
        return [{
          id: ESCOLA, nome: 'Colégio Horizonte', slug: 'colegio-horizonte', logo_url: null, papeis: meus.map((m) => m.papel),
          permissoes: v?.tudo ? PERMISSOES_TODAS : Object.keys(meus[0].permissoes).sort(),
        }];
      case 'professores_da_escola':
        return v?.tudo ? this.membros.filter((m) => ['professor', 'direccao'].includes(m.papel)).map(({ user_id, nome, email, papel }) => ({ user_id, nome, email, papel })) : [];
      case 'membros_da_escola':
        return v?.tudo ? this.membros.map((m, i) => ({ id: `m${i}`, ...m, activo: true, created_at: '2026-09-01T08:00:00Z' })) : [];
      case 'pedir_justificacao': {
        const f = this.faltas.find((x) => x.id === args?.p_falta);
        if (!f || v?.papel !== 'familia' || !v.alunos.has(f.aluno_id)) return { erro: 'Falta não encontrada' };
        Object.assign(f, { estado: 'pedida', justificacao: args.p_texto });
        return f;
      }
      case 'decidir_justificacao': {
        const f = this.faltas.find((x) => x.id === args?.p_falta);
        if (!f) return { erro: 'Falta não encontrada' };
        Object.assign(f, { estado: args.p_aceite ? 'justificada' : 'recusada', nota_da_escola: args.p_nota || null, decidida_por: uid });
        return f;
      }
      default: return null;
    }
  }

  async #responder(route) {
    const request = route.request();
    const url = new URL(request.url());
    const metodo = request.method();
    if (metodo === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
    const json = (corpo, status = 200) => route.fulfill({ status, headers: { ...CORS, 'content-type': 'application/json' }, body: JSON.stringify(corpo) });
    const caminho = url.pathname.replace('/rest/v1/', '');
    const uid = this.#conta(request);

    if (caminho.startsWith('rpc/')) {
      let args = null;
      try { args = request.postDataJSON(); } catch { /* sem corpo */ }
      const r = this.#rpc(caminho.slice(4), uid, args);
      if (r === null) return route.fallback();
      if (r?.erro) return json({ code: 'P0002', message: r.erro }, 400);
      if (['pedir_justificacao', 'decidir_justificacao'].includes(caminho.slice(4))) this.escritas.push({ metodo, tabela: caminho, corpo: args });
      return json(r);
    }
    const v = this.#vista(uid);
    const linhas = v ? this.#linhas(caminho, v) : null;
    if (linhas === null) return route.fallback();

    if (metodo !== 'GET') {
      let corpo = null;
      try { corpo = request.postDataJSON(); } catch { /* sem corpo */ }
      this.escritas.push({ metodo, tabela: caminho, corpo, filtros: url.search });
      this.#gravar(caminho, metodo, corpo, uid);
      const um = Array.isArray(corpo) ? corpo : [{ id: `novo-${this.escritas.length}`, ...(corpo || {}) }];
      return (request.headers().accept || '').includes('vnd.pgrst.object') ? json(um[0]) : json(um);
    }
    let out = linhas;
    for (const [campo, valor] of url.searchParams) {
      if (['select', 'order', 'limit', 'offset', 'or', 'and'].includes(campo) || campo.includes('.')) continue;
      const [op, ...resto] = String(valor).split('.');
      const alvo = resto.join('.');
      if (op === 'eq') out = out.filter((l) => String(l[campo]) === alvo);
      else if (op === 'in') {
        const ids = alvo.replace(/^\(|\)$/g, '').split(',').map((s) => s.replace(/^"|"$/g, ''));
        out = out.filter((l) => ids.includes(String(l[campo])));
      }
    }
    return json(out);
  }
}
