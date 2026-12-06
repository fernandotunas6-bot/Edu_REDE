// Livraria Editora Adventista — Desenvolvido por Valentino Canguele · 926 445 277 · valentinocanguele@gmail.com
// © 2026 Valentino Canguele. Todos os direitos reservados. Proibido copiar, alterar ou redistribuir sem autorização escrita do autor.

import { inStock } from '@/lib/productSort';

/**
 * Edu_REDE: a loja da escola (pedido do dono a 6/12), uma categoria por tipo de produto (lib/productTypes.js), pela
 * ordem em que aparecem no menu «Loja escolar». Na montra da página inicial só aparecem as que têm produtos.
 */
export const LOJA_DA_ESCOLA = [
  { id: 'uniformes', tipo: 'uniforme', title: 'Uniformes', description: 'O uniforme da escola, por tamanho', accent: '#013766' },
  { id: 'produtos-da-escola', tipo: 'escola', title: 'Produtos da escola', description: 'Com o nome e o emblema da escola', accent: '#0ea5c9' },
  { id: 'material-escolar', tipo: 'papelaria', title: 'Material escolar', description: 'Cadernos, mochilas e papelaria', accent: '#10b981' },
  { id: 'material-didactico', tipo: 'didatico', title: 'Material didáctico', description: 'Para aprender em casa e na sala', accent: '#8b5cf6' },
  { id: 'comestiveis', tipo: 'alimentar', title: 'Comestíveis e lanches', description: 'Para o intervalo; levantam-se na escola', accent: '#f97316' },
  { id: 'livros', tipo: 'livro', title: 'Livros e manuais', description: 'Manuais e livros de leitura', accent: '#f59e0b' },
];

const doTipo = (tipo) => (p) => (p?.product_type || 'livro') === tipo;

/**
 * Categorias estratégicas para vitrine — um livro pode aparecer em várias faixas. Primeiro a loja da escola (sem os
 * livros, que já têm as faixas deles a seguir).
 */
export const SHOWCASE_CATEGORIES = [
  ...LOJA_DA_ESCOLA.filter((c) => c.tipo !== 'livro').map(({ tipo, ...c }) => ({ ...c, minBooks: 1, filter: doTipo(tipo) })),
  {
    id: 'catalogo',
    title: 'Catálogo Geral',
    description: 'O acervo completo da loja escolar',
    accent: '#0ea5c9',
    minBooks: 1,
    filter: (p) => (p.type?.value || '') === 'Catálogo Geral',
  },
  {
    id: 'colportagem',
    title: 'Colportagem',
    description: 'Títulos para evangelização e saúde',
    accent: '#8b5cf6',
    minBooks: 1,
    filter: (p) => (p.type?.value || '') === 'Colportagem',
  },
  {
    id: 'ellen',
    title: 'Ellen G. White',
    description: 'Obras da autora adventista e biografia',
    accent: '#f59e0b',
    minBooks: 2,
    filter: (p) => /ellen\s*g?\.?\s*white/i.test(`${p.author || ''} ${p.title || ''} ${p.subtitle || ''}`),
  },
  {
    id: 'apocalipse',
    title: 'Apocalipse & Profecia',
    description: 'Daniel, Apocalipse e escatologia',
    accent: '#6366f1',
    minBooks: 3,
    filter: (p) => /apocalipse|profec|daniel|revela|milenar|escatolog|sinais dos tempos/i.test(`${p.title || ''} ${p.subtitle || ''}`),
  },
  {
    id: 'familia',
    title: 'Família & Relacionamentos',
    description: 'Namoro, casamento e educação',
    accent: '#ec4899',
    minBooks: 3,
    filter: (p) => /família|familia|namoro|casamento|relacionamento|sexualidade|lua de mel|criança|crianca|filho|pais|mãe|mae/i.test(`${p.title || ''} ${p.subtitle || ''}`),
  },
  {
    id: 'saude',
    title: 'Saúde & Bem-estar',
    description: 'Corpo, mente e estilo de vida',
    accent: '#10b981',
    minBooks: 3,
    filter: (p) => /saúde|saude|depressão|depressao|vegetarian|alimentação|alimentacao|menopausa|esperança|cura|medicina|estilo de vida|viver melhor/i.test(`${p.title || ''} ${p.subtitle || ''}`),
  },
  {
    id: 'pregacao',
    title: 'Pregação & Liderança',
    description: 'Sermões, liderança e missão',
    accent: '#0c4a6e',
    minBooks: 3,
    filter: (p) => /pregação|pregacao|sermão|sermao|liderança|lideranca|líder|lider|igreja em missão|evangelismo/i.test(`${p.title || ''} ${p.subtitle || ''}`),
  },
  {
    id: 'fe',
    title: 'Fé & Doutrina',
    description: 'Fundamentos e apologética',
    accent: '#14b8a6',
    minBooks: 3,
    filter: (p) => /fé|fe|doutrina|crenças|crencas|justificação|justificacao|sábado|sabado|adventismo|adventista|bíblia|biblia|hermenêutica|hermeneutica|deus|cristo|oração|oracao/i.test(`${p.title || ''} ${p.subtitle || ''}`),
  },
  {
    id: 'stock',
    title: 'Disponíveis Agora',
    description: 'Prontos para envio imediato',
    accent: '#22c55e',
    minBooks: 3,
    // `inStock` olha para todas as variantes: um uniforme com o tamanho S esgotado mas o M
    // disponível vende-se, e com `variants[0]` ficava de fora dos "Disponíveis Agora".
    filter: inStock,
  },
  {
    id: 'destaques',
    title: 'Destaques',
    description: 'Seleccionados pela equipa',
    accent: '#eab308',
    minBooks: 1,
    filter: (p) => !!p.featured,
  },
];

/** Ligação da loja para uma categoria (a mesma regra do mega menu do cabeçalho). */
export function categoryShopLink(cat) {
  const filter = CATEGORY_SHOP_FILTERS[cat.id];
  return filter ? `/shop?${filter}` : `/shop?category=${encodeURIComponent(cat.title)}`;
}

/** Parâmetros da loja (/shop?...) que mostram cada categoria. */
export const CATEGORY_SHOP_FILTERS = {
  ...Object.fromEntries(LOJA_DA_ESCOLA.map((c) => [c.id, `tipo=${c.tipo}`])),
  ellen: 'search=Ellen',
  apocalipse: 'search=Apocalipse',
  familia: 'search=Família',
  saude: 'search=Saúde',
  pregacao: 'search=Pregação',
  fe: 'search=Fé',
  stock: 'inStockOnly=true',
  destaques: 'featuredOnly=true',
};

export function buildShowcaseCategories(products) {
  return SHOWCASE_CATEGORIES
    .map((cat) => {
      const books = products
        .filter(cat.filter)
        .sort((a, b) => (a.title || '').localeCompare(b.title || '', 'pt'));
      return { ...cat, books };
    })
    .filter((cat) => cat.books.length >= cat.minBooks);
}
