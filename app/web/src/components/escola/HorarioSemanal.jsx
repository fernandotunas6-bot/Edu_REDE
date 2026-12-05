// Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).

import React from 'react';
import { DIAS_DA_SEMANA } from '@/lib/escola';

/** O horário de uma turma (o que devolve escola_horario), um cartão por dia. */
export default function HorarioSemanal({ horario = [] }) {
  if (!horario.length) {
    return <p className="rounded-xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">O horário desta turma ainda não foi feito.</p>;
  }
  const dias = Object.keys(DIAS_DA_SEMANA).map(Number).filter((d) => horario.some((h) => Number(h.dia_semana) === d));
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {dias.map((d) => (
        <div key={d} className="rounded-xl border border-border">
          <p className="border-b border-border bg-muted/50 px-3 py-1.5 text-sm font-semibold">{DIAS_DA_SEMANA[d]}</p>
          <ul className="divide-y divide-border">
            {horario.filter((h) => Number(h.dia_semana) === d).map((h) => (
              <li key={`${h.inicio}-${h.disciplina}`} className="px-3 py-1.5 text-sm">
                <span className="mr-2 tabular-nums text-muted-foreground">{h.inicio}–{h.fim}</span>
                <span className="font-medium">{h.disciplina}</span>
                {(h.professor || h.sala) && (
                  <span className="block text-xs text-muted-foreground">{[h.professor, h.sala && `Sala ${h.sala}`].filter(Boolean).join(' · ')}</span>
                )}
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}
