// Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).

// Os produtos de exemplo da loja da escola na demonstração: um pouco de cada secção (produtos da escola, uniformes,
// material escolar, material didáctico, comestíveis e livros). São dados inventados, só para ver o site a funcionar.
// As imagens são desenhos simples (um símbolo sobre a cor da secção), feitos no build (vite.config.js).

const SECCAO = {
  escola: { cor: ['#052757', '#083d87'], nome: 'Produto da escola' },
  uniforme: { cor: ['#0f3d75', '#1d6fc4'], nome: 'Uniforme' },
  papelaria: { cor: ['#0b7a55', '#10b981'], nome: 'Material escolar' },
  didatico: { cor: ['#5b21b6', '#8b5cf6'], nome: 'Material didáctico' },
  alimentar: { cor: ['#c2410c', '#f97316'], nome: 'Lanche' },
  livro: { cor: ['#b45309', '#f59e0b'], nome: 'Livro' },
};

const TAMANHOS = ['6 anos', '8 anos', '10 anos', '12 anos', '14 anos', 'S', 'M', 'L'];
const tamanhos = (preco, extra = {}) => TAMANHOS.map((label, i) => ({ label, price: preco + (i >= 5 ? 1000 : 0), stock: 12 + i, ...extra }));

/** [id, tipo, título, preço (Kz), símbolo, campos extra] */
const LISTA = [
  ['agenda-2027', 'escola', 'Agenda escolar 2027 com o emblema', 3500, '📒', { featured: true, description: '<p>A agenda oficial do colégio, com o calendário escolar, o horário e espaço para os recados aos encarregados.</p>' }],
  ['mochila-colegio', 'escola', 'Mochila do colégio', 14500, '🎒', { description: '<p>Mochila azul-marinho com o emblema bordado, costas almofadadas e bolso para a garrafa.</p>' }],
  ['garrafa-colegio', 'escola', 'Garrafa de água do colégio — 600 ml', 2800, '💧', { description: '<p>Garrafa reutilizável com o nome do colégio. Sem BPA.</p>' }],
  ['bone-colegio', 'escola', 'Boné do colégio', 2500, '🧢', { description: '<p>Para a Educação Física e as saídas de estudo.</p>' }],

  ['camisa-uniforme', 'uniforme', 'Camisa do uniforme — manga curta', 6500, '👕', { featured: true, versions: tamanhos(6500), description: '<p>Camisa branca com o emblema do colégio. Escolha o tamanho.</p>' }],
  ['calca-uniforme', 'uniforme', 'Calça do uniforme', 7500, '👖', { versions: tamanhos(7500), description: '<p>Calça azul-marinho do uniforme diário.</p>' }],
  ['saia-uniforme', 'uniforme', 'Saia do uniforme', 7000, '👗', { versions: tamanhos(7000), description: '<p>Saia azul-marinho do uniforme diário.</p>' }],
  ['fato-treino', 'uniforme', 'Fato de treino de Educação Física', 12000, '🏃', { versions: tamanhos(12000), description: '<p>Casaco e calça de treino com as cores do colégio.</p>' }],

  ['caderno-a4', 'papelaria', 'Caderno pautado A4 — 96 folhas', 900, '📓', { description: '<p>Capa com o emblema do colégio.</p>' }],
  ['pack-cadernos', 'papelaria', 'Pack de 10 cadernos com o emblema', 8000, '📚', { featured: true, description: '<p>Dez cadernos pautados A4 para o ano lectivo inteiro.</p>' }],
  ['estojo', 'papelaria', 'Estojo com lápis, canetas e borracha', 2500, '✏️', { description: '<p>Tudo o que é preciso para a primeira semana de aulas.</p>' }],

  ['kit-geometria', 'didatico', 'Kit de geometria (régua, esquadro, transferidor e compasso)', 3000, '📐', { description: '<p>O kit pedido nas aulas de Matemática do 1.º ciclo.</p>' }],
  ['atlas', 'didatico', 'Atlas de Angola e do Mundo', 6500, '🗺️', { description: '<p>Mapas físicos e políticos, com as 21 províncias.</p>' }],
  ['calculadora', 'didatico', 'Calculadora científica', 9500, '🧮', { description: '<p>Aceite nas provas do 2.º ciclo.</p>' }],

  ['sumo-manga', 'alimentar', 'Sumo de manga — 330 ml', 350, '🥭', { featured: true, stock: 60, description: '<p>Para o intervalo. Levanta-se na escola.</p>' }],
  ['sandes-queijo', 'alimentar', 'Sandes de queijo', 600, '🥪', { stock: 40, description: '<p>Feita no dia, na cantina do colégio. Levanta-se na escola.</p>' }],
  ['bolachas-aveia', 'alimentar', 'Bolachas de aveia', 250, '🍪', { stock: 80, description: '<p>Pacote individual. Levanta-se na escola.</p>' }],
  ['agua-500', 'alimentar', 'Água — 500 ml', 150, '💧', { stock: 120, description: '<p>Levanta-se na escola.</p>' }],
  ['iogurte', 'alimentar', 'Iogurte natural', 400, '🥛', { stock: 30, description: '<p>Levanta-se na escola.</p>' }],
  ['fruta', 'alimentar', 'Fruta da época', 200, '🍌', { stock: 50, description: '<p>Banana, laranja ou maçã, conforme a época. Levanta-se na escola.</p>' }],

  ['manual-lp-7', 'livro', 'Manual de Língua Portuguesa — 7.ª classe', 6000, '📘', { author: 'Vários autores', genre: 'Manuais escolares', description: '<p>O manual adoptado para a 7.ª classe.</p>' }],
  ['manual-mat-7', 'livro', 'Manual de Matemática — 7.ª classe', 6000, '📗', { author: 'Vários autores', genre: 'Manuais escolares', description: '<p>O manual adoptado para a 7.ª classe.</p>' }],
  ['caminho-a-cristo', 'livro', 'O Caminho a Cristo', 4500, '📖', { author: 'Ellen G. White', genre: 'Vida cristã', featured: true, description: '<p>Um clássico sobre o encontro com Jesus, lido nas aulas de Educação Moral e Cívica.</p>' }],
  ['historias-biblia', 'livro', 'Histórias da Bíblia para crianças', 5500, '📕', { author: 'Vários autores', genre: 'Infantil', description: '<p>Para os mais novos lerem em casa com a família.</p>' }],
];

