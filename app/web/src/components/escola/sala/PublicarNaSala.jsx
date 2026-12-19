// Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).

import React, { useState } from 'react';
import { BookOpen, ClipboardList, Loader2, Megaphone, Pin } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { FormField, NativeSelect } from '@/components/admin/igreja/registryUi';
import { useToast } from '@/hooks/use-toast';
import { publicarNaSala } from '@/lib/escolaApi';
import { TIPOS_DE_PUBLICACAO, doCampoDeData, paraCampoDeData, prazoSugerido } from '@/lib/salaDeAula';
import { cn } from '@/lib/utils';
import { JuntarAnexos } from './AnexosDaSala';

export const ICONES_DO_TIPO = { trabalho: ClipboardList, material: BookOpen, aviso: Megaphone };

const AJUDA_DO_TIPO = {
  trabalho: 'Os alunos entregam aqui, até ao prazo; corrige e dá a nota do trabalho (não entra nas notas oficiais).',
  material: 'Fichas, resumos, apresentações e ligações para a turma estudar.',
  aviso: 'Uma mensagem para a turma e as famílias: chega ao sino do site.',
};

/**
 * Publicar na sala (ou alterar uma publicação): o tipo, a disciplina (quando o professor pode em mais do que uma), o
 * título, o texto, os anexos e, num trabalho, o prazo e os pontos. Ao publicar, a turma e as famílias recebem no sino.
 */
