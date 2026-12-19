// Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Archive, ArchiveRestore, CalendarClock, ChevronDown, Pencil, Pin, Plus, Trash2, Users } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Pill } from '@/components/admin/igreja/registryUi';
import { Numero } from '@/components/admin/escola/escolaUi';
import { Carregando, Erro } from '@/components/escola/portal/partes';
import { useToast } from '@/hooks/use-toast';
import { apagarDaSala, arquivarNaSala, salaDaTurma } from '@/lib/escolaApi';
import {
  TIPOS_DE_PUBLICACAO, dataEHora, disciplinasDasPublicacoes, estadoDaEntrega, filtrarPublicacoes, notaDoTrabalho,
  prazoDoTrabalho, resumoDasContas,
} from '@/lib/salaDeAula';
import { cn } from '@/lib/utils';
import { ListaDeAnexos } from './AnexosDaSala';
import EntregaDoAluno from './EntregaDoAluno';
import EntregasDoTrabalho from './EntregasDoTrabalho';
import PublicarNaSala, { ICONES_DO_TIPO } from './PublicarNaSala';

const COR_DO_TIPO = {
  trabalho: 'bg-primary/10 text-primary',
  material: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400',
  aviso: 'bg-amber-500/15 text-amber-700 dark:text-amber-400',
};

const TONS_DO_PRAZO = {
  red: 'text-red-700 dark:text-red-400',
  amber: 'text-amber-700 dark:text-amber-400',
  blue: 'text-sky-700 dark:text-sky-400',
  muted: 'text-muted-foreground',
};

function Escolha({ activo, onClick, children }) {
  return (
    <button type="button" aria-pressed={activo} onClick={onClick}
      className={cn('shrink-0 whitespace-nowrap rounded-full border px-3 py-1 text-sm font-medium transition',
        activo ? 'border-primary bg-primary text-primary-foreground shadow-sm' : 'border-border bg-background text-muted-foreground hover:border-primary/50 hover:text-foreground')}>
      {children}
    </button>
  );
}

/** Um texto longo mostra as primeiras linhas e «Ler mais». */
function TextoDaPublicacao({ texto }) {
  const [todo, setTodo] = useState(false);
  if (!texto) return null;
  const longo = texto.length > 360 || texto.split('\n').length > 6;
  return (
    <div className="text-sm leading-relaxed">
      <p className={cn('whitespace-pre-line', longo && !todo && 'line-clamp-5')}>{texto}</p>
      {longo && <button type="button" onClick={() => setTodo(!todo)} className="mt-1 text-sm font-medium text-primary hover:underline">{todo ? 'Ler menos' : 'Ler mais'}</button>}
    </div>
  );
}

