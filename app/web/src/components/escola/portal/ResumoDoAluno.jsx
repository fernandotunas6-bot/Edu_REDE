// Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).

import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, BellRing, CalendarDays, ChevronRight, ClipboardList, Clock, Info, Megaphone } from 'lucide-react';
import { Switch } from '@/components/ui/switch';
import { Numero } from '@/components/admin/escola/escolaUi';
import { useToast } from '@/hooks/use-toast';
import { SITUACOES, hojeEmAngola, kz, resumoDaDivida } from '@/lib/escola';
import { cobrancasDoAluno, horario as lerHorario, osMeusAvisos, trabalhosPendentes } from '@/lib/escolaApi';
import { alertasDoAluno, aulasDoDia, faltasPorJustificar, media, proximoVencimento, taxaDePresenca } from '@/lib/portalDaFamilia';
import { prazoDoTrabalho } from '@/lib/salaDeAula';
import { calendarioPublico, dataCurta, noticiasPublicas, proximosEventos, quandoEEvento, somarDias } from '@/lib/siteDaEscola';
import { cn } from '@/lib/utils';

const TONS_DO_ALERTA = {
  red: 'border-red-300 bg-red-50 text-red-900 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200',
  amber: 'border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200',
  blue: 'border-sky-300 bg-sky-50 text-sky-900 dark:border-sky-900 dark:bg-sky-950/40 dark:text-sky-200',
};

function Cartao({ titulo, icone: Icone, children, accao }) {
  return (
    <section className="rounded-2xl border border-border p-4" aria-label={titulo}>
      <div className="mb-3 flex items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 text-base font-semibold"><Icone className="h-4 w-4 text-primary" aria-hidden="true" />{titulo}</h3>
        {accao}
      </div>
      {children}
    </section>
  );
}

/**
 * O resumo do aluno (como a página inicial do PowerSchool): o que pede atenção, os números do ano, as aulas de hoje,
 * os comunicados e os eventos da escola e, para o encarregado, a escolha dos avisos.
 */
