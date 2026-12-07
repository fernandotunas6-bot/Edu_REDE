// Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).

/**
 * O site do colégio (migração 20261208090000_site_do_colegio, docs/GESTAO-ESCOLAR.md §15): as notícias da escola e o
 * calendário escolar. O site lê pelas funções públicas (escola_noticias_publicas, escola_noticia,
 * escola_calendario_publico); o painel escreve nas tabelas escola_noticias e escola_eventos.
 */
import { supabase } from '@/lib/supabaseClient';
import { uploadPublicImage } from '@/lib/mediaUpload';
import { hojeEmAngola, normalizar } from '@/lib/escola';

const MIGRACAO = 'As notícias e o calendário ainda não estão na base de dados (migração 20261208090000_site_do_colegio por aplicar).';

/** As categorias das notícias, com a cor da etiqueta. */
export const CATEGORIAS_DE_NOTICIA = {
  noticia: { rotulo: 'Notícia', tom: 'bg-marca/10 text-marca dark:bg-marca/25 dark:text-sky-200' },
  comunicado: { rotulo: 'Comunicado', tom: 'bg-amber-500/15 text-amber-800 dark:text-amber-300' },
  evento: { rotulo: 'Evento', tom: 'bg-emerald-500/15 text-emerald-800 dark:text-emerald-300' },
  conquista: { rotulo: 'Conquista', tom: 'bg-dourado/25 text-escuro dark:text-dourado' },
};

/** Os tipos de evento do calendário, com a cor do ponto e da etiqueta. «escola» é o ano lectivo e os trimestres. */
export const TIPOS_DE_EVENTO = {
  escola: { rotulo: 'Ano lectivo', ponto: 'bg-marca', tom: 'bg-marca/10 text-marca dark:bg-marca/25 dark:text-sky-200' },
  evento: { rotulo: 'Evento', ponto: 'bg-emerald-500', tom: 'bg-emerald-500/15 text-emerald-800 dark:text-emerald-300' },
  actividade: { rotulo: 'Actividade', ponto: 'bg-sky-500', tom: 'bg-sky-500/15 text-sky-800 dark:text-sky-300' },
  reuniao: { rotulo: 'Reunião', ponto: 'bg-violet-500', tom: 'bg-violet-500/15 text-violet-800 dark:text-violet-300' },
  exame: { rotulo: 'Provas e exames', ponto: 'bg-rose-500', tom: 'bg-rose-500/15 text-rose-800 dark:text-rose-300' },
  feriado: { rotulo: 'Feriado', ponto: 'bg-amber-500', tom: 'bg-amber-500/15 text-amber-800 dark:text-amber-300' },
  ferias: { rotulo: 'Férias', ponto: 'bg-dourado', tom: 'bg-dourado/25 text-escuro dark:text-dourado' },
};

/** Os tipos que a escola marca à mão (o «escola» vem dos anos e dos trimestres). */
export const TIPOS_QUE_SE_MARCAM = ['evento', 'actividade', 'reuniao', 'exame', 'feriado', 'ferias'];

export const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
export const DIAS_CURTOS = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'];

function erroDoSite(error) {
  const msg = String(error?.message || error || '');
  if (error?.code === 'PGRST202' || error?.code === 'PGRST205' || error?.code === '42883' || /could not find the (function|table)/i.test(msg)) {
    return MIGRACAO;
  }
  if (/escola_noticias_slug_key|duplicate key/i.test(msg)) return 'Já há uma notícia com este endereço. Mude o título ou o endereço.';
  if (/escola_noticias_slug/.test(msg)) return 'O endereço só leva letras sem acentos, números e hífenes.';
  if (/escola_noticias_titulo|escola_eventos_titulo/.test(msg)) return 'O título tem de ter entre 3 e 160 letras.';
  if (/escola_noticias_imagem/.test(msg)) return 'A imagem tem de ser um endereço https ou uma imagem do site.';
  if (/escola_eventos_datas/.test(msg)) return 'O fim tem de ser no mesmo dia do início ou depois.';
  if (/escola_eventos_hora/.test(msg)) return 'A hora escreve-se como 08:30.';
  if (/row-level security|permission denied/i.test(msg)) {
    return 'Sem permissão para o site da escola (precisa da direcção, da secretaria ou do «Marketing»).';
  }
  return msg || 'Não foi possível falar com a base de dados.';
}

