import React from 'react';
import { Helmet } from 'react-helmet';
import Header from '@/components/Header.jsx';
import Footer from '@/components/Footer.jsx';
import PageBannerSlider from '@/components/PageBannerSlider';
import AvisoExemplo from '@/components/escola/AvisoExemplo';
import { tituloEscola } from '@/lib/escola';
import { cn } from '@/lib/utils';

/**
 * A moldura das páginas da escola: o mesmo cabeçalho, a mesma faixa azul da marca e o mesmo
 * rodapé das outras páginas do site (o padrão do FAQ e do Contacto), sem carrinho.
 *
 * `banner` substitui o título e o subtítulo da faixa (a página inicial põe lá os botões).
 * `exemplo` mostra o aviso de conteúdo de exemplo por cima do conteúdo.
 */
export default function PaginaEscola({
  titulo,
  separador,
  descricao,
  subtitulo,
  banner,
  exemplo = false,
  largura = 'max-w-5xl',
  children,
}) {
  return (
    <>
      <Helmet>
        <title>{tituloEscola(separador !== undefined ? separador : titulo)}</title>
        {descricao && <meta name="description" content={descricao} />}
      </Helmet>

      <Header />

      <PageBannerSlider images={[]} fallbackImages={[]} ariaLabel={titulo || 'Escola'}>
        {banner ?? (
          <>
            <h1 className="mb-3 text-3xl font-bold leading-tight sm:text-4xl/10 md:text-5xl/none">{titulo}</h1>
            {subtitulo && <p className="max-w-2xl text-base text-white/85 sm:text-lg">{subtitulo}</p>}
          </>
        )}
      </PageBannerSlider>

      <main className="section-spacing bg-background">
        <div className={`container-custom ${largura}`}>
          {exemplo && <AvisoExemplo className="mb-8" />}
          {children}
        </div>
      </main>

      <Footer />
    </>
  );
}

/** Título de secção dentro de uma página da escola (o estilo dos títulos do FAQ). */
export function TituloSeccao({ children, id, className = '' }) {
  return <h2 id={id} className={cn('mb-4 text-2xl font-semibold text-primary', className)}>{children}</h2>;
}

/** Cartão com o estilo dos cartões do FAQ. */
export function Cartao({ children, className = '', as: Tag = 'div', ...rest }) {
  return <Tag className={cn('rounded-xl border border-border bg-card p-5 sm:p-6', className)} {...rest}>{children}</Tag>;
}
