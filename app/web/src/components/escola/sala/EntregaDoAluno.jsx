// Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).

import React, { useState } from 'react';
import { CheckCircle2, Loader2, MessageSquareText, RotateCcw, Send } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/hooks/use-toast';
import { entregarNaSala } from '@/lib/escolaApi';
import { dataEHora, notaDoTrabalho } from '@/lib/salaDeAula';
import { JuntarAnexos, ListaDeAnexos } from './AnexosDaSala';

/** O comentário do professor (com a nota, se houver), como uma caixa à parte. */
export function ComentarioDoProfessor({ entrega, pontos }) {
  if (!entrega?.comentario && (entrega?.nota === null || entrega?.nota === undefined)) return null;
  const nota = notaDoTrabalho(entrega.nota, pontos);
  return (
    <div className={entrega.refazer
      ? 'rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-100'
      : 'rounded-xl border border-emerald-300 bg-emerald-50 p-3 text-sm text-emerald-950 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-100'}>
      <p className="flex items-center gap-2 font-semibold">
        <MessageSquareText className="h-4 w-4" aria-hidden="true" />
        {entrega.refazer ? 'O professor pede para refazer' : 'Correcção do professor'}
        {nota && <span className="ml-auto rounded-full bg-background/70 px-2.5 py-0.5 text-base tabular-nums">{nota}</span>}
      </p>
      {entrega.comentario && <p className="mt-1 whitespace-pre-line">{entrega.comentario}</p>}
    </div>
  );
}

/**
 * A resposta do aluno a um trabalho: escrever, juntar ficheiros, guardar em rascunho e entregar. Entregue e ainda
 * por corrigir, pode anular a entrega para mudar; corrigido, fica só para ler (com a nota e o comentário).
 */
export default function EntregaDoAluno({ publicacao, alunoId, turmaId, onMudou }) {
  const { toast } = useToast();
  const e = publicacao.entrega;
  const [texto, setTexto] = useState(e?.texto || '');
  const [anexos, setAnexos] = useState(e?.anexos || []);
  const [aGravar, setAGravar] = useState('');
  const corrigido = e?.estado === 'corrigido';
  const entregue = e?.estado === 'entregue';
  const editavel = !corrigido && !entregue && !publicacao.arquivada;

  const gravar = async (entregar) => {
    if (entregar && !texto.trim() && !anexos.length) {
      toast({ title: 'Escreva a resposta ou junte um ficheiro antes de entregar.', variant: 'destructive' });
      return;
    }
    setAGravar(entregar ? 'entregar' : 'guardar');
    try {
      const nova = await entregarNaSala({ publicacaoId: publicacao.id, alunoId, texto, anexos, entregar });
      toast({ title: entregar ? (nova.atrasada ? 'Trabalho entregue (depois do prazo).' : 'Trabalho entregue.') : 'Rascunho guardado.' });
      onMudou?.();
    } catch (err) {
      toast({ title: entregar ? 'Não foi possível entregar' : 'Não foi possível guardar', description: err.message, variant: 'destructive' });
    } finally {
      setAGravar('');
    }
  };

  const anular = async () => {
    setAGravar('anular');
    try {
      await entregarNaSala({ publicacaoId: publicacao.id, alunoId, texto: e.texto, anexos: e.anexos, entregar: false });
      toast({ title: 'A entrega foi anulada: pode mudar a resposta e entregar de novo.' });
      onMudou?.();
    } catch (err) {
      toast({ title: 'Não foi possível anular a entrega', description: err.message, variant: 'destructive' });
    } finally {
      setAGravar('');
    }
  };

  if (!editavel) {
    return (
      <div className="space-y-3">
        <ComentarioDoProfessor entrega={e} pontos={publicacao.pontos} />
        {e && (e.texto || e.anexos?.length) ? (
          <div className="rounded-xl bg-muted/40 p-3">
            <p className="mb-1 text-xs font-medium uppercase tracking-wide text-muted-foreground">A resposta entregue</p>
            {e.texto && <p className="whitespace-pre-line text-sm">{e.texto}</p>}
            <ListaDeAnexos anexos={e.anexos} className="mt-2" />
          </div>
        ) : corrigido ? <p className="text-sm text-muted-foreground">Corrigido sem entrega pelo site (por exemplo, entregue em papel).</p> : null}
        {entregue && (
          <div className="flex flex-wrap items-center gap-3">
            <p className="flex items-center gap-1.5 text-sm text-emerald-700 dark:text-emerald-400">
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />Entregue a {dataEHora(e.entregue_em)}{e.atrasada ? ', depois do prazo' : ''}.
            </p>
            {!publicacao.arquivada && (
              <Button type="button" variant="outline" size="sm" onClick={anular} disabled={!!aGravar}>
                {aGravar === 'anular' ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <RotateCcw className="mr-1.5 h-4 w-4" />}Anular a entrega
              </Button>
            )}
          </div>
        )}
        {publicacao.arquivada && !e && <p className="text-sm text-muted-foreground">Este trabalho foi arquivado: já não recebe entregas.</p>}
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <ComentarioDoProfessor entrega={e} pontos={publicacao.pontos} />
      <Textarea value={texto} onChange={(ev) => setTexto(ev.target.value)} rows={4} maxLength={8000}
        aria-label="A minha resposta" placeholder="Escreva a resposta aqui, ou junte a fotografia ou o ficheiro do trabalho." />
      <JuntarAnexos turmaId={turmaId} alunoId={alunoId} anexos={anexos} onChange={setAnexos} disabled={!!aGravar} />
      <div className="flex flex-wrap justify-end gap-2">
        <Button type="button" variant="outline" onClick={() => gravar(false)} disabled={!!aGravar}>
          {aGravar === 'guardar' && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}Guardar rascunho
        </Button>
        <Button type="button" onClick={() => gravar(true)} disabled={!!aGravar}>
          {aGravar === 'entregar' ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Send className="mr-1.5 h-4 w-4" />}
          {e?.refazer ? 'Entregar de novo' : 'Entregar'}
        </Button>
      </div>
    </div>
  );
}