async function rpc(nome, args) {
  const { data, error } = await supabase.rpc(nome, args);
  if (error) throw new Error(erroDoSite(error));
  return data;
}

// --- O que o site lê --------------------------------------------------------------------------------------------

/** As notícias publicadas, das mais recentes para as mais antigas (`antes`: a data da última que se viu). */
export async function noticiasPublicas({ limite = 12, antes = null, categoria = '' } = {}) {
  return (await rpc('escola_noticias_publicas', { p_limite: limite, p_antes: antes || null, p_categoria: categoria || null })) || [];
}

/** Uma notícia publicada pelo endereço, com o texto todo e «mais»; null se não existe. */
export const noticiaPorEndereco = async (slug) => (await rpc('escola_noticia', { p_slug: slug })) || null;

/** O calendário de `de` a `ate` (AAAA-MM-DD): os eventos públicos, o ano lectivo e os trimestres. */
export async function calendarioPublico(de, ate) {
  return (await rpc('escola_calendario_publico', { p_de: de, p_ate: ate })) || [];
}

// --- O painel ---------------------------------------------------------------------------------------------------

const COLUNAS_DA_NOTICIA = ['slug', 'titulo', 'resumo', 'corpo', 'imagem', 'categoria', 'destaque', 'publicada', 'publicada_em'];
const COLUNAS_DO_EVENTO = ['titulo', 'descricao', 'tipo', 'inicio', 'fim', 'hora', 'local', 'publico'];

const so = (registo, colunas) => Object.fromEntries(colunas.filter((c) => c in registo).map((c) => [c, registo[c]]));

/** Todas as notícias (também os rascunhos), das mais recentes para as mais antigas. */
export async function listarNoticias() {
  const { data, error } = await supabase.from('escola_noticias')
    .select('id, slug, titulo, resumo, corpo, imagem, categoria, destaque, publicada, publicada_em, created, updated')
    .order('created', { ascending: false });
  if (error) throw new Error(erroDoSite(error));
  return data || [];
}

/** Grava uma notícia (cria sem `id`). Publicar sem data é publicar agora (a base de dados põe a data). */
export async function gravarNoticia(noticia) {
  const corpo = so({ ...noticia, slug: noticia.slug || slugDoTitulo(noticia.titulo) }, COLUNAS_DA_NOTICIA);
  if (corpo.publicada_em === '') corpo.publicada_em = null;
  const q = noticia.id
    ? supabase.from('escola_noticias').update(corpo).eq('id', noticia.id).select().maybeSingle()
    : supabase.from('escola_noticias').insert(corpo).select().single();
  const { data, error } = await q;
  if (error) throw new Error(erroDoSite(error));
  return data;
}

export async function apagarNoticia(id) {
  const { error } = await supabase.from('escola_noticias').delete().eq('id', id);
  if (error) throw new Error(erroDoSite(error));
}

/** Carrega a imagem de uma notícia para o balde media (pasta escola_site) e devolve o endereço público. */
export const carregarImagemDaNoticia = (ficheiro) => uploadPublicImage('escola_site', ficheiro);

/** Os eventos marcados (também os internos), por data. */
export async function listarEventos() {
  const { data, error } = await supabase.from('escola_eventos')
    .select('id, titulo, descricao, tipo, inicio, fim, hora, local, publico, updated')
    .order('inicio', { ascending: true });
  if (error) throw new Error(erroDoSite(error));
  return data || [];
}

export async function gravarEvento(evento) {
  const corpo = so(evento, COLUNAS_DO_EVENTO);
  if (!corpo.fim) corpo.fim = null;
  const q = evento.id
    ? supabase.from('escola_eventos').update(corpo).eq('id', evento.id).select().maybeSingle()
    : supabase.from('escola_eventos').insert(corpo).select().single();
  const { data, error } = await q;
  if (error) throw new Error(erroDoSite(error));
  return data;
}

export async function apagarEvento(id) {
  const { error } = await supabase.from('escola_eventos').delete().eq('id', id);
  if (error) throw new Error(erroDoSite(error));
}

// --- As contas (sem rede) -----------------------------------------------------------------------------------------