const PREFIXO = { escola: 'ESC', uniforme: 'UNI', papelaria: 'MAT', didatico: 'DID', alimentar: 'ALI', livro: 'LIV' };

/** Os produtos, prontos para a loja falsa (os outros campos vêm de `livro()` em e2e/lojaFalsa.js). */
export function produtosDaDemonstracao(livro) {
  const contagem = {};
  return LISTA.map(([id, tipo, title, price, , extra]) => {
    contagem[tipo] = (contagem[tipo] || 0) + 1;
    return livro({
      id, title, price, product_type: tipo, stock: 25, genre: SECCAO[tipo].nome,
      book_code: `${PREFIXO[tipo]}-${String(contagem[tipo]).padStart(3, '0')}`,
      cover: `/demo/produtos/${id}.svg`, cover_image: `/demo/produtos/${id}.svg`,
      publisher: tipo === 'livro' ? 'Edições do Colégio' : '', language: tipo === 'livro' ? 'Português' : '',
      ...extra,
    });
  });
}

const escapar = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** Parte o título em linhas de até ~22 caracteres, para caber na imagem. */
function linhas(titulo, max = 22) {
  const out = [];
  let linha = '';
  for (const palavra of String(titulo).split(/\s+/)) {
    if ((linha + ' ' + palavra).trim().length > max && linha) { out.push(linha); linha = palavra; } else linha = (linha + ' ' + palavra).trim();
  }
  if (linha) out.push(linha);
  return out.slice(0, 3);
}

/** As imagens dos produtos: [nome do ficheiro, SVG]. */
export function imagensDosProdutos() {
  return LISTA.map(([id, tipo, title, , simbolo]) => {
    const [a, b] = SECCAO[tipo].cor;
    const texto = linhas(title).map((l, i) => `<text x="300" y="${640 + i * 46}" text-anchor="middle" font-family="Helvetica, Arial, sans-serif" font-size="36" font-weight="700" fill="#ffffff">${escapar(l)}</text>`).join('');
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="800" viewBox="0 0 600 800">
<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs>
<rect width="600" height="800" fill="url(#g)"/>
<circle cx="300" cy="330" r="190" fill="#ffffff" fill-opacity="0.14"/>
<text x="300" y="400" text-anchor="middle" font-size="200">${simbolo}</text>
<text x="300" y="90" text-anchor="middle" font-family="Helvetica, Arial, sans-serif" font-size="26" letter-spacing="4" fill="#ffffff" fill-opacity="0.85">${escapar(SECCAO[tipo].nome.toUpperCase())}</text>
${texto}
</svg>`;
    return [`${id}.svg`, svg];
  });
}
