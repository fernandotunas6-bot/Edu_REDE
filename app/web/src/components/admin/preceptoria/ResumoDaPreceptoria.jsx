// Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).

import React, { useMemo } from 'react';
import { Button } from '@/components/ui/button';
import { DataTable, Pill } from '@/components/admin/igreja/registryUi';
import { alunosPorIgreja } from '@/lib/preceptoria';

function Numero({ rotulo, valor, onClick, tom }) {
  const conteudo = (
    <>
      <p className="text-xs text-muted-foreground">{rotulo}</p>
      <p className={`text-2xl font-bold tabular-nums ${tom || ''}`}>{valor}</p>
    </>
  );
  if (!onClick) return <div className="rounded-xl border border-border p-4">{conteudo}</div>;
  return (
    <button type="button" onClick={onClick} className="rounded-xl border border-border p-4 text-left transition-colors hover:border-primary/50 hover:bg-primary/5 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring">
      {conteudo}
    </button>
  );
}

const RaparigasRapazes = ({ linha }) => <span className="text-muted-foreground">{linha.F} F · {linha.M} M</span>;

/**
 * O Resumo da Preceptoria: os alunos activos por igreja, distrito e campo (com quantas raparigas e rapazes), os que
 * não têm igreja, e o que falta completar no registo das igrejas, por província.
 */
export default function ResumoDaPreceptoria({ alunos, erroAlunos, veAlunos, idx, summary, onVerAlunos, onVerRegisto }) {
  const r = useMemo(() => alunosPorIgreja(alunos, idx), [alunos, idx]);
  return (
    <div className="space-y-8">
      {veAlunos && (
        <section aria-labelledby="preceptoria-alunos" className="space-y-4">
          <h3 id="preceptoria-alunos" className="font-semibold">Os alunos por igreja</h3>
          {erroAlunos ? (
            <p className="rounded-xl border border-destructive/40 bg-destructive/5 p-4 text-sm">{erroAlunos}</p>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <Numero rotulo="Alunos activos" valor={r.totais.alunos} onClick={() => onVerAlunos({})} />
                <Numero rotulo="Com igreja do registo" valor={r.totais.registo} />
                <Numero rotulo="Outra igreja" valor={r.totais.outra} onClick={r.totais.outra ? () => onVerAlunos({ igreja: '__outra' }) : null} />
                <Numero rotulo="Sem igreja" valor={r.totais.sem} tom={r.totais.sem ? 'text-amber-600 dark:text-amber-400' : ''}
                  onClick={r.totais.sem ? () => onVerAlunos({ igreja: '__sem' }) : null} />
              </div>
              {r.porCampo.length > 0 && (
                <DataTable head={['Campo', 'Alunos', 'Raparigas · rapazes']}>
                  {r.porCampo.map((c) => (
                    <tr key={c.id || 'sem'}>
                      <td className="px-3 py-2 font-medium">{c.nome}</td>
                      <td className="px-3 py-2 tabular-nums">{c.alunos}</td>
                      <td className="px-3 py-2 tabular-nums"><RaparigasRapazes linha={c} /></td>
                    </tr>
                  ))}
                </DataTable>
              )}
              {r.porDistrito.length > 0 && (
                <DataTable head={['Distrito', 'Campo', 'Igrejas com alunos', 'Alunos', 'Raparigas · rapazes']}>
                  {r.porDistrito.map((d) => (
                    <tr key={d.id || 'sem'}>
                      <td className="px-3 py-2 font-medium">{d.nome}</td>
                      <td className="px-3 py-2">{d.campo || '—'}</td>
                      <td className="px-3 py-2 tabular-nums">{d.igrejas}</td>
                      <td className="px-3 py-2 tabular-nums">{d.alunos}</td>
                      <td className="px-3 py-2 tabular-nums"><RaparigasRapazes linha={d} /></td>
                    </tr>
                  ))}
                </DataTable>
              )}
              <DataTable head={['Igreja', 'Distrito', 'Alunos', 'Raparigas · rapazes', '']} count={r.porIgreja.length}
                empty="Ainda nenhum aluno tem igreja. Escolha a igreja de cada um em «Alunos».">
                {r.porIgreja.map((i) => (
                  <tr key={i.id}>
                    <td className="px-3 py-2 font-medium">{i.cn ? <span className="mr-1.5 tabular-nums text-muted-foreground">{i.cn}</span> : null}{i.nome}</td>
                    <td className="px-3 py-2">{i.distrito || '—'}</td>
                    <td className="px-3 py-2 tabular-nums">{i.alunos}</td>
                    <td className="px-3 py-2 tabular-nums"><RaparigasRapazes linha={i} /></td>
                    <td className="px-3 py-2 text-right">
                      <Button variant="link" size="sm" className="h-auto p-0" onClick={() => onVerAlunos({ igreja: i.id })}>ver os alunos</Button>
                    </td>
                  </tr>
                ))}
              </DataTable>
              {r.outras.length > 0 && (
                <DataTable head={['Outras igrejas (fora do registo)', 'Alunos']}>
                  {r.outras.map((o) => (
                    <tr key={o.nome}>
                      <td className="px-3 py-2">{o.nome}</td>
                      <td className="px-3 py-2 tabular-nums">{o.alunos}</td>
                    </tr>
                  ))}
                </DataTable>
              )}
            </>
          )}
        </section>
      )}

      <section aria-labelledby="preceptoria-registo" className="space-y-4">
        <h3 id="preceptoria-registo" className="font-semibold">O registo das igrejas</h3>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Numero rotulo="Distritos" valor={summary.totals.districts} />
          <Numero rotulo="Igrejas" valor={summary.totals.churches} />
          <Numero rotulo="Pastores activos" valor={summary.totals.pastors} />
          <Numero rotulo="Províncias" valor={summary.byProvince.length} />
        </div>
        {summary.issues.length > 0 && (
          <div className="rounded-xl border border-border p-4">
            <h4 className="mb-2 text-sm font-semibold">Por completar</h4>
            <ul className="space-y-1.5 text-sm">
              {summary.issues.map((i) => (
                <li key={i.key} className="flex flex-wrap items-center gap-2">
                  <Pill tone="amber">{i.count}</Pill>{i.label}
                  <Button variant="link" size="sm" className="h-auto p-0" onClick={() => onVerRegisto(i.tab)}>ver</Button>
                </li>
              ))}
            </ul>
          </div>
        )}
        <DataTable head={['Província', 'Distritos', 'Igrejas', 'Pastores', 'Municípios com igreja']} empty="Sem dados. Comece por Importar.">
          {summary.byProvince.map((p) => (
            <tr key={p.id}>
              <td className="px-3 py-2 font-medium">{p.name}</td>
              <td className="px-3 py-2 tabular-nums">{p.districts}</td>
              <td className="px-3 py-2 tabular-nums">{p.churches}</td>
              <td className="px-3 py-2 tabular-nums">{p.pastors}</td>
              <td className="px-3 py-2 text-muted-foreground">{p.municipalities.join(', ') || '—'}</td>
            </tr>
          ))}
        </DataTable>
      </section>
    </div>
  );
}
