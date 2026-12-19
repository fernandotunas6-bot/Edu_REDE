// Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).

// A escola falsa: a parte escolar do Supabase dos testes de ponta a ponta (lojaFalsa.js liga-a).
//
// Uma escola em memória por teste: a oferta formativa (escola_oferta_publica), as pré-inscrições que chegam à Edge
// Function, e uma turma do ano em curso (7.ª A) com três alunos, uma encarregada com dois educandos e uma professora
// que dá Matemática e é directora de turma. As funções escola_* respondem com as formas que as migrações devolvem
// (20261205100000_gestao_escolar, 20261206120000_escola_pre_inscricoes, 20261209090000_portal_da_familia,
// 20261219100000_escola_sala_de_aula), e as que escrevem mudam o que as leituras seguintes vêem: a nota lançada aparece
// na pauta, a aula registada nas últimas aulas, a falta justificada na lista, o pedido de justificação no portal da
// encarregada e nas faltas da directora de turma, o trabalho publicado na sala da Ana e a entrega dela nas da professora.
//
// As regras a sério (permissões, RLS, médias, trimestres fechados) estão testadas contra as migrações reais em
// scripts/pglite/. Aqui prova-se que os ecrãs se ligam e que o que sai do navegador é o que a base de dados espera.

import { limparPreInscricao } from '../../../supabase/functions/app/preInscricao.ts';

/** Um uuid fixo e legível: os da pré-inscrição têm de o ser (a Edge Function tira o que não é uuid). */
const uuid = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

/** A encarregada de educação da Ana e do Pedro (tabela encarregados, ligada à conta). */
export const CONTA_DA_ENCARREGADA = { id: uuid(9001), name: 'Joana Kiala', email: 'encarregada@e2e.invalid', role: 'member' };
/** A professora de Matemática da 7.ª A, directora de turma. */
export const CONTA_DA_PROFESSORA = { id: uuid(9002), name: 'Marta Chissola', email: 'professora@e2e.invalid', role: 'member' };

export const IDS = {
  ano: uuid(1), anoSeguinte: uuid(2),
  primeira: uuid(11), setima: uuid(17), decima: uuid(20),
  cfb: uuid(31), cej: uuid(32),
  lp: uuid(41), mat: uuid(42), fis: uuid(43), emc: uuid(44), bio: uuid(45), eco: uuid(46), em: uuid(47),
  turma7A: uuid(51), turma1B: uuid(52),
  marta: uuid(61), domingos: uuid(62),
  ana: uuid(71), bruno: uuid(72), carla: uuid(73), pedro: uuid(74),
  mAna: uuid(81), mBruno: uuid(82), mCarla: uuid(83), mPedro: uuid(84),
  /** A matrícula da Ana no ano passado (6.ª classe, 2025/2026): o percurso do portal. */
  mAnaPassado: uuid(85),
  aulaDeOntem: uuid(91), aulaDeAnteontem: uuid(92), aulaDaSemana: uuid(93),
  /** O trabalho de Matemática da 7.ª A na sala de aula. */
  trabalhoDeMat: uuid(1101),
};

const NOMES = {
  [IDS.lp]: 'Língua Portuguesa', [IDS.mat]: 'Matemática', [IDS.fis]: 'Física', [IDS.emc]: 'Educação Moral e Cívica',
  [IDS.bio]: 'Biologia', [IDS.eco]: 'Economia', [IDS.em]: 'Estudo do Meio',
};

const CAMPUS = { id: 'campus-sede', nome: 'Campus Sede', provincia: 'Huambo' };

/** A data de hoje em Angola (AAAA-MM-DD), mais `dias`: como lib/escola.js#hojeEmAngola. */
export const diaEmAngola = (dias = 0) => new Date(Date.now() + 3600e3 + dias * 86400e3).toISOString().slice(0, 10);

const texto = (v, max = 500) => String(v ?? '').trim().slice(0, max);
const media = (a, b, c) => ([a, b, c].some((v) => v === null || v === undefined) ? null : Math.round(((a + b + c) / 3) * 100) / 100);
const erro = (message, status = 400, code = 'P0001') => ({ status, corpo: { code, message, details: null, hint: null } });

/**
 * As notícias de exemplo do site (escola_noticias), com as fotografias que o colégio enviou (docs/IMAGENS.md). A última
 * é um rascunho: o público não a vê.
 */
export const NOTICIAS_DE_EXEMPLO = () => [
  {
    id: uuid(501), slug: 'regresso-as-aulas-2026-2027', categoria: 'comunicado', destaque: true, publicada: true,
    titulo: 'Regresso às aulas: boas-vindas ao ano lectivo 2026/2027',
    resumo: 'As aulas começam a 7 de Setembro de 2026. Saiba o que os alunos precisam no primeiro dia.',
    corpo: 'As aulas do ano lectivo 2026/2027 começam na segunda-feira, 7 de Setembro de 2026. Damos as boas-vindas aos '
      + 'alunos que regressam e aos que chegam pela primeira vez.\n\n## No primeiro dia\n\n- o uniforme completo da escola;\n'
      + '- o material escolar da lista da classe;\n- o lanche e a garrafa de água.\n\nOs horários das turmas estão em '
      + '«A minha escola». Qualquer dúvida, fale com a secretaria.',
    imagem: '/images/site/noticia-regresso.webp', publicada_em: '2026-08-24T08:00:00.000Z',
    created: '2026-08-23T16:00:00.000Z', updated: '2026-08-24T08:00:00.000Z',
  },
  {
    id: uuid(502), slug: 'visita-de-estudo-ao-centro-medico-adventista', categoria: 'evento', destaque: false, publicada: true,
    titulo: 'Visita de estudo ao Centro Médico Adventista',
    resumo: 'Os alunos foram conhecer de perto o trabalho dos profissionais de saúde.',
    corpo: 'Numa visita de estudo ao Centro Médico Adventista, os alunos conheceram os serviços e o trabalho dos '
      + 'profissionais de saúde, e falaram sobre os cuidados com o corpo e a alimentação.\n\nAgradecemos à equipa do '
      + 'Centro Médico pela forma como recebeu os alunos.',
    imagem: '/images/site/noticia-centro-medico.webp', publicada_em: '2026-11-14T10:00:00.000Z',
    created: '2026-11-14T09:00:00.000Z', updated: '2026-11-14T10:00:00.000Z',
  },
  {
    id: uuid(503), slug: 'transporte-escolar', categoria: 'comunicado', destaque: false, publicada: true,
    titulo: 'Transporte escolar: inscrições e rotas',
    resumo: 'A carrinha da escola leva e traz os alunos. As inscrições fazem-se na secretaria.',
    corpo: 'A escola tem transporte escolar para os alunos inscritos. As rotas e os horários são combinados no início de '
      + 'cada trimestre.\n\n## Como inscrever\n\n- na secretaria da escola;\n- com o nome do aluno, a turma e o ponto de '
      + 'recolha.',
    imagem: '/images/site/noticia-transporte.webp', publicada_em: '2026-10-02T09:00:00.000Z',
    created: '2026-10-01T09:00:00.000Z', updated: '2026-10-02T09:00:00.000Z',
  },
  {
    id: uuid(504), slug: 'matriculas-abertas-2025-2026', categoria: 'comunicado', destaque: false, publicada: true,
    titulo: 'Matrículas abertas para o ano lectivo 2025-2026',
    resumo: 'As matrículas e as confirmações para 2025-2026 estão abertas na secretaria.',
    corpo: 'Estão abertas as matrículas e as confirmações de matrícula para o ano lectivo 2025-2026.\n\nPara um aluno novo, '
      + 'faça primeiro a pré-inscrição no site.',
    imagem: '/images/site/noticia-matriculas.webp', publicada_em: '2025-06-24T09:00:00.000Z',
    created: '2025-06-24T08:00:00.000Z', updated: '2025-06-24T09:00:00.000Z',
  },
  {
    id: uuid(505), slug: 'festa-de-fim-de-ano', categoria: 'evento', destaque: false, publicada: false,
    titulo: 'Festa de fim de ano (rascunho)', resumo: 'Ainda por publicar.', corpo: 'Texto por acabar.',
    imagem: '', publicada_em: null, created: '2026-12-01T09:00:00.000Z', updated: '2026-12-01T09:00:00.000Z',
  },
];

