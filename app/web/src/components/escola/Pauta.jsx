// Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).

import React, { useRef } from 'react';
import { Printer } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Pill } from '@/components/admin/igreja/registryUi';
import { cn } from '@/lib/utils';
import { SITUACOES, TURNOS, formatarNota, siglaDaDisciplina as sigla, tituloDaPauta } from '@/lib/escola';
import { MOTIVOS, regrasDoJson, resumoDasRegras } from '@/lib/motorDeAvaliacao';
import { PAGINAS, imprimirElemento } from '@/lib/imprimirElemento';
import CabecalhoDaEscola from '@/components/escola/CabecalhoDaEscola';
import Exportar from '@/components/escola/Exportar';

/**
 * A pauta de uma turma (o que devolve escola_pauta): com trimestre, a MT de cada disciplina (MAC, NPP e NPT ao passar
 * o rato); sem trimestre, a classificação final (CF, com o recurso marcado «R») e a situação de cada aluno, com o motivo
 * e o recurso possível. Diz em baixo as regras de avaliação da classe. Imprime-se em A4 deitado, e exporta-se para o
 * Excel (a pauta, o detalhe por disciplina e as siglas) ou para CSV.
 */
export default function Pauta({ pauta, nomeDaEscola = '' }) {
  const papel = useRef(null);
  if (!pauta) return null;
  const { turma, trimestre, escala, disciplinas = [], alunos = [] } = pauta;
  const minima = Number(escala?.minima ?? 10);
  const negativa = (v) => v !== null && v !== undefined && Number(v) < minima;
  const titulo = tituloDaPauta(pauta);

  return (
    <div>
      <div className="mb-2 flex justify-end gap-2">
        <Exportar obter={(m) => m.folhasDaPauta(pauta)} nome={titulo} nomeDaEscola={nomeDaEscola} imprimir={false} />
        <Button variant="outline" size="sm" onClick={() => imprimirElemento(papel.current, { titulo, pagina: PAGINAS.a4Deitada })}>
          <Printer className="mr-1.5 h-4 w-4" />Imprimir pauta
        </Button>
      </div>
      <div ref={papel} className="overflow-x-auto rounded-xl border border-border bg-background p-3">
        <CabecalhoDaEscola nomeDaEscola={nomeDaEscola} centrado className="mb-2" />
        <div className="mb-3 text-center">
          <p className="text-base font-bold">{titulo}</p>
          <p className="text-xs text-muted-foreground">
            {TURNOS[turma.turno] || ''} · escala 0–{escala?.maxima} · positiva a partir de {formatarNota(minima)}
          </p>
        </div>
        <table className="w-full border-collapse text-xs">
          <thead>
            <tr className="bg-muted/60">
              <th className="border border-border px-1.5 py-1 text-left">N.º</th>
              <th className="border border-border px-1.5 py-1 text-left">Nome</th>
              {disciplinas.map((d) => (
                <th key={d.id} className="border border-border px-1 py-1 text-center" title={d.nome}>{sigla(d.nome)}</th>
              ))}
              {!trimestre && <th className="border border-border px-1.5 py-1 text-center">Média</th>}
              {!trimestre && <th className="border border-border px-1.5 py-1 text-left">Situação</th>}
            </tr>
          </thead>
          <tbody>
            {alunos.map((a) => (
              <tr key={a.matricula_id}>
                <td className="border border-border px-1.5 py-1 tabular-nums">{a.numero}</td>
                <td className="whitespace-nowrap border border-border px-1.5 py-1">{a.nome}</td>
                {disciplinas.map((d) => {
                  const n = a.notas?.[d.id] || {};
                  const v = trimestre ? n.mt : n.cf;
                  const detalhe = trimestre
                    ? `MAC ${formatarNota(n.mac)} · NPP ${formatarNota(n.npp)} · NPT ${formatarNota(n.npt)}`
                    : `MFD ${formatarNota(n.mfd)}${d.com_exame ? ` · Exame ${formatarNota(n.exame)}` : ''}${n.recurso != null ? ` · Recurso ${formatarNota(n.recurso)} (antes ${formatarNota(n.cf_antes)})` : ''}${n.faltas ? ` · ${n.faltas} faltas` : ''}`;
                  return (
                    <td key={d.id} title={`${d.nome}: ${detalhe}`} className={cn('border border-border px-1 py-1 text-center tabular-nums', negativa(v) && 'font-semibold text-red-600')}>
                      {formatarNota(v)}
                      {!trimestre && n.recurso != null && <sup className="ml-0.5 text-[9px] font-semibold" aria-label="com recurso">R</sup>}
                      {!trimestre && n.faltas_a_mais && <sup className="ml-0.5 text-[9px] font-semibold text-red-600" aria-label="faltas a mais">F</sup>}
                    </td>
                  );
                })}
                {!trimestre && <td className="border border-border px-1.5 py-1 text-center tabular-nums">{formatarNota(a.resultado?.media)}</td>}
                {!trimestre && (
                  <td className="border border-border px-1.5 py-1">
                    <Pill tone={SITUACOES[a.resultado?.situacao]?.tone || 'muted'}>{SITUACOES[a.resultado?.situacao]?.label || '—'}</Pill>
                    {a.resultado?.motivo && <span className="ml-1 text-[11px] text-muted-foreground">({MOTIVOS[a.resultado.motivo]})</span>}
                    {Array.isArray(a.resultado?.recurso) && <span className="ml-1 text-[11px] text-muted-foreground">· recurso a {a.resultado.recurso.map((id) => sigla(disciplinas.find((d) => d.id === id)?.nome || '')).join(', ')}</span>}
                  </td>
                )}
              </tr>
            ))}
            {!alunos.length && (
              <tr><td colSpan={disciplinas.length + 4} className="px-3 py-8 text-center text-muted-foreground">A turma ainda não tem alunos.</td></tr>
            )}
          </tbody>
        </table>
        <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-muted-foreground">
          {disciplinas.map((d) => <span key={d.id}>{sigla(d.nome)} — {d.nome}</span>)}
          {!trimestre && <span>R — com exame de recurso · F — faltas a mais</span>}
        </div>
        {pauta.regras && (
          <p className="mt-1 text-[11px] text-muted-foreground">
            Regras de avaliação: {resumoDasRegras(regrasDoJson(pauta.regras))}.
          </p>
        )}
      </div>
    </div>
  );
}
