// O site público tem dois modos, escolhidos no build pela variável VITE_SITE_MODO:
//
// - 'escola' (por omissão): o site da escola — cursos, notícias, horários, transportes,
//   calendário, matrículas e contactos. A loja (catálogo, carrinho, checkout, encomendas,
//   colportagem) não aparece nas páginas públicas e os endereços dela voltam ao início.
// - 'loja': a livraria, como estava.
//
// O código da loja continua no repositório e no painel: o modo só decide o que o público vê.
// Os testes unitários e os e2e da loja correm com VITE_SITE_MODO=loja (vitest.config.js,
// playwright.config.js); os da escola têm os seus.

/** 'loja' só quando pedido explicitamente; tudo o resto (vazio, gralha) dá o site da escola. */
export function modoDoSite(valor) {
  return String(valor ?? '').trim().toLowerCase() === 'loja' ? 'loja' : 'escola';
}

export const MODO_SITE = modoDoSite(import.meta.env?.VITE_SITE_MODO);
export const MODO_ESCOLA = MODO_SITE === 'escola';
