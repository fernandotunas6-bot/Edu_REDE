import React from 'react';
import { CalendarDays } from 'lucide-react';
import PaginaEscola, { Cartao, TituloSeccao } from '@/components/escola/PaginaEscola';
import { calendario, dataPorExtenso, hojeEmLuanda, intervaloDeDatas } from '@/lib/escola';
import { cn } from '@/lib/utils';

const TIPOS = {
  aulas: { rotulo: 'Aulas', cor: 'bg-marca/10 text-primary' },
  provas: { rotulo: 'Provas', cor: 'bg-amber-100 text-amber-900 dark:bg-amber-950/50 dark:text-amber-100' },
  ferias: { rotulo: 'Férias', cor: 'bg-emerald-100 text-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-100' },
};

/** O ano lectivo: trimestres, provas e férias, as datas marcadas e os feriados nacionais. */
export default function CalendarioPage() {
  const hoje = hojeEmLuanda();
  const periodos = [...calendario.periodos].sort((a, b) => a.inicio.localeCompare(b.inicio));
  const eventos = [...calendario.eventos].sort((a, b) => a.data.localeCompare(b.data));
  return (
    <PaginaEscola
      titulo="Calendário escolar"
      separador="Calendário"
      subtitulo={`Ano lectivo ${calendario.anoLectivo}: trimestres, provas, férias, reuniões e feriados.`}
      descricao={`Calendário do ano lectivo ${calendario.anoLectivo}: trimestres, provas, férias e feriados.`}
      exemplo={calendario.exemplo === true}
    >
      <section aria-labelledby="periodos" className="mb-12">
        <TituloSeccao id="periodos">Trimestres, provas e férias</TituloSeccao>
        <Cartao className="p-0 sm:p-0">
          <ul className="divide-y divide-border">
            {periodos.map((p) => {
              const tipo = TIPOS[p.tipo] || TIPOS.aulas;
              const agora = p.inicio <= hoje && hoje <= p.fim;
              return (
                <li key={p.nome} className={cn('flex flex-col gap-1 px-5 py-3 sm:flex-row sm:items-center sm:gap-4 sm:px-6', agora && 'bg-muted/50')}>
                  <span className={cn('w-fit rounded-full px-2.5 py-0.5 text-xs font-semibold sm:w-20 sm:text-center', tipo.cor)}>{tipo.rotulo}</span>
                  <span className="flex-1 font-medium text-foreground">
                    {p.nome}
                    {agora && <span className="ml-2 text-xs font-semibold text-primary">a decorrer</span>}
                  </span>
                  <span className="text-sm text-muted-foreground">{intervaloDeDatas(p.inicio, p.fim)}</span>
                </li>
              );
            })}
          </ul>
        </Cartao>
      </section>

      <div className="grid gap-6 md:grid-cols-2">
        <section aria-labelledby="datas">
          <TituloSeccao id="datas">Datas marcadas</TituloSeccao>
          <Cartao>
            <ul className="space-y-3">
              {eventos.map((e) => (
                <li key={`${e.data}-${e.titulo}`} className={cn('flex gap-3 text-sm', e.data < hoje && 'opacity-60')}>
                  <CalendarDays className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                  <span>
                    <time dateTime={e.data} className="block font-semibold text-foreground">{dataPorExtenso(e.data)}</time>
                    <span className="text-muted-foreground">{e.titulo}</span>
                  </span>
                </li>
              ))}
            </ul>
          </Cartao>
        </section>
        <section aria-labelledby="feriados">
          <TituloSeccao id="feriados">Feriados nacionais</TituloSeccao>
          <Cartao>
            <ul className="space-y-2">
              {calendario.feriados.map((f) => (
                <li key={f.data} className={cn('flex justify-between gap-4 text-sm', f.data < hoje && 'opacity-60')}>
                  <span className="text-foreground">{f.nome}</span>
                  <time dateTime={f.data} className="shrink-0 tabular-nums text-muted-foreground">{dataPorExtenso(f.data)}</time>
                </li>
              ))}
            </ul>
            <p className="mt-4 text-xs text-muted-foreground">Nos feriados não há aulas nem transporte escolar.</p>
          </Cartao>
        </section>
      </div>
    </PaginaEscola>
  );
}
