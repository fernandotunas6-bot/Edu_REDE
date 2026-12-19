// Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).

import React, { useEffect, useState } from 'react';
import { CheckCheck, Save } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { FormField, NativeSelect, Spinner } from '@/components/admin/igreja/registryUi';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import { ESTADOS_DE_PRESENCA, hojeEmAngola } from '@/lib/escola';
import { alunosDaTurma, registarAula } from '@/lib/escolaApi';

const BOTOES = [
  { id: 'presente', curto: 'P', cor: 'bg-emerald-600 text-white border-emerald-600' },
  { id: 'falta', curto: 'F', cor: 'bg-red-600 text-white border-red-600' },
  { id: 'atraso', curto: 'A', cor: 'bg-amber-500 text-white border-amber-500' },
];

/**
 * O livro de ponto de uma aula: o sumário e quem faltou. Todos começam presentes; um toque marca falta ou atraso.
 * Registar outra vez a mesma aula (turma, dia e tempo) corrige-a, sem perder as faltas já justificadas.
 */
export default function RegistoDeAula({ turma, disciplina, onRegistada }) {
  const { toast } = useToast();
  const [alunos, setAlunos] = useState(null);
  const [erro, setErro] = useState('');
  const [data, setData] = useState(hojeEmAngola());
  const [tempo, setTempo] = useState('1');
  const [sumario, setSumario] = useState('');
  const [estados, setEstados] = useState({});
  const [aGravar, setAGravar] = useState(false);

  useEffect(() => {
    let vivo = true;
    setAlunos(null);
    alunosDaTurma(turma.id)
      .then((lista) => {
        if (!vivo) return;
        const activos = lista.filter((a) => a.estado === 'activa');
        setAlunos(activos);
        setEstados(Object.fromEntries(activos.map((a) => [a.matricula_id, 'presente'])));
      })
      .catch((e) => vivo && setErro(e.message));
    return () => { vivo = false; };
  }, [turma.id]);

  const faltas = Object.values(estados).filter((e) => e === 'falta').length;
  const atrasos = Object.values(estados).filter((e) => e === 'atraso').length;

  const gravar = async () => {
    if (sumario.trim().length < 3) {
      toast({ title: 'Escreva o sumário da aula', variant: 'destructive' });
      return;
    }
    setAGravar(true);
    try {
      await registarAula({
        turmaId: turma.id, disciplinaId: disciplina.id, data, tempo, sumario: sumario.trim(),
        presencas: Object.entries(estados).map(([matricula_id, estado]) => ({ matricula_id, estado })),
      });
      toast({ title: 'Aula registada', description: `${faltas} ${faltas === 1 ? 'falta' : 'faltas'}, ${atrasos} ${atrasos === 1 ? 'atraso' : 'atrasos'}.` });
      setSumario('');
      setTempo((t) => String(Math.min(12, Number(t) + 1)));
      onRegistada?.();
    } catch (e) {
      toast({ title: 'Não foi possível registar a aula', description: e.message, variant: 'destructive' });
    } finally {
      setAGravar(false);
    }
  };

  if (erro) return <p className="rounded-lg border border-destructive/40 bg-destructive/5 p-4 text-sm">{erro}</p>;
  if (!alunos) return <Spinner />;

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-[10rem_8rem_1fr]">
        <FormField label="Dia">
          <Input type="date" value={data} max={hojeEmAngola()} onChange={(e) => setData(e.target.value)} />
        </FormField>
        <FormField label="Tempo">
          <NativeSelect value={tempo} onChange={setTempo}>
            {Array.from({ length: 12 }, (_, i) => <option key={i + 1} value={String(i + 1)}>{i + 1}.º tempo</option>)}
          </NativeSelect>
        </FormField>
        <FormField label="Sumário *">
          <Textarea value={sumario} onChange={(e) => setSumario(e.target.value)} rows={2} maxLength={2000} placeholder="O que se deu nesta aula" />
        </FormField>
      </div>

      {alunos.length ? (
        <div className="rounded-xl border border-border">
          <div className="flex items-center justify-between border-b border-border bg-muted/50 px-3 py-2 text-xs text-muted-foreground">
            <span>{alunos.length} alunos · {faltas} faltas · {atrasos} atrasos</span>
            <Button variant="ghost" size="sm" className="h-7" onClick={() => setEstados(Object.fromEntries(alunos.map((a) => [a.matricula_id, 'presente'])))}>
              <CheckCheck className="mr-1 h-3.5 w-3.5" />Todos presentes
            </Button>
          </div>
          <ul className="divide-y divide-border">
            {alunos.map((a, i) => (
              <li key={a.matricula_id} className="flex items-center justify-between gap-2 px-3 py-1.5">
                <span className="min-w-0 text-sm">
                  <span className="mr-2 tabular-nums text-muted-foreground">{i + 1}</span>
                  {a.nome}
                </span>
                <span className="flex shrink-0 gap-1" role="group" aria-label={`Presença de ${a.nome}`}>
                  {BOTOES.map((b) => (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => setEstados((s) => ({ ...s, [a.matricula_id]: b.id }))}
                      aria-pressed={estados[a.matricula_id] === b.id}
                      title={ESTADOS_DE_PRESENCA[b.id].label}
                      className={cn(
                        'h-8 w-8 rounded-md border text-xs font-semibold transition-colors',
                        estados[a.matricula_id] === b.id ? b.cor : 'border-input bg-background text-muted-foreground hover:bg-muted',
                      )}
                    >
                      {b.curto}
                    </button>
                  ))}
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <p className="rounded-xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">Esta turma ainda não tem alunos.</p>
      )}

      <div className="flex justify-end">
        <Button onClick={gravar} disabled={aGravar}><Save className="mr-1.5 h-4 w-4" />{aGravar ? 'A registar…' : 'Registar aula'}</Button>
      </div>
    </div>
  );
}
