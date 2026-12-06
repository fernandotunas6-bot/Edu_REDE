// Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Save } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Spinner } from '@/components/admin/igreja/registryUi';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import { formatarNota, lerNota, mediaDoTrimestre } from '@/lib/escola';
import { alunosDaTurma, examesLancados, lancarExames, lancarNotas, notasLancadas } from '@/lib/escolaApi';

const COMPONENTES = [
  { id: 'mac', label: 'MAC', title: 'Média das avaliações contínuas' },
  { id: 'npp', label: 'NPP', title: 'Nota da prova do professor' },
  { id: 'npt', label: 'NPT', title: 'Nota da prova trimestral' },
];

const texto = (v) => (v === null || v === undefined ? '' : String(v).replace('.', ','));

/**
 * A grelha para lançar as notas de uma turma numa disciplina: MAC, NPP e NPT de um trimestre (com a MT calculada como a
 * base de dados a calcula), ou a nota do exame (`periodo` = 'exame'). Serve ao professor («A minha escola») e à área
 * pedagógica (painel). Grava só as linhas mudadas; Enter passa à linha de baixo.
 */
export default function GrelhaDeNotas({ turma, disciplina, periodo, podeLancar = true, onGravado }) {
  const { toast } = useToast();
  const exame = periodo === 'exame';
  const maxima = Number(turma?.classe?.nota_maxima || 20);
  const minima = Number(turma?.classe?.nota_minima || maxima / 2);
  const pesos = { mac: turma?.classe?.peso_mac ?? 1, npp: turma?.classe?.peso_npp ?? 1, npt: turma?.classe?.peso_npt ?? 1 };
  const [alunos, setAlunos] = useState(null);
  const [inicial, setInicial] = useState({});
  const [valores, setValores] = useState({});
  const [erro, setErro] = useState('');
  const [aGravar, setAGravar] = useState(false);

  const ler = useCallback(async () => {
    if (!turma?.id || !disciplina?.id || !periodo) return;
    setAlunos(null);
    setErro('');
    try {
      const [lista, lancadas] = await Promise.all([
        alunosDaTurma(turma.id),
        exame ? examesLancados(turma.id, disciplina.id) : notasLancadas(turma.id, disciplina.id, Number(periodo)),
      ]);
      const base = {};
      for (const a of lista) {
        const n = lancadas[a.matricula_id];
        base[a.matricula_id] = exame
          ? { nota: texto(n) }
          : { mac: texto(n?.mac), npp: texto(n?.npp), npt: texto(n?.npt), observacao: n?.observacao || '' };
      }
      setAlunos(lista);
      setInicial(base);
      setValores(base);
    } catch (e) {
      setErro(e.message);
    }
  }, [turma?.id, disciplina?.id, periodo, exame]);
  useEffect(() => { ler(); }, [ler]);

  const mudadas = useMemo(() => {
    const campos = exame ? ['nota'] : ['mac', 'npp', 'npt', 'observacao'];
    return Object.keys(valores).filter((id) => campos.some((c) => (valores[id]?.[c] ?? '') !== (inicial[id]?.[c] ?? '')));
  }, [valores, inicial, exame]);
  const erros = useMemo(() => {
    const out = {};
    for (const [id, v] of Object.entries(valores)) {
      for (const c of exame ? ['nota'] : ['mac', 'npp', 'npt']) {
        const r = lerNota(v?.[c], maxima);
        if (r.erro) out[`${id}:${c}`] = r.erro;
      }
    }
    return out;
  }, [valores, maxima, exame]);

  const mudar = (id, campo, valor) => setValores((v) => ({ ...v, [id]: { ...v[id], [campo]: valor } }));
  const descer = (e, linha, coluna) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    document.querySelector(`[data-celula="${linha + 1}:${coluna}"]`)?.focus();
  };

  const gravar = async () => {
    if (Object.keys(erros).length) {
      toast({ title: 'Há notas por corrigir', description: Object.values(erros)[0], variant: 'destructive' });
      return;
    }
    if (!mudadas.length) return;
    setAGravar(true);
    try {
      const num = (t) => lerNota(t, maxima).valor;
      if (exame) {
        await lancarExames(turma.id, disciplina.id, mudadas.map((id) => ({ matricula_id: id, nota: num(valores[id].nota) })));
      } else {
        await lancarNotas(turma.id, disciplina.id, Number(periodo), mudadas.map((id) => ({
          matricula_id: id, mac: num(valores[id].mac), npp: num(valores[id].npp), npt: num(valores[id].npt),
          observacao: valores[id].observacao || '',
        })));
      }
      toast({ title: `${mudadas.length} ${mudadas.length === 1 ? 'aluno gravado' : 'alunos gravados'}` });
      setInicial(valores);
      onGravado?.();
    } catch (e) {
      toast({ title: 'Não foi possível gravar', description: e.message, variant: 'destructive' });
    } finally {
      setAGravar(false);
    }
  };

  if (erro) return <p className="rounded-lg border border-destructive/40 bg-destructive/5 p-4 text-sm">{erro}</p>;
  if (!alunos) return <Spinner />;
  if (!alunos.length) {
    return <p className="rounded-xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">Esta turma ainda não tem alunos matriculados.</p>;
  }

  const celula = (a, i, c) => {
    const id = a.matricula_id;
    const fechada = a.estado !== 'activa' || !podeLancar;
    const problema = erros[`${id}:${c}`];
    return (
      <Input
        value={valores[id]?.[c] ?? ''}
        onChange={(e) => mudar(id, c, e.target.value)}
        onKeyDown={(e) => descer(e, i, c)}
        data-celula={`${i}:${c}`}
        inputMode="decimal"
        disabled={fechada}
        aria-label={`${c.toUpperCase()} de ${a.nome}`}
        aria-invalid={!!problema}
        title={problema || undefined}
        className={cn('h-9 w-16 text-center tabular-nums', problema && 'border-destructive ring-1 ring-destructive')}
      />
    );
  };

  const tom = (v) => (v === null || v === undefined ? 'text-muted-foreground' : Number(v) < minima ? 'font-semibold text-red-600 dark:text-red-400' : 'font-semibold');

  return (
    <div>
      <div className="overflow-x-auto rounded-xl border border-border">
        <table className="w-full min-w-[560px] text-sm">
          <thead className="bg-muted/50 text-left text-xs uppercase tracking-wide text-muted-foreground">
            <tr>
              <th className="w-10 px-3 py-2">N.º</th>
              <th className="px-3 py-2">Aluno</th>
              {exame ? <th className="px-3 py-2 text-center">Exame</th> : (
                <>
                  {COMPONENTES.map((c) => <th key={c.id} className="px-1 py-2 text-center" title={c.title}>{c.label}</th>)}
                  <th className="px-3 py-2 text-center" title="Média do trimestre">MT</th>
                  <th className="px-3 py-2">Observação</th>
                </>
              )}
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {alunos.map((a, i) => {
              const v = valores[a.matricula_id] || {};
              const mt = exame ? null : mediaDoTrimestre(
                { mac: lerNota(v.mac, maxima).valor, npp: lerNota(v.npp, maxima).valor, npt: lerNota(v.npt, maxima).valor }, pesos,
                turma?.classe?.casas_mt ?? 2,
              );
              return (
                <tr key={a.matricula_id} className={cn(a.estado !== 'activa' && 'opacity-60')}>
                  <td className="px-3 py-1.5 tabular-nums text-muted-foreground">{i + 1}</td>
                  <td className="px-3 py-1.5">
                    <span className="font-medium">{a.nome}</span>
                    <span className="block text-xs text-muted-foreground">{a.numero_processo}{a.estado !== 'activa' ? ' · matrícula concluída' : ''}</span>
                  </td>
                  {exame ? <td className="px-1 py-1.5 text-center">{celula(a, i, 'nota')}</td> : (
                    <>
                      {COMPONENTES.map((c) => <td key={c.id} className="px-1 py-1.5 text-center">{celula(a, i, c.id)}</td>)}
                      <td className={cn('px-3 py-1.5 text-center tabular-nums', tom(mt))}>{formatarNota(mt)}</td>
                      <td className="px-3 py-1.5">
                        <Input
                          value={v.observacao ?? ''}
                          onChange={(e) => mudar(a.matricula_id, 'observacao', e.target.value)}
                          maxLength={300}
                          disabled={a.estado !== 'activa' || !podeLancar}
                          aria-label={`Observação de ${a.nome}`}
                          className="h-9 min-w-[10rem]"
                        />
                      </td>
                    </>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
        <span>
          Escala de 0 a {maxima} · positiva a partir de {formatarNota(minima)}
          {!exame && ` · MT = média de MAC, NPP e NPT${Number(pesos.mac) === Number(pesos.npp) && Number(pesos.npp) === Number(pesos.npt) ? '' : ' com os pesos da classe'}`}
        </span>
        {podeLancar && (
          <div className="flex items-center gap-3">
            {mudadas.length > 0 && <span className="text-amber-700 dark:text-amber-300">{mudadas.length} por gravar</span>}
            <Button size="sm" onClick={gravar} disabled={aGravar || !mudadas.length}>
              <Save className="mr-1.5 h-4 w-4" />{aGravar ? 'A gravar…' : 'Gravar notas'}
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
