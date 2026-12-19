// Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).

/**
 * As exportações e as impressões das listas do painel da escola (docs/GESTAO-ESCOLAR.md §22). Cada lista vira uma ou
 * mais «folhas»:
 *
 *   { nome, titulo, subtitulo, deitada, colunas: [{ titulo, largura, tipo }], linhas: [[…]], rodape: [[…]] }
 *
 * que saem em Excel (o título, a escola e a data em cima; os Kz com o formato de dinheiro; uma folha do livro por
 * folha), em CSV (só o cabeçalho e os dados da primeira, para outros programas) ou impressas em A4 (FolhaImpressa, em
 * escolaUi). As linhas trazem os valores em bruto, números para os tipos «numero», «nota» e «kz» e texto para o resto:
 * cada saída formata-os à sua maneira. O `rodape` são as linhas dos totais (a negrito).
 */
import { buildXlsx, toCsv } from '@/painel-vendas/exportar';
import { csvSafeText } from '@/lib/orderExport';
import {
  DIAS_DA_SEMANA, ESTADOS_DA_MATRICULA, ESTADOS_DO_ALUNO, METODOS_DE_PAGAMENTO, SITUACOES, TIPOS_DE_MATRICULA, TIPOS_DE_SALA, TURNOS,
  formatarNota, hojeEmAngola, kz, nomeDaTurma, siglaDaDisciplina, tituloDaPauta, totaisDaCaixa,
} from '@/lib/escola';
import { MOTIVOS, regrasDoJson, resumoDasRegras } from '@/lib/motorDeAvaliacao';

const col = (titulo, largura = 14, tipo = 'texto') => ({ titulo, largura, tipo });
const numero = (v) => (v === null || v === undefined || v === '' || !Number.isFinite(Number(v)) ? null : Number(v));
const tipoCurto = (tipo) => (TIPOS_DE_MATRICULA[tipo] || tipo || '').split(' (')[0];

/** «2026-12-07» → «07/12/2026»; vazio fica vazio. */
export const dataCurta = (iso) => (iso ? String(iso).slice(0, 10).split('-').reverse().join('/') : '');

/** A hora de Angola (UTC+1) de um instante: «09:30». */
export const horaEmAngola = (instante) => (instante ? new Date(new Date(instante).getTime() + 3_600_000).toISOString().slice(11, 16) : '');

/** O momento, na hora de Angola: «07/12/2026 às 09:30». */
export const momento = (agora = new Date()) => `${dataCurta(hojeEmAngola(agora))} às ${horaEmAngola(agora)}`;

/** Um valor de uma linha como aparece na impressão: «15 000 Kz», «12,5», «1 234». */
export function formatarCelula(valor, tipo = 'texto') {
  if (valor === null || valor === undefined || valor === '') return '';
  if (tipo === 'kz') return kz(valor);
  if (tipo === 'nota') return formatarNota(valor);
  if (tipo === 'numero') return Number(valor).toLocaleString('pt-AO', { maximumFractionDigits: 2 });
  return String(valor);
}

/** O nome do ficheiro: «Alunos de 2026/2027» → «alunos-de-2026-2027-2026-12-07.xlsx» (a data de Angola). */
export function nomeDoFicheiro(base, extensao, agora = new Date()) {
  const slug = String(base || 'lista').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'lista';
  return `${slug}-${hojeEmAngola(agora)}.${extensao}`;
}

/** Os nomes das folhas do livro: sem os caracteres que o Excel recusa, até 31, e sem repetir (sem olhar a maiúsculas). */
function nomesDasFolhas(folhas) {
  const usados = new Set();
  return folhas.map((f, i) => {
    const base = String(f.nome || f.titulo || `Folha ${i + 1}`).replace(/[[\]:*?/\\]/g, ' ').replace(/^'+|'+$/g, '').trim().slice(0, 31) || `Folha ${i + 1}`;
    let nome = base;
    for (let n = 2; usados.has(nome.toLowerCase()); n += 1) nome = `${base.slice(0, 31 - String(n).length - 3)} (${n})`;
    usados.add(nome.toLowerCase());
    return nome;
  });
}

