import React from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Briefcase, CheckCircle2, Clock, GraduationCap, Sun } from 'lucide-react';
import { Button } from '@/components/ui/button';
import PaginaEscola, { Cartao, TituloSeccao } from '@/components/escola/PaginaEscola';
import NotFoundPage from '@/pages/NotFoundPage.jsx';
import { cursosExemplo, getCurso, nomeDoNivel } from '@/lib/escola';

/** A página de um curso: classes, duração, turnos, disciplinas e saídas. */
export default function CursoPage() {
  const { id } = useParams();
  const curso = getCurso(id);
  if (!curso) return <NotFoundPage />;

  const factos = [
    { icon: GraduationCap, rotulo: 'Classes', valor: curso.classes },
    { icon: Clock, rotulo: 'Duração', valor: curso.duracao },
    { icon: Sun, rotulo: 'Turnos', valor: curso.turnos.join(' e ') },
  ];

  return (
    <PaginaEscola
      titulo={curso.nome}
      subtitulo={`${nomeDoNivel(curso.nivel)} · ${curso.resumo}`}
      descricao={`${curso.nome} (${curso.classes}): ${curso.resumo}`}
      exemplo={cursosExemplo}
      largura="max-w-4xl"
    >
      <Link to="/cursos" className="mb-6 inline-flex items-center gap-1 text-sm font-semibold text-primary hover:underline">
        <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" /> Todos os cursos
      </Link>

      <dl className="mb-10 grid gap-4 sm:grid-cols-3">
        {factos.map(({ icon: Icon, rotulo, valor }) => (
          <Cartao key={rotulo} className="flex items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-marca/10 text-primary">
              <Icon className="h-5 w-5" aria-hidden="true" />
            </span>
            <span>
              <dt className="text-xs text-muted-foreground">{rotulo}</dt>
              <dd className="font-semibold text-foreground">{valor}</dd>
            </span>
          </Cartao>
        ))}
      </dl>

      <section aria-labelledby="disciplinas" className="mb-10">
        <TituloSeccao id="disciplinas">Disciplinas</TituloSeccao>
        <Cartao>
          <ul className="grid gap-2 sm:grid-cols-2">
            {curso.disciplinas.map((d) => (
              <li key={d} className="flex items-start gap-2 text-sm text-foreground">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" /> {d}
              </li>
            ))}
          </ul>
        </Cartao>
      </section>

      {curso.saidas?.length > 0 && (
        <section aria-labelledby="saidas" className="mb-10">
          <TituloSeccao id="saidas">Depois do curso</TituloSeccao>
          <Cartao>
            <ul className="grid gap-2 sm:grid-cols-2">
              {curso.saidas.map((s) => (
                <li key={s} className="flex items-start gap-2 text-sm text-foreground">
                  <Briefcase className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" /> {s}
                </li>
              ))}
            </ul>
          </Cartao>
        </section>
      )}

      <Cartao className="flex flex-col items-start gap-4 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-foreground">Quer inscrever um aluno neste curso? Veja os passos, os documentos e os prazos.</p>
        <Button asChild className="rounded-full">
          <Link to="/matriculas">Matrículas</Link>
        </Button>
      </Cartao>
    </PaginaEscola>
  );
}
