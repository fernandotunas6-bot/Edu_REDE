// Livraria Editora Adventista — Desenvolvido por Valentino Canguele · 926 445 277 · valentinocanguele@gmail.com
// © 2026 Valentino Canguele. Todos os direitos reservados. Proibido copiar, alterar ou redistribuir sem autorização escrita do autor.

import React, { useCallback, useState } from 'react';
import EspacoAnuncio from '@/components/anuncios/EspacoAnuncioLazy';
import { Helmet } from 'react-helmet';
import Header from '@/components/Header.jsx';
import Footer from '@/components/Footer.jsx';
import ShoppingCart from '@/components/ShoppingCart.jsx';
import HeroSlider from '@/components/HeroSlider.jsx';
import DestaquesSemana from '@/components/DestaquesSemana.jsx';
import CatalogShowcase from '@/components/home/CatalogShowcase.jsx';
import DiscoveryFeed from '@/components/DiscoveryFeed.jsx';
import { pageTitle, BRAND, nomeDoSite } from '@/lib/brand';

/**
 * Página inicial: os diapositivos da escola, os destaques e as prateleiras da loja escolar e, a
 * seguir, "Mais para si", que continua a mostrar livros enquanto se desce. Depois dos livros vem só o rodapé (no desktop; no
 * telemóvel a barra inferior faz esse papel). As garantias de envio e a newsletter estão no
 * rodapé, por isso não se repetem aqui entre os livros.
 */
const HomePage = () => {
  const [isCartOpen, setIsCartOpen] = useState(false);
  const openCart = useCallback(() => setIsCartOpen(true), []);

  return (
    <>
      <Helmet>
        <title>{pageTitle(BRAND.tagline)}</title>
        <meta name="description" content={`${nomeDoSite()}: educação adventista, com o portal dos alunos e dos encarregados e a loja escolar.`} />
      </Helmet>

      <Header onCartOpen={openCart} />
      <ShoppingCart isCartOpen={isCartOpen} setIsCartOpen={setIsCartOpen} />

      <main>
        <HeroSlider />
        {/* a publicidade da escola (docs/PUBLICIDADE.md): só ocupa espaço quando há um anúncio para ele */}
        <EspacoAnuncio posicao="inicio-topo" />
        <DestaquesSemana onCartOpen={openCart} />
        <EspacoAnuncio posicao="inicio-meio" />
        <CatalogShowcase onCartOpen={openCart} />
        <DiscoveryFeed onCartOpen={openCart} />
        <EspacoAnuncio posicao="inicio-fim" />
      </main>

      {/* No telemóvel o rodapé curto, no computador o completo (ver components/Footer.jsx). */}
      <Footer />
    </>
  );
};

export default HomePage;