export default function PublicarNaSala({ turmaId, disciplinas, disciplinaInicial = '', publicacao = null, onFeito, onCancelar }) {
  const { toast } = useToast();
  const editar = !!publicacao;
  const [tipo, setTipo] = useState(publicacao?.tipo || 'trabalho');
  const [disciplinaId, setDisciplinaId] = useState(publicacao?.disciplina_id || disciplinaInicial || disciplinas[0]?.id || '');
  const [titulo, setTitulo] = useState(publicacao?.titulo || '');
  const [texto, setTexto] = useState(publicacao?.texto || '');
  const [anexos, setAnexos] = useState(publicacao?.anexos || []);
  const [prazo, setPrazo] = useState(publicacao ? paraCampoDeData(publicacao.prazo) : prazoSugerido());
  const [pontos, setPontos] = useState(publicacao?.pontos ? String(publicacao.pontos) : '20');
  const [comNota, setComNota] = useState(publicacao ? !!publicacao.pontos : true);
  const [fixada, setFixada] = useState(!!publicacao?.fixada);
  const [aGravar, setAGravar] = useState(false);

  const gravar = async (e) => {
    e.preventDefault();
    if (!titulo.trim()) {
      toast({ title: 'Falta o título', variant: 'destructive' });
      return;
    }
    if (tipo === 'trabalho' && comNota && !(Number(pontos) >= 1 && Number(pontos) <= 100)) {
      toast({ title: 'Os pontos vão de 1 a 100', variant: 'destructive' });
      return;
    }
    setAGravar(true);
    try {
      await publicarNaSala({
        id: publicacao?.id || null, turmaId, disciplinaId, tipo, titulo: titulo.trim(), texto, anexos,
        prazo: tipo === 'trabalho' ? doCampoDeData(prazo) : null, pontos: tipo === 'trabalho' && comNota ? Number(pontos) : null, fixada,
      });
      toast({ title: editar ? 'Publicação alterada.' : `${TIPOS_DE_PUBLICACAO[tipo].label} publicado na sala.`, description: editar ? undefined : 'A turma e as famílias receberam no sino.' });
      onFeito?.();
    } catch (err) {
      toast({ title: 'Não foi possível publicar', description: err.message, variant: 'destructive' });
    } finally {
      setAGravar(false);
    }
  };

  return (
    <form onSubmit={gravar} className="space-y-4 rounded-2xl border border-primary/30 bg-card p-4 shadow-sm sm:p-5" aria-label={editar ? 'Alterar a publicação' : 'Publicar na sala'}>
      <div className="flex flex-wrap gap-2" aria-label="Tipo">
        {Object.entries(TIPOS_DE_PUBLICACAO).map(([id, t]) => {
          const Icone = ICONES_DO_TIPO[id];
          const escolhido = tipo === id;
          return (
            <button key={id} type="button" aria-pressed={escolhido} onClick={() => setTipo(id)}
              disabled={editar && publicacao.tipo === 'trabalho' && id !== 'trabalho' && publicacao.contas?.entregues > 0}
              className={cn('flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-sm font-medium transition disabled:opacity-40',
                escolhido ? 'border-primary bg-primary text-primary-foreground shadow-sm' : 'border-border hover:border-primary/50 hover:bg-muted/50')}>
              <Icone className="h-4 w-4" aria-hidden="true" />{t.label}
            </button>
          );
        })}
      </div>
      <p className="-mt-2 text-xs text-muted-foreground">{AJUDA_DO_TIPO[tipo]}</p>

      <div className="grid gap-3 sm:grid-cols-3">
        <FormField label="Título *" className="sm:col-span-2">
          <Input value={titulo} onChange={(e) => setTitulo(e.target.value)} maxLength={160} autoFocus={!editar}
            placeholder={tipo === 'trabalho' ? 'Ex.: Exercícios 1 a 10 da página 42' : tipo === 'material' ? 'Ex.: Resumo da matéria do teste' : 'Ex.: Tragam o livro amanhã'} />
        </FormField>
        {disciplinas.length > 1 && !editar ? (
          <FormField label="Disciplina">
            <NativeSelect value={disciplinaId} onChange={setDisciplinaId}>
              {disciplinas.map((d) => <option key={d.id} value={d.id}>{d.nome}</option>)}
            </NativeSelect>
          </FormField>
        ) : (
          <FormField label="Disciplina">
            <Input value={disciplinas.find((d) => d.id === disciplinaId)?.nome || publicacao?.disciplina || ''} disabled readOnly />
          </FormField>
        )}
      </div>

      <FormField label={tipo === 'trabalho' ? 'Instruções' : 'Texto'}>
        <Textarea value={texto} onChange={(e) => setTexto(e.target.value)} rows={4} maxLength={8000}
          placeholder={tipo === 'trabalho' ? 'O que os alunos têm de fazer e como entregar.' : 'Escreva aqui (opcional).'} />
      </FormField>

      {tipo === 'trabalho' && (
        <div className="grid gap-3 sm:grid-cols-3">
          <FormField label="Prazo de entrega" hint="Depois do prazo ainda se entrega, mas fica marcado com atraso.">
            <Input type="datetime-local" value={prazo} onChange={(e) => setPrazo(e.target.value)} />
          </FormField>
          <div className="space-y-1.5">
            <label htmlFor="sala-com-nota" className="text-sm font-medium leading-none">Com nota</label>
            <div className="flex h-11 items-center gap-3 sm:h-9">
              <Switch id="sala-com-nota" checked={comNota} onCheckedChange={setComNota} />
              <span className="text-sm text-muted-foreground">{comNota ? 'O trabalho vale pontos' : 'Só com comentário'}</span>
            </div>
          </div>
          {comNota && (
            <FormField label="Pontos" hint="A nota do trabalho vai de 0 a este número.">
              <Input type="number" inputMode="numeric" min={1} max={100} value={pontos} onChange={(e) => setPontos(e.target.value)} />
            </FormField>
          )}
        </div>
      )}

      <div>
        <p className="mb-1.5 text-sm font-medium">Anexos</p>
        <JuntarAnexos turmaId={turmaId} anexos={anexos} onChange={setAnexos} disabled={aGravar} />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3">
        <label className="flex items-center gap-2 text-sm">
          <Switch checked={fixada} onCheckedChange={setFixada} aria-label="Fixar no topo da sala" />
          <Pin className="h-4 w-4 text-muted-foreground" aria-hidden="true" />Fixar no topo
        </label>
        <div className="flex gap-2">
          {onCancelar && <Button type="button" variant="ghost" onClick={onCancelar} disabled={aGravar}>Cancelar</Button>}
          <Button type="submit" disabled={aGravar}>
            {aGravar && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}{editar ? 'Gravar as alterações' : 'Publicar'}
          </Button>
        </div>
      </div>
    </form>
  );
}
