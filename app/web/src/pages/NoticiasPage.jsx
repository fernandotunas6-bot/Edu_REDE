// Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).

import React, { useCallback, useEffect, useState } from 'react';
import { Helmet } from 'react-helmet';
import { Link, useSearchParams } from 'react-router-dom';
import { CalendarDays, Loader2, Newspaper } from 'lucide-react';
import { Button } from '@/components/ui/button';
import Header from '@/components/Header.jsx';
import Footer from '@/components/Footer.jsx';
import ShoppingCart from '@/components/ShoppingCart.jsx';
import CabecaDaPagina from '@/components/site/CabecaDaPagina.jsx';
import CartaoDeNoticia from '@/components/site/CartaoDeNoticia.jsx';
import { nomeDoSite, pageTitle } from '@/lib/brand';
import { CATEGORIAS_DE_NOTICIA, noticiasPublicas } from '@/lib/siteDaEscola';

const POR_PAGINA = 9;
const FILTROS = [['', 'Todas'], ['noticia', 'Notícias'], ['comunicado', 'Comunicados'], ['evento', 'Eventos'], ['conquista', 'Conquistas']];

/**
 * As notícias da escola (/noticias): a mais recente em grande e as outras em grelha, com os filtros por categoria
 * (?categoria=comunicado) e «Ver mais», que pede as seguintes a partir da data da última.
 */
export default function NoticiasPage() {
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [params, setParams] = useSearchParams();
  const categoria = CATEGORIAS_DE_NOTICIA[params.get('categoria')] ? params.get('categoria') : '';
  const [noticias, setNoticias] = useState(null);
  const [haMais, setHaMais] = useState(false);
  const [aCarregar, setACarregar] = useState(false);
  const [erro, setErro] = useState('');

  const carregar = useCallback(async (antes) => {
    setACarregar(true);
    setErro('');
    try {
      // Pede uma a mais para saber se há outra página.
      const lote = await noticiasPublicas({ limite: POR_PAGINA + 1, antes, categoria });
      setHaMais(lote.length > POR_PAGINA);
      setNoticias((ja) => [...(antes ? ja || [] : []), ...lote.slice(0, POR_PAGINA)]);
    } catch (e) {
      setErro(e.message);
      if (!antes) setNoticias([]);
    } finally {
      setACarregar(false);
    }
  }, [categoria]);

  useEffect(() => {
    setNoticias(null);
    carregar(null);
  }, [carregar]);

  const escolher = (c) => setParams(c ? { categoria: c } : {}, { replace: true });
  const [primeira, ...outras] = noticias || [];
  const ultima = noticias?.[noticias.length - 1];

  return (
    <>
      <Helmet>
        <title>{pageTitle('Notícias')}</title>
        <meta name="description" content={`As notícias, os comunicados e as conquistas de ${nomeDoSite()}.`} />
      </Helmet>
      <Header pinned onCartOpen={() => setIsCartOpen(true)} />
      <ShoppingCart isCartOpen={isCartOpen} setIsCartOpen={setIsCartOpen} />

      <main className="bg-background">
        <CabecaDaPagina
          antetitulo="Notícias"
          titulo="A vida da escola"
          descricao="O que acontece nas salas, nos eventos e na comunidade: notícias, comunicados aos encarregados e as conquistas dos alunos."
          imagem="/images/site/sobre-topo.webp"
        >
          <div className="mt-6 flex flex-wrap gap-2" role="group" aria-label="Filtrar por categoria">
            {FILTROS.map(([id, rotulo]) => (
              <button
                key={id || 'todas'}
                type="button"
                aria-pressed={categoria === id}
                onClick={() => escolher(id)}
                className={`rounded-full px-4 py-1.5 text-sm font-semibold transition ${categoria === id
                  ? 'bg-dourado text-dourado-foreground'
                  : 'border border-white/25 text-white/85 hover:border-dourado hover:text-dourado'}`}
              >
                {rotulo}
              </button>
            ))}
          </div>
        </CabecaDaPagina>

        <section className="container-custom py-10 sm:py-14">
          {erro && <p role="alert" className="mb-6 rounded-xl border border-destructive/40 bg-destructive/5 p-4 text-sm">{erro}</p>}
          {!noticias ? (
            <div className="flex justify-center py-16"><Loader2 className="h-8 w-8 animate-spin text-primary" aria-label="A carregar" /></div>
          ) : !noticias.length ? (
            !erro && (
              <div className="rounded-2xl border border-dashed border-border p-10 text-center text-muted-foreground">
                <Newspaper className="mx-auto mb-3 h-8 w-8 text-primary" aria-hidden="true" />
                {categoria ? 'Ainda não há notícias nesta categoria.' : 'As notícias da escola aparecem aqui assim que forem publicadas.'}
                <div className="mt-4">
                  <Button asChild variant="outline"><Link to="/calendario"><CalendarDays className="mr-2 h-4 w-4" />Ver o calendário escolar</Link></Button>
                </div>
              </div>
            )
          ) : (
            <>
              <div className="grid gap-6 lg:grid-cols-3">
                <div className="lg:col-span-2"><CartaoDeNoticia noticia={primeira} grande /></div>
                <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-1">
                  {outras.slice(0, 2).map((n) => <CartaoDeNoticia key={n.id} noticia={n} semResumo />)}
                </div>
              </div>
              {outras.length > 2 && (
                <div className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                  {outras.slice(2).map((n) => <CartaoDeNoticia key={n.id} noticia={n} />)}
                </div>
              )}
              {haMais && (
                <div className="mt-10 text-center">
                  <Button variant="outline" size="lg" disabled={aCarregar} onClick={() => carregar(ultima.publicada_em)}>
                    {aCarregar && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />}Ver mais notícias
                  </Button>
                </div>
              )}
            </>
          )}
        </section>
      </main>
      <Footer />
    </>
  );
}
