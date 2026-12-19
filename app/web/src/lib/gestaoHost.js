// Livraria Editora Adventista — Desenvolvido por Valentino Canguele · 926 445 277 · valentinocanguele@gmail.com
// © 2026 Valentino Canguele. Todos os direitos reservados. Proibido copiar, alterar ou redistribuir sem autorização escrita do autor.

import { DOMINIO_DO_SITE } from '@/lib/canonicalHost';

/**
 * O Painel de Gestão tem domínio próprio (docs/PAINEL-GESTAO.md): em gestao.<domínio do site> o site abre só o
 * painel — mesmo deploy do Cloudflare Pages, mesmas contas — e não mostra a loja, o assistente nem os avisos da app.
 * Sem endereço do site configurado (VITE_SITE_URL), não há endereço próprio do painel a mostrar.
 */
export const enderecoGestao = (dominio = DOMINIO_DO_SITE) => (dominio ? `https://gestao.${dominio}` : '');

export const ENDERECO_GESTAO = enderecoGestao();

export const eGestao = (hostname) => /^gestao\./i.test(String(hostname || ''));

export const EM_GESTAO = typeof window !== 'undefined' && eGestao(window.location.hostname);