/** Os eventos de exemplo do calendário (escola_eventos), a contar de hoje; o conselho pedagógico é interno. */
export const EVENTOS_DE_EXEMPLO = () => [
  { id: uuid(601), titulo: 'Visita de estudo da 7.ª classe', descricao: '', tipo: 'actividade', inicio: diaEmAngola(-3), fim: null, hora: '08:30', local: 'Centro Médico Adventista', publico: true },
  { id: uuid(602), titulo: 'Reunião de encarregados de educação', descricao: 'A entrega das notas do trimestre.', tipo: 'reuniao', inicio: diaEmAngola(5), fim: null, hora: '15:00', local: 'Salão da escola', publico: true },
  { id: uuid(603), titulo: 'Provas trimestrais', descricao: 'O calendário de cada turma está em «A minha escola».', tipo: 'exame', inicio: diaEmAngola(9), fim: diaEmAngola(13), hora: '', local: '', publico: true },
  { id: uuid(604), titulo: 'Culto de acção de graças', descricao: '', tipo: 'actividade', inicio: diaEmAngola(16), fim: null, hora: '08:00', local: 'Igreja Central Adventista', publico: true },
  { id: uuid(605), titulo: 'Dia aberto da escola', descricao: 'Venha conhecer as salas, os professores e as actividades.', tipo: 'evento', inicio: diaEmAngola(20), fim: null, hora: '09:00', local: '', publico: true },
  { id: uuid(606), titulo: 'Férias escolares', descricao: '', tipo: 'ferias', inicio: diaEmAngola(25), fim: diaEmAngola(40), hora: '', local: '', publico: true },
  { id: uuid(607), titulo: 'Conselho pedagógico', descricao: 'Interno.', tipo: 'reuniao', inicio: diaEmAngola(6), fim: null, hora: '14:00', local: 'Sala dos professores', publico: false },
];

/** O ano lectivo e os trimestres (o calendário público junta-lhes o início e o fim, tipo «escola»). */
const DATAS_DA_ESCOLA = [
  ['Início do ano lectivo 2026/2027', '2026-09-07'], ['Fim do 1.º trimestre (2026/2027)', '2026-12-11'],
  ['Início do 2.º trimestre (2026/2027)', '2027-01-05'], ['Fim do 2.º trimestre (2026/2027)', '2027-04-02'],
  ['Início do 3.º trimestre (2026/2027)', '2027-04-12'], ['Fim do 3.º trimestre (2026/2027)', '2027-07-16'],
  ['Fim do ano lectivo 2026/2027', '2027-07-31'],
].map(([titulo, inicio], i) => ({ id: `ano-${i}`, titulo, descricao: '', tipo: 'escola', inicio, fim: null, hora: '', local: '' }));