const celula = (valor, tipo) => {
  if (tipo === 'kz' || tipo === 'numero' || tipo === 'nota') {
    const n = numero(valor);
    return n === null ? (typeof valor === 'string' ? valor : '') : n;
  }
  return valor === null || valor === undefined ? '' : String(valor);
};
const linhaComTipos = (folha) => (l) => l.map((v, i) => celula(v, folha.colunas[i]?.tipo));

/**
 * O livro Excel das folhas, com o título (a negrito), a escola, o subtítulo e a data da exportação por cima do
 * cabeçalho. Devolve um Blob.
 */
export function paraXlsx(folhas, { escola = '', agora = new Date() } = {}) {
  const lista = [].concat(folhas).filter(Boolean);
  const nomes = nomesDasFolhas(lista);
  const quando = `exportado em ${momento(agora)}`;
  return buildXlsx(lista.map((f, i) => {
    const comTipos = linhaComTipos(f);
    const rodape = f.rodape || [];
    const rows = [
      [f.titulo || f.nome],
      [[escola, f.subtitulo, quando].filter(Boolean).join(' · ')],
      [],
      f.colunas.map((c) => c.titulo),
      ...f.linhas.map(comTipos),
      ...rodape.map(comTipos),
    ];
    const primeiroRodape = 4 + f.linhas.length;
    return {
      name: nomes[i],
      rows,
      money: f.colunas.flatMap((c, j) => (c.tipo === 'kz' ? [j] : [])),
      widths: f.colunas.map((c) => c.largura || 14),
      boldRows: [3, ...rodape.map((_, j) => primeiroRodape + j)],
    };
  }));
}

/** O CSV da primeira folha (o cabeçalho, os dados e os totais), com «;» e vírgula decimal, como o Excel de cá o lê. */
export function paraCsv(folhas) {
  const f = [].concat(folhas).filter(Boolean)[0];
  if (!f) return toCsv([]);
  const seguro = (l) => l.map((v) => (typeof v === 'string' ? csvSafeText(v) : v));
  const comTipos = linhaComTipos(f);
  return toCsv([seguro(f.colunas.map((c) => c.titulo)), ...f.linhas.map((l) => seguro(comTipos(l))), ...(f.rodape || []).map((l) => seguro(comTipos(l)))]);
}

