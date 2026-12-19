// Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).

import React, { useMemo, useState } from 'react';
import { ExternalLink, Loader2, Pencil, Plus, Star, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter,
  AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import ImageField from '@/components/admin/ImageField';
import { EtiquetaDaNoticia, ImagemDaNoticia } from '@/components/site/CartaoDeNoticia.jsx';
import {
  CATEGORIAS_DE_NOTICIA, apagarNoticia, dataDaNoticia, doCampoDeData, estadoDaNoticia, gravarNoticia, paraOCampoDeData,
  slugDoTitulo,
} from '@/lib/siteDaEscola';

const ESTADOS = {
  publicada: { rotulo: 'Publicada', tom: 'bg-emerald-500/15 text-emerald-800 dark:text-emerald-300' },
  agendada: { rotulo: 'Agendada', tom: 'bg-sky-500/15 text-sky-800 dark:text-sky-300' },
  rascunho: { rotulo: 'Rascunho', tom: 'bg-muted text-muted-foreground' },
};
const FILTROS = [['todas', 'Todas'], ['publicada', 'Publicadas'], ['agendada', 'Agendadas'], ['rascunho', 'Rascunhos']];
const NOVA = { titulo: '', slug: '', categoria: 'noticia', resumo: '', imagem: '', corpo: '', destaque: false, publicada: false, publicada_em: '' };

function Editor({ noticia, onFechar, onGravada, toast }) {
  const [f, setF] = useState(() => ({ ...NOVA, ...noticia, publicada_em: paraOCampoDeData(noticia?.publicada_em) }));
  // O endereço segue o título enquanto não for escrito à mão (numa notícia nova).
  const [enderecoAMao, setEnderecoAMao] = useState(!!noticia?.id);
  const [aGravar, setAGravar] = useState(false);
  const muda = (campo) => (e) => {
    const valor = e?.target ? (e.target.type === 'checkbox' ? e.target.checked : e.target.value) : e;
    setF((antes) => ({ ...antes, [campo]: valor, ...(campo === 'titulo' && !enderecoAMao ? { slug: slugDoTitulo(valor) } : {}) }));
  };

  const gravar = async (e) => {
    e.preventDefault();
    setAGravar(true);
    try {
      const gravada = await gravarNoticia({
        ...f,
        slug: f.slug || slugDoTitulo(f.titulo),
        // Sem data, publicar é agora (a base de dados põe-na); uma data no futuro agenda a publicação.
        publicada_em: f.publicada ? doCampoDeData(f.publicada_em) : (noticia?.publicada_em || null),
      });
      toast({ title: f.publicada ? 'Notícia publicada.' : 'Rascunho gravado.' });
      onGravada(gravada);
    } catch (err) {
      toast({ title: 'Não foi possível gravar', description: err.message, variant: 'destructive' });
    } finally {
      setAGravar(false);
    }
  };

  return (
    <Dialog open onOpenChange={(aberto) => !aberto && onFechar()}>
      <DialogContent className="max-h-[92vh] max-w-3xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{noticia?.id ? 'Editar a notícia' : 'Nova notícia'}</DialogTitle>
          <DialogDescription>Aparece em /noticias e, se for das mais recentes, na página inicial.</DialogDescription>
        </DialogHeader>
        <form onSubmit={gravar} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="noticia-titulo">Título</Label>
            <Input id="noticia-titulo" value={f.titulo} onChange={muda('titulo')} required minLength={3} maxLength={160} />
          </div>
          <div className="grid gap-4 sm:grid-cols-[1fr_12rem]">
            <div className="space-y-1.5">
              <Label htmlFor="noticia-endereco">Endereço</Label>
              <div className="flex items-center rounded-md border border-input bg-background pl-3 text-sm focus-within:ring-2 focus-within:ring-ring">
                <span className="shrink-0 text-muted-foreground">/noticias/</span>
                <input
                  id="noticia-endereco"
                  className="h-9 min-w-0 flex-1 bg-transparent px-1 outline-none"
                  value={f.slug}
                  onChange={(e) => { setEnderecoAMao(true); setF((a) => ({ ...a, slug: e.target.value.toLowerCase() })); }}
                  pattern="[a-z0-9]+(-[a-z0-9]+)*"
                  maxLength={80}
                  title="Só letras sem acentos, números e hífenes"
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="noticia-categoria">Categoria</Label>
              <select
                id="noticia-categoria"
                value={f.categoria}
                onChange={muda('categoria')}
                className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
              >
                {Object.entries(CATEGORIAS_DE_NOTICIA).map(([id, c]) => <option key={id} value={id}>{c.rotulo}</option>)}
              </select>
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="noticia-resumo">Resumo <span className="font-normal text-muted-foreground">({f.resumo.length}/300)</span></Label>
            <Textarea id="noticia-resumo" rows={2} maxLength={300} value={f.resumo} onChange={muda('resumo')} placeholder="Uma ou duas frases, para o cartão da notícia e as partilhas." />
          </div>
          <ImageField
            label="Imagem"
            value={f.imagem}
            onChange={(url) => setF((a) => ({ ...a, imagem: url || '' }))}
            onClear={() => setF((a) => ({ ...a, imagem: '' }))}
            aspect="3:2 (por exemplo 1200×800)"
            uploadFolder="escola_site"
            gallery="noticia"
            previewClassName="h-24 w-36"
            showDrive={false}
          />
          <div className="space-y-1.5">
            <Label htmlFor="noticia-corpo">Texto</Label>
            <Textarea id="noticia-corpo" rows={12} maxLength={20000} value={f.corpo} onChange={muda('corpo')} />
            <p className="text-xs text-muted-foreground">
              Uma linha em branco separa os parágrafos. «## Título» faz um subtítulo e «- » no início das linhas faz uma lista.
            </p>
          </div>
          <div className="grid gap-4 rounded-xl border border-border p-4 sm:grid-cols-2">
            <label className="flex items-start gap-2.5 text-sm">
              <input type="checkbox" className="mt-0.5 h-4 w-4" checked={f.publicada} onChange={muda('publicada')} />
              <span><span className="font-semibold">Publicar</span><span className="block text-muted-foreground">Sem a marca, fica como rascunho, só no painel.</span></span>
            </label>
            <label className="flex items-start gap-2.5 text-sm">
              <input type="checkbox" className="mt-0.5 h-4 w-4" checked={f.destaque} onChange={muda('destaque')} />
              <span><span className="font-semibold">Em destaque</span><span className="block text-muted-foreground">Uma notícia a que a escola dá mais importância.</span></span>
            </label>
            {f.publicada && (
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="noticia-data">Data de publicação <span className="font-normal text-muted-foreground">(hora de Angola)</span></Label>
                <Input id="noticia-data" type="datetime-local" value={f.publicada_em} onChange={muda('publicada_em')} className="max-w-xs" />
                <p className="text-xs text-muted-foreground">Vazia: publica já. Uma data no futuro agenda a publicação.</p>
              </div>
            )}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onFechar}>Cancelar</Button>
            <Button type="submit" disabled={aGravar}>
              {aGravar && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />}
              {f.publicada ? 'Gravar e publicar' : 'Gravar rascunho'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** As notícias do site no painel: a lista (com os rascunhos e as agendadas), escrever, editar e apagar. */
export default function NoticiasDoSite({ noticias, onMudou, toast }) {
  const [filtro, setFiltro] = useState('todas');
  const [aEditar, setAEditar] = useState(null);
  const [aApagar, setAApagar] = useState(null);
  const lista = useMemo(
    () => noticias.filter((n) => filtro === 'todas' || estadoDaNoticia(n) === filtro),
    [noticias, filtro],
  );

  const apagar = async () => {
    try {
      await apagarNoticia(aApagar.id);
      toast({ title: 'Notícia apagada.' });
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
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Mostrar">
          {FILTROS.map(([id, rotulo]) => (
            <Button key={id} size="sm" variant={filtro === id ? 'default' : 'outline'} aria-pressed={filtro === id} onClick={() => setFiltro(id)}>
              {rotulo}
            </Button>
          ))}
        </div>
        <Button onClick={() => setAEditar({})}><Plus className="mr-1.5 h-4 w-4" aria-hidden="true" />Nova notícia</Button>
      </div>

      {!lista.length ? (
        <p className="rounded-xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
          {noticias.length ? 'Não há notícias neste estado.' : 'Ainda não há notícias. Escreva a primeira: aparece logo no site.'}
        </p>
      ) : (
        <ul className="divide-y divide-border rounded-xl border border-border">
          {lista.map((n) => {
            const estado = estadoDaNoticia(n);
            return (
              <li key={n.id} className="flex flex-wrap items-center gap-4 p-3 sm:flex-nowrap">
                <div className="h-16 w-24 shrink-0 overflow-hidden rounded-lg"><ImagemDaNoticia imagem={n.imagem} /></div>
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-1.5 font-semibold">
                    {n.destaque && <Star className="h-4 w-4 shrink-0 fill-dourado text-dourado" aria-label="Em destaque" />}
                    <span className="truncate">{n.titulo}</span>
                  </p>
                  <p className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                    <span className={`rounded-full px-2 py-0.5 font-semibold ${ESTADOS[estado].tom}`}>{ESTADOS[estado].rotulo}</span>
                    <EtiquetaDaNoticia categoria={n.categoria} />
                    {n.publicada_em && estado !== 'rascunho' && <span>{estado === 'agendada' ? 'a ' : ''}{dataDaNoticia(n.publicada_em)}</span>}
                    <span className="truncate">/noticias/{n.slug}</span>
                  </p>
                </div>
                <div className="flex shrink-0 gap-1">
                  {estado === 'publicada' && (
                    <Button asChild size="icon" variant="ghost" title="Ver no site">
                      <a href={`/noticias/${n.slug}`} target="_blank" rel="noopener noreferrer" aria-label={`Ver «${n.titulo}» no site`}><ExternalLink className="h-4 w-4" /></a>
                    </Button>
                  )}
                  <Button size="icon" variant="ghost" onClick={() => setAEditar(n)} aria-label={`Editar «${n.titulo}»`} title="Editar"><Pencil className="h-4 w-4" /></Button>
                  <Button size="icon" variant="ghost" onClick={() => setAApagar(n)} aria-label={`Apagar «${n.titulo}»`} title="Apagar" className="text-destructive hover:text-destructive">
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {aEditar && (
        <Editor
          noticia={aEditar.id ? aEditar : null}
          toast={toast}
          onFechar={() => setAEditar(null)}
          onGravada={() => { setAEditar(null); onMudou(); }}
        />
      )}
      <AlertDialog open={!!aApagar} onOpenChange={(aberto) => !aberto && setAApagar(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Apagar a notícia?</AlertDialogTitle>
            <AlertDialogDescription>«{aApagar?.titulo}» sai do site e do painel. Não se pode desfazer.</AlertDialogDescription>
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
