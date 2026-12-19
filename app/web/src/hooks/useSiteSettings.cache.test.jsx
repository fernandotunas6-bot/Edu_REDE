// Livraria Editora Adventista — Desenvolvido por Valentino Canguele · 926 445 277 · valentinocanguele@gmail.com
// © 2026 Valentino Canguele. Todos os direitos reservados. Proibido copiar, alterar ou redistribuir sem autorização escrita do autor.

import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { writeCache } from '@/lib/localCache';
import { definirNomeDoSite, nomeDoSite, pageTitle } from '@/lib/brand';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let resolveFetch;
vi.mock('@/api/PlatformApi', () => ({
  fetchSiteSettings: vi.fn(() => new Promise((resolve, reject) => { resolveFetch = { resolve, reject }; })),
}));
vi.mock('@/lib/shopTheme', () => ({ applyShopTheme: vi.fn() }));

const { SiteSettingsProvider, useSiteSettings } = await import('@/hooks/useSiteSettings');

let root;
let host;
let seen;
function Probe() {
  seen = useSiteSettings();
  return null;
}
async function mount() {
  host = document.createElement('div');
  root = createRoot(host);
  await act(async () => root.render(<SiteSettingsProvider><Probe /></SiteSettingsProvider>));
}
afterEach(() => { act(() => root?.unmount()); localStorage.clear(); definirNomeDoSite(''); });

describe('configurações entre visitas', () => {
  it('quem volta vê logo as da última visita, sem esperar', async () => {
    writeCache('definicoes:v1', { site_name: 'Livraria (guardada)', shop_default_sort: 'title' });
    await mount();
    expect(seen.loading).toBe(false);
    expect(seen.settings.site_name).toBe('Livraria (guardada)');
    await act(async () => resolveFetch.resolve({ site_name: 'Livraria (nova)', shop_default_sort: 'price' }));
    expect(seen.settings.site_name).toBe('Livraria (nova)');
    expect(JSON.parse(localStorage.getItem('livraria:cache:definicoes:v1')).data.site_name).toBe('Livraria (nova)');
  });

  it('não escreve por cima do título que a página já pôs; só troca o nome no fim', async () => {
    document.title = 'FAQ — Colégio Adventista do Huambo';
    await mount();
    await act(async () => resolveFetch.resolve({ site_name: 'Colégio Adventista do Lubango' }));
    expect(document.title).toBe('FAQ — Colégio Adventista do Lubango');
    // e os títulos seguintes já saem com o nome do painel
    expect(nomeDoSite()).toBe('Colégio Adventista do Lubango');
    expect(pageTitle('Contacto')).toBe('Contacto — Colégio Adventista do Lubango');
  });

  it('o título genérico passa a ser o nome configurado da escola', async () => {
    document.title = 'Colégio Adventista do Huambo';
    await mount();
    await act(async () => resolveFetch.resolve({ site_name: 'Colégio Adventista — Lubango' }));
    expect(document.title).toBe('Colégio Adventista — Lubango');
  });

  it('na primeira visita espera; se o servidor falhar, não guarda nada', async () => {
    await mount();
    expect(seen.loading).toBe(true);
    await act(async () => resolveFetch.reject(new Error('sem rede')));
    expect(seen.loading).toBe(false);
    expect(localStorage.getItem('livraria:cache:definicoes:v1')).toBeNull();
  });
});

describe('título do separador', () => {
  it('as definições que chegam depois não apagam o título da página', async () => {
    document.title = 'Termos e condições — Colégio Adventista do Huambo';
    await mount();
    await act(async () => resolveFetch.resolve({ site_name: 'Escola X' }));
    expect(document.title).toBe('Termos e condições — Escola X');
    document.title = 'Uma página qualquer';
    await act(async () => resolveFetch.resolve({ site_name: 'Escola X' }));
    expect(document.title).toBe('Uma página qualquer');
  });

  it('sem título próprio da página, fica o nome da escola', async () => {
    document.title = 'Colégio Adventista do Huambo';
    await mount();
    await act(async () => resolveFetch.resolve({ site_name: 'Escola X' }));
    expect(document.title).toBe('Escola X');
  });
});
