// Livraria Editora Adventista — Desenvolvido por Valentino Canguele · 926 445 277 · valentinocanguele@gmail.com
// © 2026 Valentino Canguele. Todos os direitos reservados. Proibido copiar, alterar ou redistribuir sem autorização escrita do autor.

import React, { useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Bell, Home, MessagesSquare, User } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { useIsMobile } from '@/hooks/use-mobile';
import { useHideOnScroll } from '@/hooks/useHideOnScroll';
import { useNotifications } from '@/hooks/useNotifications';
import { activeTab, bottomNavVisible } from '@/lib/mobileNav';
import { cn } from '@/lib/utils';

// Altura visível da barra (sem a área segura). Os flutuantes (chat, subir ao topo, avisos,
// instalar a app) somam-na pela variável --barra-navegacao, como já fazem com a barra de
// compra; ver index.css.
const ALTURA = 56;

/**
 * Navegação inferior do telemóvel: Início, Comunidade, Avisos e Conta. Só abaixo de 768 px e
 * fora dos ecrãs de tarefa. Não substitui nada: o cabeçalho continua igual; isto é um atalho ao
 * alcance do polegar.
 */
export default function MobileBottomNav() {
  const { pathname, search } = useLocation();
  const isMobile = useIsMobile();
  const isAuthed = !!useAuth()?.isAuthed;
  const visible = isMobile && bottomNavVisible(pathname);
  const tab = activeTab(pathname, search);
  // Desce → sai de cena e deixa o ecrã todo para o conteúdo; sobe → volta.
  const hidden = useHideOnScroll(visible);
  // Respostas e gostos por ler: o mesmo estado do sino (sem outro pedido à rede).
  const { unreadCommunity, unread } = useNotifications({ enabled: visible && isAuthed });

  useEffect(() => {
    const raiz = document.documentElement;
    // --barra-navegacao: a altura que se vê (os flutuantes já somam a área segura à parte).
    // --barra-navegacao-total: com a área segura, para o fim da página e para os avisos.
    // Escondida, os flutuantes (chat, subir ao topo) descem com ela; o espaço no fim da página
    // (--barra-navegacao-total) fica, para o conteúdo não saltar.
    raiz.style.setProperty('--barra-navegacao', visible && !hidden ? `${ALTURA}px` : '0px');
    raiz.style.setProperty('--barra-navegacao-total', visible ? `calc(${ALTURA}px + env(safe-area-inset-bottom, 0px))` : '0px');
    return () => {
      raiz.style.setProperty('--barra-navegacao', '0px');
      raiz.style.setProperty('--barra-navegacao-total', '0px');
    };
  }, [visible, hidden]);

  if (!visible) return null;

  const item = 'flex flex-1 flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors duration-fast';
  const cor = (activo) => (activo ? 'text-primary' : 'text-muted-foreground hover:text-foreground');

  return (
    <>
      <nav
        aria-label="Navegação principal"
        className={cn(
          'safe-bottom fixed inset-x-0 bottom-0 z-40 border-t border-border bg-background/95 backdrop-blur-xs transition-transform duration-300 ease-out motion-reduce:transition-none md:hidden',
          hidden && 'translate-y-full',
        )}
      >
        <div className="flex items-stretch" style={{ height: ALTURA }}>
          <Link to="/" className={cn(item, cor(tab === 'inicio'))} aria-current={tab === 'inicio' ? 'page' : undefined}>
            <Home className="h-5 w-5" aria-hidden="true" />
            Início
          </Link>
          <Link
            to="/comunidade"
            className={cn(item, cor(tab === 'comunidade'))}
            aria-current={tab === 'comunidade' ? 'page' : undefined}
            aria-label={unreadCommunity > 0 ? `Comunidade, ${unreadCommunity} ${unreadCommunity === 1 ? 'aviso' : 'avisos'} por ler` : undefined}
          >
            <span className="relative">
              <MessagesSquare className="h-5 w-5" aria-hidden="true" />
              {unreadCommunity > 0 && (
                <span className="absolute -right-2 -top-1.5 min-w-[1.1rem] rounded-full bg-[#dc2626] px-1 text-center text-[10px] font-bold leading-[1.1rem] text-white tabular-nums" aria-hidden="true">
                  {unreadCommunity > 9 ? '9+' : unreadCommunity}
                </span>
              )}
            </span>
            Comunidade
          </Link>
          <Link
            to="/profile?tab=notifications"
            className={cn(item, cor(tab === 'avisos'))}
            aria-current={tab === 'avisos' ? 'page' : undefined}
            aria-label={unread > 0 ? `Avisos, ${unread} por ler` : undefined}
          >
            <span className="relative">
              <Bell className="h-5 w-5" aria-hidden="true" />
              {unread > 0 && (
                <span className="absolute -right-2 -top-1.5 min-w-[1.1rem] rounded-full bg-primary px-1 text-center text-[10px] font-bold leading-[1.1rem] text-primary-foreground tabular-nums" aria-hidden="true">
                  {unread > 9 ? '9+' : unread}
                </span>
              )}
            </span>
            Avisos
          </Link>
          <Link to="/profile" className={cn(item, cor(tab === 'conta'))} aria-current={tab === 'conta' ? 'page' : undefined}>
            <User className="h-5 w-5" aria-hidden="true" />
            Conta
          </Link>
        </div>
      </nav>
    </>
  );
}
