// Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).

import React, { useRef, useState } from 'react';
import { FileText, Image as ImageIcon, Link2, Loader2, Music, Paperclip, Plus, Video, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useToast } from '@/hooks/use-toast';
import { abrirFicheiroDaSala, enviarFicheiroDaSala, tirarFicheirosDaSala } from '@/lib/escolaApi';
import { ACEITA, MAXIMO_DE_ANEXOS, caminhoDoFicheiro, ligacaoValida, problemaDoFicheiro, tamanhoLegivel, tipoDoFicheiro } from '@/lib/salaDeAula';
import { cn } from '@/lib/utils';

function IconeDoAnexo({ anexo, className }) {
  if (anexo.url) return <Link2 className={className} aria-hidden="true" />;
  const t = String(anexo.tipo || '');
  if (t.startsWith('image/')) return <ImageIcon className={className} aria-hidden="true" />;
  if (t.startsWith('audio/')) return <Music className={className} aria-hidden="true" />;
  if (t.startsWith('video/')) return <Video className={className} aria-hidden="true" />;
  return <FileText className={className} aria-hidden="true" />;
}

/**
 * Os anexos de uma publicação ou de uma entrega: os ficheiros abrem com uma ligação temporária (o bucket é privado),
 * as ligações abrem noutro separador. Com `onTirar`, cada um tem um botão para o tirar.
 */
