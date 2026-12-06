// Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).

import React, { useRef } from 'react';
import { Printer } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Pill } from '@/components/admin/igreja/registryUi';
import { cn } from '@/lib/utils';
import { SITUACOES, TURNOS, formatarNota } from '@/lib/escola';
import { MOTIVOS } from '@/lib/motorDeAvaliacao';
import { imprimirElemento } from '@/lib/imprimirElemento';
import CabecalhoDaEscola from '@/components/escola/CabecalhoDaEscola';

/**
 * O boletim de um aluno num ano (o que devolve escola_boletim): a MT de cada trimestre, a MFD, o exame, o recurso, a
 * classificação final e as faltas, com o motivo de não transitar. O aluno e o encarregado só vêem os trimestres que a
 * direcção publicou.
 */
export default function Boletim({ boletim, nomeDaEscola = '' }) {
  const papel = useRef(null);
  if (!boletim) return null;
  const { aluno, turma, ano_lectivo, escala, disciplinas = [], faltas = {}, resultado, trimestres_publicados = [] } = boletim;
  const minima = Number(escala?.minima ?? 10);
  const publicado = (n) => trimestres_publicados.includes(n);
  const tom = (v) => (v !== null && v !== undefined && Number(v) < minima ? 'font-semibold text-red-600' : '');
  const temExame = disciplinas.some((d) => d.com_exame);
  const temRecurso = disciplinas.some((d) => d.recurso != null);
  const situacao = SITUACOES[resultado?.situacao];

  return (
    <div>
      <div className="mb-2 flex justify-end">
        <Button variant="outline" size="sm" onClick={() => imprimirElemento(papel.current, { titulo: `Boletim — ${aluno.nome} (${ano_lectivo})` })}>
          <Printer className="mr-1.5 h-4 w-4" />Imprimir boletim
        </Button>
      </div>
      <div ref={papel} className="rounded-xl border border-border bg-background p-4">
        <CabecalhoDaEscola nomeDaEscola={nomeDaEscola} className="mb-3 border-b border-border pb-3" />
        <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
          <div>
            <p className="text-lg font-bold">{aluno.nome}</p>
            <p className="text-sm text-muted-foreground">
              Processo {aluno.numero_processo} · {turma.classe} {turma.nome}{turma.curso ? ` · ${turma.curso}` : ''} · {TURNOS[turma.turno] || ''} · {ano_lectivo}
            </p>
          </div>
          {situacao && (
            <div className="text-right">
              <Pill tone={situacao.tone}>{situacao.label}</Pill>
              {resultado?.motivo && <p className="mt-1 text-xs text-muted-foreground">por {MOTIVOS[resultado.motivo]}</p>}
            </div>
          )}
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[480px] border-collapse text-sm">
            <thead>
              <tr className="bg-muted/60 text-xs">
                <th className="border border-border px-2 py-1 text-left">Disciplina</th>
                {[1, 2, 3].map((n) => <th key={n} className="border border-border px-2 py-1 text-center">{n}.º T</th>)}
                <th className="border border-border px-2 py-1 text-center" title="Média final da disciplina">MFD</th>
                {temExame && <th className="border border-border px-2 py-1 text-center">Exame</th>}
                {temRecurso && <th className="border border-border px-2 py-1 text-center" title="Exame de recurso">Recurso</th>}
                <th className="border border-border px-2 py-1 text-center" title="Classificação final">CF</th>
              </tr>
            </thead>
            <tbody>
              {disciplinas.map((d) => (
                <tr key={d.disciplina_id}>
                  <td className="border border-border px-2 py-1">
                    {d.disciplina}
                    {d.faltas_a_mais && <span className="ml-1.5 text-xs font-semibold text-red-600">faltas a mais ({d.faltas})</span>}
                  </td>
                  {[1, 2, 3].map((n) => (
                    <td key={n} className={cn('border border-border px-2 py-1 text-center tabular-nums', tom(d[`mt${n}`]))}>
                      {publicado(n) ? formatarNota(d[`mt${n}`]) : '·'}
                    </td>
                  ))}
                  <td className={cn('border border-border px-2 py-1 text-center tabular-nums', tom(d.mfd))}>{formatarNota(d.mfd)}</td>
                  {temExame && <td className={cn('border border-border px-2 py-1 text-center tabular-nums', tom(d.exame))}>{d.com_exame ? formatarNota(d.exame) : ''}</td>}
                  {temRecurso && <td className={cn('border border-border px-2 py-1 text-center tabular-nums', tom(d.recurso))}>{d.recurso != null ? formatarNota(d.recurso) : ''}</td>}
                  <td className={cn('border border-border px-2 py-1 text-center font-semibold tabular-nums', tom(d.cf))}>{formatarNota(d.cf)}</td>
                </tr>
              ))}
              {!disciplinas.length && (
                <tr><td colSpan={7} className="px-3 py-6 text-center text-muted-foreground">Ainda não há disciplinas no plano desta classe.</td></tr>
              )}
            </tbody>
          </table>
        </div>
        <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-xs text-muted-foreground">
          <span>Faltas injustificadas: <strong className="text-foreground">{faltas.injustificadas ?? 0}</strong></span>
          <span>Justificadas: <strong className="text-foreground">{faltas.justificadas ?? 0}</strong></span>
          <span>Atrasos: <strong className="text-foreground">{faltas.atrasos ?? 0}</strong></span>
          {resultado?.media != null && <span>Média: <strong className="text-foreground">{formatarNota(resultado.media)}</strong></span>}
          {Array.isArray(resultado?.recurso) && resultado.situacao !== 'incompleto' && <span>Pode ir a exame de recurso: <strong className="text-foreground">{disciplinas.filter((d) => resultado.recurso.includes(d.disciplina_id)).map((d) => d.disciplina).join(', ')}</strong></span>}
          <span>Escala 0–{escala?.maxima} · positiva a partir de {formatarNota(minima)}</span>
          {trimestres_publicados.length < 3 && <span>«·» trimestre ainda não publicado</span>}
        </div>
      </div>
    </div>
  );
}
