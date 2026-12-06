// Livraria Editora Adventista — Desenvolvido por Valentino Canguele · 926 445 277 · valentinocanguele@gmail.com
// © 2026 Valentino Canguele. Todos os direitos reservados. Proibido copiar, alterar ou redistribuir sem autorização escrita do autor.

import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { fetchSiteSettings } from '@/api/PlatformApi';
import { DAY_MS, readCache, writeCache } from '@/lib/localCache';
import { BRAND, CORES_DO_LOGOTIPO, definirLogoDoSite, definirNomeDoSite, nomeDoSite } from '@/lib/brand';
import { withCacheBust } from '@/lib/imageUrl';
import { applyShopTheme } from '@/lib/shopTheme';

const THEME_DEFAULTS = {
  primary_color: CORES_DO_LOGOTIPO.azul,
  pwa_theme_color: CORES_DO_LOGOTIPO.marinho,
  highlight_color: CORES_DO_LOGOTIPO.dourado,
  ui_glass_enabled: true,
  ui_glass_opacity: 0.72,
  shop_bg_mode: 'image',
  shop_bg_overlay: 0.55,
};

const SiteSettingsContext = createContext(null);

// As configurações públicas da última visita (até 7 dias): quem volta vê logo o tema, os textos e
// as regras da loja certos, e a versão nova chega por trás (lib/localCache.js).
const CACHE_KEY = 'definicoes:v1';
const CACHE_MAX_AGE = 7 * DAY_MS;

function applyHead(data) {
  if (typeof document === 'undefined' || !data) return;
  // sem favicon no painel, o emblema da escola (se houver) faz de favicon
  const favicon = data.favicon_url || data.emblema_url;
  if (favicon) {
    const favHref = withCacheBust(favicon, data.assets_version);
    let link = document.querySelector("link[rel='icon']");
    if (!link) {
      link = document.createElement('link');
      link.rel = 'icon';
      document.head.appendChild(link);
    }
    link.href = favHref;
  }
  if (data.pwa_theme_color) {
    let meta = document.querySelector("meta[name='theme-color']");
    if (!meta) {
      meta = document.createElement('meta');
      meta.name = 'theme-color';
      document.head.appendChild(meta);
    }
    meta.content = data.pwa_theme_color;
  }
}

export function SiteSettingsProvider({ children }) {
  const [cached] = useState(() => {
    const guardadas = readCache(CACHE_KEY, CACHE_MAX_AGE);
    definirNomeDoSite(guardadas?.site_name);
    definirLogoDoSite(guardadas?.logo_url ? withCacheBust(guardadas.logo_url, guardadas.assets_version) : '');
    return guardadas;
  });
  const [settings, setSettings] = useState(() => ({
    ...BRAND,
    ...THEME_DEFAULTS,
    site_name: BRAND.name,
    logo_url: '',
    favicon_url: '',
    emblema_url: '',
    assets_version: '',
    shipping_free_threshold: 20000,
    shipping_cost: 1500,
    pwa_enabled: true,
    maintenance_mode: false,
    google_oauth_enabled: false,
    ...(cached || {}),
  }));
  // Com uma cópia guardada já não se espera: os ecrãs que aguardam as configurações mostram-se logo.
  const [loading, setLoading] = useState(!cached);

  useEffect(() => {
    applyShopTheme(cached ? { ...THEME_DEFAULTS, ...cached } : THEME_DEFAULTS);
    if (cached) applyHead(cached);
  }, [cached]);

  // Chamado sem argumentos (o painel, depois de gravar) vai sempre ao servidor: a resposta
  // pública do `/settings` fica uns segundos em cache no browser, e o admin tem de ver logo
  // o que acabou de gravar. No arranque aceita-se a cópia em cache.
  const refresh = useCallback(async ({ fresh = true } = {}) => {
    try {
      const data = await fetchSiteSettings({ fresh });
      writeCache(CACHE_KEY, data);
      const merged = { ...THEME_DEFAULTS, ...data };
      setSettings((prev) => ({ ...prev, ...merged }));
      applyShopTheme(merged);
      applyHead(data);
      // O nome da loja só substitui o título genérico. Cada página põe o seu (<Helmet>), e a
      // resposta do /settings chega muitas vezes depois: escrever por cima deixava a FAQ, a
      // loja, os contactos… com "Livraria Adventista" no separador, no histórico e na Google
      // (medido pela auditoria visual: só escapava quem carregava mais devagar do que ela).
      //
      // Edu_REDE: o nome é o do painel. As páginas que já puseram «Título — <nome antigo>»
      // passam a ter o nome novo, e os títulos seguintes (pageTitle) já saem com ele.
      const anterior = nomeDoSite();
      definirNomeDoSite(data.site_name);
      definirLogoDoSite(data.logo_url ? withCacheBust(data.logo_url, data.assets_version) : '');
      const novo = nomeDoSite();
      if (novo !== anterior) {
        const titulo = document.title;
        if (titulo === BRAND.name || titulo === anterior) document.title = novo;
        else if (titulo.endsWith(` — ${anterior}`)) document.title = `${titulo.slice(0, -anterior.length)}${novo}`;
      }
    } catch {
      // Sem resposta: fica a cópia guardada (se havia) ou as de omissão.
      setSettings((prev) => ({ ...THEME_DEFAULTS, ...prev }));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { refresh({ fresh: false }); }, [refresh]);

  return (
    <SiteSettingsContext.Provider value={{ settings, loading, refresh }}>
      {children}
    </SiteSettingsContext.Provider>
  );
}

export const useSiteSettings = () => useContext(SiteSettingsContext);

