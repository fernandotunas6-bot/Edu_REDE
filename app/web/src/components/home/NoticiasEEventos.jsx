// Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).

import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, CalendarDays } from 'lucide-react';
import CartaoDeNoticia from '@/components/site/CartaoDeNoticia.jsx';
import EventosDoCalendario from '@/components/site/EventosDoCalendario.jsx';
import { hojeEmAngola } from '@/lib/escola';
import { calendarioPublico, noticiasPublicas, proximosEventos, somarDias } from '@/lib/siteDaEscola';

/**
 * As últimas notícias e os próximos eventos, lado a lado na página inicial. Sem notícias, ficam só os eventos (e
 * vice-versa); sem nenhuns (ou sem a migração na base de dados), a secção não aparece.
 */
export default function NoticiasEEventos() {
  const [noticias, setNoticias] = useState(null);
  const [eventos, setEventos] = useState(null);

  useEffect(() => {
    let vivo = true;
    const hoje = hojeEmAngola();
    noticiasPublicas({ limite: 3 }).then((n) => vivo && setNoticias(n), () => vivo && setNoticias([]));
    calendarioPublico(hoje, somarDias(hoje, 120))
      .then((e) => vivo && setEventos(proximosEventos(e, hoje, 5)), () => vivo && setEventos([]));
    return () => { vivo = false; };
  }, []);

  const aCarregar = noticias === null || eventos === null;
  if (!aCarregar && !noticias.length && !eventos.length) return null;
  const soEventos = !aCarregar && !noticias.length;
  const soNoticias = !aCarregar && !eventos.length;

  return (
    <section aria-label="Notícias e calendário" aria-busy={aCarregar} className="section-spacing bg-muted/40">
      <div className={`container-custom grid gap-8 ${soEventos || soNoticias ? '' : 'lg:grid-cols-3'}`}>
        {!soEventos && (
          <div className={soNoticias ? '' : 'lg:col-span-2'}>
            <div className="mb-5 flex items-end justify-between gap-4">
              <div>
                <p className="rotulo text-primary">Notícias</p>
                <h2 className="mt-1 text-3xl font-bold">A vida da escola</h2>
              </div>
              <Link to="/noticias" className="inline-flex items-center gap-1 whitespace-nowrap text-sm font-semibold text-primary hover:underline">
                Todas as notícias <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>
            {aCarregar ? (
              <div className="grid gap-5 sm:grid-cols-2" aria-hidden="true">
                <div className="aspect-16/9 rounded-2xl bg-muted sm:col-span-2" />
              </div>
            ) : (
              <div className={`grid gap-5 sm:grid-cols-2 ${soNoticias ? 'lg:grid-cols-3' : ''}`}>
                {noticias.map((n, i) => (
                  <div key={n.id} className={!soNoticias && i === 0 ? 'sm:col-span-2' : ''}>
                    <CartaoDeNoticia noticia={n} grande={!soNoticias && i === 0} semResumo={!soNoticias && i > 0} />
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {!soNoticias && (
          <aside aria-labelledby="proximos-eventos" className="h-fit rounded-2xl border border-border bg-card p-6 shadow-xs">
            <div className="mb-2 flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-escuro text-dourado">
                <CalendarDays className="h-5 w-5" aria-hidden="true" />
              </span>
              <h2 id="proximos-eventos" className="text-2xl font-bold">Próximos eventos</h2>
            </div>
            {aCarregar ? (
              <div className="space-y-3 py-3" aria-hidden="true">
                {[0, 1, 2].map((i) => <div key={i} className="h-14 rounded-xl bg-muted" />)}
              </div>
            ) : (
              <EventosDoCalendario eventos={eventos} compacto />
            )}
            <Link
              to="/calendario"
              className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-full bg-escuro px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-escuro/90"
            >
              Ver o calendário escolar <ArrowRight className="h-4 w-4 text-dourado" aria-hidden="true" />
            </Link>
          </aside>
        )}
      </div>
    </section>
  );
}
