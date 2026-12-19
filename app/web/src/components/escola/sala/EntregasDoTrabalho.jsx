// Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ChevronDown, Loader2, RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Pill } from '@/components/admin/igreja/registryUi';
import { Carregando, Erro } from '@/components/escola/portal/partes';
import { useToast } from '@/hooks/use-toast';
import { corrigirNaSala, entregasDoTrabalho } from '@/lib/escolaApi';
import { iniciais } from '@/lib/portalDaFamilia';
import { estadoDaEntrega, notaDoTrabalho } from '@/lib/salaDeAula';
import { cn } from '@/lib/utils';
import { ListaDeAnexos } from './AnexosDaSala';

const FILTROS = [
  { id: 'todos', label: 'Todos' },
  { id: 'por_corrigir', label: 'Por corrigir' },
  { id: 'corrigidos', label: 'Corrigidos' },
  { id: 'sem_entrega', label: 'Sem entrega' },
];

const passa = (filtro, chave) => filtro === 'todos'
  || (filtro === 'por_corrigir' && (chave === 'entregue' || chave === 'entregue_tarde'))
  || (filtro === 'corrigidos' && chave === 'corrigido')
  || (filtro === 'sem_entrega' && ['por_entregar', 'atrasado', 'rascunho', 'refazer'].includes(chave));

function Correcao({ publicacao, linha, onFeito }) {
  const { toast } = useToast();
  const e = linha.entrega;
  const [nota, setNota] = useState(e?.nota !== null && e?.nota !== undefined ? String(e.nota).replace('.', ',') : '');
  const [comentario, setComentario] = useState(e?.refazer ? '' : e?.comentario || '');
  const [aGravar, setAGravar] = useState('');
  const comPontos = !!publicacao.pontos;

  const gravar = async (refazer) => {
    if (refazer && !comentario.trim()) {
      toast({ title: 'Diga ao aluno o que há a refazer.', variant: 'destructive' });
      return;
    }
    if (!refazer && comPontos && nota.trim() === '') {
      toast({ title: `Escreva a nota (de 0 a ${publicacao.pontos}).`, variant: 'destructive' });
      return;
    }
    setAGravar(refazer ? 'refazer' : 'corrigir');
    try {
      await corrigirNaSala({ publicacaoId: publicacao.id, matriculaId: linha.matricula_id, nota: refazer || !comPontos ? null : nota, comentario, refazer });
      toast({ title: refazer ? `${linha.nome.split(' ')[0]} vai refazer o trabalho.` : `Correcção de ${linha.nome.split(' ')[0]} gravada.` });
      onFeito?.();
    } catch (err) {
      toast({ title: 'Não foi possível gravar a correcção', description: err.message, variant: 'destructive' });
    } finally {
      setAGravar('');
    }
  };

  return (
    <div className="space-y-3 border-t border-border bg-muted/20 p-3 sm:p-4">
      {e && (e.texto || e.anexos?.length) ? (
        <div>
          <p className="mb-1 text-xs font-medium uppercase tracking-wide text-muted-foreground">A resposta</p>
          {e.texto && <p className="whitespace-pre-line rounded-lg bg-background p-3 text-sm">{e.texto}</p>}
          <ListaDeAnexos anexos={e.anexos} className="mt-2" />
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">{e?.estado === 'rascunho' ? 'Tem um rascunho, ainda não entregue.' : 'Ainda não entregou pelo site. Se entregou em papel, pode corrigir aqui na mesma.'}</p>
      )}
      <div className="grid gap-3 sm:grid-cols-[8rem_1fr]">
        {comPontos && (
          <div className="space-y-1.5">
            <label htmlFor={`nota-${linha.matricula_id}`} className="text-sm font-medium">Nota (0 a {publicacao.pontos})</label>
            <Input id={`nota-${linha.matricula_id}`} inputMode="decimal" value={nota} onChange={(ev) => setNota(ev.target.value)}
              aria-label={`Nota de ${linha.nome}`} className="tabular-nums" />
          </div>
        )}
        <div className={cn('space-y-1.5', !comPontos && 'sm:col-span-2')}>
          <label htmlFor={`comentario-${linha.matricula_id}`} className="text-sm font-medium">Comentário</label>
          <Textarea id={`comentario-${linha.matricula_id}`} value={comentario} onChange={(ev) => setComentario(ev.target.value)} rows={2} maxLength={2000}
            aria-label={`Comentário para ${linha.nome}`} placeholder="O que está bem e o que pode melhorar." />
        </div>
      </div>
      <div className="flex flex-wrap justify-end gap-2">
        <Button type="button" variant="outline" size="sm" onClick={() => gravar(true)} disabled={!!aGravar}>
          {aGravar === 'refazer' ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <RotateCcw className="mr-1.5 h-4 w-4" />}Pedir para refazer
        </Button>
        <Button type="button" size="sm" onClick={() => gravar(false)} disabled={!!aGravar}>
          {aGravar === 'corrigir' && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}{e?.estado === 'corrigido' ? 'Gravar a nova correcção' : 'Gravar a correcção'}
        </Button>
      </div>
    </div>
  );
}