/** O endereço de uma notícia a partir do título: «Dia Aberto 2027!» → «dia-aberto-2027» (até 80 letras, sem cortar palavras). */
export function slugDoTitulo(titulo) {
  const base = normalizar(titulo).replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  if (base.length <= 80) return base;
  const cortado = base.slice(0, 80);
  return cortado.slice(0, Math.max(cortado.lastIndexOf('-'), 40)).replace(/-+$/, '');
}

const DIA = 86400000;
const comoData = (iso) => new Date(`${String(iso).slice(0, 10)}T12:00:00Z`);
const iso = (d) => d.toISOString().slice(0, 10);
export const somarDias = (diaIso, n) => iso(new Date(comoData(diaIso).getTime() + n * DIA));

/** «15 de Março de 2027». */
export function dataLonga(diaIso) {
  if (!diaIso) return '';
  const d = comoData(diaIso);
  return `${d.getUTCDate()} de ${MESES[d.getUTCMonth()]} de ${d.getUTCFullYear()}`;
}

/** «15 Mar». */
export function dataCurta(diaIso) {
  const d = comoData(diaIso);
  return `${d.getUTCDate()} ${MESES[d.getUTCMonth()].slice(0, 3)}`;
}

/** A data de publicação de uma notícia (timestamptz) no dia de Angola: «15 de Março de 2027». */
export const dataDaNoticia = (quando) => (quando ? dataLonga(hojeEmAngola(new Date(quando))) : '');

/**
 * Quando é um evento, em texto: «10 de Fevereiro de 2027, às 15:30», «8 a 9 de Fevereiro de 2027»,
 * «28 de Fevereiro a 3 de Março de 2027», «30 de Dezembro de 2026 a 2 de Janeiro de 2027».
 */
export function quandoEEvento(ev) {
  if (!ev?.inicio) return '';
  const hora = ev.hora ? `, às ${ev.hora}` : '';
  if (!ev.fim || ev.fim === ev.inicio) return `${dataLonga(ev.inicio)}${hora}`;
  const a = comoData(ev.inicio);
  const b = comoData(ev.fim);
  if (a.getUTCFullYear() !== b.getUTCFullYear()) return `${dataLonga(ev.inicio)} a ${dataLonga(ev.fim)}${hora}`;
  if (a.getUTCMonth() !== b.getUTCMonth()) {
    return `${a.getUTCDate()} de ${MESES[a.getUTCMonth()]} a ${dataLonga(ev.fim)}${hora}`;
  }
  return `${a.getUTCDate()} a ${dataLonga(ev.fim)}${hora}`;
}

/** O primeiro e o último dia de um mês (`mes` de 0 a 11). */
export function limitesDoMes(ano, mes) {
  const primeiro = new Date(Date.UTC(ano, mes, 1, 12));
  const ultimo = new Date(Date.UTC(ano, mes + 1, 0, 12));
  return { de: iso(primeiro), ate: iso(ultimo) };
}

/** O mês seguinte (+1) ou o anterior (-1): { ano, mes }. */
export function outroMes({ ano, mes }, passo) {
  const d = new Date(Date.UTC(ano, mes + passo, 1, 12));
  return { ano: d.getUTCFullYear(), mes: d.getUTCMonth() };
}

/**
 * A grelha de um mês, de segunda a domingo: semanas de sete dias, cada um { dia: 'AAAA-MM-DD', doMes: boolean }.
 * Começa na segunda-feira da semana do dia 1 e acaba no domingo da semana do último dia.
 */
export function grelhaDoMes(ano, mes) {
  const { de, ate } = limitesDoMes(ano, mes);
  const diaDaSemana = (diaIso) => (comoData(diaIso).getUTCDay() + 6) % 7; // segunda = 0
  let dia = somarDias(de, -diaDaSemana(de));
  const fim = somarDias(ate, 6 - diaDaSemana(ate));
  const semanas = [];
  while (dia <= fim) {
    const semana = [];
    for (let i = 0; i < 7; i++) {
      semana.push({ dia, doMes: dia >= de && dia <= ate });
      dia = somarDias(dia, 1);
    }
    semanas.push(semana);
  }
  return semanas;
}

/** Os eventos que tocam um dia (os de vários dias aparecem em todos). */
export const eventosDoDia = (eventos, dia) => (eventos || []).filter((e) => e.inicio <= dia && (e.fim || e.inicio) >= dia);

