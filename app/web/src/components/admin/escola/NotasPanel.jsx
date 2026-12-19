// Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { DataTable, FormField, NativeSelect, Pill, Spinner } from '@/components/admin/igreja/registryUi';
import GrelhaDeNotas from '@/components/escola/GrelhaDeNotas';
import LancarRecursos from '@/components/escola/LancarRecursos';
import Pauta from '@/components/escola/Pauta';
import RegistoDeAula from '@/components/escola/RegistoDeAula';
import { useDisciplinas } from '@/components/escola/useDisciplinas';
import { ESTADOS_DE_PRESENCA, nomeDaTurma } from '@/lib/escola';
import {
  alunosDaTurma, aulasDaTurma, justificarFalta, pauta as lerPauta, trimestres as lerTrimestres, turmasDoAno,
} from '@/lib/escolaApi';
import { PedirMotivo, Separadores, Vazio } from './escolaUi';

/**
 * Notas e pautas no painel: a área pedagógica lança por turma e disciplina (como o professor em «A minha escola»);
 * a secretaria e a direcção vêem as pautas; o livro de ponto mostra as aulas e as faltas, e justifica-as.
 */
export default function NotasPanel({ referencia, ano, perms, correr }) {
  const [aba, setAba] = useState(perms.escolaPedagogico ? 'lancar' : 'pautas');
  const [turmas, setTurmas] = useState(null);
  const [tris, setTris] = useState([]);
  const [turmaId, setTurmaId] = useState('');
  const [erro, setErro] = useState('');

  useEffect(() => {
    Promise.all([turmasDoAno(ano.id), lerTrimestres(ano.id)])
      .then(([t, tr]) => { setTurmas(t); setTris(tr); setTurmaId((x) => (t.some((y) => y.id === x) ? x : t[0]?.id || '')); })
      .catch((e) => setErro(e.message));
  }, [ano.id]);

  if (erro) return <p className="rounded-lg border border-destructive/40 bg-destructive/5 p-4 text-sm">{erro}</p>;
  if (!turmas) return <Spinner />;
  if (!turmas.length) return <Vazio>Ainda não há turmas em {ano.nome}.</Vazio>;
  const turma = turmas.find((t) => t.id === turmaId);

  return (
    <div>
      <Separadores activo={aba} onChange={setAba} itens={[
        perms.escolaPedagogico && { id: 'lancar', label: 'Lançar notas' },
        { id: 'pautas', label: 'Pautas' },
        { id: 'aulas', label: 'Aulas e faltas' },
      ]} />
      <div className="mb-4 max-w-sm">
        <FormField label="Turma">
          <NativeSelect value={turmaId} onChange={setTurmaId}>
            {turmas.map((t) => <option key={t.id} value={t.id}>{nomeDaTurma(t)}</option>)}
          </NativeSelect>
        </FormField>
      </div>
      {turma && aba === 'lancar' && <Lancar key={turma.id} turma={turma} referencia={referencia} trimestres={tris} />}
      {turma && aba === 'pautas' && <Pautas key={turma.id} turma={turma} correr={correr} nomeDaEscola={referencia.configuracao?.nome_da_escola} />}
      {turma && aba === 'aulas' && <Aulas key={turma.id} turma={turma} referencia={referencia} perms={perms} correr={correr} />}
    </div>
  );
}

function Lancar({ turma, referencia, trimestres }) {
  const discs = useDisciplinas(turma, referencia.disciplinas);
  const [discId, setDiscId] = useState('');
  const aberto = trimestres.find((t) => t.estado === 'aberto');
  const [periodo, setPeriodo] = useState(String(aberto?.numero || 1));
  useEffect(() => { if (discs?.length && !discs.some((d) => d.id === discId)) setDiscId(discs[0].id); }, [discs, discId]);
  if (!discs) return <Spinner />;
  if (!discs.length) return <Vazio>A {turma.classe?.nome} ainda não tem disciplinas no plano curricular.</Vazio>;
  const disc = discs.find((d) => d.id === discId);
  const tri = trimestres.find((t) => String(t.numero) === (periodo === 'exame' || periodo === 'recurso' ? '3' : periodo));
  const fechado = tri?.estado === 'fechado';

  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <FormField label="Disciplina">
          <NativeSelect value={discId} onChange={setDiscId}>
            {discs.map((d) => <option key={d.id} value={d.id}>{d.nome}{d.professor ? ` — ${d.professor.nome}` : ''}</option>)}
          </NativeSelect>
        </FormField>
        <FormField label="Período">
          <NativeSelect value={periodo} onChange={setPeriodo}>
            {[1, 2, 3].map((n) => {
              const t = trimestres.find((x) => x.numero === n);
              return <option key={n} value={String(n)}>{n}.º trimestre{t?.estado === 'fechado' ? ' (fechado)' : ''}{t?.notas_publicadas ? ' · publicado' : ''}</option>;
            })}
            {disc?.com_exame && <option value="exame">Exame</option>}
            {Number(turma.classe?.recurso_max ?? 2) > 0 && <option value="recurso">Exame de recurso</option>}
          </NativeSelect>
        </FormField>
      </div>
      {fechado && periodo !== 'recurso' && <p className="rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-200">Este trimestre está fechado: as notas só se vêem. A direcção reabre-o em «Ano lectivo».</p>}
      {tri?.notas_publicadas && !fechado && <p className="text-xs text-muted-foreground">As notas deste trimestre já foram publicadas: uma mudança fica no registo de auditoria.</p>}
      {disc && periodo === 'recurso' && <LancarRecursos key={`${disc.id}-recurso`} turma={turma} disciplina={disc} trimestre3={tri} />}
      {disc && periodo !== 'recurso' && <GrelhaDeNotas key={`${disc.id}-${periodo}`} turma={turma} disciplina={disc} periodo={periodo === 'exame' ? 'exame' : Number(periodo)} podeLancar={!fechado} />}
    </div>
  );
}

