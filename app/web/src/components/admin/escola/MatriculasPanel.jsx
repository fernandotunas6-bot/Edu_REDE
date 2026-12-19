// Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { DataTable, NativeSelect, Pill, SearchBox, Spinner, Toolbar } from '@/components/admin/igreja/registryUi';
import { ESTADOS_DA_MATRICULA, TIPOS_DE_MATRICULA, doKanGest, nomeDaTurma, normalizar } from '@/lib/escola';
import { alunos as lerAlunos, anularMatricula, matriculasDoAluno, matriculasDoAnoComAlunos, precosDoAno, turmasDoAno } from '@/lib/escolaApi';
import Exportar from '@/components/escola/Exportar';
import { MudarDeTurma, NovaMatricula } from './FichaDoAluno';
import { DoKanGest, Numero, PedirMotivo } from './escolaUi';

const dataCurta = (d) => (d ? String(d).slice(0, 10).split('-').reverse().join('/') : '—');
const tipoCurto = (tipo) => (TIPOS_DE_MATRICULA[tipo] || tipo || '').split(' (')[0];

/**
 * As matrículas do ano lectivo (docs/GESTAO-ESCOLAR.md §20): quantas há por classe e turma, os lugares livres, e a
 * lista com filtros. A secretaria matricula, muda de turma e anula daqui (as mesmas funções da ficha do aluno); os
 * alunos do KanGest matriculam-se lá.
 */
