// Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).

import React from 'react';
import { Link } from 'react-router-dom';
import { CATEGORIAS_DE_NOTICIA, dataDaNoticia } from '@/lib/siteDaEscola';
import { EMBLEMA_POR_OMISSAO } from '@/lib/brand';

/** A etiqueta da categoria de uma notícia (Notícia, Comunicado, Evento, Conquista). */
export function EtiquetaDaNoticia({ categoria, className = '' }) {
  const cat = CATEGORIAS_DE_NOTICIA[categoria] || CATEGORIAS_DE_NOTICIA.noticia;
  return <span className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold ${cat.tom} ${className}`}>{cat.rotulo}</span>;
}

/** A imagem de uma notícia; sem imagem, o emblema da escola sobre o azul-marinho, com o filete amarelo e laranja. */
export function ImagemDaNoticia({ imagem, className = '', prioridade = false }) {
  if (imagem) {
    return (
      <img
        src={imagem}
        alt=""
        loading={prioridade ? 'eager' : 'lazy'}
        decoding="async"
        className={`h-full w-full object-cover ${className}`}
      />
    );
  }
  return (
    <div className="relative flex h-full w-full items-center justify-center bg-escuro">
      <img src={EMBLEMA_POR_OMISSAO} alt="" className="h-1/3 max-h-28 w-auto opacity-90" loading="lazy" />
      <span aria-hidden="true" className="absolute inset-x-0 bottom-0 h-1 faixa-do-logotipo" />
    </div>
  );
}

/**
 * Um cartão de notícia (a página inicial e /noticias): a imagem, a categoria, a data, o título e o resumo. O cartão
 * todo abre a notícia (a ligação do título estende-se por cima dele).
 */
export default function CartaoDeNoticia({ noticia, grande = false, semResumo = false }) {
  return (
    <article className="group relative flex h-full flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-xs transition hover:-translate-y-0.5 hover:shadow-lg focus-within:ring-2 focus-within:ring-marca">
      <div className={`relative overflow-hidden ${grande ? 'aspect-16/9' : 'aspect-3/2'}`}>
        <ImagemDaNoticia imagem={noticia.imagem} prioridade={grande} className="transition duration-500 group-hover:scale-[1.03]" />
      </div>
      <div className={`flex flex-1 flex-col ${grande ? 'p-6' : 'p-5'}`}>
        <div className="mb-2 flex flex-wrap items-center gap-2 text-xs">
          <EtiquetaDaNoticia categoria={noticia.categoria} />
          <time dateTime={noticia.publicada_em || undefined} className="text-muted-foreground">{dataDaNoticia(noticia.publicada_em)}</time>
        </div>
        <h3 className={`font-bold leading-snug text-foreground ${grande ? 'text-2xl' : 'text-lg'}`}>
          <Link
            to={`/noticias/${noticia.slug}`}
            className="after:absolute after:inset-0 after:content-[''] hover:text-primary focus-visible:outline-none"
          >
            {noticia.titulo}
          </Link>
        </h3>
        {!semResumo && noticia.resumo && (
          <p className={`mt-2 text-muted-foreground ${grande ? 'line-clamp-4' : 'line-clamp-3 text-sm'}`}>{noticia.resumo}</p>
        )}
      </div>
    </article>
  );
}
