import React from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import PaginaEscola, { TituloSeccao } from '@/components/escola/PaginaEscola';
import CartaoNoticia from '@/components/escola/CartaoNoticia';
import NotFoundPage from '@/pages/NotFoundPage.jsx';
import { dataPorExtenso, getNoticia, noticias, noticiasExemplo } from '@/lib/escola';

/** Uma notícia inteira, com as duas mais recentes a seguir. */
export default function NoticiaPage() {
  const { id } = useParams();
  const noticia = getNoticia(id);
  if (!noticia) return <NotFoundPage />;
  const outras = noticias.filter((n) => n.id !== noticia.id).slice(0, 2);

  return (
    <PaginaEscola
      titulo={noticia.titulo}
      descricao={noticia.resumo}
      exemplo={noticiasExemplo}
      largura="max-w-3xl"
      banner={(
        <>
          <p className="mb-2 text-sm text-white/85">
            <span className="font-semibold text-[#22d3ee]">{noticia.categoria}</span>
            {' · '}
            <time dateTime={noticia.data}>{dataPorExtenso(noticia.data)}</time>
          </p>
          <h1 className="text-3xl font-bold leading-tight sm:text-4xl/10 md:text-5xl/none">{noticia.titulo}</h1>
        </>
      )}
    >
      <Link to="/noticias" className="mb-6 inline-flex items-center gap-1 text-sm font-semibold text-primary hover:underline">
        <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" /> Todas as notícias
      </Link>
      <article className="mb-12 space-y-4 text-base leading-relaxed text-foreground">
        <p className="text-lg font-medium text-foreground">{noticia.resumo}</p>
        {noticia.corpo.map((paragrafo, i) => <p key={i}>{paragrafo}</p>)}
      </article>
      {outras.length > 0 && (
        <section aria-labelledby="outras-noticias">
          <TituloSeccao id="outras-noticias">Outras notícias</TituloSeccao>
          <div className="grid gap-4 sm:grid-cols-2">
            {outras.map((n) => <CartaoNoticia key={n.id} noticia={n} />)}
          </div>
        </section>
      )}
    </PaginaEscola>
  );
}