function Pautas({ turma, correr, nomeDaEscola }) {
  const [periodo, setPeriodo] = useState('final');
  const [dados, setDados] = useState(null);
  const ler = useCallback(async () => {
    setDados(null);
    const p = await correr(() => lerPauta(turma.id, periodo === 'final' ? null : Number(periodo)));
    setDados(p && p !== true ? p : { erro: true });
  }, [turma.id, periodo, correr]);
  useEffect(() => { ler(); }, [ler]);
  return (
    <div className="space-y-3">
      <div className="max-w-xs">
        <FormField label="Pauta">
          <NativeSelect value={periodo} onChange={setPeriodo}>
            <option value="1">1.º trimestre</option><option value="2">2.º trimestre</option><option value="3">3.º trimestre</option>
            <option value="final">Final (CF e situação)</option>
          </NativeSelect>
        </FormField>
      </div>
      {!dados ? <Spinner /> : dados.erro ? <Vazio>Não foi possível ler a pauta.</Vazio> : <Pauta pauta={dados} nomeDaEscola={nomeDaEscola} />}
    </div>
  );
}

function Aulas({ turma, referencia, perms, correr }) {
  const discs = useDisciplinas(turma, referencia.disciplinas);
  const [aulas, setAulas] = useState(null);
  const [alunos, setAlunos] = useState([]);
  const [registar, setRegistar] = useState('');
  const [aberta, setAberta] = useState(null);
  const [pedido, setPedido] = useState(null);
  const ler = useCallback(async () => {
    const [a, l] = await Promise.all([aulasDaTurma(turma.id), alunosDaTurma(turma.id)]);
    setAulas(a);
    setAlunos(l);
  }, [turma.id]);
  useEffect(() => { ler().catch(() => setAulas([])); }, [ler]);
  const nomeDe = useMemo(() => new Map(alunos.map((a) => [a.matricula_id, a.nome])), [alunos]);
  const podeJustificar = perms.escolaSecretaria || perms.escolaPedagogico;

  if (!aulas || !discs) return <Spinner />;
  const disc = discs.find((d) => d.id === registar);
  return (
    <div className="space-y-4">
      {perms.escolaPedagogico && (
        <div className="rounded-xl border border-border p-3">
          <FormField label="Registar uma aula de" className="max-w-sm">
            <NativeSelect value={registar} onChange={setRegistar}>
              <option value="">— escolher a disciplina —</option>
              {discs.map((d) => <option key={d.id} value={d.id}>{d.nome}</option>)}
            </NativeSelect>
          </FormField>
          {disc && <div className="mt-3"><RegistoDeAula key={disc.id} turma={turma} disciplina={disc} onRegistada={() => { ler(); setRegistar(''); }} /></div>}
        </div>
      )}
      <DataTable head={['', 'Dia', 'Tempo', 'Disciplina', 'Sumário', 'Faltas']} empty="Ainda não há aulas registadas nesta turma.">
        {aulas.flatMap((a) => {
          const faltas = (a.presencas || []).filter((p) => p.estado !== 'presente');
          const linha = (
            <tr key={a.id} className="cursor-pointer hover:bg-muted/40" onClick={() => setAberta(aberta === a.id ? null : a.id)}>
              <td className="w-8 px-3 py-2">{faltas.length > 0 && (aberta === a.id ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />)}</td>
              <td className="px-3 py-2 tabular-nums">{a.data}</td>
              <td className="px-3 py-2">{a.tempo}.º</td>
              <td className="px-3 py-2">{a.disciplina?.nome}</td>
              <td className="max-w-xs truncate px-3 py-2 text-muted-foreground" title={a.sumario}>{a.sumario}</td>
              <td className="px-3 py-2">{faltas.length ? <Pill tone="red">{faltas.length}</Pill> : <Pill tone="green">0</Pill>}</td>
            </tr>
          );
          if (aberta !== a.id || !faltas.length) return [linha];
          return [linha, (
            <tr key={`${a.id}-f`} className="bg-muted/20">
              <td />
              <td colSpan={5} className="px-3 py-2">
                <ul className="space-y-1">
                  {faltas.map((p) => (
                    <li key={p.matricula_id} className="flex flex-wrap items-center gap-2 text-sm">
                      <span>{nomeDe.get(p.matricula_id) || 'Aluno'}</span>
                      <Pill tone={ESTADOS_DE_PRESENCA[p.estado]?.tone}>{ESTADOS_DE_PRESENCA[p.estado]?.label}</Pill>
                      {p.justificacao && <span className="text-xs text-muted-foreground">{p.justificacao}</span>}
                      {p.estado === 'falta' && podeJustificar && (
                        <Button variant="ghost" size="sm" className="h-7" onClick={(e) => {
                          e.stopPropagation();
                          setPedido({
                            titulo: `Justificar a falta de ${nomeDe.get(p.matricula_id) || 'aluno'}`, rotulo: 'Justificação *', botao: 'Justificar',
                            descricao: `${a.disciplina?.nome}, ${a.data}, ${a.tempo}.º tempo.`,
                            accao: (m) => correr(() => justificarFalta(a.id, p.matricula_id, m), 'Falta justificada').then((r) => { if (r !== null) ler(); return r; }),
                          });
                        }}>Justificar</Button>
                      )}
                    </li>
                  ))}
                </ul>
              </td>
            </tr>
          )];
        })}
      </DataTable>
      <PedirMotivo pedido={pedido} onFechar={() => setPedido(null)} />
    </div>
  );
}