export function ListaDeAnexos({ anexos = [], onTirar, className }) {
  const { toast } = useToast();
  const [aAbrir, setAAbrir] = useState('');
  if (!anexos.length) return null;

  const abrir = async (a) => {
    // A janela abre já (no clique): aberta depois da espera, o navegador bloqueava-a.
    const janela = window.open('', '_blank');
    // A página do ficheiro não fica com acesso a esta (o que o noopener faria, se não tirasse a referência à janela).
    if (janela) janela.opener = null;
    setAAbrir(a.caminho);
    try {
      const url = await abrirFicheiroDaSala(a.caminho);
      if (janela) janela.location.href = url;
      else window.location.href = url;
    } catch (e) {
      janela?.close();
      toast({ title: 'Não foi possível abrir o ficheiro', description: e.message, variant: 'destructive' });
    } finally {
      setAAbrir('');
    }
  };

  return (
    <ul className={cn('flex flex-wrap gap-2', className)} aria-label="Anexos">
      {anexos.map((a, i) => {
        const conteudo = (
          <>
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
              {aAbrir && aAbrir === a.caminho ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <IconeDoAnexo anexo={a} className="h-4 w-4" />}
            </span>
            <span className="min-w-0 text-left">
              <span className="block max-w-[14rem] truncate text-sm font-medium">{a.nome}</span>
              <span className="block text-xs text-muted-foreground">{a.url ? new URL(a.url).hostname.replace(/^www\./, '') : tamanhoLegivel(a.tamanho)}</span>
            </span>
          </>
        );
        const estilo = 'flex items-center gap-2 rounded-xl border border-border bg-background py-1.5 pl-1.5 pr-3 transition hover:border-primary/50 hover:bg-muted/40';
        return (
          <li key={a.caminho || a.url || i} className="flex items-center gap-1">
            {a.url ? (
              <a href={a.url} target="_blank" rel="noopener noreferrer" className={estilo}>{conteudo}</a>
            ) : (
              <button type="button" onClick={() => abrir(a)} className={estilo} aria-label={`Abrir ${a.nome}`}>{conteudo}</button>
            )}
            {onTirar && (
              <button type="button" onClick={() => onTirar(i)} aria-label={`Tirar ${a.nome}`}
                className="rounded-full p-1 text-muted-foreground hover:bg-muted hover:text-foreground">
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/**
 * Juntar anexos a um formulário: ficheiros (vão logo para o Storage, para a pasta de quem os junta) e ligações. Um
 * ficheiro enviado agora e tirado antes de gravar sai também do Storage.
 */
export function JuntarAnexos({ turmaId, alunoId = null, anexos, onChange, disabled = false }) {
  const { toast } = useToast();
  const campo = useRef(null);
  const novos = useRef(new Set());
  const [aEnviar, setAEnviar] = useState(0);
  const [ligacao, setLigacao] = useState(null);
  const cheio = anexos.length >= MAXIMO_DE_ANEXOS;

  const escolher = async (lista) => {
    const ficheiros = [...(lista || [])].slice(0, MAXIMO_DE_ANEXOS - anexos.length);
    if (!ficheiros.length) return;
    const recusados = ficheiros.map(problemaDoFicheiro).filter(Boolean);
    if (recusados.length) toast({ title: 'Alguns ficheiros ficaram de fora', description: recusados.join(' '), variant: 'destructive' });
    const bons = ficheiros.filter((f) => !problemaDoFicheiro(f));
    if (!bons.length) return;
    setAEnviar((n) => n + bons.length);
    const juntos = [];
    for (const f of bons) {
      const tipo = tipoDoFicheiro(f);
      try {
        const caminho = await enviarFicheiroDaSala(caminhoDoFicheiro({ turmaId, alunoId, nome: f.name }), f, tipo);
        novos.current.add(caminho);
        juntos.push({ nome: f.name.slice(0, 200), caminho, tamanho: f.size, tipo });
      } catch (e) {
        toast({ title: `Não foi possível enviar «${f.name}»`, description: e.message, variant: 'destructive' });
      } finally {
        setAEnviar((n) => n - 1);
      }
    }
    if (juntos.length) onChange((agora) => [...agora, ...juntos].slice(0, MAXIMO_DE_ANEXOS));
  };

  const tirar = (i) => {
    const a = anexos[i];
    if (a?.caminho && novos.current.has(a.caminho)) {
      novos.current.delete(a.caminho);
      tirarFicheirosDaSala([a.caminho]);
    }
    onChange((agora) => agora.filter((_, j) => j !== i));
  };

  const juntarLigacao = () => {
    const url = ligacaoValida(ligacao);
    if (!url) {
      toast({ title: 'Ligação inválida', description: 'Escreva um endereço que comece por http:// ou https://.', variant: 'destructive' });
      return;
    }
    onChange((agora) => [...agora, { nome: url.replace(/^https?:\/\/(www\.)?/, '').slice(0, 200), url }].slice(0, MAXIMO_DE_ANEXOS));
    setLigacao(null);
  };

  return (
    <div className="space-y-2">
      <ListaDeAnexos anexos={anexos} onTirar={disabled ? undefined : tirar} />
      {ligacao !== null && (
        <div className="flex gap-2">
          <Input autoFocus value={ligacao} onChange={(e) => setLigacao(e.target.value)} placeholder="https://…" aria-label="Endereço da ligação"
            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); juntarLigacao(); } if (e.key === 'Escape') setLigacao(null); }} />
          <Button type="button" variant="outline" onClick={juntarLigacao}>Juntar</Button>
          <Button type="button" variant="ghost" onClick={() => setLigacao(null)} aria-label="Cancelar a ligação"><X className="h-4 w-4" /></Button>
        </div>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <input ref={campo} type="file" multiple accept={ACEITA} className="hidden" aria-label="Escolher ficheiros"
          onChange={(e) => { escolher(e.target.files); e.target.value = ''; }} />
        <Button type="button" variant="outline" size="sm" disabled={disabled || cheio || aEnviar > 0} onClick={() => campo.current?.click()}>
          {aEnviar > 0 ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Paperclip className="mr-1.5 h-4 w-4" />}
          {aEnviar > 0 ? `A enviar ${aEnviar === 1 ? 'o ficheiro' : `${aEnviar} ficheiros`}…` : 'Juntar ficheiro'}
        </Button>
        {ligacao === null && (
          <Button type="button" variant="outline" size="sm" disabled={disabled || cheio} onClick={() => setLigacao('')}>
            <Plus className="mr-1.5 h-4 w-4" />Juntar ligação
          </Button>
        )}
        <span className="text-xs text-muted-foreground">PDF, Word, imagens, áudio… até 25 MB cada, no máximo {MAXIMO_DE_ANEXOS}.</span>
      </div>
    </div>
  );
}
