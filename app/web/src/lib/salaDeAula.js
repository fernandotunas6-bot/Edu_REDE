// Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).

/**
 * A sala de aula em «A minha escola» (Fase D, migração 20261219100000_escola_sala_de_aula, docs/GESTAO-ESCOLAR.md §21):
 * o que os ecrãs mostram dos trabalhos, dos materiais e dos avisos, e das entregas. As regras (quem publica, quem
 * entrega, a nota até aos pontos) estão na base de dados; aqui só se escreve e se arruma.
 */

export const TIPOS_DE_PUBLICACAO = {
  trabalho: { label: 'Trabalho', plural: 'Trabalhos', novo: 'Novo trabalho' },
  material: { label: 'Material', plural: 'Materiais', novo: 'Novo material' },
  aviso: { label: 'Aviso', plural: 'Avisos', novo: 'Novo aviso' },
};

/** Os estados de uma entrega, como o aluno e o professor os vêem (tom das Pill do painel). */
export const ESTADOS_DA_ENTREGA = {
  por_entregar: { label: 'Por entregar', tone: 'muted' },
  atrasado: { label: 'Atrasado', tone: 'red' },
  rascunho: { label: 'Rascunho guardado', tone: 'muted' },
  refazer: { label: 'A refazer', tone: 'amber' },
  entregue: { label: 'Entregue', tone: 'blue' },
  entregue_tarde: { label: 'Entregue com atraso', tone: 'amber' },
  corrigido: { label: 'Corrigido', tone: 'green' },
};

/** O tamanho máximo de um ficheiro (o do bucket sala-de-aula) e os tipos que entram. */
export const TAMANHO_MAXIMO = 25 * 1024 * 1024;
export const TIPOS_DE_FICHEIRO = [
  'application/pdf', 'text/plain',
  'image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/heic',
  'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-powerpoint', 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'application/vnd.oasis.opendocument.text', 'application/vnd.oasis.opendocument.spreadsheet',
  'application/vnd.oasis.opendocument.presentation',
  'audio/mpeg', 'audio/mp4', 'audio/ogg', 'audio/wav', 'video/mp4',
];
/** Para o `accept` do campo de ficheiros (os telemóveis escolhem melhor com as extensões). */
export const ACEITA = '.pdf,.txt,.jpg,.jpeg,.png,.webp,.gif,.heic,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.odt,.ods,.odp,.mp3,.m4a,.ogg,.wav,.mp4';
export const MAXIMO_DE_ANEXOS = 10;

const EXTENSOES = {
  pdf: 'application/pdf', txt: 'text/plain', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp',
  gif: 'image/gif', heic: 'image/heic', doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', xls: 'application/vnd.ms-excel',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', ppt: 'application/vnd.ms-powerpoint',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  odt: 'application/vnd.oasis.opendocument.text', ods: 'application/vnd.oasis.opendocument.spreadsheet',
  odp: 'application/vnd.oasis.opendocument.presentation', mp3: 'audio/mpeg', m4a: 'audio/mp4', ogg: 'audio/ogg',
  wav: 'audio/wav', mp4: 'video/mp4',
};

/** O tipo do ficheiro: o que o navegador diz ou, se não diz (acontece no Android), pela extensão. */
export function tipoDoFicheiro(ficheiro) {
  const t = String(ficheiro?.type || '').toLowerCase();
  if (t) return t;
  const ext = String(ficheiro?.name || '').split('.').pop().toLowerCase();
  return EXTENSOES[ext] || '';
}

/** O que impede um ficheiro de entrar (texto para o utilizador), ou '' se pode. */
export function problemaDoFicheiro(ficheiro) {
  if (!ficheiro) return 'Escolha um ficheiro.';
  if (!TIPOS_DE_FICHEIRO.includes(tipoDoFicheiro(ficheiro))) {
    return `«${ficheiro.name}» não é de um tipo aceite (PDF, Word, Excel, PowerPoint, imagens, áudio ou vídeo MP4).`;
  }
  if (ficheiro.size > TAMANHO_MAXIMO) return `«${ficheiro.name}» tem mais de 25 MB.`;
  if (!ficheiro.size) return `«${ficheiro.name}» está vazio.`;
  return '';
}

