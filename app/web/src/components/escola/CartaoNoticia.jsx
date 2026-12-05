import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { dataPorExtenso } from '@/lib/escola';

/** Uma notícia em cartão: categoria, data, título e resumo, com ligação para a notícia inteira. */
export default function CartaoNoticia({ noticia }) {
  return (
    <article className="group relative flex h-full flex-col rounded-xl border border-border bg-card p-5 transition-all focus-within:ring-2 focus-within:ring-ring hover:border-primary/50 hover:shadow-md sm:p-6">
      <p className="mb-2 flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
        <span className="rounded-full bg-marca/10 px-2 py-0.5 font-semibold text-primary">{noticia.categoria}</span>
        <time dateTime={noticia.data}>{dataPorExtenso(noticia.data)}</time>
      </p>
      <h3 className="mb-2 text-lg font-semibold leading-snug text-foreground">
        {/* O cartão inteiro abre a notícia (a ligação estende-se por cima dele). */}
        <Link to={`/noticias/${noticia.id}`} className="after:absolute after:inset-0 after:rounded-xl focus-visible:outline-none">
          {noticia.titulo}
        </Link>
      </h3>
      <p className="mb-4 text-sm text-muted-foreground">{noticia.resumo}</p>
      <span className="mt-auto inline-flex items-center gap-1 text-sm font-semibold text-primary" aria-hidden="true">
        Ler a notícia <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
      </span>
    </article>
  );
}
