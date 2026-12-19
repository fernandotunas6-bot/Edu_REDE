// REDE — o boletim do aluno: para o encarregado e para o próprio aluno.
//
// Mostra só o que a RLS deixa ver à família: as avaliações publicadas e as notas do seu aluno. As
// médias calculam-se aqui (lib/notasApi.js · calcularBoletim), em 0–20, com 10 como positiva.
import React, { useCallback, useEffect, useState } from 'react';
import { Award, BookOpen, ChevronDown, GraduationCap, TrendingDown, TrendingUp } from 'lucide-react';
import { listarAlunos, matriculaActiva } from '@/lib/academicoApi';
import { listarLeccionacao } from '@/lib/disciplinasApi';
import { TIPOS_AVALIACAO, avaliacoesDasDisciplinas, calcularBoletim, listarNotas, listarPeriodos, mensagemNotas, positiva } from '@/lib/notasApi';

const num = (m) => (m === null || m === undefined ? '—' : String(m).replace('.', ','));
const iniciais = (nome) => String(nome || '?').split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]).join('').toUpperCase();
const tom = (m) => (m === null || m === undefined ? 'text-muted-foreground' : positiva(m) ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400');
const barra = (m) => (positiva(m) ? 'bg-emerald-500' : 'bg-rose-500');

/** O anel da média geral: a fracção de 20 preenchida, verde a partir de 10. */
function AnelDaMedia({ media, legenda }) {
  const r = 34;
  const volta = 2 * Math.PI * r;
  const fraccao = media === null ? 0 : Math.max(0, Math.min(1, media / 20));
  return (
    <div className="flex flex-col items-center gap-1" data-media-geral={media ?? ''}>
      <div className="relative h-24 w-24">
      <svg viewBox="0 0 80 80" className="h-24 w-24 -rotate-90" aria-hidden="true">
        <circle cx="40" cy="40" r={r} fill="none" strokeWidth="8" className="stroke-muted" />
        <circle cx="40" cy="40" r={r} fill="none" strokeWidth="8" strokeLinecap="round"
          className={media === null ? 'stroke-transparent' : positiva(media) ? 'stroke-emerald-500' : 'stroke-rose-500'}
          strokeDasharray={`${volta * fraccao} ${volta}`} />
      </svg>
      <p className={`absolute inset-0 flex items-center justify-center text-2xl font-bold tabular-nums ${tom(media)}`}>{num(media)}</p>
      </div>
      <p className="text-xs text-muted-foreground">{legenda}</p>
    </div>
  );
}

function Disciplina({ d, periodoId }) {
  const [aberta, setAberta] = useState(false);
  const media = periodoId ? d.porPeriodo[periodoId] : d.anual;
  const avaliacoes = d.avaliacoes.filter((a) => !periodoId || a.periodo_id === periodoId);
  return (
    <li className="rounded-xl border bg-background" data-boletim-disciplina={d.nome}>
      <button type="button" className="flex w-full items-center gap-3 p-3 text-left" aria-expanded={aberta} onClick={() => setAberta(!aberta)}>
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-xs font-bold text-primary">
          {d.sigla || d.nome.slice(0, 3).toUpperCase()}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate font-medium">{d.nome}</span>
          <span className="mt-1 block h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden="true">
            {media !== null && <span className={`block h-full rounded-full ${barra(media)}`} style={{ width: `${(media / 20) * 100}%` }} />}
          </span>
        </span>
        <span className={`w-12 text-right text-lg font-semibold tabular-nums ${tom(media)}`} data-media-disciplina>{num(media)}</span>
        <ChevronDown className={`h-4 w-4 text-muted-foreground transition-transform ${aberta ? 'rotate-180' : ''}`} aria-hidden="true" />
      </button>
      {aberta && (
        <div className="border-t px-3 pb-3">
          {avaliacoes.length ? (
            <ul className="divide-y text-sm">
              {avaliacoes.map((a) => (
                <li key={a.id} className="flex items-center justify-between gap-3 py-2">
                  <span>
                    <span className="block">{a.nome}</span>
                    <span className="block text-xs text-muted-foreground">
                      {TIPOS_AVALIACAO[a.tipo] || a.tipo}{a.data ? ` · ${new Date(`${a.data}T12:00:00`).toLocaleDateString('pt-PT')}` : ''}
                      {Number(a.peso) !== 1 ? ` · peso ${String(a.peso).replace('.', ',')}` : ''}
                    </span>
                  </span>
                  <span className="tabular-nums font-medium">
                    {!a.nota ? <span className="text-muted-foreground">Sem nota</span>
                      : a.nota.falta ? <span className="text-rose-600">Faltou</span>
                        : <>{num(Number(a.nota.valor))}<span className="text-xs text-muted-foreground">/{a.escala}</span></>}
                  </span>
                </li>
              ))}
            </ul>
          ) : <p className="py-2 text-sm text-muted-foreground">Ainda não há avaliações publicadas.</p>}
        </div>
      )}
    </li>
  );
}

function BoletimDoAluno({ aluno, turma, periodos, boletim }) {
  const comNota = periodos.filter((p) => boletim.geralPorPeriodo[p.id] !== null);
  const [periodoId, setPeriodoId] = useState(() => comNota[comNota.length - 1]?.id || '');
  const media = periodoId ? boletim.geralPorPeriodo[periodoId] : boletim.geralAnual;
  const idx = periodos.findIndex((p) => p.id === periodoId);
  const anterior = idx > 0 ? boletim.geralPorPeriodo[periodos[idx - 1].id] : null;
  const subiu = media !== null && anterior !== null ? Math.round((media - anterior) * 10) / 10 : null;
  const melhores = boletim.disciplinas
    .map((d) => ({ nome: d.nome, m: periodoId ? d.porPeriodo[periodoId] : d.anual }))
    .filter((d) => d.m !== null);
  const negativas = melhores.filter((d) => !positiva(d.m));
  const destaque = [...melhores].sort((a, b) => b.m - a.m)[0];

  return (
    <article className="overflow-hidden rounded-2xl border bg-background shadow-sm" data-boletim={aluno.nome}>
      <header className="flex flex-wrap items-center gap-4 bg-gradient-to-r from-primary/15 via-primary/5 to-transparent p-5">
        <span className="flex h-14 w-14 items-center justify-center rounded-full bg-primary text-lg font-bold text-primary-foreground" aria-hidden="true">
          {iniciais(aluno.nome)}
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-lg font-semibold">{aluno.nome}</h3>
          <p className="text-sm text-muted-foreground">
            {turma ? `${turma.nome} · ${turma.classe}` : 'Sem matrícula neste ano lectivo'}{aluno.numero ? ` · n.º ${aluno.numero}` : ''}
          </p>
        </div>
        <AnelDaMedia media={media} legenda={periodoId ? 'Média do período' : 'Média do ano'} />
      </header>

      <div className="space-y-4 p-5">
        <div className="flex flex-wrap gap-2" role="group" aria-label={`Períodos de ${aluno.nome}`}>
          {periodos.map((p) => (
            <button key={p.id} type="button" aria-pressed={periodoId === p.id}
              className={`rounded-full border px-3 py-1 text-sm transition ${periodoId === p.id ? 'border-primary bg-primary text-primary-foreground' : 'hover:bg-muted'}`}
              onClick={() => setPeriodoId(p.id)}>
              {p.nome}
            </button>
          ))}
          <button type="button" aria-pressed={!periodoId}
            className={`rounded-full border px-3 py-1 text-sm transition ${!periodoId ? 'border-primary bg-primary text-primary-foreground' : 'hover:bg-muted'}`}
            onClick={() => setPeriodoId('')}>
            Ano inteiro
          </button>
        </div>

        {melhores.length > 0 && (
          <div className="grid gap-2 sm:grid-cols-3">
            <div className="rounded-xl bg-muted/50 p-3">
              <p className="flex items-center gap-1 text-xs text-muted-foreground"><Award className="h-3.5 w-3.5" aria-hidden="true" /> Melhor disciplina</p>
              <p className="truncate font-medium">{destaque.nome} <span className={tom(destaque.m)}>{num(destaque.m)}</span></p>
            </div>
            <div className="rounded-xl bg-muted/50 p-3">
              <p className="flex items-center gap-1 text-xs text-muted-foreground"><BookOpen className="h-3.5 w-3.5" aria-hidden="true" /> Negativas</p>
              <p className={`font-medium ${negativas.length ? 'text-rose-600' : 'text-emerald-600'}`} data-negativas>
                {negativas.length ? `${negativas.length} (${negativas.map((d) => d.nome).join(', ')})` : 'Nenhuma'}
              </p>
            </div>
            <div className="rounded-xl bg-muted/50 p-3">
              <p className="flex items-center gap-1 text-xs text-muted-foreground">
                {subiu !== null && subiu < 0 ? <TrendingDown className="h-3.5 w-3.5" aria-hidden="true" /> : <TrendingUp className="h-3.5 w-3.5" aria-hidden="true" />}
                Em relação ao período anterior
              </p>
              <p className={`font-medium ${subiu === null ? 'text-muted-foreground' : subiu >= 0 ? 'text-emerald-600' : 'text-rose-600'}`} data-evolucao>
                {subiu === null ? '—' : `${subiu > 0 ? '+' : ''}${num(subiu)} valores`}
              </p>
            </div>
          </div>
        )}

        {boletim.disciplinas.length ? (
          <ul className="space-y-2" aria-label={`Disciplinas de ${aluno.nome}`}>
            {boletim.disciplinas.map((d) => <Disciplina key={d.id} d={d} periodoId={periodoId} />)}
          </ul>
        ) : <p className="text-sm text-muted-foreground">A turma ainda não tem disciplinas.</p>}

        {periodos.length > 0 && boletim.disciplinas.length > 0 && (
          <details className="rounded-xl border p-3 text-sm">
            <summary className="cursor-pointer font-medium">Resumo do ano</summary>
            <div className="mt-2 overflow-x-auto">
              <table className="w-full" aria-label={`Resumo do ano de ${aluno.nome}`}>
                <thead>
                  <tr className="text-left text-xs text-muted-foreground">
                    <th className="py-1 pr-2">Disciplina</th>
                    {periodos.map((p) => <th key={p.id} className="px-2 py-1 text-right">{p.ordem}.º</th>)}
                    <th className="py-1 pl-2 text-right">Ano</th>
                  </tr>
                </thead>
                <tbody>
                  {boletim.disciplinas.map((d) => (
                    <tr key={d.id} className="border-t">
                      <td className="py-1 pr-2">{d.nome}</td>
                      {periodos.map((p) => <td key={p.id} className={`px-2 py-1 text-right tabular-nums ${tom(d.porPeriodo[p.id])}`}>{num(d.porPeriodo[p.id])}</td>)}
                      <td className={`py-1 pl-2 text-right font-semibold tabular-nums ${tom(d.anual)}`}>{num(d.anual)}</td>
                    </tr>
                  ))}
                  <tr className="border-t font-semibold">
                    <td className="py-1 pr-2">Média geral</td>
                    {periodos.map((p) => <td key={p.id} className={`px-2 py-1 text-right tabular-nums ${tom(boletim.geralPorPeriodo[p.id])}`}>{num(boletim.geralPorPeriodo[p.id])}</td>)}
                    <td className={`py-1 pl-2 text-right tabular-nums ${tom(boletim.geralAnual)}`}>{num(boletim.geralAnual)}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </details>
        )}
      </div>
    </article>
  );
}

export default function Boletim({ escolaId, anoId }) {
  const chave = escolaId && anoId ? `${escolaId}|${anoId}` : null;
  const [estado, setEstado] = useState({ chave: null, dados: null, erro: '' });

  const carregar = useCallback(async () => {
    const [alunos, periodos, leccionacoes] = await Promise.all([
      listarAlunos(escolaId, { limite: 20 }), listarPeriodos(escolaId, anoId), listarLeccionacao(escolaId, anoId),
    ]);
    const avaliacoes = await avaliacoesDasDisciplinas(escolaId, leccionacoes.map((l) => l.id));
    const notas = await listarNotas(escolaId, avaliacoes.map((a) => a.id));
    return { alunos, periodos, leccionacoes, avaliacoes, notas };
  }, [escolaId, anoId]);

  useEffect(() => {
    if (!chave) return undefined;
    let vivo = true;
    carregar()
      .then((dados) => { if (vivo) setEstado({ chave, dados, erro: '' }); })
      .catch((err) => { if (vivo) setEstado({ chave, dados: null, erro: mensagemNotas(err) }); });
    return () => { vivo = false; };
  }, [carregar, chave]);

  if (!anoId) return <p className="text-sm text-muted-foreground">A escola ainda não abriu o ano lectivo.</p>;
  if (estado.chave !== chave) return <p className="text-sm text-muted-foreground" aria-busy="true">A carregar o boletim…</p>;
  if (estado.erro) return <p role="alert" className="text-sm text-destructive">{estado.erro}</p>;
  const { alunos, periodos, leccionacoes, avaliacoes, notas } = estado.dados;
  if (!alunos.length) {
    return (
      <div className="rounded-xl border bg-background p-5 text-sm">
        <GraduationCap className="mb-2 h-6 w-6 text-primary" aria-hidden="true" />
        <p className="font-medium">Ainda não há nenhum aluno ligado a esta conta.</p>
        <p className="text-muted-foreground">Peça à secretaria da escola que o registe como encarregado, com o email desta conta.</p>
      </div>
    );
  }
  return (
    <div className="space-y-5">
      {alunos.map((aluno) => {
        const mat = matriculaActiva(aluno, anoId);
        const daTurma = mat ? leccionacoes.filter((l) => l.turma_id === mat.turma_id) : [];
        const turma = daTurma[0]?.turmas || null;
        const boletim = calcularBoletim(aluno.id, daTurma, periodos, avaliacoes, notas);
        return <BoletimDoAluno key={aluno.id} aluno={aluno} turma={turma} periodos={periodos} boletim={boletim} />;
      })}
    </div>
  );
}