export default function ResumoDoAluno({ portal, onAba, onMudou }) {
  const { toast } = useToast();
  const hoje = hojeEmAngola();
  const m = portal.matricula;
  const [cobrancas, setCobrancas] = useState(null);
  const [horario, setHorario] = useState(null);
  const [trabalhos, setTrabalhos] = useState(null);
  const [daEscola, setDaEscola] = useState({ comunicados: [], eventos: [] });
  const [aMudar, setAMudar] = useState(false);

  useEffect(() => {
    let vivo = true;
    cobrancasDoAluno(portal.aluno.id).then((c) => vivo && setCobrancas(c)).catch(() => vivo && setCobrancas([]));
    if (m?.turma_id) lerHorario(m.turma_id).then((h) => vivo && setHorario(h)).catch(() => vivo && setHorario([]));
    else setHorario([]);
    // Os trabalhos da sala de aula por entregar (Fase D). Sem a migração da sala, o resumo vive na mesma.
    if (m?.turma_id) trabalhosPendentes(portal.aluno.id).then((t) => vivo && setTrabalhos(t || [])).catch(() => vivo && setTrabalhos([]));
    else setTrabalhos([]);
    // O que a escola publica no site (Fase B): os comunicados e os próximos eventos. Sem eles, o resumo vive na mesma.
    Promise.all([
      noticiasPublicas({ limite: 3, categoria: 'comunicado' }).catch(() => []),
      calendarioPublico(hoje, somarDias(hoje, 60)).catch(() => []),
    ]).then(([comunicados, eventos]) => vivo && setDaEscola({ comunicados, eventos: proximosEventos(eventos, hoje, 4) }));
    return () => { vivo = false; };
  }, [portal.aluno.id, m?.turma_id, hoje]);

  const a = portal.assiduidade;
  const taxa = taxaDePresenca(a);
  const porJustificar = faltasPorJustificar(a?.registos).length;
  const divida = cobrancas ? resumoDaDivida(cobrancas, hoje) : null;
  const proxima = cobrancas ? proximoVencimento(cobrancas, hoje) : null;
  const actual = portal.percurso?.find((p) => p.actual);
  const situacao = SITUACOES[actual?.resultado?.situacao];
  const alertas = alertasDoAluno({ portal, cobrancas, hoje, trabalhos });
  const aulas = horario ? aulasDoDia(horario, hoje) : [];

  const mudarAvisos = async (recebe) => {
    setAMudar(true);
    try {
      await osMeusAvisos(recebe);
      toast({ title: recebe ? 'Vai receber os avisos da escola.' : 'Deixa de receber os avisos da escola.' });
      onMudou?.();
    } catch (e) {
      toast({ title: 'Não foi possível mudar os avisos', description: e.message, variant: 'destructive' });
    } finally {
      setAMudar(false);
    }
  };

  return (
    <div className="space-y-4">
      {alertas.length > 0 && (
        <ul className="space-y-2" aria-label="Pede atenção">
          {alertas.map((al) => (
            <li key={al.texto}>
              <button type="button" onClick={() => onAba(al.aba)}
                className={cn('flex w-full items-center gap-3 rounded-xl border px-4 py-3 text-left text-sm font-medium transition hover:opacity-90', TONS_DO_ALERTA[al.tom])}>
                <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="flex-1">{al.texto}</span>
                <ChevronRight className="h-4 w-4 shrink-0" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Numero label="Presença" valor={taxa === null ? '—' : `${taxa} %`} tom={taxa !== null && taxa < 90 ? 'red' : 'green'}
          detalhe={a?.aulas ? `em ${a.aulas} ${a.aulas === 1 ? 'aula' : 'aulas'}` : 'Ainda sem aulas registadas'} />
        <Numero label="Faltas por justificar" valor={a ? String(a.faltas) : '—'} tom={a?.faltas ? 'red' : undefined}
          detalhe={!a ? '' : a.faltas > porJustificar
            ? `${a.faltas - porJustificar} com pedido à espera`
            : `${a.justificadas} justificadas · ${a.atrasos} ${a.atrasos === 1 ? 'atraso' : 'atrasos'}`} />
        <Numero label="Em dívida" valor={divida ? kz(divida.total) : '…'} tom={divida?.vencido > 0 ? 'red' : undefined}
          detalhe={proxima ? `Próxima: ${proxima.descricao}, a ${dataCurta(proxima.vencimento)}` : divida ? 'Nada por vencer' : ''} />
        <Numero label="Este ano" valor={situacao?.label || '—'} tom={situacao?.tone === 'green' ? 'green' : situacao?.tone === 'red' ? 'red' : undefined}
          detalhe={actual?.resultado?.media != null ? `Média ${media(actual.resultado.media)}` : 'Com as notas publicadas'} />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Cartao titulo="Hoje" icone={Clock}>
          {!m ? (
            <p className="text-sm text-muted-foreground">Sem matrícula este ano.</p>
          ) : !horario ? (
            <p className="text-sm text-muted-foreground">A ler o horário…</p>
          ) : aulas.length ? (
            <ul className="divide-y divide-border">
              {aulas.map((h) => (
                <li key={`${h.inicio}-${h.disciplina}`} className="flex items-baseline gap-3 py-1.5 text-sm">
                  <span className="w-24 shrink-0 tabular-nums text-muted-foreground">{h.inicio}–{h.fim}</span>
                  <span className="font-medium">{h.disciplina}</span>
                  {(h.professor || h.sala) && <span className="ml-auto text-xs text-muted-foreground">{[h.professor, h.sala && `Sala ${h.sala}`].filter(Boolean).join(' · ')}</span>}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">Hoje não há aulas no horário.</p>
          )}
        </Cartao>

        {trabalhos?.length > 0 && (
          <Cartao titulo="Trabalhos por entregar" icone={ClipboardList}
            accao={<button type="button" onClick={() => onAba('sala')} className="text-sm font-medium text-primary hover:underline">Sala de aula</button>}>
            <ul className="divide-y divide-border">
              {trabalhos.slice(0, 4).map((t) => {
                const prazo = prazoDoTrabalho(t.prazo);
                return (
                  <li key={t.id} className="py-1.5 text-sm">
                    <button type="button" onClick={() => onAba('sala')} className="w-full text-left hover:underline">
                      <span className="font-medium">{t.titulo}</span> <span className="text-muted-foreground">· {t.disciplina}</span>
                    </button>
                    <span className={cn('block text-xs', prazo.passou ? 'text-red-700 dark:text-red-400' : 'text-muted-foreground')}>
                      {t.refazer ? 'A refazer · ' : ''}{prazo.texto}
                    </span>
                  </li>
                );
              })}
            </ul>
          </Cartao>
        )}

        <Cartao titulo="Da escola" icone={Megaphone}
          accao={<Link to="/calendario" className="text-sm font-medium text-primary hover:underline">Calendário</Link>}>
          {!daEscola.comunicados.length && !daEscola.eventos.length ? (
            <p className="text-sm text-muted-foreground">Sem comunicados nem eventos marcados.</p>
          ) : (
            <ul className="space-y-2 text-sm">
              {daEscola.comunicados.map((n) => (
                <li key={n.id} className="flex gap-2">
                  <Info className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                  <Link to={`/noticias/${n.slug}`} className="font-medium hover:underline">{n.titulo}</Link>
                </li>
              ))}
              {daEscola.eventos.map((ev) => (
                <li key={`${ev.id}-${ev.inicio}`} className="flex gap-2">
                  <CalendarDays className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                  <span><span className="font-medium">{ev.titulo}</span> <span className="text-muted-foreground">· {quandoEEvento(ev)}</span></span>
                </li>
              ))}
            </ul>
          )}
        </Cartao>
      </div>

      {portal.avisos && (
        <Cartao titulo="Os avisos da escola" icone={BellRing}>
          <div className="flex items-start justify-between gap-4">
            <label htmlFor="recebe-avisos" className="text-sm text-muted-foreground">
              <span className="block font-medium text-foreground">Receber os avisos das propinas, das notas, das faltas e dos trabalhos</span>
              Por email, na notificação do telemóvel e no sino do site (e por SMS, se a escola as tiver ligadas).
            </label>
            <Switch id="recebe-avisos" checked={!!portal.avisos.recebe} disabled={aMudar} onCheckedChange={mudarAvisos} />
          </div>
        </Cartao>
      )}
    </div>
  );
}
