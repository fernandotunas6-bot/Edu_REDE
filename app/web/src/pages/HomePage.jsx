// Livraria Editora Adventista — Desenvolvido por Valentino Canguele · 926 445 277 · valentinocanguele@gmail.com
// © 2026 Valentino Canguele. Todos os direitos reservados. Proibido copiar, alterar ou redistribuir sem autorização escrita do autor.

import React, { useCallback, useState } from 'react';
import EspacoAnuncio from '@/components/anuncios/EspacoAnuncioLazy';
import { Helmet } from 'react-helmet';
import Header from '@/components/Header.jsx';
import Footer from '@/components/Footer.jsx';
import ShoppingCart from '@/components/ShoppingCart.jsx';
import HeroSlider from '@/components/HeroSlider.jsx';
import AcessoRapido from '@/components/home/AcessoRapido.jsx';
import ANossaEscola from '@/components/home/ANossaEscola.jsx';
import NoticiasEEventos from '@/components/home/NoticiasEEventos.jsx';
import LojaNaInicial from '@/components/home/LojaNaInicial.jsx';
import FaixaDasInscricoes from '@/components/home/FaixaDasInscricoes.jsx';
import { pageTitle, BRAND, nomeDoSite } from '@/lib/brand';

/**
 * Página inicial do site da escola (Edu_REDE, Fase B), como a de um colégio: os diapositivos, o acesso rápido (A minha
 * escola, pré-inscrição, calendário, loja), «A nossa escola», as últimas notícias com os próximos eventos, uma
 * prateleira da loja escolar e a faixa das inscrições. A publicidade da escola (docs/PUBLICIDADE.md) tem três espaços,
 * que só ocupam lugar quando há um anúncio para eles.
 */
const HomePage = () => {
  const [isCartOpen, setIsCartOpen] = useState(false);
  const openCart = useCallback(() => setIsCartOpen(true), []);

  return (
    <>
      <Helmet>
        <title>{pageTitle(BRAND.tagline)}</title>
        <meta name="description" content={`${nomeDoSite()}: educação adventista da iniciação à 12.ª classe, com as notícias, o calendário escolar, o portal dos alunos e dos encarregados e a loja escolar.`} />
      </Helmet>

      <Header onCartOpen={openCart} />
      <ShoppingCart isCartOpen={isCartOpen} setIsCartOpen={setIsCartOpen} />

      <main>
        <HeroSlider />
        <AcessoRapido />
        <EspacoAnuncio posicao="inicio-topo" />
        <ANossaEscola />
        <NoticiasEEventos />
        <EspacoAnuncio posicao="inicio-meio" />
        <LojaNaInicial onCartOpen={openCart} />
        <FaixaDasInscricoes />
        <EspacoAnuncio posicao="inicio-fim" />
      </main>

      {/* No telemóvel o rodapé curto, no computador o completo (ver components/Footer.jsx). */}
      <Footer />
    </>
  );
};

export default HomePage;