export class EscolaFalsa {
  constructor() {
    this.configuracao = { pre_inscricoes_abertas: true, pre_inscricoes_texto: 'Pré-inscrições abertas até 31 de Janeiro.', oferta_mostrar_precos: true };
    /** As pré-inscrições gravadas (o que `escola_pre_inscrever` recebeu, com o número). */
    this.preInscricoes = [];
    /** Os pedidos POST /escola/pre-inscricao tal como o navegador os mandou. */
    this.pedidosDePreInscricao = [];
    /** As funções escola_* chamadas: { nome, args, conta } (conta: o id da sessão, ou null). */
    this.chamadas = [];
    /** O site da escola (20261208090000_site_do_colegio): as notícias e os eventos, que o painel muda. */
    this.noticias = NOTICIAS_DE_EXEMPLO();
    this.eventos = EVENTOS_DE_EXEMPLO();

    const turma7A = {
      id: IDS.turma7A, nome: 'A', classe_id: IDS.setima, curso_id: null, ano_lectivo_id: IDS.ano, turno: 'manha', director_id: IDS.marta,
      classe: { id: IDS.setima, nome: '7.ª classe', ordem: 8, nota_maxima: 20, nota_minima: 10, peso_mac: 1, peso_npp: 1, peso_npt: 1 },
      curso: null, director: { id: IDS.marta, nome: 'Marta Chissola' },
    };
    this.turmas = [turma7A];
    this.trimestres = [1, 2, 3].map((numero) => ({
      id: uuid(100 + numero), ano_lectivo_id: IDS.ano, numero, estado: numero === 1 ? 'fechado' : 'aberto', publicado: numero === 1,
    }));
    this.plano = [
      { id: uuid(201), classe_id: IDS.setima, curso_id: null, disciplina_id: IDS.lp, ordem: 1, carga_semanal: 5, com_exame: true, nuclear: true },
      { id: uuid(202), classe_id: IDS.setima, curso_id: null, disciplina_id: IDS.mat, ordem: 2, carga_semanal: 5, com_exame: true, nuclear: true },
      { id: uuid(203), classe_id: IDS.setima, curso_id: null, disciplina_id: IDS.fis, ordem: 3, carga_semanal: 3, com_exame: false, nuclear: false },
    ];
    this.atribuicoes = [
      { turma_id: IDS.turma7A, disciplina_id: IDS.mat, professor_id: IDS.marta, disciplina: { id: IDS.mat, nome: NOMES[IDS.mat] }, professor: { id: IDS.marta, nome: 'Marta Chissola' } },
      { turma_id: IDS.turma7A, disciplina_id: IDS.lp, professor_id: IDS.domingos, disciplina: { id: IDS.lp, nome: NOMES[IDS.lp] }, professor: { id: IDS.domingos, nome: 'Domingos Sapalo' } },
    ];
    const aluno = (id, nome, numero_processo) => ({ id, nome, numero_processo });
    this.alunos = [aluno(IDS.ana, 'Ana Kiala', '2024-0012'), aluno(IDS.bruno, 'Bruno Mateus', '2025-0101'), aluno(IDS.carla, 'Carla Domingos', '2026-0007'), aluno(IDS.pedro, 'Pedro Kiala', '2025-0040')];
    const matricula = (id, alunoId, turma_id) => ({ id, turma_id, aluno_id: alunoId, ano_lectivo_id: IDS.ano, estado: 'activa', aluno: this.alunos.find((a) => a.id === alunoId) });
    this.matriculas = [
      matricula(IDS.mAna, IDS.ana, IDS.turma7A), matricula(IDS.mBruno, IDS.bruno, IDS.turma7A),
      matricula(IDS.mCarla, IDS.carla, IDS.turma7A), matricula(IDS.mPedro, IDS.pedro, IDS.turma1B),
    ];
    const nota = (matricula_id, disciplina_id, trimestre, mac, npp, npt) => ({
      matricula_id, disciplina_id, trimestre, mac, npp, npt, observacao: '', matricula: { turma_id: IDS.turma7A },
    });
    this.notas = [
      nota(IDS.mAna, IDS.mat, 1, 8, 9, 10), nota(IDS.mBruno, IDS.mat, 1, 14, 13, 15), nota(IDS.mCarla, IDS.mat, 1, 11, 12, 10),
      nota(IDS.mAna, IDS.lp, 1, 13, 13, 13), nota(IDS.mAna, IDS.mat, 2, 12, null, null),
    ];
    // As aulas dadas da 7.ª A. Ontem, ao 3.º tempo de Língua Portuguesa, a Carla faltou: é a falta que a directora de
    // turma justifica (e a Ana chegou atrasada). Anteontem, a Ana faltou a Matemática: é a que a encarregada pede para
    // justificar. Na semana passada faltou a Língua Portuguesa, e esse pedido já está à espera da directora de turma.
    const aula = (id, disciplina_id, dias, tempo, sumario, estados = {}) => ({
      id, turma_id: IDS.turma7A, disciplina_id, data: diaEmAngola(dias), tempo, sumario,
      disciplina: { id: disciplina_id, nome: NOMES[disciplina_id] },
      presencas: [IDS.mAna, IDS.mBruno, IDS.mCarla].map((matricula_id) => ({ matricula_id, estado: estados[matricula_id] || 'presente', justificacao: '' })),
    });
    this.aulas = [
      aula(IDS.aulaDeOntem, IDS.lp, -1, 3, 'Leitura e interpretação de texto', { [IDS.mAna]: 'atraso', [IDS.mCarla]: 'falta' }),
      aula(IDS.aulaDeAnteontem, IDS.mat, -2, 2, 'Fracções e percentagens', { [IDS.mAna]: 'falta' }),
      aula(uuid(94), IDS.lp, -3, 1, 'Os sinais de pontuação'),
      aula(uuid(95), IDS.mat, -4, 1, 'Números decimais: exercícios'),
      aula(IDS.aulaDaSemana, IDS.lp, -6, 2, 'Ortografia: a acentuação', { [IDS.mAna]: 'falta', [IDS.mBruno]: 'atraso' }),
      aula(uuid(96), IDS.mat, -7, 1, 'Revisões para a prova'),
      aula(uuid(97), IDS.lp, -8, 3, 'Composição: a descrição'),
      aula(uuid(98), IDS.mat, -9, 2, 'Os números inteiros'),
    ];
    /** Os pedidos de justificação (escola_justificacoes): o da semana passada está à espera da directora de turma. */
    this.justificacoes = [{
      aula_id: IDS.aulaDaSemana, matricula_id: IDS.mAna, texto: 'Esteve com febre e foi ao centro de saúde.', estado: 'pendente',
      pedido_por: CONTA_DA_ENCARREGADA.id, pedido_em: `${diaEmAngola(-5)}T18:30:00Z`, resposta: '', respondido_por: null, respondido_em: null,
    }];
    /** Se a encarregada recebe os avisos da escola (encarregados.recebe_avisos). */
    this.recebeAvisos = true;
    const cobranca = (id, aluno_id, descricao, valor, valor_pago, estado, vencimento) => ({
      id: uuid(id), aluno_id, tipo: 'propina', descricao, valor, valor_pago, estado, vencimento, created: `${vencimento}T08:00:00Z`,
    });
    this.cobrancas = [
      cobranca(301, IDS.ana, 'Propina de Outubro', 30000, 30000, 'paga', diaEmAngola(-50)),
      cobranca(302, IDS.ana, 'Propina de Novembro', 30000, 10000, 'parcial', diaEmAngola(-20)),
      cobranca(303, IDS.ana, 'Propina de Dezembro', 30000, 0, 'por_pagar', diaEmAngola(10)),
    ];
    this.pagamentos = [
      { id: uuid(401), aluno_id: IDS.ana, recibo: 'RE-2026-00031', recebido_em: `${diaEmAngola(-48)}T10:00:00Z`, metodo: 'multicaixa', valor: 30000, anulado: false, linhas: [{ valor: 30000, cobranca: { descricao: 'Propina de Outubro' } }] },
      { id: uuid(402), aluno_id: IDS.ana, recibo: 'RE-2026-00057', recebido_em: `${diaEmAngola(-15)}T10:00:00Z`, metodo: 'numerario', valor: 10000, anulado: false, linhas: [{ valor: 10000, cobranca: { descricao: 'Propina de Novembro' } }] },
    ];
    // A sala de aula da 7.ª A (20261219100000_escola_sala_de_aula): um trabalho de Matemática da professora (o Bruno já
    // entregou, a Ana não), um material de Língua Portuguesa do Domingos (fixado) e um aviso.
    const publicacao = (id, o) => ({
      id, turma_id: IDS.turma7A, texto: '', anexos: [], prazo: null, pontos: null, fixada: false, arquivada: false,
      criado: `${diaEmAngola(o.dias ?? -1)}T08:00:00.000Z`, actualizado: `${diaEmAngola(o.dias ?? -1)}T08:00:00.000Z`, ...o,
    });
    this.publicacoes = [
      publicacao(IDS.trabalhoDeMat, {
        tipo: 'trabalho', disciplina_id: IDS.mat, professor_id: IDS.marta, titulo: 'Fracções: exercícios 1 a 10 da página 42',
        texto: 'Resolva no caderno, fotografe e entregue aqui.', prazo: `${diaEmAngola(3)}T17:00:00.000Z`, pontos: 20, dias: -1,
        anexos: [{ nome: 'Ficha de fracções.pdf', caminho: `${IDS.turma7A}/professor/0001-ficha-de-fraccoes.pdf`, tamanho: 184320, tipo: 'application/pdf' }],
      }),
      publicacao(uuid(1102), {
        tipo: 'material', disciplina_id: IDS.lp, professor_id: IDS.domingos, titulo: 'Resumo: os sinais de pontuação', fixada: true, dias: -3,
        texto: 'Para estudar para a prova.', anexos: [{ nome: 'Vídeo da aula', url: 'https://exemplo.invalid/pontuacao' }],
      }),
      publicacao(uuid(1103), {
        tipo: 'aviso', disciplina_id: IDS.mat, professor_id: IDS.marta, titulo: 'Tragam a régua e o compasso na quarta-feira', dias: -2,
      }),
    ];
    this.entregas = [{
      id: uuid(1201), publicacao_id: IDS.trabalhoDeMat, matricula_id: IDS.mBruno, aluno_id: IDS.bruno, texto: 'As respostas estão na fotografia.',
      anexos: [{ nome: 'resposta.jpg', caminho: `${IDS.turma7A}/alunos/${IDS.bruno}/0002-resposta.jpg`, tamanho: 912000, tipo: 'image/jpeg' }],
      entregue_em: `${diaEmAngola(0)}T07:30:00.000Z`, nota: null, comentario: '', corrigido_em: null, refazer: false,
      actualizado: `${diaEmAngola(0)}T07:30:00.000Z`,
    }];
    this.horarios = {
      [IDS.turma7A]: [
        { dia_semana: 1, inicio: '07:00', fim: '07:45', sala: '12', disciplina: 'Matemática', professor: 'Marta Chissola' },
        { dia_semana: 1, inicio: '07:50', fim: '08:35', sala: '12', disciplina: 'Língua Portuguesa', professor: 'Domingos Sapalo' },
        { dia_semana: 3, inicio: '09:00', fim: '09:45', sala: 'Lab. 2', disciplina: 'Física', professor: null },
      ],
    };
  }

  /** As tabelas que o site lê pelo PostgREST (GET /rest/v1/<tabela>), já com o que as leituras embutem. */
  tabelas() {
    return {
      turmas: this.turmas,
      trimestres: this.trimestres,
      plano_curricular: this.plano,
      atribuicoes: this.atribuicoes,
      matriculas: this.matriculas,
      notas: this.notas,
      // Como o `order=data.desc,tempo.desc` das últimas aulas.
      aulas: [...this.aulas].sort((a, b) => b.data.localeCompare(a.data) || b.tempo - a.tempo),
      // Os pedidos de justificação, os mais antigos primeiro, com a aula embutida (presenca:presencas(aula:aulas(…))).
      escola_justificacoes: [...this.justificacoes].sort((a, b) => a.pedido_em.localeCompare(b.pedido_em)).map((j) => {
        const au = this.aulas.find((a) => a.id === j.aula_id);
        return { ...j, presenca: { aula: { data: au.data, tempo: au.tempo, disciplina: { nome: au.disciplina.nome } } } };
      }),
      cobrancas: this.cobrancas,
      pagamentos_escolares: this.pagamentos,
      // O painel «Site da escola»: as notícias das mais recentes para as mais antigas, os eventos por data.
      escola_noticias: [...this.noticias].sort((a, b) => b.created.localeCompare(a.created)),
      escola_eventos: [...this.eventos].sort((a, b) => a.inicio.localeCompare(b.inicio)),
    };
  }

  // -------------------------------------------------------------------------------------------------------------
  // O site da escola: as notícias e o calendário (as funções públicas e a escrita do painel)
  // -------------------------------------------------------------------------------------------------------------

