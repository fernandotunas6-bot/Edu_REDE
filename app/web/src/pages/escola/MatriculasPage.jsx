import React from 'react';
import { Link } from 'react-router-dom';
import { FileText, Phone } from 'lucide-react';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import { Button } from '@/components/ui/button';
import PaginaEscola, { Cartao, TituloSeccao } from '@/components/escola/PaginaEscola';
import { POR_DEFINIR, matriculas } from '@/lib/escola';

/** Como se inscreve um aluno: os passos, os documentos, os valores e as perguntas frequentes. */
export default function MatriculasPage() {
  return (
    <PaginaEscola
      titulo="Matrículas"
      subtitulo="Como se inscreve um aluno novo, que documentos levar e como se confirma a matrícula."
      descricao="Matrículas e inscrições na escola: passos, documentos, prazos e perguntas frequentes."
      exemplo={matriculas.exemplo === true}
      largura="max-w-4xl"
    >
      <Cartao className="mb-10 border-primary/30 bg-marca/5">
        <p className="text-sm text-foreground">{matriculas.estado}</p>
      </Cartao>

      <section aria-labelledby="passos" className="mb-12">
        <TituloSeccao id="passos">Passo a passo</TituloSeccao>
        <ol className="grid gap-4 sm:grid-cols-2">
          {matriculas.passos.map((p, i) => (
            <li key={p.titulo}>
              <Cartao className="flex h-full gap-4">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary text-sm font-bold text-primary-foreground" aria-hidden="true">
                  {i + 1}
                </span>
                <span>
                  <span className="block font-semibold text-foreground">{p.titulo}</span>
                  <span className="mt-1 block text-sm text-muted-foreground">{p.texto}</span>
                </span>
              </Cartao>
            </li>
          ))}
        </ol>
      </section>

      <div className="mb-12 grid gap-6 md:grid-cols-2">
        <section aria-labelledby="documentos">
          <TituloSeccao id="documentos">Documentos</TituloSeccao>
          <Cartao>
            <ul className="space-y-2">
              {matriculas.documentos.map((d) => (
                <li key={d} className="flex items-start gap-2 text-sm text-foreground">
                  <FileText className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" /> {d}
                </li>
              ))}
            </ul>
          </Cartao>
        </section>
        <section aria-labelledby="valores">
          <TituloSeccao id="valores">Valores</TituloSeccao>
          <Cartao>
            <p className="text-sm text-foreground">{matriculas.valores || `${POR_DEFINIR}.`}</p>
            <p className="mt-2 text-sm text-muted-foreground">
              A matrícula e as propinas pagam-se na tesouraria da escola. Os valores de cada classe e curso são dados na secretaria.
            </p>
          </Cartao>
        </section>
      </div>

      {matriculas.perguntas?.length > 0 && (
        <section aria-labelledby="perguntas" className="mb-12">
          <TituloSeccao id="perguntas">Perguntas frequentes</TituloSeccao>
          <Accordion type="single" collapsible className="space-y-2">
            {matriculas.perguntas.map((q, i) => (
              <AccordionItem key={q.pergunta} value={String(i)} className="rounded-xl border border-border bg-card px-6">
                <AccordionTrigger className="text-left font-medium">{q.pergunta}</AccordionTrigger>
                <AccordionContent className="text-muted-foreground">{q.resposta}</AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>
        </section>
      )}

      <Cartao className="flex flex-col items-start gap-4 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-foreground">Dúvidas sobre vagas, turnos ou documentos? Fale com a secretaria.</p>
        <Button asChild className="rounded-full">
          <Link to="/contactos"><Phone className="mr-1.5 h-4 w-4" aria-hidden="true" /> Contactos</Link>
        </Button>
      </Cartao>
    </PaginaEscola>
  );
}
