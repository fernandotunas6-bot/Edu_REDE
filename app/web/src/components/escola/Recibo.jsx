// Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).

import React, { forwardRef } from 'react';
import { METODOS_DE_PAGAMENTO, kz } from '@/lib/escola';
import CabecalhoDaEscola from '@/components/escola/CabecalhoDaEscola';

/**
 * O recibo de um pagamento da tesouraria, em talão de 80 mm (como os da caixa do KanGest). `recibo` é a linha de
 * pagamentos_escolares com `linhas` (o que pagou) e o aluno. Um recibo do KanGest (`kangest_id`) sai como cópia: o
 * documento fiscal é o do KanGest, e o valor é a parte deste aluno (um recibo pode pagar as propinas de irmãos).
 */
const Recibo = forwardRef(function Recibo({ recibo, aluno, nomeDaEscola = '' }, ref) {
  if (!recibo) return null;
  const quando = new Date(recibo.recebido_em).toLocaleString('pt-AO', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Africa/Luanda' });
  return (
    <div ref={ref} className="mx-auto w-[80mm] bg-white p-3 font-mono text-[11px] leading-snug text-black">
      <CabecalhoDaEscola talao nomeDaEscola={nomeDaEscola} className="mb-1" />
      <p className="mb-2 text-center">Recibo {recibo.recibo}{recibo.anulado ? ' — ANULADO' : ''}</p>
      <p>Data: {quando}</p>
      <p>Aluno: {aluno?.nome}</p>
      <p>Processo: {aluno?.numero_processo}</p>
      <hr className="my-2 border-dashed border-black" />
      {(recibo.linhas || []).map((l, i) => (
        <p key={i} className="flex justify-between gap-2"><span>{l.cobranca?.descricao}</span><span className="whitespace-nowrap">{kz(l.valor)}</span></p>
      ))}
      <hr className="my-2 border-dashed border-black" />
      <p className="flex justify-between font-bold"><span>TOTAL</span><span>{kz(recibo.valor)}</span></p>
      <p>Pago em: {METODOS_DE_PAGAMENTO[recibo.metodo] || recibo.metodo}{recibo.referencia ? ` (${recibo.referencia})` : ''}</p>
      {recibo.observacoes && <p>Obs.: {recibo.observacoes}</p>}
      {recibo.anulado && <p className="mt-1 font-bold">Anulado: {recibo.motivo_anulacao}</p>}
      {recibo.kangest_id && (
        <p className="mt-2">Cópia do recibo emitido no KanGest da escola: o documento fiscal é o do KanGest. O valor é a parte deste aluno.</p>
      )}
      <p className="mt-3 text-center">Obrigado.</p>
    </div>
  );
});

export default Recibo;
