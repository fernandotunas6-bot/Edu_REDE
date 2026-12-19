// Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).

import React, { useCallback, useEffect, useState } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { DataTable, Pill, Spinner } from '@/components/admin/igreja/registryUi';
import { TIPOS_DE_SALA, TURNOS } from '@/lib/escola';
import { cargasHorarias } from '@/lib/escolaApi';
import Exportar from '@/components/escola/Exportar';
import { Numero, Separadores, Vazio } from './escolaUi';

/** Os tempos marcados no horário contra os do plano: completo, por marcar ou a mais. */
function tomDoHorario(marcados, carga) {
  if (!carga) return marcados ? 'amber' : 'muted';
  if (marcados === carga) return 'green';
  return marcados > carga ? 'red' : 'amber';
}

/** Um professor acima da carga máxima (0 = sem limite). */
export const acimaDoMaximo = (p) => Number(p.carga_maxima) > 0 && Number(p.atribuida) > Number(p.carga_maxima);

/**
 * O mapa das cargas horárias do ano (docs/GESTAO-ESCOLAR.md §20), da função escola_cargas_horarias: de cada turma, os
 * tempos por semana do plano curricular, os já marcados no horário e as disciplinas sem professor; de cada professor,
 * os tempos que lhe foram dados contra a carga máxima; de cada sala, a ocupação e as turmas que não cabem nela.
 */
