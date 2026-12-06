// Livraria Editora Adventista — Desenvolvido por Valentino Canguele · 926 445 277 · valentinocanguele@gmail.com
// © 2026 Valentino Canguele. Todos os direitos reservados. Proibido copiar, alterar ou redistribuir sem autorização escrita do autor.

// Funções puras do pós-build de SEO (ver seo-catalogo.mjs): sem rede nem disco, para serem
// testadas no `npm test` (seo-paginas.test.mjs).

/**
 * Endereço escrito no `index.html`, no `sitemap.xml` e no `robots.txt` do repositório; o
 * pós-build troca-o pelo endereço de destino quando este é outro (uma pré-visualização).
 *
 * É o domínio oficial, e não um endereço de trabalho: um build publicado sem o pós-build
 * (outro caminho de deploy, um passo saltado) sai na mesma com o canonical, o og:url e o
 * sitemap certos. Antes era o `livraria-adventista.pages.dev`, um projecto antigo, e um deploy
 * assim dizia à Google que a loja era lá.
 */
export const SOURCE_URL = 'https://livrariaadventista.ao';
/** O nome de omissão que vem no index.html do repositório (Edu_REDE: o da escola por configurar). */
export const NOME_POR_OMISSAO = 'Colégio Adventista do Huambo';
/**
 * O nome do site nas páginas geradas: o do painel (Configurações → Nome da escola), que o
 * pós-build lê das definições públicas e passa a usarNomeDoSite; sem resposta, o de omissão.
 */
export let SITE_NAME = NOME_POR_OMISSAO;
export function usarNomeDoSite(nome) {
  SITE_NAME = String(nome ?? '').replace(/\s+/g, ' ').trim() || NOME_POR_OMISSAO;
}

const ENTITIES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => ENTITIES[c]);

/** Ids do catálogo (15 caracteres, PocketBase) e slugs das colecções: o que pode ser nome de ficheiro. */
export const isSafeId = (value) => /^[a-z0-9]{1,64}$/i.test(String(value || ''));
export const isSafeSlug = (value) => /^[a-z0-9][a-z0-9-]{0,99}$/i.test(String(value || ''));