function CartaoDaPublicacao({ p, sala, alunoId, professor, podeMexer, onMudou, onEditar }) {
  const { toast } = useToast();
  const [aberto, setAberto] = useState(false);
  const Icone = ICONES_DO_TIPO[p.tipo];
  const trabalho = p.tipo === 'trabalho';
  const prazo = trabalho ? prazoDoTrabalho(p.prazo) : null;
  const estado = trabalho && alunoId ? estadoDaEntrega(p.entrega, p.prazo) : null;
  const nota = estado?.chave === 'corrigido' ? notaDoTrabalho(p.entrega?.nota, p.pontos) : '';

  const arquivar = async () => {
    try {
      await arquivarNaSala(p.id, !p.arquivada);
      toast({ title: p.arquivada ? 'Voltou para a sala.' : p.tipo === 'trabalho' ? 'Arquivado. As entregas e as notas ficam guardadas.' : 'Arquivado.' });
      onMudou();
    } catch (e) {
      toast({ title: 'Não foi possível arquivar', description: e.message, variant: 'destructive' });
    }
  };
  const apagar = async () => {
    if (!window.confirm(`Apagar «${p.titulo}»? Não se desfaz.`)) return;
    try {
      await apagarDaSala(p.id);
      toast({ title: 'Publicação apagada.' });
      onMudou();
    } catch (e) {
      toast({ title: 'Não foi possível apagar', description: e.message, variant: 'destructive' });
    }
  };

  return (
    <article className={cn('overflow-hidden rounded-2xl border bg-card shadow-sm transition hover:shadow-md',
      p.fixada && !p.arquivada ? 'border-primary/40' : 'border-border')} aria-label={p.titulo}>
      <div className="flex gap-3 p-4 sm:gap-4 sm:p-5">
        <span aria-hidden="true" className={cn('flex h-11 w-11 shrink-0 items-center justify-center rounded-xl', COR_DO_TIPO[p.tipo])}>
          <Icone className="h-5 w-5" />
        </span>
        <div className="min-w-0 flex-1 space-y-2">
          <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
            <div className="min-w-0">
              <h3 className="flex items-center gap-1.5 text-base font-semibold leading-snug sm:text-lg">
                {p.fixada && !p.arquivada && <Pin className="h-3.5 w-3.5 shrink-0 text-primary" aria-label="Fixado" />}
                <span>{p.titulo}</span>
              </h3>
              <p className="text-xs text-muted-foreground">
                {TIPOS_DE_PUBLICACAO[p.tipo].label} · {p.disciplina}{p.professor ? ` · ${p.professor}` : ''} · {dataEHora(p.criado)}
                {p.actualizado && p.actualizado.slice(0, 16) !== p.criado.slice(0, 16) ? ' (alterado)' : ''}
              </p>
            </div>
            <div className="flex items-center gap-2">
              {nota && <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-sm font-semibold tabular-nums text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200">{nota}</span>}
              {estado && <Pill tone={estado.tone}>{estado.label}</Pill>}
              {trabalho && !alunoId && p.pontos && <Pill tone="muted">{p.pontos} pontos</Pill>}
            </div>
          </div>

          {prazo && (
            <p className={cn('flex items-center gap-1.5 text-sm font-medium', TONS_DO_PRAZO[estado?.chave === 'corrigido' || estado?.chave === 'entregue' ? 'muted' : prazo.tom])}>
              <CalendarClock className="h-4 w-4" aria-hidden="true" />{prazo.texto}
            </p>
          )}
          <TextoDaPublicacao texto={p.texto} />
          <ListaDeAnexos anexos={p.anexos} />

          {(trabalho || podeMexer) && (
            <div className="flex flex-wrap items-center gap-2 pt-1">
              {trabalho && alunoId && (
                <Button type="button" size="sm" variant={aberto ? 'secondary' : 'default'} onClick={() => setAberto(!aberto)} aria-expanded={aberto}>
                  {estado.chave === 'corrigido' ? 'Ver a correcção' : estado.chave === 'entregue' || estado.chave === 'entregue_tarde' ? 'Ver o que entreguei' : 'A minha resposta'}
                  <ChevronDown className={cn('ml-1.5 h-4 w-4 transition-transform', aberto && 'rotate-180')} />
                </Button>
              )}
              {trabalho && professor && p.contas && (
                <Button type="button" size="sm" variant={aberto ? 'secondary' : 'outline'} onClick={() => setAberto(!aberto)} aria-expanded={aberto}>
                  <Users className="mr-1.5 h-4 w-4" />{resumoDasContas(p.contas, sala.alunos)}
                  <ChevronDown className={cn('ml-1.5 h-4 w-4 transition-transform', aberto && 'rotate-180')} />
                </Button>
              )}
              {podeMexer && (
                <div className="ml-auto flex gap-1">
                  <Button type="button" size="icon" variant="ghost" onClick={() => onEditar(p)} aria-label={`Alterar «${p.titulo}»`} title="Alterar"><Pencil className="h-4 w-4" /></Button>
                  <Button type="button" size="icon" variant="ghost" onClick={arquivar} aria-label={p.arquivada ? `Repor «${p.titulo}»` : `Arquivar «${p.titulo}»`} title={p.arquivada ? 'Repor na sala' : 'Arquivar'}>
                    {p.arquivada ? <ArchiveRestore className="h-4 w-4" /> : <Archive className="h-4 w-4" />}
                  </Button>
                  {!(p.contas?.entregues > 0) && (
                    <Button type="button" size="icon" variant="ghost" onClick={apagar} aria-label={`Apagar «${p.titulo}»`} title="Apagar"><Trash2 className="h-4 w-4" /></Button>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
      {aberto && trabalho && alunoId && (
        <div className="border-t border-border bg-muted/20 p-4 sm:px-5">
          <EntregaDoAluno key={`${p.id}:${p.entrega?.actualizado || ''}`} publicacao={p} alunoId={alunoId} turmaId={sala.turma_id} onMudou={onMudou} />
        </div>
      )}
      {aberto && trabalho && professor && (
        <div className="border-t border-border bg-muted/20 p-4 sm:px-5">
          <EntregasDoTrabalho publicacao={p} onMudou={onMudou} />
        </div>
      )}
    </article>
  );
}

/**
 * A sala de aula de uma turma (Fase D, como o Google Classroom). O professor (disciplinaId: a disciplina que está a
 * ver) publica trabalhos, materiais e avisos e corrige as entregas; o aluno e o encarregado (alunoId) vêem tudo o que
 * a turma recebeu, entregam os trabalhos e lêem a correcção. A área pedagógica publica em qualquer disciplina.
 */
export default function SalaDeAula({ turmaId, alunoId = null, disciplinaId = null, disciplinasDaTurma = [] }) {
  const [sala, setSala] = useState(null);
  const [erro, setErro] = useState('');
  const [filtroDisciplina, setFiltroDisciplina] = useState(disciplinaId || '');
  const [tipo, setTipo] = useState('');
  const [arquivo, setArquivo] = useState(false);
  const [aPublicar, setAPublicar] = useState(false);
  const [aEditar, setAEditar] = useState(null);
  const formulario = useRef(null);
  // Ao alterar uma publicação, o formulário abre no topo da sala: leva-se lá a vista.
  useEffect(() => { if (aEditar) formulario.current?.scrollIntoView?.({ behavior: 'smooth', block: 'start' }); }, [aEditar]);

  const ler = useCallback(async () => {
    try {
      setSala(await salaDaTurma(turmaId, alunoId));
      setErro('');
    } catch (e) {
      setErro(e.message);
    }
  }, [turmaId, alunoId]);
  useEffect(() => { ler(); }, [ler]);

  const professor = !alunoId && sala?.alunos !== null && sala?.alunos !== undefined;
  const podePublicar = useMemo(() => {
    const ids = new Set(sala?.pode_publicar || []);
    const nomes = new Map([...disciplinasDaTurma.map((d) => [d.id, d.nome]), ...(sala?.publicacoes || []).map((p) => [p.disciplina_id, p.disciplina])]);
    return [...ids].map((id) => ({ id, nome: nomes.get(id) || 'Disciplina' })).sort((a, b) => a.nome.localeCompare(b.nome, 'pt'));
  }, [sala, disciplinasDaTurma]);

  if (erro) return <Erro>{erro}</Erro>;
  if (!sala) return <Carregando />;

  const disciplinas = disciplinasDasPublicacoes(sala.publicacoes);
  const visiveis = filtrarPublicacoes(sala.publicacoes, { disciplinaId: filtroDisciplina, tipo, arquivo });
  const arquivadas = sala.publicacoes.filter((p) => p.arquivada).length;
  const trabalhos = sala.publicacoes.filter((p) => p.tipo === 'trabalho' && !p.arquivada);
  const estados = alunoId ? trabalhos.map((p) => estadoDaEntrega(p.entrega, p.prazo).chave) : [];
  const porEntregar = estados.filter((c) => ['por_entregar', 'rascunho', 'refazer'].includes(c)).length;
  const atrasados = estados.filter((c) => c === 'atrasado').length;
  const corrigidos = estados.filter((c) => c === 'corrigido').length;
  const porCorrigir = professor ? trabalhos.reduce((n, p) => n + (p.contas?.por_corrigir || 0), 0) : 0;
  const disciplinaDoBotao = podePublicar.find((d) => d.id === disciplinaId)?.id || podePublicar[0]?.id || '';
  const feito = () => { setAPublicar(false); setAEditar(null); ler(); };

  return (
    <div className="space-y-4">
      {alunoId && trabalhos.length > 0 && (
        <div className="grid grid-cols-3 gap-3">
          <Numero label="Por entregar" valor={String(porEntregar)} />
          <Numero label="Atrasados" valor={String(atrasados)} tom={atrasados ? 'red' : undefined} />
          <Numero label="Corrigidos" valor={String(corrigidos)} tom={corrigidos ? 'green' : undefined} />
        </div>
      )}
      {professor && trabalhos.length > 0 && (
        <div className="grid grid-cols-3 gap-3">
          <Numero label="Trabalhos em curso" valor={String(trabalhos.filter((p) => !prazoDoTrabalho(p.prazo).passou).length)} />
          <Numero label="Entregas por corrigir" valor={String(porCorrigir)} tom={porCorrigir ? 'red' : undefined} />
          <Numero label="Alunos na turma" valor={String(sala.alunos)} />
        </div>
      )}

      {podePublicar.length > 0 && !aEditar && (aPublicar ? (
        <PublicarNaSala turmaId={turmaId} disciplinas={podePublicar} disciplinaInicial={disciplinaDoBotao} onFeito={feito} onCancelar={() => setAPublicar(false)} />
      ) : (
        <button type="button" onClick={() => setAPublicar(true)}
          className="flex w-full items-center gap-3 rounded-2xl border border-dashed border-primary/40 bg-primary/5 p-4 text-left transition hover:border-primary hover:bg-primary/10">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground"><Plus className="h-5 w-5" aria-hidden="true" /></span>
          <span>
            <span className="block font-semibold">Publicar na sala</span>
            <span className="block text-sm text-muted-foreground">Um trabalho com prazo, um material para estudar ou um aviso para a turma.</span>
          </span>
        </button>
      ))}
      {aEditar && (
        <div ref={formulario} className="scroll-mt-24">
          <PublicarNaSala key={aEditar.id} turmaId={turmaId} disciplinas={podePublicar} publicacao={aEditar} onFeito={feito} onCancelar={() => setAEditar(null)} />
        </div>
      )}

      {sala.publicacoes.length > 0 && (
        // No telemóvel os filtros ficam numa linha que desliza para o lado, em vez de três linhas de botões.
        <div className="-mx-4 flex items-center gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0 sm:pb-0 [&::-webkit-scrollbar]:hidden">
          {disciplinas.length > 1 && (
            <>
              <Escolha activo={!filtroDisciplina} onClick={() => setFiltroDisciplina('')}>Todas as disciplinas</Escolha>
              {disciplinas.map((d) => (
                <Escolha key={d.id} activo={filtroDisciplina === d.id} onClick={() => setFiltroDisciplina(d.id)}>{d.nome} <span className="tabular-nums opacity-70">{d.quantas}</span></Escolha>
              ))}
              <span className="mx-1 h-5 w-px shrink-0 bg-border" aria-hidden="true" />
            </>
          )}
          <Escolha activo={!tipo} onClick={() => setTipo('')}>Tudo</Escolha>
          {Object.entries(TIPOS_DE_PUBLICACAO).map(([id, t]) => (
            <Escolha key={id} activo={tipo === id} onClick={() => setTipo(tipo === id ? '' : id)}>{t.plural}</Escolha>
          ))}
          {arquivadas > 0 && (
            <Escolha activo={arquivo} onClick={() => setArquivo(!arquivo)}><Archive className="mr-1 inline h-3.5 w-3.5" aria-hidden="true" />Arquivo ({arquivadas})</Escolha>
          )}
        </div>
      )}

      {!visiveis.length ? (
        <div className="rounded-2xl border border-dashed border-border p-8 text-center">
          <p className="font-medium">{sala.publicacoes.length ? 'Nada neste filtro.' : 'A sala ainda está vazia.'}</p>
          <p className="mt-1 text-sm text-muted-foreground">
            {sala.publicacoes.length ? 'Escolha outra disciplina ou tipo.'
              : podePublicar.length ? 'Publique o primeiro trabalho, material ou aviso: a turma e as famílias recebem no sino.'
                : 'Quando os professores publicarem trabalhos, materiais ou avisos, aparecem aqui.'}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {visiveis.map((p) => (
            <CartaoDaPublicacao key={p.id} p={p} sala={sala} alunoId={alunoId} professor={professor}
              podeMexer={(sala.pode_publicar || []).includes(p.disciplina_id)} onMudou={ler}
              onEditar={(pub) => { setAPublicar(false); setAEditar(pub); }} />
          ))}
        </div>
      )}
    </div>
  );
}