export default function MatriculasPanel({ referencia, ano, perms, correr }) {
  const [lista, setLista] = useState(null);
  const [turmas, setTurmas] = useState([]);
  const [erro, setErro] = useState('');
  const [busca, setBusca] = useState('');
  const [classeId, setClasseId] = useState('');
  const [turmaId, setTurmaId] = useState('');
  const [estado, setEstado] = useState('activa');
  const [tipo, setTipo] = useState('');
  const [mudar, setMudar] = useState(null);
  const [pedido, setPedido] = useState(null);
  const [nova, setNova] = useState(false);
  const pode = perms.escolaSecretaria;

  const ler = useCallback(async () => {
    try {
      const [m, t] = await Promise.all([matriculasDoAnoComAlunos(ano.id), turmasDoAno(ano.id)]);
      setLista(m);
      setTurmas(t);
      setErro('');
    } catch (e) {
      setErro(e.message);
    }
  }, [ano.id]);
  useEffect(() => { ler(); }, [ler]);

  const turmaPorId = useMemo(() => new Map(turmas.map((t) => [t.id, t])), [turmas]);
  const porClasse = useMemo(() => {
    const out = new Map();
    for (const t of turmas) {
      const c = out.get(t.classe_id) || { id: t.classe_id, nome: t.classe?.nome || '—', ordem: t.classe?.ordem ?? 0, turmas: 0, alunos: 0, lugares: 0 };
      c.turmas += 1;
      c.alunos += t.alunos;
      c.lugares += Number(t.capacidade || 0);
      out.set(t.classe_id, c);
    }
    return [...out.values()].sort((a, b) => a.ordem - b.ordem);
  }, [turmas]);

  const visiveis = useMemo(() => {
    const q = normalizar(busca);
    return (lista || []).filter((m) => {
      const t = turmaPorId.get(m.turma_id);
      if (estado && m.estado !== estado) return false;
      if (tipo && m.tipo !== tipo) return false;
      if (classeId && t?.classe_id !== classeId) return false;
      if (turmaId && m.turma_id !== turmaId) return false;
      return !q || normalizar(m.aluno?.nome).includes(q) || normalizar(m.aluno?.numero_processo).includes(q);
    }).sort((a, b) => String(a.aluno?.nome).localeCompare(String(b.aluno?.nome), 'pt'));
  }, [lista, busca, estado, tipo, classeId, turmaId, turmaPorId]);

  if (erro) return <p className="rounded-lg border border-destructive/40 bg-destructive/5 p-4 text-sm">{erro}</p>;
  if (!lista) return <Spinner />;

  const activas = lista.filter((m) => m.estado === 'activa');
  const lugares = turmas.reduce((s, t) => s + Number(t.capacidade || 0), 0);
  const turmasDaClasse = classeId ? turmas.filter((t) => t.classe_id === classeId) : turmas;
  const filtro = [
    classeId && porClasse.find((c) => c.id === classeId)?.nome,
    turmaId && nomeDaTurma(turmaPorId.get(turmaId)),
    estado ? ESTADOS_DA_MATRICULA[estado]?.label : 'Todos os estados',
    tipo && tipoCurto(tipo),
    busca.trim() && `procura «${busca.trim()}»`,
  ].filter(Boolean).join(' · ');

  return (
    <div className="space-y-4">
      {referencia.kangest && (
        <DoKanGest>
          O KanGest manda nesta escola: os alunos que vêm de lá matriculam-se, mudam de turma e anulam-se no KanGest, e chegam
          aqui na sincronização seguinte.
        </DoKanGest>
      )}
      <div className="grid gap-2 sm:grid-cols-4">
        <Numero label="Matrículas activas" valor={activas.length} detalhe={`${lugares} lugares em ${turmas.length} turmas`} />
        <Numero label="Alunos novos" valor={activas.filter((m) => m.tipo === 'matricula').length} detalhe="Matrícula (primeira vez)" />
        <Numero label="Confirmações" valor={activas.filter((m) => m.tipo === 'confirmacao').length} detalhe="Continuam na escola" />
        <Numero label="Lugares livres" valor={Math.max(0, lugares - activas.length)} tom={lugares && activas.length >= lugares ? 'red' : undefined}
          detalhe={`${lista.filter((m) => m.estado === 'anulada').length} anuladas`} />
      </div>

      {porClasse.length > 0 && (
        <DataTable head={['Classe', 'Turmas', 'Alunos', 'Lugares', 'Ocupação']}>
          {porClasse.map((c) => {
            const pct = c.lugares ? Math.round((c.alunos / c.lugares) * 100) : 0;
            return (
              <tr key={c.id} className="hover:bg-muted/40">
                <td className="px-3 py-1.5"><button type="button" className="font-medium hover:underline" onClick={() => { setClasseId(c.id); setTurmaId(''); }}>{c.nome}</button></td>
                <td className="px-3 py-1.5 tabular-nums">{c.turmas}</td>
                <td className="px-3 py-1.5 tabular-nums">{c.alunos}</td>
                <td className="px-3 py-1.5 tabular-nums">{c.lugares}</td>
                <td className="px-3 py-1.5"><Pill tone={pct >= 100 ? 'red' : pct >= 90 ? 'amber' : 'muted'}>{pct}%</Pill></td>
              </tr>
            );
          })}
        </DataTable>
      )}

      <Toolbar>
        <SearchBox value={busca} onChange={setBusca} placeholder="Nome ou processo…" />
        <NativeSelect value={classeId} onChange={(v) => { setClasseId(v); setTurmaId(''); }} className="w-40" aria-label="Classe">
          <option value="">Todas as classes</option>
          {porClasse.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
        </NativeSelect>
        <NativeSelect value={turmaId} onChange={setTurmaId} className="w-52" aria-label="Turma">
          <option value="">Todas as turmas</option>
          {turmasDaClasse.map((t) => <option key={t.id} value={t.id}>{nomeDaTurma(t)}</option>)}
        </NativeSelect>
        <NativeSelect value={estado} onChange={setEstado} className="w-36" aria-label="Estado da matrícula">
          <option value="">Todos os estados</option>
          {Object.entries(ESTADOS_DA_MATRICULA).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
        </NativeSelect>
        <NativeSelect value={tipo} onChange={setTipo} className="w-40" aria-label="Tipo de matrícula">
          <option value="">Todos os tipos</option>
          {Object.keys(TIPOS_DE_MATRICULA).map((k) => <option key={k} value={k}>{tipoCurto(k)}</option>)}
        </NativeSelect>
        <span className="ml-auto flex gap-2">
          <Exportar obter={(m) => m.folhaDasMatriculas({ matriculas: visiveis, turmaPorId, ano, filtro })} nome={`Matrículas ${ano.nome}`}
            nomeDaEscola={referencia.configuracao?.nome_da_escola} disabled={!visiveis.length} />
          {pode && <Button size="sm" onClick={() => setNova(true)}><Plus className="mr-1.5 h-4 w-4" />Matricular</Button>}
        </span>
      </Toolbar>

      {mudar && (
        <MudarDeTurma matricula={mudar} turmas={turmas} correr={correr} onFeito={() => { setMudar(null); ler(); }} onVoltar={() => setMudar(null)} />
      )}

      <DataTable head={['Processo', 'Aluno', 'Turma', 'Tipo', 'Data', 'Estado', '']} count={visiveis.length}
        empty={lista.length ? 'Nenhuma matrícula com estes filtros.' : `Ainda não há matrículas em ${ano.nome}.`}>
        {visiveis.map((m) => {
          const t = turmaPorId.get(m.turma_id);
          const kg = doKanGest(m.aluno, referencia) || doKanGest(m, referencia);
          return (
            <tr key={m.id} className="hover:bg-muted/40">
              <td className="px-3 py-2 tabular-nums text-muted-foreground">{m.aluno?.numero_processo}</td>
              <td className="px-3 py-2 font-medium">
                {m.aluno?.nome}
                {kg && <span className="ml-2"><Pill tone="blue">KanGest</Pill></span>}
              </td>
              <td className="px-3 py-2">{t ? nomeDaTurma(t) : '—'}</td>
              <td className="px-3 py-2 text-xs">
                {tipoCurto(m.tipo)}
                {Number(m.desconto_percentagem) > 0 && <span className="block text-muted-foreground">desconto {Number(m.desconto_percentagem)}%</span>}
              </td>
              <td className="px-3 py-2 tabular-nums">{dataCurta(m.data)}</td>
              <td className="px-3 py-2"><Pill tone={ESTADOS_DA_MATRICULA[m.estado]?.tone}>{ESTADOS_DA_MATRICULA[m.estado]?.label || m.estado}</Pill></td>
              <td className="space-x-1 whitespace-nowrap px-3 py-2 text-right">
                {pode && !kg && m.estado === 'activa' && (
                  <>
                    <Button variant="ghost" size="sm" onClick={() => setMudar(m)}>Mudar turma</Button>
                    <Button variant="ghost" size="sm" className="text-destructive" onClick={() => setPedido({
                      titulo: `Anular a matrícula de ${m.aluno?.nome}`, perigo: true, botao: 'Anular matrícula',
                      descricao: 'As cobranças por pagar desta matrícula são anuladas. As que já têm pagamentos ficam.',
                      accao: (motivo) => correr(() => anularMatricula(m.id, motivo), (n) => `Matrícula anulada (${n} cobranças anuladas)`).then((r) => { if (r !== null) ler(); return r; }),
                    })}>Anular</Button>
                  </>
                )}
              </td>
            </tr>
          );
        })}
      </DataTable>

      {nova && (
        <Matricular ano={ano} turmas={turmas} matriculas={lista} correr={correr}
          onFeito={() => { setNova(false); ler(); }} onFechar={() => setNova(false)} />
      )}
      <PedirMotivo pedido={pedido} onFechar={() => setPedido(null)} />
    </div>
  );
}

/** Escolher o aluno (dos que ainda não têm matrícula no ano) e matriculá-lo, com o formulário da ficha do aluno. */
function Matricular({ ano, turmas, matriculas, correr, onFeito, onFechar }) {
  const [alunos, setAlunos] = useState(null);
  const [precos, setPrecos] = useState([]);
  const [busca, setBusca] = useState('');
  const [aluno, setAluno] = useState(null);
  const alunoId = aluno?.id;
  useEffect(() => {
    if (!alunoId) return undefined;
    // já esteve na escola (noutro ano): o tipo proposto é a confirmação, como na ficha do aluno
    let vivo = true;
    const marcar = (jaEsteve) => { if (vivo) setAluno((a) => (a?.id === alunoId ? { ...a, jaEsteve } : a)); };
    matriculasDoAluno(alunoId).then((ms) => marcar(ms.some((m) => m.estado !== 'anulada')), () => marcar(false));
    return () => { vivo = false; };
  }, [alunoId]);
  useEffect(() => {
    Promise.all([lerAlunos(), precosDoAno(ano.id).catch(() => [])])
      .then(([a, p]) => { setAlunos(a); setPrecos(p); })
      .catch(() => setAlunos([]));
  }, [ano.id]);
  const comMatricula = useMemo(() => new Set(matriculas.filter((m) => m.estado !== 'anulada').map((m) => m.aluno_id)), [matriculas]);
  const q = normalizar(busca);
  const livres = (alunos || []).filter((a) => a.estado === 'activo' && !a.kangest_id && !comMatricula.has(a.id)
    && (!q || normalizar(a.nome).includes(q) || normalizar(a.numero_processo).includes(q)));

  return (
    <Dialog open onOpenChange={(o) => !o && onFechar()}>
      <DialogContent className="max-h-[92vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{aluno ? `Matricular ${aluno.nome}` : `Matricular em ${ano.nome}`}</DialogTitle>
          <DialogDescription>
            {aluno ? `Processo ${aluno.numero_processo}` : 'Os alunos activos sem matrícula neste ano. Um aluno novo cria-se primeiro em «Alunos».'}
          </DialogDescription>
        </DialogHeader>
        {!alunos && <Spinner />}
        {alunos && !aluno && (
          <div className="space-y-3">
            <SearchBox value={busca} onChange={setBusca} placeholder="Nome ou processo…" />
            <DataTable head={['Processo', 'Nome', '']} count={livres.length} empty="Nenhum aluno por matricular com esta pesquisa.">
              {livres.slice(0, 50).map((a) => (
                <tr key={a.id} className="hover:bg-muted/40">
                  <td className="px-3 py-1.5 tabular-nums text-muted-foreground">{a.numero_processo}</td>
                  <td className="px-3 py-1.5">{a.nome}</td>
                  <td className="px-3 py-1.5 text-right"><Button size="sm" variant="ghost" onClick={() => setAluno(a)}>Escolher</Button></td>
                </tr>
              ))}
            </DataTable>
          </div>
        )}
        {aluno && aluno.jaEsteve === undefined && <Spinner />}
        {aluno && aluno.jaEsteve !== undefined && (
          <div className="space-y-2">
            <NovaMatricula alunoId={aluno.id} ano={ano} turmas={turmas} precos={precos} jaEsteve={aluno.jaEsteve} correr={correr} onFeito={onFeito} />
            <Button variant="outline" size="sm" onClick={() => setAluno(null)}>Escolher outro aluno</Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