/** Texto simples de uma descrição em HTML (o editor do painel grava HTML), cortado numa palavra. */
export function plainSummary(html, max = 160) {
  const text = String(html || '')
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&(amp|lt|gt|quot|#39);/g, (m, e) => ({ amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'" }[e]))
    .replace(/\s+/g, ' ')
    .trim();
  if (text.length <= max) return text;
  const cut = text.slice(0, max - 1);
  const space = cut.lastIndexOf(' ');
  return `${(space > max * 0.6 ? cut.slice(0, space) : cut).replace(/[\s,.;:–—-]+$/, '')}…`;
}

/**
 * Etiquetas de partilha de uma página, a partir do `index.html` do build.
 *
 * Cada etiqueta tem de existir exactamente uma vez: se o `index.html` mudar e uma deixar de
 * bater, é preferível rebentar aqui (o pós-build avisa e não gera páginas) do que publicar
 * páginas com a etiqueta genérica da loja.
 */
export function renderSharePage(indexHtml, { title, description, image, url, type = 'website', imageAlt = '', cartaoGrande = false }) {
  let html = indexHtml;
  const set = (pattern, replacement, label) => {
    const matches = html.match(pattern);
    if (!matches || matches.length !== 1) throw new Error(`index.html: etiqueta ${label} encontrada ${matches ? matches.length : 0} vezes`);
    html = html.replace(pattern, replacement);
  };
  const t = escapeHtml(title);
  const d = escapeHtml(description);
  const u = escapeHtml(url);
  set(/<title>[^<]*<\/title>/g, `<title>${t} — ${escapeHtml(SITE_NAME)}</title>`, '<title>');
  set(/<meta name="description" content="[^"]*" \/>/g, `<meta name="description" content="${d}" />`, 'description');
  set(/<link rel="canonical" href="[^"]*" \/>/g, `<link rel="canonical" href="${u}" />`, 'canonical');
  set(/<meta property="og:type" content="[^"]*" \/>/g, `<meta property="og:type" content="${escapeHtml(type)}" />`, 'og:type');
  set(/<meta property="og:title" content="[^"]*" \/>/g, `<meta property="og:title" content="${t}" />`, 'og:title');
  set(/<meta property="og:description" content="[^"]*" \/>/g, `<meta property="og:description" content="${d}" />`, 'og:description');
  set(/<meta property="og:url" content="[^"]*" \/>/g, `<meta property="og:url" content="${u}" />`, 'og:url');
  set(/<meta name="twitter:title" content="[^"]*" \/>/g, `<meta name="twitter:title" content="${t}" />`, 'twitter:title');
  set(/<meta name="twitter:description" content="[^"]*" \/>/g, `<meta name="twitter:description" content="${d}" />`, 'twitter:description');
  if (image) {
    const i = escapeHtml(image);
    set(/<meta property="og:image" content="[^"]*" \/>/g, `<meta property="og:image" content="${i}" />`, 'og:image');
    set(/<meta name="twitter:image" content="[^"]*" \/>/g, `<meta name="twitter:image" content="${i}" />`, 'twitter:image');
    // As medidas e a legenda eram as da imagem genérica (1200×630); uma capa é vertical e de
    // tamanho variável — medidas erradas fazem o WhatsApp desenhar a pré-visualização mal.
    set(/\s*<meta property="og:image:width" content="[^"]*" \/>/g, '', 'og:image:width');
    set(/\s*<meta property="og:image:height" content="[^"]*" \/>/g, '', 'og:image:height');
    set(/<meta property="og:image:alt" content="[^"]*" \/>/g, `<meta property="og:image:alt" content="${escapeHtml(imageAlt || title)}" />`, 'og:image:alt');
    // Capa vertical: o cartão grande do X cortava-a ao meio. A fotografia de uma notícia é
    // deitada (cartaoGrande) e fica com o cartão grande.
    set(/<meta name="twitter:card" content="[^"]*" \/>/g, `<meta name="twitter:card" content="${cartaoGrande ? 'summary_large_image' : 'summary'}" />`, 'twitter:card');
  }
  return html;
}

/** Descrição de partilha de uma notícia do site da escola: o resumo, ou uma frase com o nome da escola. */
export function noticiaShareDescription(noticia) {
  const resumo = plainSummary(noticia?.resumo);
  return resumo || `${String(noticia?.titulo || 'Notícia').trim()}. Uma notícia de ${SITE_NAME}.`;
}

/** Descrição de partilha de um livro: a sinopse, ou uma frase com o autor quando não há. */
export function bookShareDescription(book) {
  const summary = plainSummary(book?.description);
  if (summary) return summary;
  const author = String(book?.author || '').trim();
  return author
    ? `${book.title}, de ${author}. À venda na loja escolar (${SITE_NAME}), com entrega em Angola e levantamento na escola.`
    : `${book?.title || 'Livro'}. À venda na loja escolar (${SITE_NAME}), com entrega em Angola e levantamento na escola.`;
}

/**
 * Páginas fixas do sitemap, cada uma com o seu HTML no build (`shop.html`, `faq.html`…).
 *
 * Sem isto, o Cloudflare Pages servia o `index.html` em todas — e o `index.html` diz
 * `<link rel="canonical" href="https://livrariaadventista.ao/">`. Cada uma destas páginas
 * estava no sitemap e, ao mesmo tempo, declarava a página inicial como a versão oficial: a
 * Google junta-as à inicial e não as mostra nos resultados. Com o ficheiro próprio, o Pages
 * serve `/faq` a partir de `faq.html` (como já faz com `product/<id>.html`), com o canonical,
 * o título e a descrição certos, antes de correr qualquer JavaScript.
 *
 * Os títulos e as descrições são os do `<Helmet>` de cada página (mantê-los iguais). O caminho
 * de cada uma tem de estar no `public/sitemap.xml` — há um teste para isso.
 */
export const FIXED_PAGES = [
  { path: '/shop', title: 'Loja escolar', description: 'Os manuais, os livros de leitura, os uniformes e o material escolar, com pagamento seguro e entrega ou levantamento na escola.' },
  { path: '/noticias', title: 'Notícias', get description() { return `As notícias, os comunicados e as conquistas de ${SITE_NAME}.`; } },
  { path: '/calendario', title: 'Calendário escolar', get description() { return `O calendário escolar de ${SITE_NAME}: o ano lectivo, os trimestres, as provas, as reuniões, os feriados, as férias e os eventos.`; } },
  { path: '/oferta-formativa', title: 'Oferta formativa', get description() { return `${SITE_NAME}: as classes, os cursos e as disciplinas, do primário ao secundário.`; } },
  { path: '/pre-inscricao', title: 'Pré-inscrição', get description() { return `${SITE_NAME}: pré-inscreva o seu educando online, e a secretaria contacta-o.`; } },
  { path: '/lojas', title: 'Campus', get description() { return `${SITE_NAME}: moradas, horários, contactos e mapa dos campus.`; } },
  { path: '/about', title: 'Sobre a escola', get description() { return `${SITE_NAME}: uma educação com valores cristãos, que edifica e transforma.`; } },
  { path: '/contact', title: 'Contacto', get description() { return `${SITE_NAME}: fale com a secretaria sobre matrículas, propinas, horários e tudo o resto.`; } },
  { path: '/faq', title: 'Perguntas frequentes', description: 'Perguntas frequentes sobre matrículas, propinas, «A minha escola» e a loja escolar.' },
  { path: '/materiais', title: 'Materiais para descarregar', description: 'Revistas, lições e folhetos em PDF para descarregar.' },
  { path: '/app', title: 'Descarregar a app', get description() { return `${SITE_NAME}: a app para Android e para iPhone, com os avisos das encomendas, a sua conta e a loja no telemóvel.`; } },
  { path: '/privacidade', title: 'Política de privacidade', description: 'Que dados pessoais tratamos na escola, na loja e no atendimento, com quem os partilhamos e como exercer os seus direitos.' },
  // A mesma descrição da TermsPage.jsx, como na privacidade: a página estática (a que o Google
  // e as aplicações de mensagens lêem) e a do site dizem o mesmo.
  { path: '/termos', title: 'Termos e condições', description: 'As regras do site da escola e da loja: conta, encomendas, pagamentos, entregas, devoluções, edições digitais e as responsabilidades de cada parte.' },
];

/** Nome do ficheiro de uma página fixa no build: `/oferta-formativa` → `oferta-formativa.html`. */
export function fixedPageFile(pagePath) {
  const name = String(pagePath || '').replace(/^\/+|\/+$/g, '');
  if (!/^[a-z0-9][a-z0-9-]*$/.test(name)) throw new Error(`página fixa com caminho inválido: ${pagePath}`);
  return `${name}.html`;
}

export function sitemapEntry(loc, lastmod, changefreq, priority) {
  return `  <url><loc>${escapeHtml(loc)}</loc>${lastmod ? `<lastmod>${String(lastmod).slice(0, 10)}</lastmod>` : ''}<changefreq>${changefreq}</changefreq><priority>${priority}</priority></url>`;
}

/** Troca o endereço de origem pelo de destino; recusa se o ficheiro já não o tiver. */
export function rewriteSiteUrl(text, siteUrl, label = 'ficheiro') {
  const target = String(siteUrl).replace(/\/$/, '');
  if (target === SOURCE_URL) return text;
  if (!text.includes(SOURCE_URL)) throw new Error(`${label} não tem ${SOURCE_URL}: o build mudou e o pós-build tem de ser revisto.`);
  return text.split(SOURCE_URL).join(target);
}