/** Os próximos eventos a partir de `hoje` (os que ainda não acabaram), no máximo `n`. */
export function proximosEventos(eventos, hoje, n = 5) {
  return (eventos || [])
    .filter((e) => (e.fim || e.inicio) >= hoje)
    .sort((a, b) => a.inicio.localeCompare(b.inicio) || String(a.hora).localeCompare(String(b.hora)))
    .slice(0, n);
}

/**
 * O texto de uma notícia em blocos para mostrar sem HTML: parágrafos (separados por uma linha em branco),
 * subtítulos («## …») e listas («- …»). Nada do texto vira HTML.
 */
export function blocosDoTexto(corpo) {
  const blocos = [];
  for (const parte of String(corpo || '').replace(/\r\n?/g, '\n').split(/\n{2,}/)) {
    const linhas = parte.split('\n').map((l) => l.trim()).filter(Boolean);
    if (!linhas.length) continue;
    if (linhas.length === 1 && /^#{2,3}\s+/.test(linhas[0])) {
      blocos.push({ tipo: 'subtitulo', texto: linhas[0].replace(/^#{2,3}\s+/, '') });
    } else if (linhas.every((l) => /^[-•*]\s+/.test(l))) {
      blocos.push({ tipo: 'lista', itens: linhas.map((l) => l.replace(/^[-•*]\s+/, '')) });
    } else {
      blocos.push({ tipo: 'paragrafo', linhas });
    }
  }
  return blocos;
}

/**
 * O estado de uma notícia no painel: «rascunho» (não publicada), «agendada» (publicada com uma data ainda no futuro) ou
 * «publicada» (o público já a vê).
 */
export function estadoDaNoticia(noticia, agora = new Date()) {
  if (!noticia?.publicada) return 'rascunho';
  if (noticia.publicada_em && new Date(noticia.publicada_em) > agora) return 'agendada';
  return 'publicada';
}

const UMA_HORA = 3600000;

/** Uma data (timestamptz) para o campo «data e hora» do painel, na hora de Angola (UTC+1): «2027-03-14T09:30». */
export function paraOCampoDeData(quando) {
  if (!quando) return '';
  const d = new Date(quando);
  if (Number.isNaN(d.getTime())) return '';
  return new Date(d.getTime() + UMA_HORA).toISOString().slice(0, 16);
}

/** O valor do campo «data e hora» (hora de Angola) como timestamptz; vazio dá null (publicar agora). */
export function doCampoDeData(valor) {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(String(valor || ''));
  if (!m) return null;
  const [, a, mes, dia, h, min] = m.map(Number);
  return new Date(Date.UTC(a, mes - 1, dia, h, min) - UMA_HORA).toISOString();
}

const escaparIcs = (t) => String(t || '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');
const diaIcs = (diaIso) => diaIso.replace(/-/g, '');

/**
 * O calendário em formato iCalendar (.ics), para juntar ao calendário do telemóvel (Google, Apple, Outlook). Os
 * eventos são de dia inteiro; a hora, se houver, vai na descrição.
 */
export function calendarioIcs(eventos, nomeDaEscola = 'Escola', agora = new Date()) {
  const carimbo = agora.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const linhas = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Edu_REDE//Calendario escolar//PT', 'CALSCALE:GREGORIAN',
    `X-WR-CALNAME:${escaparIcs(`Calendário — ${nomeDaEscola}`)}`];
  for (const e of eventos || []) {
    const descricao = [e.hora ? `Às ${e.hora}.` : '', e.descricao || ''].filter(Boolean).join(' ');
    linhas.push('BEGIN:VEVENT', `UID:${escaparIcs(e.id)}@edu-rede`, `DTSTAMP:${carimbo}`,
      `DTSTART;VALUE=DATE:${diaIcs(e.inicio)}`, `DTEND;VALUE=DATE:${diaIcs(somarDias(e.fim || e.inicio, 1))}`,
      `SUMMARY:${escaparIcs(e.titulo)}`);
    if (descricao) linhas.push(`DESCRIPTION:${escaparIcs(descricao)}`);
    if (e.local) linhas.push(`LOCATION:${escaparIcs(e.local)}`);
    linhas.push(`CATEGORIES:${escaparIcs(TIPOS_DE_EVENTO[e.tipo]?.rotulo || 'Evento')}`, 'END:VEVENT');
  }
  linhas.push('END:VCALENDAR');
  return `${linhas.join('\r\n')}\r\n`;
}
