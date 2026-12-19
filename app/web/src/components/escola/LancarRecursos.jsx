// Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Save } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Spinner } from '@/components/admin/igreja/registryUi';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import { formatarNota, lerNota } from '@/lib/escola';
import { lancarRecursos, pauta as lerPauta } from '@/lib/escolaApi';

const texto = (v) => (v === null || v === undefined ? '' : String(v).replace('.', ','));

/**
 * O exame de recurso de uma disciplina (docs/GESTAO-ESCOLAR.md §18): depois de fechado o 3.º trimestre, os alunos que
 * acabaram o ano com 1 até ao máximo de negativas da classe (sem faltas a mais) vão a recurso às disciplinas negativas.
 * Mostra a classificação de antes e a que fica (a melhor). Serve ao professor da disciplina e à área pedagógica.
 */
export default function LancarRecursos({ turma, disciplina, trimestre3 }) {
  const { toast } = useToast();
  const maxima = Number(turma?.classe?.nota_maxima || 20);
  const minima = Number(turma?.classe?.nota_minima || maxima / 2);
  const fechado = trimestre3?.estado === 'fechado';
  const [linhas, setLinhas] = useState(null);
  const [valores, setValores] = useState({});
  const [inicial, setInicial] = useState({});
  const [erro, setErro] = useState('');
  const [aGravar, setAGravar] = useState(false);

  const ler = useCallback(async () => {
    if (!fechado) return;
    setLinhas(null);
    setErro('');
    try {
      const p = await lerPauta(turma.id, null);
      const lista = (p?.alunos || [])
        .map((a) => ({ ...a, nota: a.notas?.[disciplina.id] || {} }))
        .filter((a) => (a.resultado?.recurso || []).includes(disciplina.id) || a.nota.recurso != null);
      const base = Object.fromEntries(lista.map((a) => [a.matricula_id, texto(a.nota.recurso)]));
      setLinhas(lista);
      setInicial(base);
      setValores(base);
    } catch (e) {
      setErro(e.message);
    }
  }, [turma.id, disciplina.id, fechado]);
  useEffect(() => { ler(); }, [ler]);

  const mudadas = useMemo(() => Object.keys(valores).filter((id) => valores[id] !== inicial[id]), [valores, inicial]);
  const erros = useMemo(() => Object.fromEntries(Object.entries(valores)
    .map(([id, v]) => [id, lerNota(v, maxima).erro]).filter(([, e]) => e)), [valores, maxima]);

  const gravar = async () => {
    if (Object.keys(erros).length) {
      toast({ title: 'Há notas por corrigir', description: Object.values(erros)[0], variant: 'destructive' });
      return;
    }
    if (!mudadas.length) return;
    setAGravar(true);
    try {
      await lancarRecursos(turma.id, disciplina.id, mudadas.map((id) => ({ matricula_id: id, nota: lerNota(valores[id], maxima).valor })));
      toast({ title: `${mudadas.length} ${mudadas.length === 1 ? 'recurso gravado' : 'recursos gravados'}` });
      await ler();
    } catch (e) {
      toast({ title: 'Não foi possível gravar', description: e.message, variant: 'destructive' });
    } finally {
      setAGravar(false);
    }
  };

  if (!fechado) {
    return <p className="rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-200">O exame de recurso lança-se depois de fechado o 3.º trimestre (a direcção fecha-o em «Ano lectivo»).</p>;
  }
  if (erro) return <p className="rounded-lg border border-destructive/40 bg-destructive/5 p-4 text-sm">{erro}</p>;
  if (!linhas) return <Spinner />;
  const maxRecurso = Number(turma?.classe?.recurso_max ?? 2);
  if (!linhas.length) {
    return (
      <p className="rounded-xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
        Ninguém vai a recurso a {disciplina.nome}. Vai quem acaba o ano com 1 a {maxRecurso} negativa{maxRecurso === 1 ? '' : 's'}, sem faltas a mais, às disciplinas negativas.
      </p>
    );
  }
  const tom = (v) => (v === null || v === undefined ? 'text-muted-foreground' : Number(v) < minima ? 'font-semibold text-red-600 dark:text-red-400' : 'font-semibold');

  return (
    <div>
      <div className="overflow-x-auto rounded-xl border border-border">
        <table className="w-full min-w-[480px] text-sm" aria-label={`Exame de recurso de ${disciplina.nome}`}>
          <thead className="bg-muted/50 text-left text-xs uppercase tracking-wide text-muted-foreground">
            <tr>
              <th className="w-10 px-3 py-2">N.º</th>
              <th className="px-3 py-2">Aluno</th>
              <th className="px-3 py-2 text-center" title="A classificação final antes do recurso">CF antes</th>
              <th className="px-3 py-2 text-center">Recurso</th>
              <th className="px-3 py-2 text-center" title="A classificação que fica: a melhor">CF</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {linhas.map((a, i) => (
              <tr key={a.matricula_id}>
                <td className="px-3 py-1.5 tabular-nums text-muted-foreground">{a.numero}</td>
                <td className="px-3 py-1.5"><span className="font-medium">{a.nome}</span><span className="block text-xs text-muted-foreground">{a.numero_processo}</span></td>
                <td className={cn('px-3 py-1.5 text-center tabular-nums', tom(a.nota.cf_antes))}>{formatarNota(a.nota.cf_antes)}</td>
                <td className="px-3 py-1.5 text-center">
                  <Input
                    value={valores[a.matricula_id] ?? ''}
                    onChange={(e) => setValores((v) => ({ ...v, [a.matricula_id]: e.target.value }))}
                    onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); document.querySelector(`[data-recurso="${i + 1}"]`)?.focus(); } }}
                    data-recurso={i}
                    inputMode="decimal"
                    aria-label={`Recurso de ${a.nome}`}
                    aria-invalid={!!erros[a.matricula_id]}
                    title={erros[a.matricula_id] || undefined}
                    className={cn('mx-auto h-9 w-16 text-center tabular-nums', erros[a.matricula_id] && 'border-destructive ring-1 ring-destructive')}
                  />
                </td>
                <td className={cn('px-3 py-1.5 text-center tabular-nums', tom(a.nota.cf))}>{formatarNota(a.nota.cf)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-muted-foreground">
          {turma?.classe?.recurso_modo === 'cf' ? 'A nota do recurso é a classificação final' : 'A nota do recurso entra no lugar do exame (numa disciplina sem exame, é a classificação final)'};
          fica a melhor das duas. Uma nota apagada tira o recurso.
        </p>
        <Button onClick={gravar} disabled={aGravar || !mudadas.length}><Save className="mr-2 h-4 w-4" />Gravar{mudadas.length ? ` (${mudadas.length})` : ''}</Button>
      </div>
    </div>
  );
}