/** Um nome de ficheiro que serve de caminho no Storage: sem acentos, espaços nem barras, até 80 caracteres. */
export function nomeSeguro(nome) {
  const s = String(nome || '').split(/[\\/]/).pop().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const ponto = s.lastIndexOf('.');
  const base = (ponto > 0 ? s.slice(0, ponto) : s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'ficheiro';
  const ext = ponto > 0 ? s.slice(ponto + 1).toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 8) : '';
  return ext ? `${base}.${ext}` : base;
}

/**
 * Onde o ficheiro fica no bucket: <turma>/professor/<marca>-<nome> (do professor) ou <turma>/alunos/<aluno>/<marca>-<nome>
 * (do aluno). A marca (tempo e acaso) não deixa dois ficheiros com o mesmo nome pisarem-se.
 */
export function caminhoDoFicheiro({ turmaId, alunoId = null, nome, agora = Date.now(), acaso = Math.random() }) {
  const marca = `${Number(agora).toString(36)}${Math.floor(acaso * 46656).toString(36).padStart(3, '0')}`;
  const pasta = alunoId ? `${turmaId}/alunos/${alunoId}` : `${turmaId}/professor`;
  return `${pasta}/${marca}-${nomeSeguro(nome)}`;
}

/** «2,4 MB», «830 KB», «120 B». */
export function tamanhoLegivel(bytes) {
  const n = Number(bytes) || 0;
  if (n >= 1024 * 1024) return `${(n / (1024 * 1024)).toLocaleString('pt-AO', { maximumFractionDigits: 1 })} MB`;
  if (n >= 1024) return `${Math.round(n / 1024)} KB`;
  return `${n} B`;
}

