// Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).

import React, { useEffect, useMemo, useState } from 'react';
import { Helmet } from 'react-helmet';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Check, Facebook, Link2, Loader2, MessageCircle, Newspaper } from 'lucide-react';
import { Button } from '@/components/ui/button';
import Header from '@/components/Header.jsx';
import Footer from '@/components/Footer.jsx';
import ShoppingCart from '@/components/ShoppingCart.jsx';
import CartaoDeNoticia, { EtiquetaDaNoticia, ImagemDaNoticia } from '@/components/site/CartaoDeNoticia.jsx';
import { nomeDoSite, pageTitle } from '@/lib/brand';
import { CANONICAL_ORIGIN } from '@/lib/canonicalHost';
import { blocosDoTexto, dataDaNoticia, noticiaPorEndereco } from '@/lib/siteDaEscola';
import { breadcrumbJsonLd, jsonLdString, noticiaJsonLd } from '@/lib/structuredData';
import { buildWhatsAppShareUrl } from '@/lib/whatsapp';

/** O texto da notícia, em blocos (parágrafos, subtítulos e listas), sem HTML: o que a escola escreve fica texto. */
function TextoDaNoticia({ corpo }) {
  const blocos = useMemo(() => blocosDoTexto(corpo), [corpo]);
  return (
    <div className="space-y-5 text-lg leading-relaxed text-foreground/90">
      {blocos.map((b, i) => {
        if (b.tipo === 'subtitulo') return <h2 key={i} className="pt-3 text-2xl font-bold text-foreground">{b.texto}</h2>;
        if (b.tipo === 'lista') {
          return (
            <ul key={i} className="space-y-2 pl-1">
              {b.itens.map((item, j) => (
                <li key={j} className="flex gap-3">
                  <span aria-hidden="true" className="mt-2.5 h-2 w-2 shrink-0 rounded-full faixa-do-logotipo" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          );
        }
        return (
          <p key={i}>
            {b.linhas.map((l, j) => <React.Fragment key={j}>{j > 0 && <br />}{l}</React.Fragment>)}
          </p>
        );
      })}
    </div>
  );
}

function Partilhar({ titulo, endereco }) {
  const [copiado, setCopiado] = useState(false);
  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(endereco);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 2000);
    } catch { /* sem acesso à área de transferência: o endereço está na barra do navegador */ }
  };
  const botao = 'inline-flex h-10 items-center gap-2 rounded-full border border-border px-4 text-sm font-semibold transition hover:border-marca hover:text-primary';
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="mr-1 text-sm font-semibold text-muted-foreground">Partilhar:</span>
      <a className={botao} href={buildWhatsAppShareUrl(`${titulo}\n${endereco}`)} target="_blank" rel="noopener noreferrer">
        <MessageCircle className="h-4 w-4 text-green-700" aria-hidden="true" />WhatsApp
      </a>
      <a className={botao} href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(endereco)}`} target="_blank" rel="noopener noreferrer">
        <Facebook className="h-4 w-4 text-blue-700" aria-hidden="true" />Facebook
      </a>
      <button type="button" className={botao} onClick={copiar}>
        {copiado ? <Check className="h-4 w-4 text-emerald-600" aria-hidden="true" /> : <Link2 className="h-4 w-4" aria-hidden="true" />}
        {copiado ? 'Ligação copiada' : 'Copiar a ligação'}
      </button>
    </div>
  );
}

/** Uma notícia (/noticias/:slug): o título, a data, a imagem, o texto todo, a partilha e as três mais recentes. */
export default function NoticiaPage() {
  const { slug } = useParams();
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [noticia, setNoticia] = useState(undefined);
  const [erro, setErro] = useState('');

  useEffect(() => {
    let vivo = true;
    setNoticia(undefined);
    setErro('');
    noticiaPorEndereco(slug).then((n) => vivo && setNoticia(n), (e) => { if (vivo) { setErro(e.message); setNoticia(null); } });
    return () => { vivo = false; };
  }, [slug]);

  const origem = CANONICAL_ORIGIN || (typeof window !== 'undefined' ? window.location.origin : '');
  const endereco = `${origem}/noticias/${slug}`;
  const dados = useMemo(() => (noticia ? jsonLdString([
    noticiaJsonLd(noticia, { origin: origem }),
    breadcrumbJsonLd([
      { name: 'Início', url: `${origem}/` }, { name: 'Notícias', url: `${origem}/noticias` }, { name: noticia.titulo, url: endereco },
    ]),
  ]) : ''), [noticia, origem, endereco]);

  return (
    <>
      <Helmet>
        <title>{pageTitle(noticia?.titulo || 'Notícias')}</title>
        {noticia && <meta name="description" content={noticia.resumo || `${noticia.titulo} — ${nomeDoSite()}`} />}
        {noticia && <meta property="og:type" content="article" />}
        {noticia && <meta property="og:title" content={noticia.titulo} />}
        {noticia?.resumo && <meta property="og:description" content={noticia.resumo} />}
        {noticia?.imagem && <meta property="og:image" content={noticia.imagem.startsWith('/') ? `${origem}${noticia.imagem}` : noticia.imagem} />}
        {noticia && <link rel="canonical" href={endereco} />}
        {noticia === null && <meta name="robots" content="noindex" />}
        {dados && <script type="application/ld+json">{dados}</script>}
      </Helmet>
      <Header pinned onCartOpen={() => setIsCartOpen(true)} />
      <ShoppingCart isCartOpen={isCartOpen} setIsCartOpen={setIsCartOpen} />

      <main className="bg-background">
        {noticia === undefined ? (
          <div className="flex justify-center py-28"><Loader2 className="h-8 w-8 animate-spin text-primary" aria-label="A carregar" /></div>
        ) : !noticia ? (
          <section className="container-custom py-20 text-center">
            <Newspaper className="mx-auto mb-4 h-10 w-10 text-primary" aria-hidden="true" />
            <h1 className="text-3xl font-bold">{erro ? 'Não foi possível abrir a notícia' : 'Esta notícia não existe'}</h1>
            <p className="mx-auto mt-3 max-w-lg text-muted-foreground">
              {erro || 'Pode ter mudado de endereço ou já não estar publicada.'}
            </p>
            <Button asChild className="mt-6"><Link to="/noticias">Ver todas as notícias</Link></Button>
          </section>
        ) : (
          <>
            <article>
              <header className="container-custom max-w-4xl pt-8 sm:pt-12">
                <nav aria-label="Caminho" className="mb-6 text-sm">
                  <Link to="/noticias" className="inline-flex items-center gap-1.5 font-semibold text-primary hover:underline">
                    <ArrowLeft className="h-4 w-4" aria-hidden="true" />Notícias
                  </Link>
                </nav>
                <div className="mb-3 flex flex-wrap items-center gap-3 text-sm">
                  <EtiquetaDaNoticia categoria={noticia.categoria} />
                  <time dateTime={noticia.publicada_em} className="text-muted-foreground">{dataDaNoticia(noticia.publicada_em)}</time>
                </div>
                <h1 className="text-4xl font-bold leading-tight text-balance sm:text-5xl">{noticia.titulo}</h1>
                {noticia.resumo && <p className="mt-4 text-xl text-muted-foreground">{noticia.resumo}</p>}
              </header>

              <div className="container-custom mt-8 max-w-5xl">
                <div className="aspect-16/9 overflow-hidden rounded-2xl shadow-lg">
                  <ImagemDaNoticia imagem={noticia.imagem} prioridade />
                </div>
              </div>

              <div className="container-custom max-w-3xl py-10">
                <TextoDaNoticia corpo={noticia.corpo} />
                <div className="mt-10 border-t border-border pt-6">
                  <Partilhar titulo={noticia.titulo} endereco={endereco} />
                </div>
              </div>
            </article>

            {noticia.mais?.length > 0 && (
              <section aria-labelledby="mais-noticias" className="border-t border-border bg-muted/40">
                <div className="container-custom py-12">
                  <div className="mb-6 flex items-end justify-between gap-4">
                    <h2 id="mais-noticias" className="text-3xl font-bold">Mais notícias</h2>
                    <Link to="/noticias" className="text-sm font-semibold text-primary hover:underline">Ver todas</Link>
                  </div>
                  <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                    {noticia.mais.map((n) => <CartaoDeNoticia key={n.slug} noticia={n} />)}
                  </div>
                </div>
              </section>
            )}
          </>
        )}
      </main>
      <Footer />
    </>
  );
}
