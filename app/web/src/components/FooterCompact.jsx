// Livraria Editora Adventista — Desenvolvido por Valentino Canguele · 926 445 277 · valentinocanguele@gmail.com
// © 2026 Valentino Canguele. Todos os direitos reservados. Proibido copiar, alterar ou redistribuir sem autorização escrita do autor.

import React from 'react';
import { Link } from 'react-router-dom';
import { Facebook, HelpCircle, Info, Instagram, MessageCircle, ShieldCheck, Youtube } from 'lucide-react';
import { useSiteSettings } from '@/hooks/useSiteSettings';
import { ligacaoKanguele } from '@/lib/kanguele';
import { BRAND } from '@/lib/brand';
import { safeLinkUrl } from '@/lib/safeLink';
import { eAppNativa } from '@/lib/nativeApp';

// Dentro dos apps não há nada para descarregar: a ligação para a página /app não aparece.
const NO_APP = eAppNativa();

/**
 * Rodapé do telemóvel (todas as páginas: o `Footer` escolhe este abaixo de 768 px).
 *
 * A barra de baixo leva ao Início, à Comunidade, aos Avisos e à Conta. O resto — a política de
 * privacidade, os contactos, a ajuda e a app — só está aqui, numa altura curta: os atalhos, as
 * redes e os direitos.
 */
export default function FooterCompact() {
  const { settings } = useSiteSettings();
  const whatsapp = String(settings.whatsapp || settings.contact_phone || '').replace(/\D/g, '');
  const copyright = settings.footer_copyright
    || `© ${new Date().getFullYear()} ${settings.site_name || BRAND.name}`;

  const atalho = 'flex min-h-11 items-center gap-2 rounded-xl border border-background/15 bg-background/5 px-3 py-2.5 text-sm text-background/85 transition-colors active:bg-background/15';
  const redes = [
    { href: safeLinkUrl(settings.facebook), label: 'Página de Facebook da escola', Icon: Facebook },
    { href: safeLinkUrl(settings.instagram), label: 'Instagram da escola', Icon: Instagram },
    { href: safeLinkUrl(settings.youtube), label: 'Canal do YouTube da escola', Icon: Youtube },
  ].filter((r) => r.href);
  const pe = 'inline-flex min-h-11 items-center text-xs text-background/70 underline underline-offset-2';

  return (
    // O espaço da barra de navegação inferior já está reservado no fim do `body`
    // (index.css). Aqui o rodapé desce por cima dele (margem negativa e o mesmo espaço por
    // dentro): o fundo escuro chega ao fundo do ecrã — sem a faixa clara que aparecia quando a
    // barra se esconde — e a página não fica com o espaço a dobrar.
    // Com o aviso «Instalar App» à vista, soma-se a altura dele (PwaInstallBanner): no fim da
    // página tapava «Termos e condições».
    <footer
      className="bg-foreground text-background md:hidden"
      style={{
        paddingBottom: 'calc(var(--barra-navegacao-total, 0px) + var(--aviso-instalar, 0px) + var(--aviso-instalar-direita, 0px))',
        marginBottom: 'calc(-1 * var(--barra-navegacao-total, 0px))',
      }}
    >
      {/* Em baixo, espaço para os botões flutuantes (chat e voltar ao topo): no fim da página
          ficavam por cima da privacidade e das perguntas frequentes. */}
      <div className="container-custom pb-24 pt-8">
        <nav aria-label="Apoio" className="grid grid-cols-2 gap-2">
          <Link to="/faq" className={atalho}>
            <HelpCircle className="h-4 w-4 shrink-0 text-[#22d3ee]" aria-hidden="true" />
            Ajuda
          </Link>
          <Link to="/about" className={atalho}>
            <Info className="h-4 w-4 shrink-0 text-[#22d3ee]" aria-hidden="true" />
            Sobre
          </Link>
          {whatsapp ? (
            <a href={`https://wa.me/${whatsapp}`} target="_blank" rel="noopener noreferrer" className={atalho}>
              <MessageCircle className="h-4 w-4 shrink-0 text-[#22d3ee]" aria-hidden="true" />
              WhatsApp
            </a>
          ) : (
            <Link to="/contact" className={atalho}>
              <MessageCircle className="h-4 w-4 shrink-0 text-[#22d3ee]" aria-hidden="true" />
              Contactos
            </Link>
          )}
          <Link to="/profile?tab=security" className={atalho}>
            <ShieldCheck className="h-4 w-4 shrink-0 text-[#22d3ee]" aria-hidden="true" />
            Segurança
          </Link>
        </nav>

        {redes.length > 0 && (
          <div className="mt-4 flex justify-center gap-2">
            {redes.map(({ href, label, Icon }) => (
              <a key={label} href={href} target="_blank" rel="noopener noreferrer" aria-label={label} className="flex h-11 w-11 items-center justify-center rounded-full text-background/70 transition-colors active:bg-background/15">
                <Icon className="h-5 w-5" aria-hidden="true" />
              </a>
            ))}
          </div>
        )}

        <div className="mt-4 flex flex-wrap items-center justify-center gap-x-4 border-t border-background/20 pt-3 text-center">
          <p className="w-full py-1 text-xs text-background/70">{copyright}</p>
          {/* Crédito de quem desenvolveu: o texto é fixo; o endereço vem das Configurações (lib/kanguele.js). */}
          <p className="w-full pb-1 text-xs text-background/70">
            Desenvolvido pela{' '}
            <a href={ligacaoKanguele(settings.kangest_url)} target="_blank" rel="noopener" className="underline underline-offset-2">Kanguele</a>
          </p>
          <Link to="/privacidade" className={pe}>
            Política de privacidade
          </Link>
          <Link to="/termos" className={pe}>
            Termos e condições
          </Link>
          <Link to="/faq" className={pe}>
            Perguntas frequentes
          </Link>
          {!NO_APP && (
            <Link to="/app" className={pe}>
              Descarregar a app
            </Link>
          )}
        </div>
      </div>
    </footer>
  );
}