  #publicadas() {
    const agora = new Date().toISOString();
    return this.noticias.filter((n) => n.publicada && n.publicada_em && n.publicada_em <= agora)
      .sort((a, b) => b.publicada_em.localeCompare(a.publicada_em) || a.id.localeCompare(b.id));
  }

  #noticiasPublicas({ p_limite: limite = 12, p_antes: antes = null, p_categoria: categoria = null } = {}) {
    const quantas = Math.min(Math.max(Number(limite) || 12, 1), 50);
    return this.#publicadas()
      .filter((n) => (!antes || n.publicada_em < new Date(antes).toISOString()) && (!categoria || n.categoria === categoria))
      .slice(0, quantas)
      .map(({ id, slug, titulo, resumo, imagem, categoria: c, destaque, publicada_em }) => ({ id, slug, titulo, resumo, imagem, categoria: c, destaque, publicada_em }));
  }

  #noticia(slug) {
    const todas = this.#publicadas();
    const n = todas.find((x) => x.slug === String(slug || '').trim().toLowerCase());
    if (!n) return null;
    return {
      id: n.id, slug: n.slug, titulo: n.titulo, resumo: n.resumo, corpo: n.corpo, imagem: n.imagem, categoria: n.categoria,
      destaque: n.destaque, publicada_em: n.publicada_em, actualizada_em: n.updated,
      mais: todas.filter((o) => o.id !== n.id).slice(0, 3)
        .map(({ slug: s, titulo, imagem, categoria, publicada_em }) => ({ slug: s, titulo, imagem, categoria, publicada_em })),
    };
  }

  #calendario({ p_de: de, p_ate: ate } = {}) {
    const desde = de || diaEmAngola();
    const ateA = ate || diaEmAngola(90);
    if (ateA < desde) return erro('O fim do período tem de ser depois do início.');
    const tocam = (e) => e.inicio <= ateA && (e.fim || e.inicio) >= desde;
    const eventos = this.eventos.filter((e) => e.publico && tocam(e))
      .map(({ publico, ...e }) => ({ ...e, origem: 'evento' }));
    const datas = DATAS_DA_ESCOLA.filter(tocam).map((e) => ({ ...e, origem: 'ano' }));
    return {
      status: 200,
      corpo: [...eventos, ...datas].sort((a, b) => a.inicio.localeCompare(b.inicio) || a.hora.localeCompare(b.hora) || a.titulo.localeCompare(b.titulo)),
    };
  }

  /**
   * POST, PATCH e DELETE em /rest/v1/escola_noticias e escola_eventos (o painel «Site da escola»): { status, corpo }
   * com as linhas escritas, ou null para outra tabela. Sem conta, a RLS recusa.
   */
  escrever(metodo, tabela, params, corpo, conta) {
    const lista = { escola_noticias: this.noticias, escola_eventos: this.eventos }[tabela];
    if (!lista) return null;
    if (!conta) return erro('new row violates row-level security policy', 401, '42501');
    const agora = new Date().toISOString();
    const id = String(params.get('id') || '').replace(/^eq\./, '');
    const publicar = (n) => (tabela === 'escola_noticias' && n.publicada && !n.publicada_em ? { ...n, publicada_em: agora } : n);
    if (metodo === 'POST') {
      const novas = (Array.isArray(corpo) ? corpo : [corpo]).map((c, i) => publicar({
        ...(tabela === 'escola_noticias'
          ? { resumo: '', corpo: '', imagem: '', categoria: 'noticia', destaque: false, publicada: false, publicada_em: null }
          : { descricao: '', tipo: 'evento', fim: null, hora: '', local: '', publico: true }),
        ...c, id: uuid(700 + lista.length + i), created: agora, updated: agora,
      }));
      if (tabela === 'escola_noticias' && novas.some((n) => lista.some((x) => x.slug === n.slug))) {
        return erro('duplicate key value violates unique constraint "escola_noticias_slug_key"', 409, '23505');
      }
      lista.push(...novas);
      return { status: 201, corpo: novas };
    }
    const i = lista.findIndex((x) => x.id === id);
    if (metodo === 'PATCH') {
      if (i < 0) return { status: 200, corpo: [] };
      lista[i] = publicar({ ...lista[i], ...corpo, updated: agora });
      return { status: 200, corpo: [lista[i]] };
    }
    if (metodo === 'DELETE') {
      if (i >= 0) lista.splice(i, 1);
      return { status: 200, corpo: [] };
    }
    return null;
  }

  // -------------------------------------------------------------------------------------------------------------
  // A oferta e a pré-inscrição (sem conta)
  // -------------------------------------------------------------------------------------------------------------

  oferta() {
    const linha = (curso_id, disciplina_id, carga_semanal, com_exame = false) => ({
      curso_id, disciplina: NOMES[disciplina_id], sigla: '', carga_semanal, com_exame,
    });
    return {
      escola: 'Colégio Adventista do Huambo',
      pre_inscricoes: {
        abertas: this.configuracao.pre_inscricoes_abertas, texto: this.configuracao.pre_inscricoes_texto,
        ano: { id: IDS.anoSeguinte, nome: '2027/2028', inicio: '2027-09-01', fim: '2028-07-31' },
      },
      classes: [
        { id: IDS.primeira, nome: '1.ª classe', ordem: 2, ciclo: 'primario', nota_maxima: 10, plano: [linha(null, IDS.lp, 7), linha(null, IDS.mat, 7), linha(null, IDS.em, 3)] },
        { id: IDS.setima, nome: '7.ª classe', ordem: 8, ciclo: 'i_ciclo', nota_maxima: 20, plano: [linha(null, IDS.lp, 5, true), linha(null, IDS.mat, 5, true), linha(null, IDS.fis, 3)] },
        {
          id: IDS.decima, nome: '10.ª classe', ordem: 11, ciclo: 'ii_ciclo', nota_maxima: 20,
          plano: [linha(null, IDS.lp, 4), linha(null, IDS.mat, 4), linha(IDS.cfb, IDS.bio, 4, true), linha(IDS.cej, IDS.eco, 4, true)],
        },
      ],
      cursos: [
        {
          id: IDS.cej, nome: 'Ciências Económicas e Jurídicas', sigla: 'CEJ', tipo: 'geral', classe_final: 12,
          descricao: 'Economia, direito e gestão, com a matemática de base.', saidas: 'Economia, Direito, Gestão', vagas: 60,
        },
        {
          id: IDS.cfb, nome: 'Ciências Físicas e Biológicas', sigla: 'CFB', tipo: 'geral', classe_final: 12,
          descricao: 'Biologia, química e física, para quem quer estudar a vida e a saúde.', saidas: 'Medicina, Enfermagem, Engenharias', vagas: 80,
        },
      ],
      campus: [CAMPUS],
      precos: this.configuracao.oferta_mostrar_precos ? [
        { classe_id: IDS.primeira, propina: 25000, taxa_matricula: 15000, taxa_confirmacao: 10000 },
        { classe_id: IDS.setima, propina: 30000, taxa_matricula: 15000, taxa_confirmacao: 10000 },
        { classe_id: IDS.decima, propina: 35000, taxa_matricula: 20000, taxa_confirmacao: 12000 },
      ] : [],
    };
  }

  /**
   * POST /escola/pre-inscricao: a limpeza da Edge Function (a verdadeira, preInscricao.ts) e as regras de
   * `escola_pre_inscrever` que o formulário pode pisar. Devolve { status, corpo }.
   */
  preInscrever(corpo) {
    this.pedidosDePreInscricao.push(corpo);
    const recusa = (message) => ({ status: 400, corpo: { message, status: 400 } });
    if (texto(corpo.website)) return { status: 200, corpo: { message: 'Pré-inscrição recebida.' } };
    const p = limparPreInscricao(corpo);
    if (!this.configuracao.pre_inscricoes_abertas) return recusa('As pré-inscrições estão fechadas de momento.');
    if (p.aluno_nome.length < 3) return recusa('Indique o nome completo do aluno.');
    if (p.encarregado_nome.length < 3) return recusa('Indique o nome do encarregado de educação.');
    if (!/^\+244 9\d{2} \d{3} \d{3}$/.test(p.encarregado_telefone)) return recusa('Telefone do encarregado inválido: 9 algarismos, a começar por 9.');
    if (!p.data_nascimento) return recusa('Indique a data de nascimento do aluno.');
    if (p.tipo === 'transferencia' && p.escola_anterior.length < 3) return recusa('Indique a escola e a classe anteriores.');
    const classe = this.oferta().classes.find((c) => c.id === p.classe_id);
    if (!classe) return recusa('Escolha a classe pretendida.');
    if (classe.ciclo === 'ii_ciclo' && !this.oferta().cursos.some((c) => c.id === p.curso_id)) return recusa('Escolha o curso pretendido.');
    if (!p.consentimento) return recusa('É preciso aceitar o tratamento dos dados.');
    const repetida = this.preInscricoes.some((x) => x.aluno_nome.toLowerCase() === p.aluno_nome.toLowerCase()
      && x.data_nascimento === p.data_nascimento && x.encarregado_telefone === p.encarregado_telefone);
    if (repetida) return recusa('Já existe uma pré-inscrição deste aluno com este telefone. A secretaria vai contactá-lo.');
    const numero = `PI-2027-${String(this.preInscricoes.length + 1).padStart(5, '0')}`;
    this.preInscricoes.push({ ...p, numero, estado: 'pendente' });
    return {
      status: 200,
      corpo: { message: `Pré-inscrição recebida (n.º ${numero}). A secretaria da escola vai contactá-lo pelo telefone indicado.`, numero },
    };
  }

  // -------------------------------------------------------------------------------------------------------------
  // As funções escola_* (POST /rest/v1/rpc/<nome>)
  // -------------------------------------------------------------------------------------------------------------

  /** A resposta de uma função escola_*: { status, corpo }, ou null se a escola falsa não a conhece. */
  rpc(nome, args, conta) {
    this.chamadas.push({ nome, args, conta: conta?.id || null });
    switch (nome) {
      case 'escola_oferta_publica': return { status: 200, corpo: this.oferta() };
      case 'escola_noticias_publicas': return { status: 200, corpo: this.#noticiasPublicas(args) };
      case 'escola_noticia': return { status: 200, corpo: this.#noticia(args.p_slug) };
      case 'escola_calendario_publico': return this.#calendario(args);
      case 'escola_minha_area': return { status: 200, corpo: this.#minhaArea(conta) };
      case 'escola_boletim': return this.#boletim(args.p_matricula, conta);
      case 'escola_horario': return { status: 200, corpo: this.horarios[args.p_turma] || [] };
      case 'escola_pauta': return this.#pauta(args.p_turma, args.p_trimestre, conta);
      case 'escola_lancar_notas': return this.#lancarNotas(args, conta);
      case 'escola_registar_aula': return this.#registarAula(args, conta);
      case 'escola_justificar_falta': return this.#justificarFalta(args, conta);
      case 'escola_portal': return this.#portal(args.p_aluno, conta);
      case 'escola_pedir_justificacao': return this.#pedirJustificacao(args, conta);
      case 'escola_responder_justificacao': return this.#responderJustificacao(args, conta);
      case 'escola_os_meus_avisos': return this.#osMeusAvisos(args, conta);
      case 'escola_sala': return this.#sala(args, conta);
      case 'escola_sala_publicar': return this.#salaPublicar(args, conta);
      case 'escola_sala_arquivar': return this.#salaArquivar(args, conta);
      case 'escola_sala_apagar': return this.#salaApagar(args, conta);
      case 'escola_sala_entregar': return this.#salaEntregar(args, conta);
      case 'escola_sala_corrigir': return this.#salaCorrigir(args, conta);
      case 'escola_sala_entregas': return this.#salaEntregas(args, conta);
      case 'escola_sala_pendentes': return this.#salaPendentes(args, conta);
      default: return null;
    }
  }

  #matriculaActual(alunoId) {
    const m = this.matriculas.find((x) => x.aluno_id === alunoId);
    if (!m) return null;
    const turma = m.turma_id === IDS.turma7A ? { nome: 'A', classe: '7.ª classe' } : { nome: 'B', classe: '1.ª classe' };
    return { id: m.id, turma_id: m.turma_id, turma: turma.nome, classe: turma.classe, ano: '2026/2027' };
  }

  #minhaArea(conta) {
    const area = {
      ano_lectivo: { id: IDS.ano, nome: '2026/2027', inicio: '2026-09-01', fim: '2027-07-31' },
      equipa: { secretaria: false, tesouraria: false, pedagogico: false, direccao: false },
      professor: null, aluno: null, educandos: [],
    };
    if (conta?.id === CONTA_DA_PROFESSORA.id) {
      area.professor = {
        id: IDS.marta, nome: 'Marta Chissola',
        aulas: [{ turma_id: IDS.turma7A, turma: 'A', classe: '7.ª classe', turno: 'manha', disciplina_id: IDS.mat, disciplina: 'Matemática' }],
        direccao_de_turma: [{ turma_id: IDS.turma7A, turma: 'A', classe: '7.ª classe' }],
      };
    }
    if (conta?.id === CONTA_DA_ENCARREGADA.id) {
      area.educandos = [IDS.ana, IDS.pedro].map((id) => {
        const a = this.alunos.find((x) => x.id === id);
        return { ...a, parentesco: 'mae', matricula: this.#matriculaActual(id) };
      });
    }
    return area;
  }

  /** Só a encarregada vê os boletins dos educandos (escola_boletim recusa os outros). */
  #boletim(matriculaId, conta) {
    if (matriculaId === IDS.mAnaPassado && conta?.id === CONTA_DA_ENCARREGADA.id) return { status: 200, corpo: this.#boletimDoAnoPassado() };
    const m = this.matriculas.find((x) => x.id === matriculaId);
    if (!m || conta?.id !== CONTA_DA_ENCARREGADA.id || ![IDS.ana, IDS.pedro].includes(m.aluno_id)) {
      return erro('Sem acesso a este boletim.', 403, '42501');
    }
    const aluno = this.alunos.find((a) => a.id === m.aluno_id);
    if (m.turma_id !== IDS.turma7A) {
      return {
        status: 200,
        corpo: {
          matricula_id: m.id, aluno, turma: { id: m.turma_id, nome: 'B', turno: 'tarde', classe: '1.ª classe', curso: null },
          ano_lectivo: '2026/2027', estado: 'activa', escala: { maxima: 10, minima: 5 }, trimestres_publicados: [],
          disciplinas: [], faltas: { injustificadas: 0, justificadas: 0, atrasos: 0 }, resultado: { situacao: 'incompleto', media: null },
        },
      };
    }
    // Só o 1.º trimestre está publicado: o 2.º, mesmo com notas lançadas, não sai para a família.
    const mt = (disc, t) => {
      const n = this.notas.find((x) => x.matricula_id === m.id && x.disciplina_id === disc && x.trimestre === t);
      return t === 1 && n ? media(n.mac, n.npp, n.npt) : null;
    };
    const faltas = this.aulas.flatMap((a) => a.presencas).filter((p) => p.matricula_id === m.id);
    return {
      status: 200,
      corpo: {
        matricula_id: m.id, aluno, turma: { id: IDS.turma7A, nome: 'A', turno: 'manha', classe: '7.ª classe', curso: null },
        ano_lectivo: '2026/2027', estado: 'activa', escala: { maxima: 20, minima: 10 }, trimestres_publicados: [1],
        disciplinas: this.plano.map((p) => ({
          disciplina_id: p.disciplina_id, disciplina: NOMES[p.disciplina_id], com_exame: p.com_exame,
          mt1: mt(p.disciplina_id, 1), mt2: null, mt3: null, mfd: null, exame: null, cf: null, aprovado: null,
        })),
        faltas: {
          injustificadas: faltas.filter((p) => p.estado === 'falta').length,
          justificadas: faltas.filter((p) => p.estado === 'falta_justificada').length,
          atrasos: faltas.filter((p) => p.estado === 'atraso').length,
        },
        resultado: { situacao: 'incompleto', media: null },
      },
    };
  }

  /** O boletim da Ana na 6.ª classe (2025/2026): o ano fechado, todos os trimestres publicados, transitou. */
  #boletimDoAnoPassado() {
    const linha = (disciplina_id, mt1, mt2, mt3) => {
      const mfd = Math.round(((mt1 + mt2 + mt3) / 3) * 100) / 100;
      return { disciplina_id, disciplina: NOMES[disciplina_id], com_exame: false, mt1, mt2, mt3, mfd, exame: null, cf: Math.round(mfd), aprovado: Math.round(mfd) >= 5 };
    };
    return {
      matricula_id: IDS.mAnaPassado, aluno: this.alunos.find((a) => a.id === IDS.ana),
      turma: { id: 'turma-6a-2025', nome: 'A', turno: 'manha', classe: '6.ª classe', curso: null },
      ano_lectivo: '2025/2026', estado: 'concluida', escala: { maxima: 10, minima: 5 }, trimestres_publicados: [1, 2, 3],
      disciplinas: [linha(IDS.lp, 7, 8, 8), linha(IDS.mat, 6, 7, 8), linha(IDS.emc, 8, 8, 9)],
      faltas: { injustificadas: 2, justificadas: 5, atrasos: 3 },
      resultado: { situacao: 'transita', media: 7.7 },
    };
  }

  /** O portal do aluno (escola_portal): só os educandos da encarregada, com as faltas e os pedidos que há agora. */
  #portal(alunoId, conta) {
    if (conta?.id !== CONTA_DA_ENCARREGADA.id || ![IDS.ana, IDS.pedro].includes(alunoId)) {
      return erro('Sem permissão para ver este aluno.', 403, '42501');
    }
    const aluno = this.alunos.find((a) => a.id === alunoId);
    const m = this.#matriculaActual(alunoId);
    const da7A = m.turma_id === IDS.turma7A;
    const minhas = this.aulas.flatMap((au) => au.presencas.filter((p) => p.matricula_id === m.id).map((p) => ({ ...p, aula: au })));
    const quantas = (lista, estado) => lista.filter((p) => p.estado === estado).length;
    const contas = (lista) => ({ aulas: lista.length, faltas: quantas(lista, 'falta'), justificadas: quantas(lista, 'falta_justificada'), atrasos: quantas(lista, 'atraso') });
    const nomesDasDisciplinas = [...new Set(minhas.map((p) => p.aula.disciplina.nome))].sort((a, b) => a.localeCompare(b, 'pt'));
    const pedido = (p) => {
      const j = this.justificacoes.find((x) => x.aula_id === p.aula.id && x.matricula_id === m.id);
      return j ? { texto: j.texto, estado: j.estado, resposta: j.resposta, pedido_em: j.pedido_em, respondido_em: j.respondido_em } : null;
    };
    const resultadoDeAgora = { situacao: 'incompleto', media: null };
    return {
      status: 200,
      corpo: {
        aluno: { id: aluno.id, nome: aluno.nome, numero_processo: aluno.numero_processo, estado: 'activo' },
        matricula: {
          ...m, estado: 'activa', turno: da7A ? 'manha' : 'tarde', sala: da7A ? '12' : '3', curso: null, ano_activo: true,
          director: da7A ? 'Marta Chissola' : 'Rosa Ngueve',
        },
        professores: da7A
          ? this.plano.map((p) => ({ disciplina: NOMES[p.disciplina_id], professor: this.atribuicoes.find((a) => a.disciplina_id === p.disciplina_id)?.professor.nome || null }))
          : [IDS.lp, IDS.mat, IDS.em].map((d) => ({ disciplina: NOMES[d], professor: 'Rosa Ngueve' })),
        assiduidade: {
          ...contas(minhas),
          por_disciplina: nomesDasDisciplinas.map((disciplina) => ({ disciplina, ...contas(minhas.filter((p) => p.aula.disciplina.nome === disciplina)) })),
          registos: minhas.filter((p) => p.estado !== 'presente')
            .sort((a, b) => b.aula.data.localeCompare(a.aula.data) || b.aula.tempo - a.aula.tempo)
            .map((p) => ({
              aula_id: p.aula.id, data: p.aula.data, tempo: p.aula.tempo, disciplina: p.aula.disciplina.nome, estado: p.estado,
              justificacao: p.justificacao, pedido: pedido(p),
            })),
        },
        percurso: [
          { matricula_id: m.id, ano: '2026/2027', classe: m.classe, turma: m.turma, estado: 'activa', actual: true, resultado: resultadoDeAgora },
          ...(alunoId === IDS.ana ? [{
            matricula_id: IDS.mAnaPassado, ano: '2025/2026', classe: '6.ª classe', turma: 'A', estado: 'concluida', actual: false,
            resultado: { situacao: 'transita', media: 7.7 },
          }] : []),
        ],
        avisos: { recebe: this.recebeAvisos },
      },
    };
  }

  /** O encarregado pede a justificação de uma falta (escola_pedir_justificacao): um pedido recusado volta a esperar. */
  #pedirJustificacao({ p_aula, p_matricula, p_texto }, conta) {
    if (conta?.id !== CONTA_DA_ENCARREGADA.id || ![IDS.mAna, IDS.mPedro].includes(p_matricula)) {
      return erro('Só o encarregado de educação do aluno pede a justificação de uma falta.', 403, '42501');
    }
    const p = this.aulas.find((a) => a.id === p_aula)?.presencas.find((x) => x.matricula_id === p_matricula);
    if (!p) return erro('O aluno não tem esta aula.');
    if (p.estado !== 'falta') return erro('Só uma falta por justificar se pode justificar.');
    const t = String(p_texto ?? '').trim();
    if (t.length < 3) return erro('Escreva o motivo da falta.');
    if (t.length > 300) return erro('O motivo vai até 300 caracteres.');
    const novo = { texto: t, estado: 'pendente', pedido_por: conta.id, pedido_em: new Date().toISOString(), resposta: '', respondido_por: null, respondido_em: null };
    const j = this.justificacoes.find((x) => x.aula_id === p_aula && x.matricula_id === p_matricula);
    if (j) Object.assign(j, novo);
    else this.justificacoes.push({ aula_id: p_aula, matricula_id: p_matricula, ...novo });
    return { status: 200, corpo: { estado: 'pendente' } };
  }

  /** A directora de turma aceita (a falta fica justificada com o motivo) ou recusa (com o porquê) um pedido. */
  #responderJustificacao({ p_aula, p_matricula, p_aceitar, p_resposta = '' }, conta) {
    const au = this.aulas.find((a) => a.id === p_aula);
    if (!au) return erro('Aula não encontrada.');
    if (!this.#daProfessora(au.turma_id, conta)) return erro('Sem permissão: só a secretaria, a área pedagógica ou o director de turma.', 403, '42501');
    const j = this.justificacoes.find((x) => x.aula_id === p_aula && x.matricula_id === p_matricula);
    if (!j) return erro('Não há pedido de justificação para esta falta.');
    if (j.estado !== 'pendente') return erro('Este pedido já teve resposta.');
    const resposta = String(p_resposta ?? '').trim();
    if (!p_aceitar && resposta.length < 3) return erro('Diga porque recusa a justificação.');
    if (resposta.length > 300) return erro('A resposta vai até 300 caracteres.');
    if (p_aceitar) Object.assign(au.presencas.find((x) => x.matricula_id === p_matricula), { estado: 'falta_justificada', justificacao: j.texto });
    Object.assign(j, { estado: p_aceitar ? 'aceite' : 'recusada', resposta, respondido_por: conta.id, respondido_em: new Date().toISOString() });
    return { status: 200, corpo: { estado: j.estado } };
  }

  #osMeusAvisos({ p_recebe }, conta) {
    if (conta?.id !== CONTA_DA_ENCARREGADA.id) return erro('Esta conta não é de um encarregado de educação.', 403, '42501');
    this.recebeAvisos = !!p_recebe;
    return { status: 200, corpo: this.recebeAvisos };
  }

  #daProfessora(turmaId, conta) {
    return conta?.id === CONTA_DA_PROFESSORA.id && turmaId === IDS.turma7A;
  }

  #pauta(turmaId, trimestre, conta) {
    if (!this.#daProfessora(turmaId, conta)) return erro('Sem acesso à pauta desta turma.', 403, '42501');
    const daTurma = this.matriculas.filter((m) => m.turma_id === turmaId)
      .sort((a, b) => a.aluno.nome.localeCompare(b.aluno.nome, 'pt'));
    return {
      status: 200,
      corpo: {
        turma: { id: turmaId, nome: 'A', turno: 'manha', classe: '7.ª classe', ano_lectivo: '2026/2027' },
        trimestre: trimestre ?? null,
        escala: { maxima: 20, minima: 10 },
        disciplinas: this.plano.map((p) => ({ id: p.disciplina_id, nome: NOMES[p.disciplina_id], com_exame: p.com_exame })),
        alunos: daTurma.map((m, i) => ({
          numero: i + 1, matricula_id: m.id, aluno_id: m.aluno_id, nome: m.aluno.nome, numero_processo: m.aluno.numero_processo,
          notas: Object.fromEntries(this.plano.map((p) => {
            if (!trimestre) return [p.disciplina_id, { mfd: null, exame: null, cf: null, aprovado: null }];
            const n = this.notas.find((x) => x.matricula_id === m.id && x.disciplina_id === p.disciplina_id && x.trimestre === trimestre) || {};
            return [p.disciplina_id, { mac: n.mac ?? null, npp: n.npp ?? null, npt: n.npt ?? null, mt: media(n.mac, n.npp, n.npt) }];
          })),
          resultado: trimestre ? null : { situacao: 'incompleto', media: null },
        })),
      },
    };
  }

  #lancarNotas({ p_turma, p_disciplina, p_trimestre, p_notas }, conta) {
    if (!this.#daProfessora(p_turma, conta) || p_disciplina !== IDS.mat) return erro('Só o professor da disciplina lança as notas desta turma.', 403, '42501');
    if (this.trimestres.find((t) => t.numero === p_trimestre)?.estado !== 'aberto') return erro('O trimestre está fechado: as notas já não se mudam.');
    for (const n of p_notas || []) {
      const linha = this.notas.find((x) => x.matricula_id === n.matricula_id && x.disciplina_id === p_disciplina && x.trimestre === p_trimestre);
      const novo = { mac: n.mac, npp: n.npp, npt: n.npt, observacao: n.observacao || '' };
      if (linha) Object.assign(linha, novo);
      else this.notas.push({ matricula_id: n.matricula_id, disciplina_id: p_disciplina, trimestre: p_trimestre, ...novo, matricula: { turma_id: p_turma } });
    }
    return { status: 200, corpo: (p_notas || []).length };
  }

  #registarAula({ p_turma, p_disciplina, p_data, p_tempo, p_sumario, p_presencas }, conta) {
    if (!this.#daProfessora(p_turma, conta) || p_disciplina !== IDS.mat) return erro('Só o professor da disciplina regista as aulas desta turma.', 403, '42501');
    if (texto(p_sumario).length < 3) return erro('Escreva o sumário da aula.');
    const id = uuid(500 + this.aulas.length);
    this.aulas.push({
      id, turma_id: p_turma, disciplina_id: p_disciplina, data: p_data, tempo: p_tempo, sumario: p_sumario,
      disciplina: { id: p_disciplina, nome: NOMES[p_disciplina] },
      presencas: (p_presencas || []).map((p) => ({ matricula_id: p.matricula_id, estado: p.estado, justificacao: '' })),
    });
    return { status: 200, corpo: id };
  }

  #justificarFalta({ p_aula, p_matricula, p_justificacao }, conta) {
    if (conta?.id !== CONTA_DA_PROFESSORA.id) return erro('Só o director de turma justifica faltas.', 403, '42501');
    const p = this.aulas.find((a) => a.id === p_aula)?.presencas.find((x) => x.matricula_id === p_matricula);
    if (!p || p.estado !== 'falta') return erro('Esta falta não existe ou já foi justificada.');
    Object.assign(p, { estado: 'falta_justificada', justificacao: texto(p_justificacao, 300) });
    // Como o gatilho escola_justificacoes_da_presenca: o pedido que estava à espera fica aceite.
    const j = this.justificacoes.find((x) => x.aula_id === p_aula && x.matricula_id === p_matricula && x.estado === 'pendente');
    if (j) Object.assign(j, { estado: 'aceite', respondido_por: conta.id, respondido_em: new Date().toISOString() });
    return { status: 200, corpo: null };
  }

  // -------------------------------------------------------------------------------------------------------------
  // A sala de aula (20261219100000_escola_sala_de_aula)
  // -------------------------------------------------------------------------------------------------------------

  /** A encarregada vê a Ana e o Pedro; a professora, a 7.ª A. */
  #veAluno(alunoId, conta) {
    return conta?.id === CONTA_DA_ENCARREGADA.id && [IDS.ana, IDS.pedro].includes(alunoId);
  }

  #entregaJson(e, prazo) {
    if (!e) return null;
    return {
      ...e,
      atrasada: !!(e.entregue_em && prazo && e.entregue_em > prazo),
      estado: e.corrigido_em ? 'corrigido' : e.entregue_em ? 'entregue' : e.refazer ? 'refazer' : 'rascunho',
    };
  }

  #sala({ p_turma: turmaId, p_aluno: alunoId = null }, conta) {
    const daProfessora = this.#daProfessora(turmaId, conta);
    const doAluno = alunoId && this.#veAluno(alunoId, conta) && this.#matriculaActual(alunoId)?.turma_id === turmaId;
    if (!daProfessora && !doAluno) return erro('Sem acesso a esta turma.', 403, '42501');
    const matricula = alunoId ? this.matriculas.find((m) => m.aluno_id === alunoId && m.turma_id === turmaId) : null;
    const nomes = { [IDS.marta]: 'Marta Chissola', [IDS.domingos]: 'Domingos Sapalo' };
    const activas = this.matriculas.filter((m) => m.turma_id === turmaId && m.estado === 'activa');
    const publicacoes = this.publicacoes.filter((p) => p.turma_id === turmaId)
      .sort((a, b) => Number(b.fixada) - Number(a.fixada) || b.criado.localeCompare(a.criado))
      .map((p) => {
        const daqui = this.entregas.filter((e) => e.publicacao_id === p.id);
        return {
          ...p, disciplina: NOMES[p.disciplina_id], professor: nomes[p.professor_id] || null,
          entrega: matricula && p.tipo === 'trabalho' ? this.#entregaJson(daqui.find((e) => e.matricula_id === matricula.id), p.prazo) : null,
          contas: daProfessora && p.tipo === 'trabalho' ? {
            entregues: daqui.filter((e) => e.entregue_em || e.corrigido_em).length,
            por_corrigir: daqui.filter((e) => e.entregue_em && !e.corrigido_em).length,
            corrigidas: daqui.filter((e) => e.corrigido_em).length,
            atrasadas: daqui.filter((e) => e.entregue_em && p.prazo && e.entregue_em > p.prazo).length,
          } : null,
        };
      });
    return {
      status: 200,
      corpo: { turma_id: turmaId, pode_publicar: daProfessora ? [IDS.mat] : [], alunos: daProfessora ? activas.length : null, publicacoes },
    };
  }

  #salaPublicar({ p_id: id, p_turma: turmaId, p_disciplina: disciplinaId, p_tipo: tipo, p_titulo, p_texto, p_anexos, p_prazo, p_pontos, p_fixada }, conta) {
    const existente = id ? this.publicacoes.find((p) => p.id === id) : null;
    if (id && !existente) return erro('Esta publicação já não existe.', 404, 'P0002');
    const turma = existente?.turma_id || turmaId;
    const disciplina = existente?.disciplina_id || disciplinaId;
    if (!this.#daProfessora(turma, conta) || disciplina !== IDS.mat) return erro('Só o professor desta disciplina nesta turma publica aqui.', 403, '42501');
    if (!['trabalho', 'material', 'aviso'].includes(tipo)) return erro('Escolha se é um trabalho, um material ou um aviso.');
    const titulo = texto(p_titulo, 200);
    if (!titulo) return erro('Escreva o título.');
    const trabalho = tipo === 'trabalho';
    if (trabalho && p_pontos !== null && p_pontos !== undefined && (p_pontos < 1 || p_pontos > 100)) return erro('Os pontos do trabalho vão de 1 a 100.');
    const anexos = (p_anexos || []).map((a) => (a.url ? { nome: a.nome || a.url, url: a.url } : { nome: a.nome, caminho: a.caminho, tamanho: a.tamanho || 0, tipo: a.tipo || '' }));
    if (anexos.some((a) => a.caminho && !a.caminho.startsWith(`${turma}/professor/`))) return erro('Este ficheiro não é desta turma.', 403, '42501');
    const agora = new Date().toISOString();
    const campos = {
      tipo, titulo, texto: texto(p_texto, 8000), anexos, prazo: trabalho ? p_prazo || null : null,
      pontos: trabalho ? p_pontos ?? null : null, fixada: !!p_fixada, actualizado: agora,
    };
    if (existente) {
      Object.assign(existente, campos);
      return { status: 200, corpo: existente.id };
    }
    if (campos.prazo && campos.prazo < agora) return erro('O prazo já passou: escolha uma data futura.');
    const nova = { id: uuid(1150 + this.publicacoes.length), turma_id: turma, disciplina_id: disciplina, professor_id: IDS.marta, arquivada: false, criado: agora, ...campos };
    this.publicacoes.push(nova);
    return { status: 200, corpo: nova.id };
  }

  #salaArquivar({ p_id: id, p_arquivada: arquivada = true }, conta) {
    const p = this.publicacoes.find((x) => x.id === id);
    if (!p) return erro('Esta publicação já não existe.', 404, 'P0002');
    if (!this.#daProfessora(p.turma_id, conta) || p.disciplina_id !== IDS.mat) return erro('Só o professor desta disciplina nesta turma mexe nesta publicação.', 403, '42501');
    p.arquivada = !!arquivada;
    return { status: 200, corpo: null };
  }

  #salaApagar({ p_id: id }, conta) {
    const i = this.publicacoes.findIndex((x) => x.id === id);
    if (i < 0) return erro('Esta publicação já não existe.', 404, 'P0002');
    const p = this.publicacoes[i];
    if (!this.#daProfessora(p.turma_id, conta) || p.disciplina_id !== IDS.mat) return erro('Só o professor desta disciplina nesta turma mexe nesta publicação.', 403, '42501');
    if (this.entregas.some((e) => e.publicacao_id === id && (e.entregue_em || e.corrigido_em))) return erro('Este trabalho já tem entregas: arquive-o em vez de o apagar.', 409, '23503');
    this.publicacoes.splice(i, 1);
    this.entregas = this.entregas.filter((e) => e.publicacao_id !== id);
    return { status: 200, corpo: p.anexos.filter((a) => a.caminho).map((a) => a.caminho) };
  }

  #salaEntregar({ p_publicacao: id, p_aluno: alunoId, p_texto, p_anexos, p_entregar: entregar = true }, conta) {
    const p = this.publicacoes.find((x) => x.id === id);
    if (!p) return erro('Este trabalho já não existe.', 404, 'P0002');
    if (!this.#veAluno(alunoId, conta)) return erro('Só o aluno ou o encarregado entrega este trabalho.', 403, '42501');
    if (p.tipo !== 'trabalho') return erro('Isto não é um trabalho: não tem entrega.');
    if (p.arquivada) return erro('Este trabalho foi arquivado: já não recebe entregas.');
    const m = this.matriculas.find((x) => x.aluno_id === alunoId && x.turma_id === p.turma_id && x.estado === 'activa');
    if (!m) return erro('O aluno já não está matriculado nesta turma.', 403, '42501');
    const t = texto(p_texto, 8000);
    const anexos = (p_anexos || []).map((a) => (a.url ? { nome: a.nome || a.url, url: a.url } : { nome: a.nome, caminho: a.caminho, tamanho: a.tamanho || 0, tipo: a.tipo || '' }));
    if (anexos.some((a) => a.caminho && !a.caminho.startsWith(`${p.turma_id}/alunos/${alunoId}/`))) return erro('Este ficheiro não é desta turma.', 403, '42501');
    if (entregar && !t && !anexos.length) return erro('Escreva a resposta ou junte um ficheiro antes de entregar.');
    let e = this.entregas.find((x) => x.publicacao_id === id && x.matricula_id === m.id);
    if (e?.corrigido_em) return erro('Este trabalho já foi corrigido: fale com o professor para o refazer.');
    const agora = new Date().toISOString();
    if (!e) {
      e = { id: uuid(1250 + this.entregas.length), publicacao_id: id, matricula_id: m.id, aluno_id: alunoId, nota: null, comentario: '', corrigido_em: null, refazer: false };
      this.entregas.push(e);
    }
    Object.assign(e, { texto: t, anexos, entregue_em: entregar ? agora : null, refazer: entregar ? false : e.refazer, actualizado: agora });
    return { status: 200, corpo: this.#entregaJson(e, p.prazo) };
  }

  #salaCorrigir({ p_publicacao: id, p_matricula: matriculaId, p_nota: nota = null, p_comentario, p_refazer: refazer = false }, conta) {
    const p = this.publicacoes.find((x) => x.id === id);
    if (!p) return erro('Este trabalho já não existe.', 404, 'P0002');
    if (!this.#daProfessora(p.turma_id, conta) || p.disciplina_id !== IDS.mat) return erro('Só o professor desta disciplina nesta turma corrige este trabalho.', 403, '42501');
    const m = this.matriculas.find((x) => x.id === matriculaId && x.turma_id === p.turma_id);
    if (!m) return erro('Este aluno não é desta turma.');
    const comentario = texto(p_comentario, 2000);
    if (refazer && !comentario) return erro('Diga ao aluno o que há a refazer.');
    if (!refazer && p.pontos && (nota === null || nota < 0 || nota > p.pontos)) return erro(`A nota vai de 0 a ${p.pontos}.`);
    if (!refazer && !p.pontos && nota !== null) return erro('Este trabalho não tem pontos: corrija só com o comentário.');
    const agora = new Date().toISOString();
    let e = this.entregas.find((x) => x.publicacao_id === id && x.matricula_id === m.id);
    if (!e) {
      e = { id: uuid(1250 + this.entregas.length), publicacao_id: id, matricula_id: m.id, aluno_id: m.aluno_id, texto: '', anexos: [], entregue_em: null };
      this.entregas.push(e);
    }
    if (refazer) Object.assign(e, { entregue_em: null, nota: null, corrigido_em: null, comentario, refazer: true, actualizado: agora });
    else Object.assign(e, { nota: nota === null ? null : Math.round(nota * 10) / 10, comentario, corrigido_em: agora, refazer: false, actualizado: agora });
    return { status: 200, corpo: this.#entregaJson(e, p.prazo) };
  }

  #salaEntregas({ p_publicacao: id }, conta) {
    const p = this.publicacoes.find((x) => x.id === id);
    if (!p) return erro('Este trabalho já não existe.', 404, 'P0002');
    if (!this.#daProfessora(p.turma_id, conta)) return erro('Só os professores da turma vêem as entregas.', 403, '42501');
    const linhas = this.matriculas.filter((m) => m.turma_id === p.turma_id && m.estado === 'activa')
      .sort((a, b) => a.aluno.nome.localeCompare(b.aluno.nome, 'pt'))
      .map((m) => ({
        matricula_id: m.id, aluno_id: m.aluno_id, nome: m.aluno.nome, numero_processo: m.aluno.numero_processo,
        entrega: this.#entregaJson(this.entregas.find((e) => e.publicacao_id === id && e.matricula_id === m.id), p.prazo),
      }));
    return { status: 200, corpo: linhas };
  }

  #salaPendentes({ p_aluno: alunoId }, conta) {
    if (!this.#veAluno(alunoId, conta)) return erro('Sem acesso a este aluno.', 403, '42501');
    const m = this.matriculas.find((x) => x.aluno_id === alunoId && x.estado === 'activa');
    if (!m) return { status: 200, corpo: [] };
    const agora = new Date().toISOString();
    const corpo = this.publicacoes
      .filter((p) => p.turma_id === m.turma_id && p.tipo === 'trabalho' && !p.arquivada)
      .filter((p) => {
        const e = this.entregas.find((x) => x.publicacao_id === p.id && x.matricula_id === m.id);
        return !e || (!e.entregue_em && !e.corrigido_em);
      })
      .sort((a, b) => String(a.prazo || '9').localeCompare(String(b.prazo || '9')))
      .map((p) => ({
        id: p.id, titulo: p.titulo, disciplina: NOMES[p.disciplina_id], prazo: p.prazo, pontos: p.pontos,
        atrasado: !!(p.prazo && p.prazo < agora),
        refazer: !!this.entregas.find((x) => x.publicacao_id === p.id && x.matricula_id === m.id)?.refazer,
      }));
    return { status: 200, corpo };
  }
}
