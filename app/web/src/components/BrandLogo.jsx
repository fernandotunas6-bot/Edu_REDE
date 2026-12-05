// Livraria Editora Adventista — Desenvolvido por Valentino Canguele · 926 445 277 · valentinocanguele@gmail.com
// © 2026 Valentino Canguele. Todos os direitos reservados. Proibido copiar, alterar ou redistribuir sem autorização escrita do autor.

import React from 'react';
import { Link } from 'react-router-dom';
import { BookOpen } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useSiteSettings } from '@/hooks/useSiteSettings';
import { withCacheBust } from '@/lib/imageUrl';
import { BRAND, EMBLEMA_POR_OMISSAO, LOGO_CLARO_POR_OMISSAO, LOGO_POR_OMISSAO } from '@/lib/brand';

export function BrandLogo({ className, linkTo = '/', variant = 'default', showText = true, collapseToIcon = false }) {
  const { settings } = useSiteSettings();
  const isLight = variant === 'light';
  const isIconOnly = variant === 'icon';
  const siteName = settings?.site_name || BRAND.name;
  const hasCustomLogo = Boolean(settings?.logo_url);
  // Edu_REDE: sem logotipo no painel, o da Educação Adventista (lib/brand.js), com o nome da
  // escola ao lado; em fundo escuro, sobre a placa branca (as cores da marca não se mudam). O
  // emblema neutro fica para os espaços de ícone, onde a assinatura não caberia.
  const defaultLogo = isLight ? LOGO_CLARO_POR_OMISSAO : LOGO_POR_OMISSAO;
  const emblem = isLight ? '/logo-icon-light.svg' : EMBLEMA_POR_OMISSAO;
  const logoUrl = hasCustomLogo
    ? withCacheBust(settings.logo_url, settings.assets_version)
    : defaultLogo;
  const primaryColor = settings?.primary_color || '#0ea5c9';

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

  const DEFAULT_HORIZONTAL = [
    '/logo-compact.svg', '/logo-compact-light.svg',
    '/logo.svg', '/logo-light.svg', '/logo.png', '/logo-light.png',
  ];
  const isHorizontalLogo = !hasCustomLogo || DEFAULT_HORIZONTAL.includes(settings.logo_url);
  // Em telemóvel o lockup mede 164px e os ícones do cabeçalho 188px, o que não cabe nos
  // 343px da barra: o logótipo ficava encostado aos ícones. Aí fica só o emblema, e a
  // assinatura volta a partir de `sm`. Só com o logótipo da casa — de um carregado pelo
  // administrador não há emblema separado.
  //
  // E volta a encolher entre `lg` e `xl` (1024–1279px), pela mesma razão: é aí que o menu de
  // computador liga, e a linha do cabeçalho passa a precisar de 1085px quando o contentor só
  // tem 960. Medido no navegador: o logótipo 182px, o menu 603 e os ícones 276. Sem isto a
  // linha transborda 94px — e na ficha do produto, onde o cabeçalho é `sticky` (em fluxo) em
  // vez de `fixed`, esse excesso vira uma barra de deslocamento horizontal na página toda.
  // O emblema poupa os ~138px que faltam, e o lockup volta no `xl`.
  //
  // Edu_REDE: o logotipo da Educação Adventista mede 130px a 36px de altura e já cabe no
  // telemóvel; só entre `lg` e `xl` dá o lugar ao emblema.
  const collapses = collapseToIcon && !hasCustomLogo;

  const content = (
    <div className={cn('flex items-center gap-2.5', className)}>
      {collapses && (
        <img
          src={emblem}
          alt={siteName}
          className="h-11 w-11 object-contain shrink-0 hidden lg:block xl:hidden"
        />
      )}
      {isHorizontalLogo ? (
        <>
        <img
          key={logoUrl}
          src={logoUrl}
          alt={siteName}
          className={cn(
            'h-9 sm:h-10 w-auto max-w-[190px] sm:max-w-[220px] object-contain shrink-0',
            collapses && 'lg:hidden xl:block',
            isLight && hasCustomLogo && 'brightness-110 drop-shadow-[0_1px_2px_rgba(255,255,255,0.2)]'
          )}
        />
        {/* O logotipo de omissão não diz o nome da escola: vai ao lado (no cabeçalho, só no `xl`, onde há lugar). */}
        {!hasCustomLogo && showText && (
          <span className={cn('max-w-[180px] truncate text-sm font-semibold leading-tight', collapseToIcon ? 'hidden xl:block' : 'hidden sm:block', isLight ? 'text-white' : 'text-foreground')}>
            {siteName}
          </span>
        )}
        </>
      ) : (
        <>
          <div
            className={cn(
              'flex items-center justify-center h-9 w-9 sm:h-10 sm:w-10 rounded-lg shrink-0 overflow-hidden',
              isLight ? 'bg-white/10' : 'bg-marca/10'
            )}
            style={!isLight ? { backgroundColor: `${primaryColor}18` } : undefined}
          >
            {logoUrl ? (
              <img key={logoUrl} src={logoUrl} alt={siteName} className="h-full w-full object-contain p-0.5" />
            ) : (
              <BookOpen className={cn('h-5 w-5 sm:h-6 sm:w-6', isLight ? 'text-[#22d3ee]' : '')} style={!isLight ? { color: primaryColor } : undefined} />
            )}
          </div>
          {showText && (
            <span className={cn('font-bold text-sm sm:text-base hidden sm:block max-w-[220px] truncate', collapseToIcon && 'lg:hidden xl:block', isLight ? 'text-white' : 'text-foreground')}>
              {siteName}
            </span>
          )}
        </>
      )}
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
