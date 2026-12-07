// Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).

import React from 'react';
import { useMarca } from '@/hooks/useMarca';
import { contactosNumaLinha } from '@/lib/brand';
import { cn } from '@/lib/utils';

/**
 * O cabeçalho dos documentos da escola (recibo, boletim, pauta): o logotipo, o nome e os
 * contactos que estão no painel, em Configurações — sem logotipo lá, o da Educação Adventista.
 * `nomeDaEscola` é o nome oficial dos documentos (Direcção → Definições), quando existe; senão
 * vai o nome do site. `talao` é a versão estreita, centrada, do talão de 80 mm.
 */
export default function CabecalhoDaEscola({ nomeDaEscola = '', talao = false, centrado = false, className }) {
  const marca = useMarca();
  const nome = String(nomeDaEscola || '').trim() || marca.nome;
  const contactos = contactosNumaLinha(marca);
  if (talao) {
    return (
      <div className={cn('text-center', className)} data-cabecalho-escola>
        <img src={marca.logo} alt="" className="mx-auto mb-1 h-10 w-auto max-w-[60mm] object-contain" />
        <p className="text-xs font-bold uppercase">{nome}</p>
        {contactos && <p className="text-[10px] leading-tight">{contactos}</p>}
      </div>
    );
  }
  return (
    <div className={cn('flex items-center gap-3', centrado && 'justify-center', className)} data-cabecalho-escola>
      <img src={marca.logo} alt="" className="h-12 w-auto max-w-[180px] shrink-0 object-contain" />
      <div className={cn('min-w-0', centrado && 'text-left')}>
        <p className="text-sm font-semibold uppercase tracking-wide">{nome}</p>
        {contactos && <p className="text-xs text-muted-foreground">{contactos}</p>}
      </div>
    </div>
  );
}
