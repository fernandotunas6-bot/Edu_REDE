// Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).

import React, { useMemo, useState } from 'react';
import { EyeOff, Loader2, Pencil, Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter,
  AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { DiaDoEvento, EtiquetaDoEvento } from '@/components/site/EventosDoCalendario.jsx';
import { hojeEmAngola } from '@/lib/escola';
import { TIPOS_DE_EVENTO, TIPOS_QUE_SE_MARCAM, apagarEvento, gravarEvento, quandoEEvento } from '@/lib/siteDaEscola';

const NOVO = { titulo: '', descricao: '', tipo: 'evento', inicio: '', fim: '', hora: '', local: '', publico: true };

function Editor({ evento, onFechar, onGravado, toast }) {
  const [f, setF] = useState(() => ({ ...NOVO, inicio: hojeEmAngola(), ...evento, fim: evento?.fim || '', hora: evento?.hora || '' }));
  const [aGravar, setAGravar] = useState(false);
  const muda = (campo) => (e) => {
    const valor = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
    setF((a) => ({ ...a, [campo]: valor }));
  };

  const gravar = async (e) => {
    e.preventDefault();
    setAGravar(true);
    try {
      await gravarEvento({ ...f, fim: f.fim && f.fim !== f.inicio ? f.fim : null });
      toast({ title: f.publico ? 'Evento gravado: já está no calendário do site.' : 'Evento interno gravado.' });
      onGravado();
    } catch (err) {
      toast({ title: 'Não foi possível gravar', description: err.message, variant: 'destructive' });
    } finally {
      setAGravar(false);
    }
  };

  return (
    <Dialog open onOpenChange={(aberto) => !aberto && onFechar()}>
      <DialogContent className="max-h-[92vh] max-w-xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{evento?.id ? 'Editar o evento' : 'Novo evento'}</DialogTitle>
          <DialogDescription>
            O início e o fim do ano lectivo e dos trimestres entram sozinhos, a partir de «Gestão escolar › Ano lectivo».
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={gravar} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="evento-titulo">Título</Label>
            <Input id="evento-titulo" value={f.titulo} onChange={muda('titulo')} required minLength={3} maxLength={120} />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="evento-tipo">Tipo</Label>
              <select id="evento-tipo" value={f.tipo} onChange={muda('tipo')} className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm">
                {TIPOS_QUE_SE_MARCAM.map((t) => <option key={t} value={t}>{TIPOS_DE_EVENTO[t].rotulo}</option>)}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="evento-hora">Hora <span className="font-normal text-muted-foreground">(opcional)</span></Label>
              <Input id="evento-hora" type="time" value={f.hora} onChange={muda('hora')} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="evento-inicio">Dia (ou o primeiro dia)</Label>
              <Input id="evento-inicio" type="date" value={f.inicio} onChange={muda('inicio')} required />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="evento-fim">Último dia <span className="font-normal text-muted-foreground">(se forem vários)</span></Label>
              <Input id="evento-fim" type="date" value={f.fim} min={f.inicio || undefined} onChange={muda('fim')} />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="evento-local">Local <span className="font-normal text-muted-foreground">(opcional)</span></Label>
            <Input id="evento-local" value={f.local} onChange={muda('local')} maxLength={120} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="evento-descricao">Descrição <span className="font-normal text-muted-foreground">(opcional)</span></Label>
            <Textarea id="evento-descricao" rows={3} maxLength={600} value={f.descricao} onChange={muda('descricao')} />
          </div>
          <label className="flex items-start gap-2.5 rounded-xl border border-border p-4 text-sm">
            <input type="checkbox" className="mt-0.5 h-4 w-4" checked={f.publico} onChange={muda('publico')} />
            <span>
              <span className="font-semibold">Mostrar no calendário do site</span>
              <span className="block text-muted-foreground">Sem a marca, o evento é interno: só se vê aqui, no painel.</span>
            </span>
          </label>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onFechar}>Cancelar</Button>
            <Button type="submit" disabled={aGravar}>
              {aGravar && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />}Gravar
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Os eventos do calendário no painel: os próximos primeiro e os passados à parte; marcar, editar e apagar. */
export default function EventosDoSite({ eventos, onMudou, toast }) {
  const [verPassados, setVerPassados] = useState(false);
  const [aEditar, setAEditar] = useState(null);
  const [aApagar, setAApagar] = useState(null);
  const hoje = hojeEmAngola();
  const { proximos, passados } = useMemo(() => ({
    proximos: eventos.filter((e) => (e.fim || e.inicio) >= hoje),
    passados: eventos.filter((e) => (e.fim || e.inicio) < hoje).reverse(),
  }), [eventos, hoje]);
  const lista = verPassados ? passados : proximos;

  const apagar = async () => {
    try {
      await apagarEvento(aApagar.id);
      toast({ title: 'Evento apagado.' });
      onMudou();
    } catch (err) {
      toast({ title: 'Não foi possível apagar', description: err.message, variant: 'destructive' });
    } finally {
      setAApagar(null);
    }
  };

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-1.5" role="group" aria-label="Mostrar">
          <Button size="sm" variant={verPassados ? 'outline' : 'default'} aria-pressed={!verPassados} onClick={() => setVerPassados(false)}>
            Próximos ({proximos.length})
          </Button>
          <Button size="sm" variant={verPassados ? 'default' : 'outline'} aria-pressed={verPassados} onClick={() => setVerPassados(true)}>
            Passados ({passados.length})
          </Button>
        </div>
        <div className="flex gap-2">
          <Button asChild variant="outline"><a href="/calendario" target="_blank" rel="noopener noreferrer">Ver o calendário do site</a></Button>
          <Button onClick={() => setAEditar({})}><Plus className="mr-1.5 h-4 w-4" aria-hidden="true" />Novo evento</Button>
        </div>
      </div>

      {!lista.length ? (
        <p className="rounded-xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
          {verPassados ? 'Ainda não há eventos passados.' : 'Não há eventos marcados. Marque as reuniões, as provas, os feriados e as actividades.'}
        </p>
      ) : (
        <ul className="divide-y divide-border rounded-xl border border-border">
          {lista.map((e) => (
            <li key={e.id} className="flex items-center gap-4 p-3">
              <DiaDoEvento dia={e.inicio} />
              <div className="min-w-0 flex-1">
                <p className="flex items-center gap-1.5 font-semibold">
                  <span className="truncate">{e.titulo}</span>
                  {!e.publico && <EyeOff className="h-4 w-4 shrink-0 text-muted-foreground" aria-label="Interno: não aparece no site" />}
                </p>
                <p className="mt-0.5 text-sm text-muted-foreground">{quandoEEvento(e)}{e.local ? ` · ${e.local}` : ''}</p>
                <div className="mt-1 flex flex-wrap gap-1.5">
                  <EtiquetaDoEvento tipo={e.tipo} />
                  {!e.publico && <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-semibold text-muted-foreground">Interno</span>}
                </div>
              </div>
              <div className="flex shrink-0 gap-1">
                <Button size="icon" variant="ghost" onClick={() => setAEditar(e)} aria-label={`Editar «${e.titulo}»`} title="Editar"><Pencil className="h-4 w-4" /></Button>
                <Button size="icon" variant="ghost" onClick={() => setAApagar(e)} aria-label={`Apagar «${e.titulo}»`} title="Apagar" className="text-destructive hover:text-destructive">
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}

      {aEditar && (
        <Editor
          evento={aEditar.id ? aEditar : null}
          toast={toast}
          onFechar={() => setAEditar(null)}
          onGravado={() => { setAEditar(null); onMudou(); }}
        />
      )}
      <AlertDialog open={!!aApagar} onOpenChange={(aberto) => !aberto && setAApagar(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Apagar o evento?</AlertDialogTitle>
            <AlertDialogDescription>«{aApagar?.titulo}» sai do calendário do site e do painel.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={apagar} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">Apagar</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
