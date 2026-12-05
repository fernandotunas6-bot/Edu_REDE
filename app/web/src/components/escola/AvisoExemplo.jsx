import React from 'react';
import { Info } from 'lucide-react';
import { cn } from '@/lib/utils';

/**
 * Aviso de conteúdo de exemplo, nas páginas cujo JSON (src/conteudo/) ainda tem `"exemplo": true`.
 * As datas, as rotas, os horários e os contactos dessas páginas não são os oficiais da escola:
 * mostram como o site fica até a escola dar a informação verdadeira.
 */
export default function AvisoExemplo({ className }) {
  return (
    <div
      role="note"
      className={cn(
        'flex gap-3 rounded-xl border border-amber-300/70 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-500/40 dark:bg-amber-950/40 dark:text-amber-100',
        className,
      )}
    >
      <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
      <p>
        <strong className="font-semibold">Conteúdo de exemplo.</strong>{' '}
        As datas, os horários, as rotas e os contactos desta página ainda não são os oficiais da escola:
        mostram como o site fica e vão ser substituídos pela informação da secretaria.
      </p>
    </div>
  );
}
