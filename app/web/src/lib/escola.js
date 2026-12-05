// O conteúdo do site da escola (src/conteudo/*.json) e o que as páginas precisam dele.
//
// O conteúdo vive em ficheiros JSON no repositório, e não no Supabase, para o site da escola
// abrir sem servidor e sem dados da loja. Enquanto um ficheiro tiver `"exemplo": true`, as
// páginas que o usam mostram o aviso de conteúdo de exemplo (components/escola/AvisoExemplo.jsx).
// Para pôr a informação verdadeira da escola, muda-se o JSON e tira-se o `exemplo`.

import escola from '@/conteudo/escola.json';
import cursosJson from '@/conteudo/cursos.json';
import noticiasJson from '@/conteudo/noticias.json';
import horarios from '@/conteudo/horarios.json';
import transportes from '@/conteudo/transportes.json';
import calendario from '@/conteudo/calendario.json';
import matriculas from '@/conteudo/matriculas.json';

export { escola, horarios, transportes, calendario, matriculas };

/** O que aparece onde a informação ainda não foi dada pela escola. */
export const POR_DEFINIR = 'Por definir';

/** As secções do site da escola, pela ordem do menu (cabeçalho, rodapé, barra do telemóvel). */
export const NAV_ESCOLA = [
  { to: '/', label: 'Início' },
  { to: '/cursos', label: 'Cursos' },
  { to: '/noticias', label: 'Notícias' },
  { to: '/horarios', label: 'Horários' },
  { to: '/transportes', label: 'Transportes' },
  { to: '/calendario', label: 'Calendário' },
  { to: '/matriculas', label: 'Matrículas' },
  { to: '/contactos', label: 'Contactos' },
];

/** Título de uma página: «Cursos — Escola Edu REDE». */
export const tituloEscola = (sufixo) => (sufixo ? `${sufixo} — ${escola.nomeCompleto}` : escola.nomeCompleto);

// ── Cursos ─────────────────────────────────────────────────────────────────────

export const niveis = cursosJson.niveis;
export const cursos = cursosJson.cursos;
export const cursosExemplo = cursosJson.exemplo === true;

export const getCurso = (id) => cursos.find((c) => c.id === id) || null;

/** Os níveis com os cursos de cada um, pela ordem dos níveis; níveis sem cursos ficam de fora. */
export function cursosPorNivel() {
  return niveis
    .map((nivel) => ({ ...nivel, cursos: cursos.filter((c) => c.nivel === nivel.id) }))
    .filter((nivel) => nivel.cursos.length > 0);
}

export const nomeDoNivel = (id) => niveis.find((n) => n.id === id)?.nome || '';

// ── Notícias ───────────────────────────────────────────────────────────────────

/** As notícias da mais recente para a mais antiga (a data é AAAA-MM-DD, que ordena como texto). */
export const noticias = [...noticiasJson.noticias].sort((a, b) => String(b.data).localeCompare(String(a.data)));
export const noticiasExemplo = noticiasJson.exemplo === true;

export const getNoticia = (id) => noticias.find((n) => n.id === id) || null;

// ── Datas ──────────────────────────────────────────────────────────────────────

const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];

/** Partes de uma data AAAA-MM-DD, sem passar pelo fuso horário do aparelho (o `new Date('2026-12-01')` é UTC). */
function partes(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ''));
  if (!m) return null;
  const [ano, mes, dia] = [Number(m[1]), Number(m[2]), Number(m[3])];
  if (mes < 1 || mes > 12 || dia < 1 || dia > 31) return null;
  return { ano, mes, dia };
}

/** «1 de Dezembro de 2026». Uma data inválida volta como veio. */
export function dataPorExtenso(iso, { comAno = true } = {}) {
  const p = partes(iso);
  if (!p) return String(iso || '');
  return `${p.dia} de ${MESES[p.mes - 1]}${comAno ? ` de ${p.ano}` : ''}`;
}

/** «1 Dez.» para os cartões. */
export function dataCurta(iso) {
  const p = partes(iso);
  if (!p) return String(iso || '');
  return `${p.dia} ${MESES[p.mes - 1].slice(0, 3)}.`;
}

/** «1 de Setembro a 18 de Dezembro de 2026», ou com os dois anos quando mudam. */
export function intervaloDeDatas(inicio, fim) {
  const a = partes(inicio);
  const b = partes(fim);
  if (!a || !b) return [inicio, fim].filter(Boolean).join(' – ');
  if (a.ano === b.ano) return `${dataPorExtenso(inicio, { comAno: false })} a ${dataPorExtenso(fim)}`;
  return `${dataPorExtenso(inicio)} a ${dataPorExtenso(fim)}`;
}

/** A data de hoje em AAAA-MM-DD, no fuso de Angola (onde a escola está). */
export function hojeEmLuanda(agora = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Luanda', year: 'numeric', month: '2-digit', day: '2-digit' }).format(agora);
}

/** Os eventos de hoje em diante, do mais próximo para o mais distante. */
export function proximosEventos(lista = calendario.eventos, hoje = hojeEmLuanda(), limite = Infinity) {
  return [...(lista || [])]
    .filter((e) => String(e.data) >= hoje)
    .sort((a, b) => String(a.data).localeCompare(String(b.data)))
    .slice(0, limite);
}

// ── Contactos ──────────────────────────────────────────────────────────────────

/** Ligação `tel:` de um número angolano escrito à mão («923 000 000», «+244 923…»). */
export function ligacaoTelefone(numero) {
  const digitos = String(numero || '').replace(/[^\d+]/g, '');
  if (!/\d{6,}/.test(digitos)) return '';
  return `tel:${digitos}`;
}

/** Ligação do WhatsApp (wa.me) para um número; sem indicativo, assume-se o de Angola (244). */
export function ligacaoWhatsapp(numero) {
  let digitos = String(numero || '').replace(/\D/g, '');
  if (digitos.length < 9) return '';
  if (digitos.length === 9) digitos = `244${digitos}`;
  return `https://wa.me/${digitos}`;
}

/** Ligação `mailto:` de um email com formato válido; outro texto não dá ligação. */
export function ligacaoEmail(email) {
  const e = String(email || '').trim();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) ? `mailto:${e}` : '';
}
