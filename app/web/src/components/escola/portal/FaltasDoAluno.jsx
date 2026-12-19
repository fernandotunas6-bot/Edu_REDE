// Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).

import React, { useState } from 'react';
import { Button } from '@/components/ui/button';
import { DataTable, Pill } from '@/components/admin/igreja/registryUi';
import { Numero, PedirMotivo } from '@/components/admin/escola/escolaUi';
import { useToast } from '@/hooks/use-toast';
import { ESTADOS_DE_PRESENCA } from '@/lib/escola';
import { pedirJustificacao } from '@/lib/escolaApi';
import { ESTADOS_DO_PEDIDO, faltasPorJustificar, podePedirJustificacao, taxaDePresenca } from '@/lib/portalDaFamilia';
import { dataLonga } from '@/lib/siteDaEscola';

const pct = (aulas, ausencias) => (aulas ? `${Math.max(0, Math.round(((aulas - ausencias) / aulas) * 100))} %` : '—');

/**
 * A assiduidade do aluno (como o «Attendance» do PowerSchool): a presença do ano, disciplina a disciplina, e as faltas
 * e os atrasos um a um. O encarregado pede ali a justificação de uma falta; o director de turma responde.
 */
export default function FaltasDoAluno({ portal, onMudou }) {
  const { toast } = useToast();
  const [pedido, setPedido] = useState(null);
  const a = portal.assiduidade;
  const souEncarregado = !!portal.avisos;
  if (!portal.matricula || !a) return <p className="text-sm text-muted-foreground">Ainda não há matrícula este ano.</p>;
  const taxa = taxaDePresenca(a);
  const porJustificar = faltasPorJustificar(a.registos).length;

  const pedir = (r) => setPedido({
    titulo: `Justificar a falta de ${dataLonga(r.data)}`,
    descricao: `${r.disciplina}, ${r.tempo}.º tempo. O director de turma recebe o pedido e responde aqui.`,
    rotulo: 'Motivo da falta *',
    botao: 'Enviar o pedido',
    accao: async (texto) => {
      try {
        await pedirJustificacao(r.aula_id, portal.matricula.id, texto);
        toast({ title: 'Pedido enviado ao director de turma.' });
        onMudou?.();
        return true;
      } catch (e) {
        toast({ title: 'Não foi possível enviar o pedido', description: e.message, variant: 'destructive' });
        return null;
      }
    },
  });

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Numero label="Presença" valor={taxa === null ? '—' : `${taxa} %`} tom={taxa !== null && taxa < 90 ? 'red' : 'green'} detalhe={`${a.aulas} ${a.aulas === 1 ? 'aula registada' : 'aulas registadas'}`} />
        <Numero label="Faltas por justificar" valor={String(a.faltas)} tom={a.faltas ? 'red' : undefined}
          detalhe={a.faltas && porJustificar < a.faltas ? `${a.faltas - porJustificar} com pedido à espera` : ''} />
        <Numero label="Faltas justificadas" valor={String(a.justificadas)} />
        <Numero label="Atrasos" valor={String(a.atrasos)} />
      </div>

      <div>
        <h3 className="mb-2 text-sm font-semibold">Por disciplina</h3>
        <DataTable head={['Disciplina', 'Aulas', 'Faltas', 'Justificadas', 'Atrasos', 'Presença']} empty="Ainda não há aulas registadas.">
          {a.por_disciplina.map((d) => (
            <tr key={d.disciplina}>
              <td className="px-3 py-2 font-medium">{d.disciplina}</td>
              <td className="px-3 py-2 tabular-nums">{d.aulas}</td>
              <td className={`px-3 py-2 tabular-nums ${d.faltas ? 'font-semibold text-red-600' : ''}`}>{d.faltas}</td>
              <td className="px-3 py-2 tabular-nums">{d.justificadas}</td>
              <td className="px-3 py-2 tabular-nums">{d.atrasos}</td>
              <td className="px-3 py-2 tabular-nums">{pct(d.aulas, d.faltas + d.justificadas)}</td>
            </tr>
          ))}
        </DataTable>
      </div>

      <div>
        <h3 className="mb-2 text-sm font-semibold">As faltas e os atrasos</h3>
        <DataTable head={['Dia', 'Disciplina', 'Estado', 'Justificação', '']} empty="Sem faltas nem atrasos. Muito bem!">
          {a.registos.map((r) => {
            const estadoDoPedido = r.estado === 'falta' && r.pedido ? ESTADOS_DO_PEDIDO[r.pedido.estado] : null;
            return (
              <tr key={r.aula_id}>
                <td className="px-3 py-2 tabular-nums">{r.data} · {r.tempo}.º</td>
                <td className="px-3 py-2">{r.disciplina}</td>
                <td className="px-3 py-2"><Pill tone={ESTADOS_DE_PRESENCA[r.estado]?.tone}>{ESTADOS_DE_PRESENCA[r.estado]?.label}</Pill></td>
                <td className="px-3 py-2 text-sm">
                  {r.estado === 'falta_justificada' && <span className="text-muted-foreground">{r.justificacao}</span>}
                  {estadoDoPedido && (
                    <span className="flex flex-col gap-0.5">
                      <span><Pill tone={estadoDoPedido.tone}>{estadoDoPedido.label}</Pill></span>
                      <span className="text-muted-foreground">«{r.pedido.texto}»</span>
                      {r.pedido.estado === 'recusada' && r.pedido.resposta && <span className="text-red-700 dark:text-red-300">Resposta: {r.pedido.resposta}</span>}
                    </span>
                  )}
                </td>
                <td className="px-3 py-2 text-right">
                  {souEncarregado && podePedirJustificacao(r) && (
                    <Button size="sm" variant="outline" onClick={() => pedir(r)}>
                      {r.pedido?.estado === 'recusada' ? 'Pedir outra vez' : 'Pedir a justificação'}
                    </Button>
                  )}
                </td>
              </tr>
            );
          })}
        </DataTable>
        {!souEncarregado && porJustificar > 0 && (
          <p className="mt-2 text-sm text-muted-foreground">A justificação de uma falta pede-a o encarregado de educação, aqui no site.</p>
        )}
      </div>
      <PedirMotivo pedido={pedido} onFechar={() => setPedido(null)} />
    </div>
  );
}
