import React, { useMemo, useState } from 'react';
import PaginaEscola from '@/components/escola/PaginaEscola';
import CartaoNoticia from '@/components/escola/CartaoNoticia';
import { noticias, noticiasExemplo } from '@/lib/escola';
import { cn } from '@/lib/utils';

const TODAS = 'Todas';

/** As notícias da escola, da mais recente para a mais antiga, com filtro por categoria. */
export default function NoticiasPage() {
  const [categoria, setCategoria] = useState(TODAS);
  const categorias = useMemo(() => [TODAS, ...new Set(noticias.map((n) => n.categoria).filter(Boolean))], []);
  const visiveis = categoria === TODAS ? noticias : noticias.filter((n) => n.categoria === categoria);

  return (
    <PaginaEscola
      titulo="Notícias"
      subtitulo="Avisos, provas, reuniões, transportes e a vida da escola."
      descricao="As notícias e os avisos da escola para alunos e encarregados de educação."
      exemplo={noticiasExemplo}
    >
      {categorias.length > 2 && (
        <div className="mb-6 flex flex-wrap gap-2" role="group" aria-label="Filtrar por categoria">
          {categorias.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setCategoria(c)}
              aria-pressed={categoria === c}
              className={cn(
                'min-h-9 rounded-full border px-3.5 py-1.5 text-sm font-semibold transition-colors',
                categoria === c
                  ? 'border-primary bg-primary text-primary-foreground'
                  : 'border-border bg-card text-foreground hover:border-primary/50',
              )}
            >
              {c}
            </button>
          ))}
        </div>
      )}
      <div className="grid gap-4 md:grid-cols-2">
        {visiveis.map((n) => <CartaoNoticia key={n.id} noticia={n} />)}
      </div>
    </PaginaEscola>
  );
}
