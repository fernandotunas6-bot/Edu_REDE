// Livraria Editora Adventista — Desenvolvido por Valentino Canguele · 926 445 277 · valentinocanguele@gmail.com
// © 2026 Valentino Canguele. Todos os direitos reservados. Proibido copiar, alterar ou redistribuir sem autorização escrita do autor.

/**
 * Um só endereço para o site da escola (Edu_REDE): o da variável `SITE_URL` do repositório, que o build recebe como
 * `VITE_SITE_URL` (deploy-cloudflare.yml). Sem ela, o endereço onde o site está a ser servido.
 *
 * Quem entrava pelo `www` tinha uma sessão e um carrinho à parte, porque a sessão, o carrinho e os favoritos ficam
 * guardados por domínio. O `_redirects` do Pages não redirecciona por domínio e o CSP não deixa correr scripts
 * inline, por isso faz-se aqui, no primeiro módulo a correr: o `www` vai para o endereço sem `www` (ou o contrário,
 * se o configurado tiver `www`). As pré-visualizações (`<ramo>.<projecto>.pages.dev`) e o localhost ficam como
 * estão. O caminho, a pesquisa e o `#` vão junto — é no `#` que a Google devolve a sessão.
 */

/** `https://escola.ao/qualquer/coisa` → `https://escola.ao`; vazio se não for um endereço https:// (ou http:// local). */
export function origemDoSite(valor) {
  const v = String(valor ?? '').trim();
  if (!v) return '';
  try {
    const u = new URL(v);
    const local = u.protocol === 'http:' && /^(localhost|127\.0\.0\.1)$/.test(u.hostname);
    if ((u.protocol !== 'https:' && !local) || u.username || u.password) return '';
    return u.origin;
  } catch {
    return '';
  }
}

/** O endereço configurado no build, ou vazio. */
export const ORIGEM_CONFIGURADA = origemDoSite(import.meta.env?.VITE_SITE_URL);

export const CANONICAL_ORIGIN = ORIGEM_CONFIGURADA
  || (typeof window !== 'undefined' && /^https?:/.test(window.location?.origin || '') ? window.location.origin : '');

const semWww = (h) => String(h || '').toLowerCase().replace(/^www\./, '');

/** O domínio do site (sem `www`), ou vazio sem endereço configurado. */
export const DOMINIO_DO_SITE = ORIGEM_CONFIGURADA ? semWww(new URL(ORIGEM_CONFIGURADA).hostname) : '';

/** O endereço é do próprio site (o configurado, com ou sem `www`)? */
export function eDoSite(hostname, dominio = DOMINIO_DO_SITE) {
  return !!dominio && semWww(hostname) === dominio;
}

/** Endereço para onde ir, ou null se este já é o certo (ou não é o do site). */
export function canonicalRedirect(loc, origem = ORIGEM_CONFIGURADA) {
  if (!loc || !origem) return null;
  const host = String(loc.hostname || '').toLowerCase();
  const certo = new URL(origem).hostname.toLowerCase();
  if (host === certo || !eDoSite(host, semWww(certo))) return null;
  return `${origem}${loc.pathname || '/'}${loc.search || ''}${loc.hash || ''}`;
}

export const REDIRECTING_TO_CANONICAL = (() => {
  if (typeof window === 'undefined') return false;
  const target = canonicalRedirect(window.location);
  if (!target) return false;
  window.location.replace(target);
  return true;
})();
