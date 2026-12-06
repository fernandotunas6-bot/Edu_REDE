// Livraria Editora Adventista — Desenvolvido por Valentino Canguele · 926 445 277 · valentinocanguele@gmail.com
// © 2026 Valentino Canguele. Todos os direitos reservados. Proibido copiar, alterar ou redistribuir sem autorização escrita do autor.

import React from 'react';
import { Link } from 'react-router-dom';
import { cn } from '@/lib/utils';
import { useSiteSettings } from '@/hooks/useSiteSettings';
import { withCacheBust } from '@/lib/imageUrl';
import { BRAND, EMBLEMA_POR_OMISSAO, LOGO_POR_OMISSAO, logoGravado } from '@/lib/brand';

export function BrandLogo({ className, linkTo = '/', variant = 'default', showText = true, collapseToIcon = false }) {
  const { settings } = useSiteSettings();
  const isLight = variant === 'light';
  const isIconOnly = variant === 'icon';
  const siteName = settings?.site_name || BRAND.name;
  // Edu_REDE: sem logotipo no painel, o do colégio (lib/brand.js) — um disco com fundo branco próprio, que serve nos
  // fundos claros e nos escuros —, com o nome da escola ao lado. Nos espaços de ícone vai o emblema (o disco sem as
  // letras à volta, que aí não se leem), ou o que a escola carregou em Configurações → Imagens → Emblema.
  const customLogo = logoGravado(settings?.logo_url);
  const hasCustomLogo = Boolean(customLogo);
  const logoUrl = hasCustomLogo ? withCacheBust(customLogo, settings.assets_version) : LOGO_POR_OMISSAO;
  const emblem = String(settings?.emblema_url || '').trim() || EMBLEMA_POR_OMISSAO;
  const primaryColor = settings?.primary_color || '#083d87';

  if (isIconOnly) {
    const iconEl = (
      <img
        src={hasCustomLogo ? logoUrl : emblem}
        alt={siteName}
        className={cn('h-9 w-9 sm:h-10 sm:w-10 object-contain', className)}
      />
    );
    if (linkTo) {
      return (
        <Link to={linkTo} className="shrink-0 hover:opacity-90 transition-opacity" aria-label={`${siteName} — Início`}>
          {iconEl}
        </Link>
      );
    }
    return iconEl;
  }

  // O nome ao lado do disco. No cabeçalho (`collapseToIcon`) só a partir do `xl`: em telemóvel não cabe ao lado dos
  // ícones, e entre `lg` e `xl` o menu de computador precisa do lugar (medido: sem isto a linha transbordava 94px).
  const nomeAoLado = showText && (
    <span
      className={cn(
        'max-w-[170px] text-sm font-semibold leading-tight',
        collapseToIcon ? 'hidden xl:block' : 'hidden sm:block',
        isLight ? 'text-white' : 'text-foreground'
      )}
    >
      {siteName}
    </span>
  );

  const content = hasCustomLogo ? (
    <div className={cn('flex items-center gap-2.5', className)}>
      <div
        className={cn(
          'flex items-center justify-center h-9 w-9 sm:h-10 sm:w-10 rounded-lg shrink-0 overflow-hidden',
          isLight ? 'bg-white/10' : 'bg-marca/10'
        )}
        style={!isLight ? { backgroundColor: `${primaryColor}18` } : undefined}
      >
        <img key={logoUrl} src={logoUrl} alt={siteName} className="h-full w-full object-contain p-0.5" />
      </div>
      {showText && (
        <span className={cn('font-bold text-sm sm:text-base hidden sm:block max-w-[220px] truncate', collapseToIcon && 'lg:hidden xl:block', isLight ? 'text-white' : 'text-foreground')}>
          {siteName}
        </span>
      )}
    </div>
  ) : (
    <div className={cn('flex items-center gap-2.5', className)}>
      <img
        src={LOGO_POR_OMISSAO}
        alt={siteName}
        width={44}
        height={44}
        className={cn('h-10 w-10 sm:h-11 sm:w-11 object-contain shrink-0', isLight && 'drop-shadow-[0_1px_3px_rgba(0,0,0,0.35)]')}
      />
      {nomeAoLado}
    </div>
  );

  if (linkTo) {
    return (
      <Link to={linkTo} className="shrink-0 hover:opacity-90 transition-opacity" aria-label={`${siteName} — Início`}>
        {content}
      </Link>
    );
  }
  return content;
}

export default BrandLogo;