export default function CargasPanel({ referencia, ano }) {
  const [aba, setAba] = useState('turmas');
  const [r, setR] = useState(null);
  const [erro, setErro] = useState('');
  const [aberta, setAberta] = useState(null);

  const ler = useCallback(async () => {
    try {
      setR(await cargasHorarias(ano.id));
      setErro('');
    } catch (e) {
      setErro(e.message);
    }
  }, [ano.id]);
  useEffect(() => { ler(); }, [ler]);

  if (erro) return <p className="rounded-lg border border-destructive/40 bg-destructive/5 p-4 text-sm">{erro}</p>;
  if (!r) return <Spinner />;

  const turmas = r.turmas || [];
  const professores = r.professores || [];
  const salas = r.salas || [];
  const completas = turmas.filter((t) => t.carga > 0 && t.marcados === t.carga).length;
  const semProfessor = turmas.reduce((n, t) => n + Number(t.sem_professor || 0), 0);
  const acima = professores.filter(acimaDoMaximo).length;
  const naoCabem = salas.reduce((n, s) => n + (s.turmas || []).filter((t) => t.nao_cabe).length, 0);

  return (
    <div className="space-y-4">
      <div className="grid gap-2 sm:grid-cols-4">
        <Numero label="Horários completos" valor={`${completas}/${turmas.length}`} detalhe="Turmas com todos os tempos do plano marcados" tom={turmas.length && completas === turmas.length ? 'green' : undefined} />
        <Numero label="Disciplinas sem professor" valor={semProfessor} tom={semProfessor ? 'red' : 'green'} detalhe="Nas turmas do ano" />
        <Numero label="Professores acima do máximo" valor={acima} tom={acima ? 'red' : undefined} detalhe={`${professores.length} professores`} />
        <Numero label="Turmas que não cabem na sala" valor={naoCabem} tom={naoCabem ? 'red' : undefined} detalhe={`${salas.length} salas`} />
      </div>
      <div className="flex flex-wrap items-end justify-between gap-2">
        <Separadores className="mb-0 flex-1" activo={aba} onChange={setAba} itens={[
          { id: 'turmas', label: `Turmas (${turmas.length})` },
          { id: 'professores', label: `Professores (${professores.length})` },
          { id: 'salas', label: `Salas (${salas.length})` },
        ]} />
        <Exportar obter={(m) => m.folhasDasCargas({ turmas, professores, salas, ano })} nome={`Cargas horarias ${ano.nome}`}
          nomeDaEscola={referencia?.configuracao?.nome_da_escola} className="mb-2" />
      </div>

      {aba === 'turmas' && (turmas.length ? (
        <DataTable head={['Turma', 'Curso', 'Alunos', 'Tempos do plano', 'No horário', 'Sem professor']}>
          {turmas.map((t) => (
            <React.Fragment key={t.id}>
              <tr className="hover:bg-muted/40">
                <td className="px-3 py-2">
                  <button type="button" className="flex items-center gap-1 font-medium hover:underline" aria-expanded={aberta === t.id}
                    onClick={() => setAberta(aberta === t.id ? null : t.id)}>
                    {aberta === t.id ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                    {t.nome}{TURNOS[t.turno] ? ` · ${TURNOS[t.turno]}` : ''}
                  </button>
                  {t.sala && <span className="ml-5 block text-xs text-muted-foreground">{t.sala}</span>}
                </td>
                <td className="px-3 py-2 text-muted-foreground">{t.curso || '—'}</td>
                <td className="px-3 py-2 tabular-nums">{t.alunos}/{t.capacidade}</td>
                <td className="px-3 py-2 tabular-nums">{t.carga}</td>
                <td className="px-3 py-2"><Pill tone={tomDoHorario(t.marcados, t.carga)}>{t.marcados} de {t.carga}</Pill></td>
                <td className="px-3 py-2">{t.sem_professor ? <Pill tone="red">{t.sem_professor}</Pill> : <Pill tone="green">0</Pill>}</td>
              </tr>
              {aberta === t.id && (
                <tr>
                  <td colSpan={6} className="bg-muted/30 px-3 py-2">
                    {!t.disciplinas?.length ? (
                      <p className="text-sm text-muted-foreground">Esta classe ainda não tem disciplinas no plano curricular.</p>
                    ) : (
                      <table className="w-full text-sm">
                        <thead>
                          <tr className="text-left text-xs text-muted-foreground">
                            <th className="py-1 pr-3 font-medium">Disciplina</th><th className="py-1 pr-3 font-medium">Tempos</th>
                            <th className="py-1 pr-3 font-medium">No horário</th><th className="py-1 font-medium">Professor</th>
                          </tr>
                        </thead>
                        <tbody>
                          {t.disciplinas.map((d) => (
                            <tr key={d.id}>
                              <td className="py-1 pr-3">{d.nome}</td>
                              <td className="py-1 pr-3 tabular-nums">{d.carga}</td>
                              <td className="py-1 pr-3"><Pill tone={tomDoHorario(d.marcados, d.carga)}>{d.marcados}</Pill></td>
                              <td className="py-1">{d.professor || <span className="text-red-600 dark:text-red-400">sem professor</span>}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )}
                  </td>
                </tr>
              )}
            </React.Fragment>
          ))}
        </DataTable>
      ) : <Vazio>Ainda não há turmas em {ano.nome}.</Vazio>)}

      {aba === 'professores' && (professores.length ? (
        <DataTable head={['Professor', 'Turmas', 'Disciplinas', 'Tempos dados', 'No horário', 'Carga máxima']}>
          {professores.map((p) => (
            <tr key={p.id} className={p.activo ? 'hover:bg-muted/40' : 'opacity-60 hover:bg-muted/40'}>
              <td className="px-3 py-2 font-medium">{p.nome}{!p.activo && <span className="ml-2"><Pill tone="muted">Inactivo</Pill></span>}</td>
              <td className="px-3 py-2 tabular-nums">{p.turmas}</td>
              <td className="px-3 py-2 text-xs text-muted-foreground">{(p.disciplinas || []).join(', ') || '—'}</td>
              <td className="px-3 py-2">
                <Pill tone={acimaDoMaximo(p) ? 'red' : p.atribuida ? 'muted' : 'amber'}>{p.atribuida}</Pill>
                {acimaDoMaximo(p) && <span className="ml-1 text-xs text-red-600 dark:text-red-400">{p.atribuida - p.carga_maxima} a mais</span>}
              </td>
              <td className="px-3 py-2 tabular-nums">{p.marcados}</td>
              <td className="px-3 py-2 tabular-nums">{Number(p.carga_maxima) > 0 ? p.carga_maxima : <span className="text-muted-foreground">sem limite</span>}</td>
            </tr>
          ))}
        </DataTable>
      ) : <Vazio>Ainda não há professores.</Vazio>)}

      {aba === 'salas' && (salas.length ? (
        <DataTable head={['Sala', 'Tipo', 'Lugares', 'Tempos/semana', 'Turmas']}>
          {salas.map((s) => (
            <tr key={s.id} className={s.activa ? 'hover:bg-muted/40' : 'opacity-60 hover:bg-muted/40'}>
              <td className="px-3 py-2 font-medium">{s.nome}</td>
              <td className="px-3 py-2 text-muted-foreground">{TIPOS_DE_SALA[s.tipo] || s.tipo}</td>
              <td className="px-3 py-2 tabular-nums">{s.capacidade}</td>
              <td className="px-3 py-2 tabular-nums">{s.ocupados}</td>
              <td className="px-3 py-2">
                {(s.turmas || []).length ? (
                  <span className="flex flex-wrap gap-1">
                    {s.turmas.map((t) => <Pill key={t.id} tone={t.nao_cabe ? 'red' : 'muted'}>{t.nome}{t.nao_cabe ? ' (não cabe)' : ''}</Pill>)}
                  </span>
                ) : <span className="text-muted-foreground">—</span>}
              </td>
            </tr>
          ))}
        </DataTable>
      ) : <Vazio>Ainda não há salas: crie-as em «Salas».</Vazio>)}

      <p className="text-xs text-muted-foreground">
        Tempos do plano: os tempos por semana das disciplinas da turma (Plano curricular). No horário: os tempos já marcados
        (Turmas › Horário). A carga máxima de cada professor muda-se na ficha dele (Turmas e professores › Professores).
      </p>
    </div>
  );
}
