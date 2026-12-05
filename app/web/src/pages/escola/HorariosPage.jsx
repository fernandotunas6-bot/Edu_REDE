import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Info } from 'lucide-react';
import PaginaEscola, { Cartao, TituloSeccao } from '@/components/escola/PaginaEscola';
import { escola, horarios } from '@/lib/escola';
import { cn } from '@/lib/utils';

/** Os tempos lectivos de cada turno, a secretaria e os outros serviços da escola. */
export default function HorariosPage() {
  return (
    <PaginaEscola
      titulo="Horários"
      subtitulo="Os tempos de cada turno, o atendimento da secretaria e os serviços da escola."
      descricao="Horários dos turnos da manhã e da tarde, da secretaria, da biblioteca e da tesouraria da escola."
      exemplo={horarios.exemplo === true}
    >
      <section aria-labelledby="turnos" className="mb-12">
        <TituloSeccao id="turnos">Turnos</TituloSeccao>
        <div className="grid gap-6 md:grid-cols-2">
          {horarios.turnos.map((turno) => (
            <Cartao key={turno.id} className="p-0 sm:p-0">
              <div className="flex items-baseline justify-between gap-3 border-b border-border px-5 py-4 sm:px-6">
                <h3 className="text-lg font-semibold text-foreground">{turno.nome}</h3>
                <p className="text-sm text-muted-foreground">
                  Entrada às <span className="font-semibold tabular-nums text-foreground">{turno.entrada}</span>
                </p>
              </div>
              <table className="w-full text-sm">
                <caption className="sr-only">Tempos lectivos do {turno.nome.toLowerCase()}</caption>
                <thead>
                  <tr className="text-left text-xs text-muted-foreground">
                    <th scope="col" className="px-5 py-2 font-medium sm:px-6">Tempo</th>
                    <th scope="col" className="px-5 py-2 text-right font-medium sm:px-6">Horas</th>
                  </tr>
                </thead>
                <tbody>
                  {turno.tempos.map((t) => (
                    <tr key={t.nome + t.inicio} className={cn('border-t border-border', t.intervalo && 'bg-muted/50')}>
                      <th scope="row" className={cn('px-5 py-2 text-left font-normal sm:px-6', t.intervalo ? 'italic text-muted-foreground' : 'text-foreground')}>
                        {t.nome}
                      </th>
                      <td className="px-5 py-2 text-right tabular-nums text-foreground sm:px-6">{t.inicio} – {t.fim}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Cartao>
          ))}
        </div>
        {horarios.nota && (
          <p className="mt-4 flex gap-2 text-sm text-muted-foreground">
            <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" /> {horarios.nota}
          </p>
        )}
      </section>

      <div className="grid gap-6 md:grid-cols-2">
        <section aria-labelledby="atendimento">
          <TituloSeccao id="atendimento">Secretaria</TituloSeccao>
          <Cartao>
            <ul className="space-y-2">
              {escola.secretaria.map((s) => (
                <li key={s.dias} className="flex justify-between gap-4 text-sm">
                  <span className="text-foreground">{s.dias}</span>
                  <span className="font-semibold tabular-nums text-foreground">{s.horas}</span>
                </li>
              ))}
            </ul>
          </Cartao>
        </section>
        <section aria-labelledby="servicos">
          <TituloSeccao id="servicos">Outros serviços</TituloSeccao>
          <Cartao>
            <ul className="space-y-3">
              {horarios.servicos.map((s) => (
                <li key={s.nome} className="text-sm">
                  <span className="block font-semibold text-foreground">{s.nome}</span>
                  <span className="text-muted-foreground">{s.horas}</span>
                </li>
              ))}
            </ul>
          </Cartao>
        </section>
      </div>

      <p className="mt-10 text-sm text-muted-foreground">
        As horas do autocarro escolar estão na página{' '}
        <Link to="/transportes" className="inline-flex items-center gap-1 font-semibold text-primary hover:underline">
          Transportes <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
      </p>
    </PaginaEscola>
  );
}
