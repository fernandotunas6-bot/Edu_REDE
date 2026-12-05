import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Clock, GraduationCap } from 'lucide-react';
import PaginaEscola, { TituloSeccao } from '@/components/escola/PaginaEscola';
import { cursosExemplo, cursosPorNivel } from '@/lib/escola';

/** Os cursos da escola, agrupados por nível de ensino. */
export default function CursosPage() {
  const niveis = cursosPorNivel();
  return (
    <PaginaEscola
      titulo="Cursos"
      subtitulo="Do Ensino Primário ao II Ciclo e ao ensino técnico: as classes, os turnos e as disciplinas de cada curso."
      descricao="Os cursos da escola: Ensino Primário, I e II Ciclo do Ensino Secundário e ensino técnico-profissional."
      exemplo={cursosExemplo}
    >
      <div className="space-y-12">
        {niveis.map((nivel) => (
          <section key={nivel.id} aria-labelledby={`nivel-${nivel.id}`}>
            <TituloSeccao id={`nivel-${nivel.id}`}>{nivel.nome}</TituloSeccao>
            <div className="grid gap-4 md:grid-cols-2">
              {nivel.cursos.map((curso) => (
                <article
                  key={curso.id}
                  className="group relative flex flex-col rounded-xl border border-border bg-card p-5 transition-all focus-within:ring-2 focus-within:ring-ring hover:border-primary/50 hover:shadow-md sm:p-6"
                >
                  <h3 className="mb-1 text-lg font-semibold text-foreground">
                    <Link to={`/cursos/${curso.id}`} className="after:absolute after:inset-0 after:rounded-xl focus-visible:outline-none">
                      {curso.nome}
                    </Link>
                  </h3>
                  <p className="mb-3 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
                    <span className="inline-flex items-center gap-1"><GraduationCap className="h-3.5 w-3.5" aria-hidden="true" /> {curso.classes}</span>
                    <span className="inline-flex items-center gap-1"><Clock className="h-3.5 w-3.5" aria-hidden="true" /> {curso.duracao}</span>
                  </p>
                  <p className="mb-4 text-sm text-foreground/90">{curso.resumo}</p>
                  <div className="mt-auto flex flex-wrap items-center justify-between gap-2">
                    <span className="flex flex-wrap gap-1.5">
                      {curso.turnos.map((t) => (
                        <span key={t} className="rounded-full bg-marca/10 px-2.5 py-0.5 text-xs font-semibold text-primary">Turno da {t.toLowerCase()}</span>
                      ))}
                    </span>
                    <span className="inline-flex items-center gap-1 text-sm font-semibold text-primary" aria-hidden="true">
                      Ver o curso <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                    </span>
                  </div>
                </article>
              ))}
            </div>
          </section>
        ))}
      </div>
    </PaginaEscola>
  );
}