/** Descarrega um Blob (ou texto) com o nome dado, pelo navegador. */
export function descarregar(conteudo, nome) {
  const blob = conteudo instanceof Blob ? conteudo : new Blob([conteudo], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = nome;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

// ---------------------------------------------------------------------------------------------------------------
// As folhas de cada lista
// ---------------------------------------------------------------------------------------------------------------

const labelDe = (mapa, k) => mapa[k]?.label || k || '';

/**
 * Os alunos (a lista filtrada da vista «Alunos»), com a turma do ano e o encarregado principal.
 * `matriculas` é { [aluno_id]: { turma_id } }, `turmaPorId` um Map, `encarregados` { [aluno_id]: { nome, telefone } }.
 */
export function folhaDosAlunos({ alunos = [], matriculas = {}, turmaPorId = new Map(), encarregados = {}, ano = null, filtro = '' }) {
  const turma = ano ? `Turma em ${ano.nome}` : 'Turma';
  return {
    nome: 'Alunos',
    titulo: ano ? `Alunos — ${ano.nome}` : 'Alunos',
    subtitulo: [filtro, `${alunos.length} ${alunos.length === 1 ? 'aluno' : 'alunos'}`].filter(Boolean).join(' · '),
    deitada: true,
    colunas: [
      col('N.º', 6, 'numero'), col('Processo', 12), col('Nome', 34), col('Sexo', 6), col('Nascimento', 12), col('BI / documento', 16),
      col(turma, 20), col('Estado', 12), col('Encarregado', 28), col('Telefone do encarregado', 18), col('Telefone do aluno', 18),
      col('Email', 28),
    ],
    linhas: alunos.map((a, i) => {
      const m = matriculas[a.id];
      const t = m && turmaPorId.get(m.turma_id);
      const e = encarregados[a.id];
      return [
        i + 1, a.numero_processo, a.nome, a.sexo || '', dataCurta(a.data_nascimento), a.documento || '', t ? nomeDaTurma(t) : '',
        labelDe(ESTADOS_DO_ALUNO, a.estado), e?.nome || '', e?.telefone || '', a.telefone || '', a.email || '',
      ];
    }),
  };
}

/** As matrículas (a lista filtrada da vista «Matrículas»). */
export function folhaDasMatriculas({ matriculas = [], turmaPorId = new Map(), ano = null, filtro = '' }) {
  return {
    nome: 'Matrículas',
    titulo: ano ? `Matrículas — ${ano.nome}` : 'Matrículas',
    subtitulo: [filtro, `${matriculas.length} ${matriculas.length === 1 ? 'matrícula' : 'matrículas'}`].filter(Boolean).join(' · '),
    deitada: true,
    colunas: [
      col('N.º', 6, 'numero'), col('Processo', 12), col('Aluno', 34), col('Turma', 20), col('Tipo', 14), col('Data', 12),
      col('Desconto (%)', 12, 'numero'), col('Estado', 12),
    ],
    linhas: matriculas.map((m, i) => {
      const t = turmaPorId.get(m.turma_id);
      return [
        i + 1, m.aluno?.numero_processo || '', m.aluno?.nome || '', t ? nomeDaTurma(t) : '', tipoCurto(m.tipo), dataCurta(m.data),
        numero(m.desconto_percentagem) || null, labelDe(ESTADOS_DA_MATRICULA, m.estado),
      ];
    }),
  };
}

/** As turmas do ano, com os alunos, os lugares e o director de turma; os totais em baixo. */
export function folhaDasTurmas({ turmas = [], ano = null }) {
  const soma = (k) => turmas.reduce((s, t) => s + Number(t[k] || 0), 0);
  const alunos = soma('alunos');
  const lugares = soma('capacidade');
  return {
    nome: 'Turmas',
    titulo: ano ? `Turmas — ${ano.nome}` : 'Turmas',
    subtitulo: `${turmas.length} ${turmas.length === 1 ? 'turma' : 'turmas'}`,
    colunas: [
      col('Turma', 22), col('Curso', 26), col('Sala', 12), col('Alunos', 8, 'numero'), col('Lugares', 8, 'numero'),
      col('Livres', 8, 'numero'), col('Director de turma', 28),
    ],
    linhas: turmas.map((t) => [
      nomeDaTurma(t), t.curso?.nome || '', t.sala || '', Number(t.alunos || 0), Number(t.capacidade || 0),
      Math.max(0, Number(t.capacidade || 0) - Number(t.alunos || 0)), t.director?.nome || '',
    ]),
    rodape: [['Total', '', '', alunos, lugares, Math.max(0, lugares - alunos), '']],
  };
}

/**
 * A lista nominal de uma turma: `alunos` são { nome, numero_processo, sexo, data_nascimento, estado } (o que devolve
 * alunosDaTurma, ou as matrículas com o aluno), por ordem alfabética.
 */
export function folhaDaTurma({ turma, alunos = [], ano = null }) {
  const nome = nomeDaTurma(turma);
  const ordenados = [...alunos].sort((a, b) => String(a.nome).localeCompare(String(b.nome), 'pt'));
  return {
    nome: `${turma?.classe?.nome || turma?.classe || ''} ${turma?.nome || ''}${TURNOS[turma?.turno] ? ` ${TURNOS[turma.turno]}` : ''}`.trim() || 'Turma',
    titulo: `Lista nominal — ${nome}${ano ? ` (${ano.nome})` : ''}`,
    subtitulo: [
      turma?.director?.nome && `Director(a) de turma: ${turma.director.nome}`,
      turma?.sala && `Sala ${turma.sala}`,
      `${ordenados.length} ${ordenados.length === 1 ? 'aluno' : 'alunos'}`,
    ].filter(Boolean).join(' · '),
    colunas: [col('N.º', 6, 'numero'), col('Processo', 12), col('Nome', 36), col('Sexo', 6), col('Nascimento', 12), col('Matrícula', 12)],
    linhas: ordenados.map((a, i) => [
      i + 1, a.numero_processo || '', a.nome || '', a.sexo || '', dataCurta(a.data_nascimento), labelDe(ESTADOS_DA_MATRICULA, a.estado),
    ]),
  };
}

/**
 * O livro das turmas: a lista das turmas e a lista nominal de cada uma. `matriculas` são as do ano com o aluno
 * (matriculasDoAnoComAlunos); as anuladas ficam de fora.
 */
export function folhasDasTurmas({ turmas = [], matriculas = [], ano = null }) {
  const porTurma = new Map();
  for (const m of matriculas) {
    if (m.estado === 'anulada') continue;
    const l = porTurma.get(m.turma_id) || [];
    l.push({ ...m.aluno, estado: m.estado });
    porTurma.set(m.turma_id, l);
  }
  return [folhaDasTurmas({ turmas, ano }), ...turmas.map((t) => folhaDaTurma({ turma: t, alunos: porTurma.get(t.id) || [], ano }))];
}

/**
 * A pauta (o que devolve escola_pauta) em três folhas: a pauta como no papel (a MT, ou a CF com a média e a situação),
 * o detalhe por disciplina (MAC, NPP e NPT; ou MFD, exame, recurso e faltas) e a legenda das siglas com as regras.
 */
export function folhasDaPauta(pauta) {
  const { turma, trimestre, escala, disciplinas = [], alunos = [] } = pauta;
  const minima = Number(escala?.minima ?? 10);
  const titulo = tituloDaPauta(pauta);
  const subtitulo = [TURNOS[turma.turno], `escala 0–${escala?.maxima ?? 20}`, `positiva a partir de ${formatarNota(minima)}`].filter(Boolean).join(' · ');
  const siglas = disciplinas.map((d) => siglaDaDisciplina(d.nome));
  const siglaDe = (id) => siglas[disciplinas.findIndex((d) => d.id === id)] || '';
  const nota = (a, d) => a.notas?.[d.id] || {};

  const pautaFolha = {
    nome: trimestre ? `${trimestre}.º trimestre` : 'Pauta final',
    titulo,
    subtitulo,
    deitada: true,
    colunas: [
      col('N.º', 6, 'numero'), col('Nome', 34), ...siglas.map((s) => col(s, 7, 'nota')),
      ...(trimestre ? [] : [col('Média', 8, 'nota'), col('Situação', 16), col('Motivo', 30), col('Recurso a', 16)]),
    ],
    linhas: alunos.map((a) => [
      a.numero, a.nome, ...disciplinas.map((d) => numero(trimestre ? nota(a, d).mt : nota(a, d).cf)),
      ...(trimestre ? [] : [
        numero(a.resultado?.media), labelDe(SITUACOES, a.resultado?.situacao), MOTIVOS[a.resultado?.motivo] || '',
        Array.isArray(a.resultado?.recurso) ? a.resultado.recurso.map(siglaDe).join(', ') : '',
      ]),
    ]),
  };

  const detalhe = {
    nome: 'Por disciplina',
    titulo: `${titulo}: por disciplina`,
    subtitulo,
    colunas: trimestre
      ? [col('N.º', 6, 'numero'), col('Nome', 34), col('Disciplina', 28), col('MAC', 7, 'nota'), col('NPP', 7, 'nota'), col('NPT', 7, 'nota'), col('MT', 7, 'nota')]
      : [
        col('N.º', 6, 'numero'), col('Nome', 34), col('Disciplina', 28), col('MFD', 7, 'nota'), col('Exame', 7, 'nota'),
        col('CF antes do recurso', 10, 'nota'), col('Recurso', 8, 'nota'), col('CF', 7, 'nota'), col('Faltas', 7, 'numero'), col('Faltas a mais', 8),
      ],
    linhas: alunos.flatMap((a) => disciplinas.map((d) => {
      const n = nota(a, d);
      return trimestre
        ? [a.numero, a.nome, d.nome, numero(n.mac), numero(n.npp), numero(n.npt), numero(n.mt)]
        : [
          a.numero, a.nome, d.nome, numero(n.mfd), d.com_exame ? numero(n.exame) : null, n.recurso != null ? numero(n.cf_antes) : null,
          numero(n.recurso), numero(n.cf), numero(n.faltas), n.faltas_a_mais ? 'Sim' : '',
        ];
    })),
  };

  const legenda = {
    nome: 'Disciplinas',
    titulo: `Disciplinas — ${turma.classe} ${turma.nome} (${turma.ano_lectivo})`,
    subtitulo: pauta.regras ? `Regras de avaliação: ${resumoDasRegras(regrasDoJson(pauta.regras))}` : '',
    colunas: [col('Sigla', 8), col('Disciplina', 34), col('Com exame', 10)],
    linhas: disciplinas.map((d, i) => [siglas[i], d.nome, d.com_exame ? 'Sim' : '']),
  };
  return [pautaFolha, detalhe, legenda];
}

/**
 * O mapa das cargas horárias do ano (o que devolve escola_cargas_horarias) em quatro folhas: as turmas (os tempos do
 * plano contra os do horário), cada disciplina de cada turma com o professor, os professores (os tempos dados contra a
 * carga máxima) e as salas (a ocupação e as turmas que não cabem).
 */
export function folhasDasCargas({ turmas = [], professores = [], salas = [], ano = null }) {
  const doAno = ano ? ` — ${ano.nome}` : '';
  const nomeT = (t) => `${t.nome}${TURNOS[t.turno] ? ` · ${TURNOS[t.turno]}` : ''}`;
  const maximo = (p) => Number(p.carga_maxima || 0);
  return [
    {
      nome: 'Turmas',
      titulo: `Cargas horárias${doAno}: turmas`,
      subtitulo: `${turmas.length} ${turmas.length === 1 ? 'turma' : 'turmas'} · tempos por semana`,
      colunas: [
        col('Turma', 24), col('Curso', 24), col('Sala', 12), col('Alunos', 8, 'numero'), col('Lugares', 8, 'numero'),
        col('Tempos do plano', 10, 'numero'), col('No horário', 10, 'numero'), col('Por marcar', 10, 'numero'), col('Sem professor', 10, 'numero'),
      ],
      linhas: turmas.map((t) => [
        nomeT(t), t.curso || '', t.sala || '', numero(t.alunos), numero(t.capacidade), numero(t.carga), numero(t.marcados),
        Math.max(0, Number(t.carga || 0) - Number(t.marcados || 0)), Number(t.sem_professor || 0),
      ]),
    },
    {
      nome: 'Disciplinas',
      titulo: `Cargas horárias${doAno}: disciplinas de cada turma`,
      colunas: [col('Turma', 24), col('Disciplina', 30), col('Tempos', 8, 'numero'), col('No horário', 10, 'numero'), col('Professor', 30)],
      linhas: turmas.flatMap((t) => (t.disciplinas || []).map((d) => [nomeT(t), d.nome, numero(d.carga), numero(d.marcados), d.professor || 'sem professor'])),
    },
    {
      nome: 'Professores',
      titulo: `Cargas horárias${doAno}: professores`,
      subtitulo: 'Carga máxima 0: sem limite',
      colunas: [
        col('Professor', 30), col('Activo', 8), col('Turmas', 8, 'numero'), col('Disciplinas', 40), col('Tempos dados', 10, 'numero'),
        col('No horário', 10, 'numero'), col('Carga máxima', 10, 'numero'), col('A mais', 8, 'numero'),
      ],
      linhas: professores.map((p) => [
        p.nome, p.activo === false ? 'Não' : 'Sim', numero(p.turmas), (p.disciplinas || []).join(', '), numero(p.atribuida), numero(p.marcados),
        maximo(p), maximo(p) > 0 && Number(p.atribuida) > maximo(p) ? Number(p.atribuida) - maximo(p) : null,
      ]),
    },
    {
      nome: 'Salas',
      titulo: `Cargas horárias${doAno}: salas`,
      colunas: [col('Sala', 18), col('Tipo', 18), col('Lugares', 8, 'numero'), col('Tempos/semana', 10, 'numero'), col('Turmas', 50)],
      linhas: salas.map((s) => [
        s.nome, TIPOS_DE_SALA[s.tipo] || s.tipo || '', numero(s.capacidade), numero(s.ocupados),
        (s.turmas || []).map((t) => `${t.nome}${t.nao_cabe ? ' (não cabe)' : ''}`).join(', '),
      ]),
    },
  ];
}

/**
 * O horário de uma turma (o que devolve escola_horario) em grelha, como se afixa na sala: uma linha por tempo, uma
 * coluna por dia, a disciplina com o professor (e a sala, quando não é a da turma).
 */
export function folhaDoHorario({ turma, horario = [], ano = null }) {
  const dias = Object.keys(DIAS_DA_SEMANA).map(Number)
    .filter((d) => d <= 5 || horario.some((h) => Number(h.dia_semana) === d));
  const tempos = [...new Set(horario.map((h) => `${h.inicio}–${h.fim}`))].sort();
  const sala = turma?.sala || '';
  const celulaDe = (d, t) => horario
    .filter((h) => Number(h.dia_semana) === d && `${h.inicio}–${h.fim}` === t)
    .map((h) => [h.disciplina, h.professor && `(${h.professor})`, h.sala && h.sala !== sala && `· Sala ${h.sala}`].filter(Boolean).join(' '))
    .join(' / ');
  return {
    nome: 'Horário',
    titulo: `Horário — ${nomeDaTurma(turma)}${ano ? ` (${ano.nome})` : ''}`,
    subtitulo: [sala && `Sala ${sala}`, turma?.director?.nome && `Director(a) de turma: ${turma.director.nome}`].filter(Boolean).join(' · '),
    deitada: true,
    colunas: [col('Tempo', 12), ...dias.map((d) => col(DIAS_DA_SEMANA[d], 26))],
    linhas: tempos.map((t) => [t, ...dias.map((d) => celulaDe(d, t))]),
  };
}

/**
 * Os devedores (a lista da tesouraria: { aluno, total, vencido, quantas, desde } por aluno), com o encarregado
 * principal para se lhe telefonar, e os totais.
 */
export function folhaDosDevedores({ devedores = [], encarregados = {}, soVencidas = false, hoje = hojeEmAngola() }) {
  const soma = (k) => Math.round(devedores.reduce((s, a) => s + Number(a[k] || 0), 0) * 100) / 100;
  return {
    nome: 'Devedores',
    titulo: 'Devedores',
    subtitulo: [soVencidas ? 'Só com dívida vencida' : 'Todas as dívidas', `situação a ${dataCurta(hoje)}`, `${devedores.length} ${devedores.length === 1 ? 'aluno' : 'alunos'}`].join(' · '),
    deitada: true,
    colunas: [
      col('N.º', 6, 'numero'), col('Aluno', 32), col('Processo', 12), col('Encarregado', 28), col('Telefone', 18),
      col('Vencido', 14, 'kz'), col('Total em dívida', 14, 'kz'), col('Cobranças', 10, 'numero'), col('Desde', 12),
    ],
    linhas: devedores.map((a, i) => {
      const e = encarregados[a.id];
      return [i + 1, a.aluno?.nome || '', a.aluno?.numero_processo || '', e?.nome || '', e?.telefone || '', a.vencido, a.total, a.quantas, dataCurta(a.desde)];
    }),
    rodape: [['', 'Total', '', '', '', soma('vencido'), soma('total'), soma('quantas'), '']],
  };
}

/** A caixa de um dia: os recibos pela ordem em que entraram, o total (sem os anulados) e o total de cada forma. */
export function folhaDaCaixa({ recibos = [], dia }) {
  const totais = totaisDaCaixa(recibos);
  const anulados = recibos.filter((r) => r.anulado).length;
  const ordenados = [...recibos].sort((a, b) => String(a.recebido_em).localeCompare(String(b.recebido_em)));
  return {
    nome: `Caixa ${dataCurta(dia).replace(/\//g, '-')}`,
    titulo: `Caixa do dia ${dataCurta(dia)}`,
    subtitulo: [`${totais.quantos} ${totais.quantos === 1 ? 'recibo' : 'recibos'}`, anulados && `${anulados} ${anulados === 1 ? 'anulado' : 'anulados'} (fora do total)`].filter(Boolean).join(' · '),
    colunas: [
      col('Hora', 8), col('Recibo', 18), col('Aluno', 32), col('Processo', 12), col('Forma', 18), col('Referência', 18),
      col('Valor', 14, 'kz'), col('Estado', 12),
    ],
    linhas: ordenados.map((r) => [
      horaEmAngola(r.recebido_em), r.recibo, r.aluno?.nome || '', r.aluno?.numero_processo || '',
      `${METODOS_DE_PAGAMENTO[r.metodo] || r.metodo || ''}${r.origem === 'kangest' ? ' · KanGest' : ''}`, r.referencia || '',
      Number(r.valor || 0), r.anulado ? 'Anulado' : '',
    ]),
    rodape: [
      ['', '', 'Total do dia', '', '', '', totais.total, ''],
      ...Object.entries(totais.porMetodo).map(([m, v]) => ['', '', METODOS_DE_PAGAMENTO[m] || m, '', '', '', v, '']),
    ],
  };
}
