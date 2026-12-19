// Livraria Editora Adventista — Desenvolvido por Valentino Canguele · 926 445 277 · valentinocanguele@gmail.com
// © 2026 Valentino Canguele. Todos os direitos reservados. Proibido copiar, alterar ou redistribuir sem autorização escrita do autor.

import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Facebook, Instagram, Youtube, Mail, CheckCircle2, CreditCard, MessageCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useToast } from '@/hooks/use-toast';
import { useSiteSettings } from '@/hooks/useSiteSettings';
import TurnstileWidget, { mensagemSemToken, useTurnstileToken } from '@/components/TurnstileWidget';
import { subscribeNewsletter } from '@/api/EcommerceApi';
import { getPaymentMethods } from '@/api/PlatformApi';
import BrandLogo from '@/components/BrandLogo';
import { BRAND } from '@/lib/brand';
import { safeLinkUrl } from '@/lib/safeLink';
import { ligacaoKanguele } from '@/lib/kanguele';
import SafeLink from '@/components/SafeLink.jsx';
import { m as motion, AnimatePresence } from 'framer-motion';
import { useIsMobile } from '@/hooks/use-mobile';
import { useAfterLoad } from '@/hooks/useAfterLoad';
import FooterCompact from '@/components/FooterCompact.jsx';
import { eAppNativa } from '@/lib/nativeApp';

// Dentro dos apps não há nada para descarregar: a ligação para a página /app não aparece.
const NO_APP = eAppNativa();

// Só caminhos que existem no App.jsx. O separador do perfil vai no URL (/profile?tab=…),
// como no painel, para estes atalhos abrirem já na secção certa.
const DEFAULT_FOOTER_COLUMNS = [
  {
    title: 'Apoio',
    links: [
      { label: 'Perguntas frequentes', url: '/faq', internal: true },
      { label: 'Falar connosco', url: '/contact', internal: true },
      { label: 'Descarregar a app', url: '/app', internal: true },
    ],
  },
  {
    title: 'A REDE',
    links: [
      { label: 'Sobre nós', url: '/about', internal: true },
      { label: 'Comunidade', url: '/comunidade', internal: true },
      { label: 'Materiais', url: '/materiais', internal: true },
      { label: 'Novidades', url: '/novidades', internal: true },
    ],
  },
  {
    title: 'A minha conta',
    links: [
      { label: 'Entrar ou criar conta', url: '/login', internal: true },
      { label: 'Dados pessoais', url: '/profile?tab=settings', internal: true },
      { label: 'Avisos e notificações', url: '/profile?tab=notifications', internal: true },
      { label: 'Palavra-passe e segurança', url: '/profile?tab=security', internal: true },
    ],
  },
];

const ESTILO_LINK = 'block py-1.5 text-sm text-background/70 hover:text-[#22d3ee] transition-colors';

/**
 * Uma ligação de uma coluna do rodapé. O endereço vem de `site_settings.footer_columns`,
 * JSON escrito no painel: ver `components/SafeLink.jsx` para o que isso implica.
 *
 * A etiqueta `internal` do JSON é ignorada de propósito — quem decide é o próprio endereço.
 * Um `https://…` marcado como interno ia para o `<Link>` do Router como se fosse um caminho
 * desta aplicação.
 */
function FooterLink({ link }) {
  return (
    <SafeLink
      to={link?.url}
      className={ESTILO_LINK}
      fallbackClassName="block py-1.5 text-sm text-background/40"
    >
      {String(link?.label ?? '')}
    </SafeLink>
  );
}

