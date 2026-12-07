// Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).

import { useMemo } from 'react';
import { useSiteSettings } from '@/hooks/useSiteSettings';
import { marcaDe } from '@/lib/brand';
import { withCacheBust } from '@/lib/imageUrl';

/**
 * O nome, o logotipo e os contactos da escola (marcaDe em lib/brand.js), com o logotipo do painel
 * pronto a usar (cache-bust da versão das imagens). Sem definições — fora do provider —, as omissões.
 */
export function useMarca() {
  const settings = useSiteSettings()?.settings;
  return useMemo(() => {
    const marca = marcaDe(settings);
    if (!marca.proprio) return marca;
    const logo = withCacheBust(marca.logo, settings?.assets_version);
    return { ...marca, logo, logoClaro: logo, emblema: logo };
  }, [settings]);
}
