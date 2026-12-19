// REDE — mostra a escola da sessão e, a quem pertence a mais de uma, deixa trocar.
import React from 'react';
import { School } from 'lucide-react';
import { useEscola } from '@/hooks/useEscola';

export default function SeletorDeEscola({ className = '' }) {
  const { escolas, escola, escolher, estado } = useEscola();
  if (estado !== 'pronta' || !escola) return null;
  if (escolas.length === 1) {
    return (
      <p className={`flex items-center gap-2 text-sm ${className}`}>
        <School className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span className="truncate" data-escola-actual>{escola.nome}</span>
      </p>
    );
  }
  return (
    <label className={`flex items-center gap-2 text-sm ${className}`}>
      <School className="h-4 w-4 shrink-0" aria-hidden="true" />
      <span className="sr-only">Escola</span>
      <select
        className="min-w-0 flex-1 truncate rounded-md border border-input bg-background px-2 py-1 text-sm"
        value={escola.id}
        onChange={(e) => escolher(e.target.value)}
        aria-label="Escola"
      >
        {escolas.map((e) => <option key={e.id} value={e.id}>{e.nome}</option>)}
      </select>
    </label>
  );
}
