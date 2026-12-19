// Livraria Editora Adventista — Desenvolvido por Valentino Canguele · 926 445 277 · valentinocanguele@gmail.com
// © 2026 Valentino Canguele. Todos os direitos reservados. Proibido copiar, alterar ou redistribuir sem autorização escrita do autor.

import React from 'react';
import EspacoAnuncio from '@/components/anuncios/EspacoAnuncioLazy';
import { Helmet } from 'react-helmet';
import Header from '@/components/Header.jsx';
import Footer from '@/components/Footer.jsx';
import HeroSlider from '@/components/HeroSlider.jsx';
import PortaisDaRede from '@/components/home/PortaisDaRede.jsx';
import { pageTitle, BRAND } from '@/lib/brand';

/**
 * Página inicial: os destaques do painel (slider), a entrada dos portais da escola e os espaços
 * de anúncios, que só ocupam lugar quando há um anúncio para eles.
 */
const HomePage = () => (
  <>
    <Helmet>
      <title>{pageTitle('Gestão escolar')}</title>
      <meta name="description" content={`${BRAND.name} — gestão escolar: alunos, turmas, notas, propinas e comunicação com as famílias.`} />
    </Helmet>

    <Header />

    <main id="conteudo">
      <HeroSlider />
      <EspacoAnuncio posicao="inicio-topo" />
      <PortaisDaRede />
      <EspacoAnuncio posicao="inicio-fim" />
    </main>

    {/* No telemóvel o rodapé curto, no computador o completo (ver components/Footer.jsx). */}
    <Footer />
  </>
);

export default HomePage;
