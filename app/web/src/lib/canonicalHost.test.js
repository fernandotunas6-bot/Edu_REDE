// Livraria Editora Adventista — Desenvolvido por Valentino Canguele · 926 445 277 · valentinocanguele@gmail.com
// © 2026 Valentino Canguele. Todos os direitos reservados. Proibido copiar, alterar ou redistribuir sem autorização escrita do autor.

import { describe, it, expect } from 'vitest';
import { CANONICAL_ORIGIN, DOMINIO_DO_SITE, canonicalRedirect, eDoSite, origemDoSite } from '@/lib/canonicalHost';

const loc = (href) => {
  const u = new URL(href);
  return { hostname: u.hostname, pathname: u.pathname, search: u.search, hash: u.hash };
};

// vitest.config.js: VITE_SITE_URL = https://colegio.exemplo.ao
describe('o endereço do site', () => {
  it('vem do build (VITE_SITE_URL)', () => {
    expect(CANONICAL_ORIGIN).toBe('https://colegio.exemplo.ao');
    expect(DOMINIO_DO_SITE).toBe('colegio.exemplo.ao');
  });

  it('origemDoSite fica só com a origem, e recusa o que não é https', () => {
    expect(origemDoSite(' https://escola.ao/inicio?x=1 ')).toBe('https://escola.ao');
    expect(origemDoSite('http://localhost:3000/')).toBe('http://localhost:3000');
    expect(origemDoSite('http://escola.ao')).toBe('');
    expect(origemDoSite('javascript:alert(1)')).toBe('');
    expect(origemDoSite('https://eu:segredo@escola.ao')).toBe('');
    expect(origemDoSite('')).toBe('');
    expect(origemDoSite(undefined)).toBe('');
  });

  it('eDoSite: o domínio com e sem www, e mais nada', () => {
    expect(eDoSite('colegio.exemplo.ao')).toBe(true);
    expect(eDoSite('WWW.colegio.exemplo.ao')).toBe(true);
    expect(eDoSite('colegio.exemplo.ao.outro.com')).toBe(false);
    expect(eDoSite('outro-colegio.exemplo.ao')).toBe(false);
    expect(eDoSite('gestao.colegio.exemplo.ao')).toBe(false);
    expect(eDoSite('escola.ao', '')).toBe(false);
  });
});

describe('canonicalRedirect', () => {
  it('o www vai para o domínio principal, com caminho, pesquisa e #', () => {
    expect(canonicalRedirect(loc('https://www.colegio.exemplo.ao/shop?search=Fé#topo')))
      .toBe('https://colegio.exemplo.ao/shop?search=F%C3%A9#topo');
  });

  it('leva a sessão que a Google devolve no #', () => {
    expect(canonicalRedirect(loc('https://www.colegio.exemplo.ao/profile#access_token=abc&refresh_token=def')))
      .toBe('https://colegio.exemplo.ao/profile#access_token=abc&refresh_token=def');
  });

  it('com www no endereço configurado, o sem www vai para ele', () => {
    expect(canonicalRedirect(loc('https://escola.ao/escola'), 'https://www.escola.ao'))
      .toBe('https://www.escola.ao/escola');
    expect(canonicalRedirect(loc('https://www.escola.ao/escola'), 'https://www.escola.ao')).toBeNull();
  });

  it('não mexe no domínio principal, nas pré-visualizações nem no localhost', () => {
    expect(canonicalRedirect(loc('https://colegio.exemplo.ao/shop'))).toBeNull();
    expect(canonicalRedirect(loc('https://claude-ramo.edu-rede.pages.dev/'))).toBeNull();
    expect(canonicalRedirect(loc('http://localhost:3000/'))).toBeNull();
  });

  it('sem endereço configurado, não redirecciona', () => {
    expect(canonicalRedirect(loc('https://www.colegio.exemplo.ao/'), '')).toBeNull();
  });

  it('não rebenta sem endereço', () => {
    expect(canonicalRedirect(null)).toBeNull();
    expect(canonicalRedirect({})).toBeNull();
  });
});
