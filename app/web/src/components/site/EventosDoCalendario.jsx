// Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).

import React from 'react';
import { Clock, MapPin } from 'lucide-react';
import { MESES, TIPOS_DE_EVENTO, quandoEEvento } from '@/lib/siteDaEscola';

/** O dia de um evento num quadrado: o número do dia e o mês abreviado, no azul-marinho com o dia em amarelo. */
export function DiaDoEvento({ dia, className = '' }) {
  const [ano, mes, d] = String(dia).split('-').map(Number);
  return (
    <span
      aria-hidden="true"
      className={`flex h-14 w-14 shrink-0 flex-col items-center justify-center rounded-xl bg-escuro text-white shadow-sm ${className}`}
      title={`${d} de ${MESES[mes - 1]} de ${ano}`}
    >
      <span className="text-xl font-bold leading-none text-dourado">{d}</span>
      <span className="mt-0.5 text-[0.7rem] font-semibold uppercase tracking-wide">{MESES[mes - 1]?.slice(0, 3)}</span>
    </span>
  );
}

/** A etiqueta do tipo de um evento (Ano lectivo, Reunião, Provas e exames, Feriado, …). */
export function EtiquetaDoEvento({ tipo }) {
  const t = TIPOS_DE_EVENTO[tipo] || TIPOS_DE_EVENTO.evento;
  return <span className={`inline-block rounded-full px-2 py-0.5 text-xs font-semibold ${t.tom}`}>{t.rotulo}</span>;
}

/**
 * Uma lista de eventos do calendário: o dia, o título, quando e onde, e o tipo. Serve aos «Próximos eventos» da
 * página inicial e à lista do mês em /calendario.
 */
export default function EventosDoCalendario({ eventos, compacto = false }) {
  return (
    <ul className="divide-y divide-border">
      {eventos.map((e) => (
        <li key={e.id} className={`flex gap-4 ${compacto ? 'py-3' : 'py-4'}`}>
          <DiaDoEvento dia={e.inicio} />
          <div className="min-w-0 flex-1">
            <p className="font-semibold leading-snug text-foreground">{e.titulo}</p>
            <p className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-sm text-muted-foreground">
              <span className="inline-flex items-center gap-1"><Clock className="h-3.5 w-3.5" aria-hidden="true" />{quandoEEvento(e)}</span>
              {e.local && <span className="inline-flex items-center gap-1"><MapPin className="h-3.5 w-3.5" aria-hidden="true" />{e.local}</span>}
            </p>
            {!compacto && e.descricao && <p className="mt-1 text-sm text-foreground/80">{e.descricao}</p>}
            <div className="mt-1.5"><EtiquetaDoEvento tipo={e.tipo} /></div>
          </div>
        </li>
      ))}
    </ul>
  );
}