/**
 * As entregas de um trabalho, aluno a aluno (como «Os trabalhos dos alunos» do Google Classroom): quem entregou e
 * quando, a resposta e os ficheiros, e a correcção (nota, comentário, pedir para refazer).
 */
export default function EntregasDoTrabalho({ publicacao, onMudou }) {
  const [linhas, setLinhas] = useState(null);
  const [erro, setErro] = useState('');
  const [filtro, setFiltro] = useState('todos');
  const [aberta, setAberta] = useState('');

  const ler = useCallback(async () => {
    try {
      setLinhas(await entregasDoTrabalho(publicacao.id));
      setErro('');
    } catch (e) {
      setErro(e.message);
    }
  }, [publicacao.id]);
  useEffect(() => { ler(); }, [ler]);

  const comEstado = useMemo(() => (linhas || []).map((l) => ({ ...l, estado: estadoDaEntrega(l.entrega, publicacao.prazo) })), [linhas, publicacao.prazo]);
  const contas = useMemo(() => Object.fromEntries(FILTROS.map((f) => [f.id, comEstado.filter((l) => passa(f.id, l.estado.chave)).length])), [comEstado]);

  if (erro) return <Erro>{erro}</Erro>;
  if (!linhas) return <Carregando />;
  const visiveis = comEstado.filter((l) => passa(filtro, l.estado.chave));

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-1.5" aria-label="Filtrar as entregas">
        {FILTROS.map((f) => (
          <button key={f.id} type="button" aria-pressed={filtro === f.id} onClick={() => setFiltro(f.id)}
            className={cn('rounded-full border px-3 py-1 text-xs font-medium transition',
              filtro === f.id ? 'border-primary bg-primary/10 text-primary' : 'border-border text-muted-foreground hover:text-foreground')}>
            {f.label} <span className="tabular-nums">({contas[f.id]})</span>
          </button>
        ))}
      </div>
      {!visiveis.length ? (
        <p className="rounded-xl border border-dashed border-border p-4 text-center text-sm text-muted-foreground">Nenhum aluno neste filtro.</p>
      ) : (
        <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border">
          {visiveis.map((l) => {
            const aberto = aberta === l.matricula_id;
            const nota = notaDoTrabalho(l.entrega?.nota, publicacao.pontos);
            return (
              <li key={l.matricula_id}>
                <button type="button" onClick={() => setAberta(aberto ? '' : l.matricula_id)} aria-expanded={aberto}
                  className="flex w-full items-center gap-3 px-3 py-2.5 text-left transition hover:bg-muted/40 sm:px-4">
                  <span aria-hidden="true" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-semibold">{iniciais(l.nome)}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{l.nome}</span>
                    <span className="block truncate text-xs text-muted-foreground">{l.estado.detalhe || `Processo ${l.numero_processo}`}</span>
                  </span>
                  {nota && <span className="text-sm font-semibold tabular-nums">{nota}</span>}
                  <Pill tone={l.estado.tone}>{l.estado.label}</Pill>
                  <ChevronDown className={cn('h-4 w-4 shrink-0 text-muted-foreground transition-transform', aberto && 'rotate-180')} aria-hidden="true" />
                </button>
                {aberto && (
                  <Correcao key={l.entrega?.actualizado || 'nova'} publicacao={publicacao} linha={l}
                    onFeito={() => { ler(); onMudou?.(); }} />
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