/** Uma ligação http(s) aceitável (como a base de dados a aceita), ou ''. */
export function ligacaoValida(texto) {
  let t = String(texto || '').trim();
  if (!t) return '';
  if (!/^https?:\/\//i.test(t) && /^[^\s/]+\.[^\s]+/.test(t)) t = `https://${t}`;
  return /^https?:\/\/[^\s/]+\.[^\s]*$/i.test(t) && t.length <= 1000 ? t : '';
}

const DIA = 86400e3;

/** «hoje», «amanhã», «ontem», «daqui a 3 dias», «há 2 dias» (pelo dia de Angola). */
function diasAte(data, agora) {
  const dia = (d) => Math.floor((new Date(d).getTime() + 3600e3) / DIA);
  return dia(data) - dia(agora);
}

const HORA = new Intl.DateTimeFormat('pt-AO', { hour: '2-digit', minute: '2-digit', timeZone: 'Africa/Luanda' });
const DIA_CURTO = new Intl.DateTimeFormat('pt-AO', { weekday: 'short', day: '2-digit', month: '2-digit', timeZone: 'Africa/Luanda' });
const DATA_E_HORA = new Intl.DateTimeFormat('pt-AO', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Africa/Luanda' });

/** «19/12/2026, 14:30» (hora de Angola). */
export const dataEHora = (iso) => (iso ? DATA_E_HORA.format(new Date(iso)) : '');

/**
 * O prazo de um trabalho dito para pessoas: { texto, tom, passou }. «Entregar até hoje às 18:00», «até amanhã às
 * 08:00», «até sex., 23/12 às 18:00 · faltam 4 dias», «Passou do prazo (ontem às 18:00)».
 */
export function prazoDoTrabalho(prazo, agora = new Date()) {
  if (!prazo) return { texto: 'Sem prazo', tom: 'muted', passou: false };
  const p = new Date(prazo);
  const dias = diasAte(p, agora);
  const hora = HORA.format(p);
  const quando = dias === 0 ? 'hoje' : dias === 1 ? 'amanhã' : dias === -1 ? 'ontem' : DIA_CURTO.format(p);
  if (p.getTime() < new Date(agora).getTime()) {
    return { texto: `Passou do prazo (${quando} às ${hora})`, tom: 'red', passou: true };
  }
  const falta = dias > 1 ? ` · faltam ${dias} dias` : '';
  return { texto: `Entregar até ${quando} às ${hora}${falta}`, tom: dias <= 1 ? 'amber' : 'blue', passou: false };
}

/** O estado de uma entrega (ou da falta dela) num trabalho: { chave, label, tone, detalhe }. */
export function estadoDaEntrega(entrega, prazo, agora = new Date()) {
  const passou = !!prazo && new Date(prazo).getTime() < new Date(agora).getTime();
  let chave;
  if (!entrega) chave = passou ? 'atrasado' : 'por_entregar';
  else if (entrega.estado === 'corrigido' || entrega.corrigido_em) chave = 'corrigido';
  else if (entrega.entregue_em) chave = entrega.atrasada ? 'entregue_tarde' : 'entregue';
  else if (entrega.refazer) chave = 'refazer';
  else chave = passou ? 'atrasado' : 'rascunho';
  const e = ESTADOS_DA_ENTREGA[chave];
  let detalhe = '';
  if (chave === 'entregue' || chave === 'entregue_tarde') detalhe = `Entregue a ${dataEHora(entrega.entregue_em)}`;
  if (chave === 'atrasado' && entrega) detalhe = 'Tem um rascunho por entregar.';
  return { chave, label: e.label, tone: e.tone, detalhe };
}

/** A nota com vírgula: «17,5 / 20» (ou '' sem nota). */
export function notaDoTrabalho(nota, pontos) {
  if (nota === null || nota === undefined || nota === '') return '';
  const n = Number(nota).toLocaleString('pt-AO', { maximumFractionDigits: 1 });
  return pontos ? `${n} / ${pontos}` : n;
}

/** «12 de 30 entregaram · 4 por corrigir» para o cartão do professor. */
export function resumoDasContas(contas, alunos) {
  if (!contas) return '';
  const partes = [`${contas.entregues} de ${alunos ?? '?'} ${contas.entregues === 1 ? 'entregou' : 'entregaram'}`];
  if (contas.por_corrigir) partes.push(`${contas.por_corrigir} por corrigir`);
  if (contas.atrasadas) partes.push(`${contas.atrasadas} com atraso`);
  return partes.join(' · ');
}

/**
 * As publicações a mostrar: só as da disciplina escolhida (ou todas) e as arquivadas à parte. A ordem é a da base de
 * dados (as fixadas primeiro, depois as mais recentes).
 */
export function filtrarPublicacoes(publicacoes, { disciplinaId = '', tipo = '', arquivo = false } = {}) {
  return (publicacoes || []).filter((p) => (!disciplinaId || p.disciplina_id === disciplinaId)
    && (!tipo || p.tipo === tipo) && !!p.arquivada === !!arquivo);
}

/** As disciplinas que aparecem nas publicações, pela ordem do nome: [{ id, nome, quantas }]. */
export function disciplinasDasPublicacoes(publicacoes) {
  const mapa = new Map();
  for (const p of publicacoes || []) {
    if (p.arquivada) continue;
    const d = mapa.get(p.disciplina_id) || { id: p.disciplina_id, nome: p.disciplina, quantas: 0 };
    d.quantas += 1;
    mapa.set(p.disciplina_id, d);
  }
  return [...mapa.values()].sort((a, b) => a.nome.localeCompare(b.nome, 'pt'));
}

/** O valor de um <input type="datetime-local"> (na hora do navegador) para um prazo guardado, e o contrário. */
export function paraCampoDeData(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}
export function doCampoDeData(valor) {
  if (!valor) return null;
  const d = new Date(valor);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

/** O prazo sugerido para um trabalho novo: daqui a dois dias, às 18:00 (hora do navegador). */
export function prazoSugerido(agora = new Date()) {
  const d = new Date(agora);
  d.setDate(d.getDate() + 2);
  d.setHours(18, 0, 0, 0);
  return paraCampoDeData(d.toISOString());
}

/** Os pendentes do resumo do portal ditos numa linha: «2 trabalhos por entregar (1 atrasado)». */
export function textoDosPendentes(pendentes) {
  const n = pendentes?.length || 0;
  if (!n) return '';
  const atrasados = pendentes.filter((p) => p.atrasado).length;
  const refazer = pendentes.filter((p) => p.refazer).length;
  const extra = [atrasados && `${atrasados} ${atrasados === 1 ? 'atrasado' : 'atrasados'}`, refazer && `${refazer} a refazer`].filter(Boolean).join(', ');
  return `${n} ${n === 1 ? 'trabalho' : 'trabalhos'} por entregar${extra ? ` (${extra})` : ''}.`;
}
