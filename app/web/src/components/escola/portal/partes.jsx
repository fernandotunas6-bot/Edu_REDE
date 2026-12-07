// Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).

import React, { useEffect, useMemo, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { DataTable, Pill } from '@/components/admin/igreja/registryUi';
import Boletim from '@/components/escola/Boletim';
import HorarioSemanal from '@/components/escola/HorarioSemanal';
import { ESTADOS_DA_COBRANCA, METODOS_DE_PAGAMENTO, emFalta, hojeEmAngola, kz, resumoDaDivida } from '@/lib/escola';
import { boletim as lerBoletim, cobrancasDoAluno, horario as lerHorario, recibosDoAluno } from '@/lib/escolaApi';

/** As partes de «A minha escola» que o portal do aluno e a área do professor partilham. */

export const Carregando = () => <div className="flex justify-center py-16"><Loader2 className="h-8 w-8 animate-spin text-primary" aria-label="A carregar" /></div>;
export const Erro = ({ children }) => <p role="alert" className="rounded-lg bg-destructive/10 p-3 text-sm text-destructive">{children}</p>;

/** O boletim de uma matrícula (o aluno e o encarregado só vêem os trimestres publicados). */
export function NotasDoAluno({ matriculaId }) {
  const [b, setB] = useState(null);
  const [erro, setErro] = useState('');
  useEffect(() => {
    setB(null);
    lerBoletim(matriculaId).then(setB).catch((e) => setErro(e.message));
  }, [matriculaId]);
  if (erro) return <Erro>{erro}</Erro>;
  if (!b) return <Carregando />;
  return (
    <div className="space-y-2">
      {!b.trimestres_publicados?.length && <p className="text-sm text-muted-foreground">A escola ainda não publicou as notas do 1.º trimestre.</p>}
      <Boletim boletim={b} />
    </div>
  );
}

/** As propinas por pagar (com o que já venceu) e os recibos. */
export function PropinasDoAluno({ alunoId }) {
  const [c, setC] = useState(null);
  const [r, setR] = useState([]);
  const [erro, setErro] = useState('');
  useEffect(() => {
    Promise.all([cobrancasDoAluno(alunoId), recibosDoAluno(alunoId)]).then(([x, y]) => { setC(x); setR(y); }).catch((e) => setErro(e.message));
  }, [alunoId]);
  const resumo = useMemo(() => resumoDaDivida(c || [], hojeEmAngola()), [c]);
  if (erro) return <Erro>{erro}</Erro>;
  if (!c) return <Carregando />;
  const abertas = c.filter((x) => x.estado === 'por_pagar' || x.estado === 'parcial');
  return (
    <div className="space-y-4">
      <div className={`rounded-2xl border p-4 ${resumo.vencido > 0 ? 'border-red-300 bg-red-50 dark:border-red-900 dark:bg-red-950/40' : 'border-border'}`}>
        <p className="text-sm text-muted-foreground">Em dívida</p>
        <p className="text-2xl font-bold tabular-nums">{kz(resumo.total)}</p>
        {resumo.vencido > 0
          ? <p className="text-sm text-red-700 dark:text-red-300">{kz(resumo.vencido)} já venceram. Pague na tesouraria da escola ou por transferência (leve o comprovativo).</p>
          : <p className="text-sm text-muted-foreground">Nada vencido. Obrigado!</p>}
      </div>
      <DataTable head={['Descrição', 'Vence', 'Valor', 'Em falta', 'Estado']} empty="Sem propinas por pagar.">
        {abertas.map((x) => (
          <tr key={x.id}>
            <td className="px-3 py-2">{x.descricao}</td>
            <td className="px-3 py-2 tabular-nums">{x.vencimento}</td>
            <td className="px-3 py-2 tabular-nums">{kz(x.valor)}</td>
            <td className="px-3 py-2 tabular-nums">{kz(emFalta(x))}</td>
            <td className="px-3 py-2"><Pill tone={ESTADOS_DA_COBRANCA[x.estado]?.tone}>{ESTADOS_DA_COBRANCA[x.estado]?.label}</Pill></td>
          </tr>
        ))}
      </DataTable>
      {r.length > 0 && (
        <div>
          <p className="mb-2 text-sm font-semibold">Recibos</p>
          <DataTable head={['Recibo', 'Data', 'Forma', 'Valor']}>
            {r.map((x) => (
              <tr key={x.id} className={x.anulado ? 'opacity-60' : ''}>
                <td className="px-3 py-2 tabular-nums">{x.recibo} {x.anulado && <Pill tone="red">Anulado</Pill>}</td>
                <td className="px-3 py-2 tabular-nums">{new Date(x.recebido_em).toLocaleDateString('pt-AO', { timeZone: 'Africa/Luanda' })}</td>
                <td className="px-3 py-2">{METODOS_DE_PAGAMENTO[x.metodo]}</td>
                <td className="px-3 py-2 tabular-nums">{kz(x.valor)}</td>
              </tr>
            ))}
          </DataTable>
        </div>
      )}
    </div>
  );
}

/** O horário semanal de uma turma. */
export function HorarioDaTurma({ turmaId }) {
  const [h, setH] = useState(null);
  const [erro, setErro] = useState('');
  useEffect(() => { lerHorario(turmaId).then(setH).catch((e) => setErro(e.message)); }, [turmaId]);
  if (erro) return <Erro>{erro}</Erro>;
  if (!h) return <Carregando />;
  return <HorarioSemanal horario={h} />;
}