const Footer = () => {
  const [email, setEmail] = useState('');
  const [payments, setPayments] = useState([]);
  const [submitting, setSubmitting] = useState(false);
  const [subscribed, setSubscribed] = useState(false);
  const { toast } = useToast();
  const { settings } = useSiteSettings();
  const human = useTurnstileToken();

  // Sem a pontuação final: a frase leva "." a seguir, e uma frase escrita no painel já com ponto
  // final saía "transforma.. Literatura cristã".
  const tagline = String(settings.footer_tagline || settings.tagline || BRAND.tagline).trim().replace(/[.!?…]+$/, '');
  const copyright = settings.footer_copyright || `© ${new Date().getFullYear()} ${settings.site_name || BRAND.name}. Todos os direitos reservados.`;
  const columns = Array.isArray(settings.footer_columns) && settings.footer_columns.length > 0
    ? settings.footer_columns
    : DEFAULT_FOOTER_COLUMNS;

  // Os métodos de pagamento que o admin tem activos — os mesmos que o checkout aceita. Pedidos
  // ao primeiro gesto ou uns segundos depois do load: o rodapé está no fim, e este pedido
  // competia com a página.
  const afterLoad = useAfterLoad();
  useEffect(() => {
    if (!afterLoad) return;
    getPaymentMethods().then((d) => setPayments(d?.methods || [])).catch(() => {});
  }, [afterLoad]);

  const whatsappDigits = (settings.whatsapp || settings.contact_phone || '').replace(/\D/g, '');

  const handleNewsletterSubmit = async (e) => {
    e.preventDefault();
    if (!email.trim()) return;
    setSubmitting(true);
    // sem o token ainda: espera-se por ele (botão trancado) e a subscrição segue sozinha
    const tokenHumano = settings.turnstile_site_key ? (human.token || await human.aguardar()) : '';
    if (settings.turnstile_site_key && !tokenHumano) {
      setSubmitting(false);
      toast({ variant: 'destructive', title: 'Não foi possível subscrever', description: mensagemSemToken(human.ultimoErro()) });
      return;
    }
    try {
      // Dupla confirmação: a subscrição só vale depois de carregar no link do email.
      await subscribeNewsletter(email.trim(), { turnstileToken: tokenHumano });
      setSubscribed(true);
      setEmail('');
    } catch (err) {
      toast({ variant: 'destructive', title: 'Erro', description: err.message || 'Não foi possível subscrever.' });
    } finally {
      setSubmitting(false);
      human.reset();
    }
  };

  return (
    // Fundo sólido sempre: por baixo do rodapé não há nada para desfocar, e o "vidro" sobre o
    // fundo claro deixava-o cinzento, com o texto abaixo do contraste mínimo (3,4:1).
    // Com o aviso «Instalar App» à vista, o fim do rodapé ganha a altura dele (PwaInstallBanner,
    // canto direito): no fim da página tapava a «Política de privacidade» e os «Termos e condições».
    <footer
      className="bg-foreground text-background"
      style={{ paddingBottom: 'calc(var(--aviso-instalar, 0px) + var(--aviso-instalar-direita, 0px))' }}
    >
      <div className="container-custom section-spacing">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-12 mb-12">
          <div className="lg:col-span-4">
            <BrandLogo linkTo="/" variant="light" />
            <p className="text-background/70 text-sm mb-6">
              {tagline}. Literatura cristã, educação e inspiração para toda a família.
            </p>
            <div className="flex gap-4">
              {safeLinkUrl(settings.facebook) && (
                <a href={safeLinkUrl(settings.facebook)} target="_blank" rel="noopener noreferrer" aria-label="Página de Facebook da livraria" className="text-background/60 hover:text-[#22d3ee] transition-colors">
                  <Facebook className="h-5 w-5" />
                </a>
              )}
              {safeLinkUrl(settings.instagram) && (
                <a href={safeLinkUrl(settings.instagram)} target="_blank" rel="noopener noreferrer" aria-label="Instagram da livraria" className="text-background/60 hover:text-[#22d3ee] transition-colors">
                  <Instagram className="h-5 w-5" />
                </a>
              )}
              {safeLinkUrl(settings.youtube) && (
                <a href={safeLinkUrl(settings.youtube)} target="_blank" rel="noopener noreferrer" aria-label="Canal do YouTube da livraria" className="text-background/60 hover:text-[#22d3ee] transition-colors">
                  <Youtube className="h-5 w-5" />
                </a>
              )}
            </div>
            {(settings.contact_email || settings.contact_phone || settings.whatsapp) && (
              <div className="text-sm text-background/60 mt-4 space-y-1">
                {settings.contact_email && <p>{settings.contact_email}</p>}
                {settings.contact_phone && <p>{settings.contact_phone}</p>}
                {settings.whatsapp && settings.whatsapp !== settings.contact_phone && <p>{settings.whatsapp}</p>}
              </div>
            )}
          </div>

          {columns.map((col) => (
            <div key={col.title} className="lg:col-span-2">
              <h4 className="text-lg font-semibold mb-4 text-background">{col.title}</h4>
              <ul className="space-y-1">
                {(col.links || []).filter((link) => !(NO_APP && link?.url === '/app')).map((link) => (
                  <li key={link.label}><FooterLink link={link} /></li>
                ))}
              </ul>
            </div>
          ))}

          <div className="lg:col-span-4">
            <div className="relative rounded-2xl bg-white/5 border border-white/10 p-6 shadow-xl backdrop-blur-md overflow-hidden">
              <div className="absolute top-0 right-0 -mt-4 -mr-4 w-24 h-24 bg-marca/20 rounded-full blur-xl pointer-events-none" />
              
              <AnimatePresence mode="wait">
                {!subscribed ? (
                  <motion.div
                    key="form"
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -10 }}
                    className="space-y-4"
                  >
                    <div>
                      <h4 className="text-lg font-extrabold text-background flex items-center gap-2">
                        Newsletter
                      </h4>
                      <p className="text-xs text-background/70 mt-1">
                        Receba por email os lançamentos e as novidades da livraria.
                      </p>
                    </div>

                    <form onSubmit={handleNewsletterSubmit} className="space-y-3">
                      <div className="relative">
                        <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-background/70" />
                        <Input
                          type="email"
                          aria-label="Email para receber novidades"
                          autoComplete="email"
                          placeholder="Digite o seu melhor email"
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          required
                          className="bg-background/5 border-background/10 text-background placeholder:text-background/70 pl-10 focus-visible:ring-marca focus-visible:border-marca h-11 rounded-xl"
                        />
                      </div>
                      <TurnstileWidget siteKey={settings.turnstile_site_key} onToken={human.setToken} onErro={human.setErro} resetKey={human.resetKey} action="newsletter" />
                      <Button 
                        type="submit" 
                        className="w-full bg-primary hover:bg-[#0891b2] text-white font-bold h-11 rounded-xl shadow-[0_4px_14px_rgba(14,165,201,0.3)] hover:shadow-[0_6px_20px_rgba(14,165,201,0.4)] transition-all flex items-center justify-center cursor-pointer" 
                        disabled={submitting}
                      >
                        <Mail className="h-4 w-4 mr-2" />
                        {submitting ? 'A processar...' : 'Subscrever Agora'}
                      </Button>
                    </form>

                    <p className="text-[11px] text-background/75 text-center">
                      🔒 Respeitamos a sua privacidade. Cancele com um clique.
                    </p>
                  </motion.div>
                ) : (
                  <motion.div
                    key="success"
                    initial={{ opacity: 0, scale: 0.95 }}
                    animate={{ opacity: 1, scale: 1 }}
                    className="text-center py-6 space-y-4"
                  >
                    <div className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-emerald-500/20 text-emerald-400 mb-2 border border-emerald-500/30">
                      <CheckCircle2 className="h-6 w-6" />
                    </div>
                    <div>
                      <h4 className="text-lg font-bold text-background">Confirme no seu email</h4>
                      <p className="text-xs text-background/70 mt-2 leading-relaxed">
                        Enviámos uma mensagem com um link para confirmar. Sem a confirmação não lhe enviamos nada; depois,
                        pode deixar de receber as novidades quando quiser.
                      </p>
                    </div>
                    <Button 
                      variant="outline" 
                      onClick={() => setSubscribed(false)} 
                      className="text-xs h-8 border-white/20 text-background hover:bg-white/10 rounded-lg"
                    >
                      Inscrever outro email
                    </Button>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        </div>

        {/* O contacto e os métodos de pagamento activos (os mesmos que a escola aceita). */}
        <div className="grid gap-8 lg:grid-cols-12 mb-12 border-t border-background/20 pt-10">
          {whatsappDigits && (
            <div className="lg:col-span-4">
              <h4 className="text-lg font-semibold mb-4 text-background">Falar connosco</h4>
              <a
                href={`https://wa.me/${whatsappDigits}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-3 text-sm text-background/70 hover:text-[#22d3ee] transition-colors"
              >
                <MessageCircle className="h-4 w-4 text-[#22d3ee] shrink-0" aria-hidden="true" />
                Falar por WhatsApp
              </a>
            </div>
          )}

          {payments.length > 0 && (
            <div className="lg:col-span-3">
              <h4 className="text-lg font-semibold mb-4 text-background flex items-center gap-2">
                <CreditCard className="h-4 w-4 text-[#22d3ee]" aria-hidden="true" />
                Pagamentos aceites
              </h4>
              <ul className="flex flex-wrap gap-2">
                {payments.map((m) => (
                  <li
                    key={m.id || m.code}
                    className="rounded-md border border-background/20 bg-background/10 px-2.5 py-1 text-xs text-background/80"
                  >
                    {m.name}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        <div className="flex flex-col items-center gap-2 border-t border-background/20 pt-8 text-center sm:flex-row sm:justify-center sm:gap-4">
          <p className="text-sm text-background/70">{copyright}</p>
          {/* Crédito de quem desenvolveu: o texto é fixo, fora das definições do painel; o endereço do site da Kanguele
              vem das Configurações (Rodapé), e um inválido volta ao de omissão (lib/kanguele.js). */}
          <p className="text-sm text-background/70">
            Desenvolvido pela{' '}
            <a href={ligacaoKanguele(settings.kangest_url)} target="_blank" rel="noopener" className="underline underline-offset-2 hover:text-[#22d3ee]">Kanguele</a>
          </p>
          {/* Fora das colunas, que o painel pode mudar: as páginas legais ficam sempre ligadas. */}
          <Link to="/privacidade" className="text-sm text-background/70 underline underline-offset-2 hover:text-[#22d3ee]">Política de privacidade</Link>
          <Link to="/termos" className="text-sm text-background/70 underline underline-offset-2 hover:text-[#22d3ee]">Termos e condições</Link>
        </div>
      </div>
    </footer>
  );
};

/**
 * Rodapé de todas as páginas: no telemóvel a versão curta (o essencial que a barra de baixo
 * não tem: contactos, ajuda, privacidade), no computador o completo.
 *
 * Antes só a página inicial, a loja, as categorias e as colecções trocavam de rodapé; nas
 * outras dezasseis o telemóvel recebia o completo — newsletter e três colunas
 * — dois a três ecrãs de rolagem no fim de cada página. Um só, no telemóvel, e o completo nem
 * chega a montar (não pede os métodos de pagamento).
 */
function SiteFooter() {
  return useIsMobile() ? <FooterCompact /> : <Footer />;
}

export default SiteFooter;
