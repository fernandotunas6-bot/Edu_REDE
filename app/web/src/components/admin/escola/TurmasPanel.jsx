// Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Copy, Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { DataTable, FormField, NativeSelect, Pill, SearchBox, Spinner, Toolbar } from '@/components/admin/igreja/registryUi';
import HorarioSemanal from '@/components/escola/HorarioSemanal';
import { DIAS_DA_SEMANA, TURNOS, disciplinasDaTurma, doKanGest, nomeDaTurma, normalizar, ordenarAnos } from '@/lib/escola';
import {
  alunosDaTurma, apagarHorario, apagarProfessor, apagarTurma, atribuicoesDaTurma, atribuir, copiarTurmas, guardarHorario,
  guardarProfessor, guardarTurma, horario, horariosDaTurma, matriculasDoAnoComAlunos, planoDaClasse, professores as lerProfessores,
  turmasDoAno,
} from '@/lib/escolaApi';
import Exportar from '@/components/escola/Exportar';
import { ContaDoSite } from './FichaDoAluno';
import { CampoTelefone, DoKanGest, Separadores, Vazio } from './escolaUi';

/** As turmas do ano (com alunos, disciplinas, professores e horário) e a lista dos professores. */
export default function TurmasPanel({ referencia, ano, perms, correr }) {
  const [aba, setAba] = useState('turmas');
  const [turmas, setTurmas] = useState(null);
  const [profs, setProfs] = useState([]);
  const [aberta, setAberta] = useState(null);
  const [copiar, setCopiar] = useState(false);
  const [erro, setErro] = useState('');
  const podeTurmas = perms.escolaSecretaria || perms.escolaPedagogico;
  const outrosAnos = (referencia.anos || []).filter((a) => a.id !== ano.id);

  const ler = useCallback(async () => {
    try {
      const [t, p] = await Promise.all([turmasDoAno(ano.id), lerProfessores()]);
      setTurmas(t);
      setProfs(p);
      setErro('');
    } catch (e) {
      setErro(e.message);
    }
  }, [ano.id]);
  useEffect(() => { ler(); }, [ler]);

  if (erro) return <p className="rounded-lg border border-destructive/40 bg-destructive/5 p-4 text-sm">{erro}</p>;
  if (!turmas) return <Spinner />;

  return (
    <div>
      <Separadores activo={aba} onChange={setAba} itens={[{ id: 'turmas', label: `Turmas de ${ano.nome}` }, { id: 'professores', label: 'Professores' }]} />
      {aba === 'turmas' && (
        <>
          <Toolbar>
            <span className="text-sm text-muted-foreground">
              {turmas.length} turmas · {turmas.reduce((s, t) => s + t.alunos, 0)} alunos · {turmas.reduce((s, t) => s + t.capacidade, 0)} lugares
            </span>
            <span className="ml-auto flex gap-2">
              {/* o livro Excel leva a lista das turmas e a lista nominal de cada uma, numa folha cada */}
              <Exportar
                obter={async (m) => m.folhasDasTurmas({ turmas, matriculas: await matriculasDoAnoComAlunos(ano.id), ano })}
                nome={`Turmas ${ano.nome}`} nomeDaEscola={referencia.configuracao?.nome_da_escola} disabled={!turmas.length}
              />
              {podeTurmas && outrosAnos.length > 0 && <Button size="sm" variant="outline" onClick={() => setCopiar(true)}><Copy className="mr-1.5 h-4 w-4" />Copiar de outro ano</Button>}
              {podeTurmas && <Button size="sm" onClick={() => setAberta('nova')}><Plus className="mr-1.5 h-4 w-4" />Nova turma</Button>}
            </span>
          </Toolbar>
          <DataTable head={['Turma', 'Curso', 'Sala', 'Alunos', 'Director de turma', '']} count={turmas.length} empty="Ainda não há turmas neste ano.">
            {turmas.map((t) => (
              <tr key={t.id} className="hover:bg-muted/40">
                <td className="px-3 py-2"><button type="button" className="font-medium hover:underline" onClick={() => setAberta(t.id)}>{nomeDaTurma(t)}</button></td>
                <td className="px-3 py-2 text-muted-foreground">{t.curso?.nome || '—'}</td>
                <td className="px-3 py-2">{t.sala || '—'}</td>
                <td className="px-3 py-2 tabular-nums">
                  <Pill tone={t.alunos >= t.capacidade ? 'red' : t.alunos >= t.capacidade * 0.9 ? 'amber' : 'muted'}>{t.alunos}/{t.capacidade}</Pill>
                </td>
                <td className="px-3 py-2">{t.director?.nome || <span className="text-muted-foreground">—</span>}</td>
                <td className="px-3 py-2 text-right"><Button variant="ghost" size="sm" onClick={() => setAberta(t.id)}>Abrir</Button></td>
              </tr>
            ))}
          </DataTable>
        </>
      )}
      {aba === 'professores' && <Professores lista={profs} perms={perms} correr={correr} onMudou={ler} />}
      {aberta && (
        <FichaDaTurma
          turma={aberta === 'nova' ? null : turmas.find((t) => t.id === aberta)}
          referencia={referencia}
          ano={ano}
          profs={profs}
          perms={perms}
          correr={correr}
          onMudou={ler}
          onCriada={(t) => { ler(); setAberta(t.id); }}
          onApagada={() => { setAberta(null); ler(); }}
          onFechar={() => setAberta(null)}
        />
      )}
      {copiar && (
        <CopiarTurmas ano={ano} anos={outrosAnos} perms={perms} correr={correr}
          onFeito={() => { setCopiar(false); ler(); }} onFechar={() => setCopiar(false)} />
      )}
    </div>
  );
}

/**
 * Copia as turmas de outro ano para este (escola_copiar_turmas): a classe, o curso, o nome, o turno, a sala e os
 * lugares, e, se a área pedagógica quiser, o director de turma e os professores. As turmas que este ano já tem, e as do
 * KanGest, ficam como estão.
 */
function CopiarTurmas({ ano, anos, perms, correr, onFeito, onFechar }) {
  const ordenados = ordenarAnos(anos);
  const [de, setDe] = useState(ordenados[0]?.id || '');
  const [comProfessores, setComProfessores] = useState(!!perms.escolaPedagogico);
  const copiar = async () => {
    const out = await correr(() => copiarTurmas(de, ano.id, comProfessores && perms.escolaPedagogico), (r) => {
      const partes = [`${r.turmas} ${r.turmas === 1 ? 'turma copiada' : 'turmas copiadas'}`];
      if (r.atribuicoes) partes.push(`${r.atribuicoes} ${r.atribuicoes === 1 ? 'professor atribuído' : 'professores atribuídos'}`);
      if (r.ja_havia) partes.push(`${r.ja_havia} já ${r.ja_havia === 1 ? 'existia' : 'existiam'}`);
      return partes.join(' · ');
    });
    if (out) onFeito();
  };
  return (
    <Dialog open onOpenChange={(o) => !o && onFechar()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Copiar turmas para {ano.nome}</DialogTitle>
          <DialogDescription>
            Cria em {ano.nome} as turmas de outro ano: a classe, o curso, o nome, o turno, a sala e os lugares. Os alunos não
            passam: matriculam-se (ou confirmam) em «Matrículas».
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <FormField label="Copiar de">
            <NativeSelect value={de} onChange={setDe} aria-label="Ano de onde copiar">
              {ordenados.map((a) => <option key={a.id} value={a.id}>{a.nome}</option>)}
            </NativeSelect>
          </FormField>
          {perms.escolaPedagogico ? (
            <label className="flex items-center gap-2 text-sm">
              <Checkbox checked={comProfessores} onCheckedChange={(v) => setComProfessores(!!v)} />
              Com o director de turma e os professores de cada disciplina (os activos)
            </label>
          ) : (
            <p className="text-xs text-muted-foreground">Os professores e os directores de turma atribui-os depois a área pedagógica.</p>
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onFechar}>Voltar</Button>
          <Button onClick={copiar} disabled={!de}><Copy className="mr-1.5 h-4 w-4" />Copiar turmas</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function FichaDaTurma({ turma, referencia, ano, profs, perms, correr, onMudou, onCriada, onApagada, onFechar }) {
  const [aba, setAba] = useState('dados');
  return (
    <Dialog open onOpenChange={(o) => !o && onFechar()}>
      <DialogContent className="max-h-[92vh] max-w-3xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{turma ? nomeDaTurma(turma) : 'Nova turma'}</DialogTitle>
          <DialogDescription>{turma ? `${ano.nome} · ${turma.alunos} de ${turma.capacidade} lugares` : `Ano lectivo ${ano.nome}`}</DialogDescription>
        </DialogHeader>
        {turma && (
          <Separadores activo={aba} onChange={setAba} itens={[
            { id: 'dados', label: 'Dados' }, { id: 'alunos', label: 'Alunos' },
            { id: 'disciplinas', label: 'Disciplinas e professores' }, { id: 'horario', label: 'Horário' },
          ]} />
        )}
        {aba === 'dados' && (
          <DadosDaTurma turma={turma} referencia={referencia} ano={ano} profs={profs} podeEscrever={perms.escolaSecretaria || perms.escolaPedagogico}
            correr={correr} onGravada={(t) => (turma ? onMudou() : onCriada(t))} onApagada={onApagada} />
        )}
        {turma && aba === 'alunos' && <AlunosDaTurma turma={turma} ano={ano} nomeDaEscola={referencia.configuracao?.nome_da_escola} />}
        {turma && aba === 'disciplinas' && <Atribuicoes turma={turma} referencia={referencia} profs={profs} podeEscrever={perms.escolaPedagogico} correr={correr} />}
        {turma && aba === 'horario' && <Horario turma={turma} referencia={referencia} ano={ano} podeEscrever={perms.escolaPedagogico} correr={correr} />}
      </DialogContent>
    </Dialog>
  );
}

function DadosDaTurma({ turma, referencia, ano, profs, podeEscrever, correr, onGravada, onApagada }) {
  const salas = referencia.salas || [];
  const [f, setF] = useState(() => ({
    ano_lectivo_id: ano.id, classe_id: '', curso_id: '', escola_id: '', nome: '', turno: 'manha', sala: '', capacidade: 40, director_id: '',
    ...(turma ? { ...turma, curso_id: turma.curso_id || '', escola_id: turma.escola_id || '', director_id: turma.director_id || '' } : {}),
    ...(salas.length ? { sala_id: turma?.sala_id || '' } : {}),
  }));
  const [confirmar, setConfirmar] = useState(false);
  const [salaMudou, setSalaMudou] = useState(false);
  // uma turma do KanGest: a classe, o nome, o turno, a sala e os lugares mudam-se lá; aqui, o curso e o director
  const kg = doKanGest(turma, referencia);
  const mudar = (k) => (v) => setF((x) => ({ ...x, [k]: v?.target ? v.target.value : v }));
  const classe = referencia.classes.find((c) => c.id === f.classe_id);
  const comCurso = classe && ['ii_ciclo'].includes(classe.ciclo);
  const escolas = referencia.escolas.filter((e) => e.active !== false);
  const gravar = async (e) => {
    e.preventDefault();
    // sem mexer na sala, vai o nome que a turma já tem: uma sala escrita fora da lista (ou a de uma turma do KanGest) fica
    const linha = turma && !salaMudou ? Object.fromEntries(Object.entries(f).filter(([k]) => k !== 'sala_id')) : f;
    const out = await correr(() => guardarTurma(linha), turma ? 'Turma gravada' : 'Turma criada');
    if (out) onGravada(out);
  };
  const apagar = async () => {
    if (await correr(() => apagarTurma(turma.id), (nome) => `Turma ${nome} apagada`)) onApagada();
  };
  const salaDaLista = salas.find((s) => s.id === f.sala_id);
  const salasParaEscolher = salas.filter((s) => s.activa || s.id === f.sala_id);
  if (confirmar) {
    return (
      <div className="space-y-3">
        <p className="text-sm">
          Apagar a turma {nomeDaTurma(turma)}? Saem com ela os professores atribuídos e o horário. Uma turma com matrículas
          (mesmo anuladas) ou com aulas no livro de ponto não se apaga.
        </p>
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={() => setConfirmar(false)}>Voltar</Button>
          <Button variant="destructive" onClick={apagar}>Apagar a turma</Button>
        </div>
      </div>
    );
  }
  return (
    <form onSubmit={gravar} className="space-y-3">
      {kg && (
        <DoKanGest>
          Esta turma vem do KanGest da escola: a classe, o nome, o turno, a sala e os lugares mudam-se lá. Aqui escolhem-se o
          curso e o director de turma.
        </DoKanGest>
      )}
      <fieldset disabled={!podeEscrever} className="grid gap-3 sm:grid-cols-2">
        <FormField label="Classe *">
          <NativeSelect value={f.classe_id} onChange={mudar('classe_id')} required disabled={!!turma?.alunos || kg}>
            <option value="">— escolher —</option>
            {referencia.classes.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
          </NativeSelect>
        </FormField>
        <FormField label="Nome da turma *" hint="Ex.: A, B, C1"><Input value={f.nome} onChange={mudar('nome')} required maxLength={40} disabled={kg} /></FormField>
        {comCurso && (
          <FormField label="Curso">
            <NativeSelect value={f.curso_id} onChange={mudar('curso_id')} disabled={!!turma?.alunos}>
              <option value="">— sem curso —</option>
              {referencia.cursos.filter((c) => c.activo !== false).map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
            </NativeSelect>
          </FormField>
        )}
        <FormField label="Turno">
          <NativeSelect value={f.turno} onChange={mudar('turno')} disabled={kg}>
            {Object.entries(TURNOS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </NativeSelect>
        </FormField>
        {salas.length ? (
          <FormField label="Sala" hint={salaDaLista ? `${salaDaLista.capacidade} lugares` : f.sala && !f.sala_id ? `Escrita: ${f.sala} (não está nas salas)` : 'As salas criam-se em «Salas»'}>
            <NativeSelect value={f.sala_id} onChange={(v) => { setSalaMudou(true); mudar('sala_id')(v); }} disabled={kg}>
              <option value="">— sem sala —</option>
              {salasParaEscolher.map((s) => <option key={s.id} value={s.id}>{s.nome}</option>)}
            </NativeSelect>
          </FormField>
        ) : (
          <FormField label="Sala"><Input value={f.sala} onChange={mudar('sala')} maxLength={40} disabled={kg} /></FormField>
        )}
        <FormField label="Lugares"><Input type="number" min="1" max="120" value={f.capacidade} onChange={mudar('capacidade')} disabled={kg} /></FormField>
        <FormField label="Director de turma">
          <NativeSelect value={f.director_id} onChange={mudar('director_id')}>
            <option value="">—</option>
            {profs.filter((p) => p.activo || p.id === f.director_id).map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
          </NativeSelect>
        </FormField>
        {escolas.length > 1 && (
          <FormField label="Escola / campus">
            <NativeSelect value={f.escola_id} onChange={mudar('escola_id')}>
              <option value="">—</option>
              {escolas.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
            </NativeSelect>
          </FormField>
        )}
      </fieldset>
      {salaDaLista && Number(f.capacidade) > salaDaLista.capacidade && (
        <p className="text-xs text-amber-700 dark:text-amber-400">A turma tem {f.capacidade} lugares e a sala {salaDaLista.nome} só tem {salaDaLista.capacidade}.</p>
      )}
      {podeEscrever && (
        <div className="flex justify-between gap-2">
          {turma && !kg ? (
            <Button type="button" variant="ghost" className="text-destructive" onClick={() => setConfirmar(true)}><Trash2 className="mr-1.5 h-4 w-4" />Apagar turma</Button>
          ) : <span />}
          <Button type="submit">{turma ? 'Gravar turma' : 'Criar turma'}</Button>
        </div>
      )}
    </form>
  );
}

function AlunosDaTurma({ turma, ano, nomeDaEscola }) {
  const [lista, setLista] = useState(null);
  useEffect(() => { alunosDaTurma(turma.id).then(setLista).catch(() => setLista([])); }, [turma.id]);
  if (!lista) return <Spinner />;
  return (
    <>
      <div className="mb-2 flex justify-end">
        <Exportar obter={(m) => m.folhaDaTurma({ turma, alunos: lista, ano })} nome={`Lista ${nomeDaTurma(turma)} ${ano.nome}`}
          nomeDaEscola={nomeDaEscola} rotulo="Lista da turma" disabled={!lista.length} />
      </div>
      <DataTable head={['N.º', 'Nome', 'Processo', 'Matrícula']} count={lista.length} empty="Ainda não há alunos nesta turma: matricule-os em «Alunos».">
        {lista.map((a, i) => (
          <tr key={a.matricula_id}>
            <td className="px-3 py-2 tabular-nums text-muted-foreground">{i + 1}</td>
            <td className="px-3 py-2">{a.nome}</td>
            <td className="px-3 py-2 tabular-nums">{a.numero_processo}</td>
            <td className="px-3 py-2"><Pill tone={a.estado === 'activa' ? 'green' : 'blue'}>{a.estado === 'activa' ? 'Activa' : 'Concluída'}</Pill></td>
          </tr>
        ))}
      </DataTable>
    </>
  );
}

function useDisciplinasDaTurma(turma, referencia) {
  const [lista, setLista] = useState(null);
  const ler = useCallback(async () => {
    const [plano, atrib] = await Promise.all([planoDaClasse(turma.classe_id), atribuicoesDaTurma(turma.id)]);
    setLista(disciplinasDaTurma(turma, plano, atrib, referencia.disciplinas));
  }, [turma, referencia.disciplinas]);
  useEffect(() => { ler().catch(() => setLista([])); }, [ler]);
  return [lista, ler];
}

function Atribuicoes({ turma, referencia, profs, podeEscrever, correr }) {
  const [lista, ler] = useDisciplinasDaTurma(turma, referencia);
  if (!lista) return <Spinner />;
  if (!lista.length) return <Vazio>A {turma.classe?.nome} ainda não tem disciplinas no plano curricular («Plano curricular»).</Vazio>;
  return (
    <DataTable head={['Disciplina', 'Tempos/semana', 'Professor']}>
      {lista.map((d) => (
        <tr key={d.id}>
          <td className="px-3 py-2">
            {d.nome}
            {d.com_exame && <span className="ml-2"><Pill tone="blue">Exame</Pill></span>}
            {d.nuclear && <span className="ml-1"><Pill tone="amber">Nuclear</Pill></span>}
          </td>
          <td className="px-3 py-2 tabular-nums">{d.carga_semanal || '—'}</td>
          <td className="px-3 py-2">
            {podeEscrever ? (
              <NativeSelect value={d.professor?.id || ''} aria-label={`Professor de ${d.nome}`}
                onChange={async (v) => { if (await correr(() => atribuir(turma.id, d.id, v || null), v ? 'Professor atribuído' : 'Atribuição tirada')) ler(); }}>
                <option value="">— sem professor —</option>
                {profs.filter((p) => p.activo || p.id === d.professor?.id).map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
              </NativeSelect>
            ) : (d.professor?.nome || '—')}
          </td>
        </tr>
      ))}
    </DataTable>
  );
}

function Horario({ turma, referencia, ano, podeEscrever, correr }) {
  const [discs] = useDisciplinasDaTurma(turma, referencia);
  const [linhas, setLinhas] = useState(null);
  const [vista, setVista] = useState([]);
  const salas = (referencia.salas || []).filter((s) => s.activa || s.id === turma.sala_id);
  const [f, setF] = useState(() => ({
    dia_semana: '1', inicio: '07:00', fim: '07:45', disciplina_id: '',
    ...(salas.length ? { sala_id: turma.sala_id || '' } : { sala: turma.sala || '' }),
  }));
  const ler = useCallback(async () => {
    const [l, v] = await Promise.all([horariosDaTurma(turma.id), horario(turma.id)]);
    setLinhas(l);
    setVista(v || []);
  }, [turma.id]);
  useEffect(() => { ler().catch(() => setLinhas([])); }, [ler]);
  const nomeDe = useMemo(() => new Map(referencia.disciplinas.map((d) => [d.id, d.nome])), [referencia.disciplinas]);
  if (!linhas || !discs) return <Spinner />;

  const juntar = async (e) => {
    e.preventDefault();
    if (await correr(() => guardarHorario({ ...f, turma_id: turma.id }), 'Tempo juntado ao horário')) {
      ler();
      setF((x) => ({ ...x, inicio: x.fim, fim: somarMinutos(x.fim, 45) }));
    }
  };

  return (
    <div className="space-y-4">
      {vista.length > 0 && (
        <div className="flex justify-end">
          <Exportar obter={(m) => m.folhaDoHorario({ turma, horario: vista, ano })} nome={`Horario ${nomeDaTurma(turma)} ${ano.nome}`}
            nomeDaEscola={referencia.configuracao?.nome_da_escola} rotulo="Horário" />
        </div>
      )}
      <HorarioSemanal horario={vista} />
      {podeEscrever && (
        <>
          <form onSubmit={juntar} className="grid gap-2 rounded-xl border border-border p-3 sm:grid-cols-[8rem_6rem_6rem_1fr_6rem_auto] sm:items-end">
            <FormField label="Dia">
              <NativeSelect value={f.dia_semana} onChange={(v) => setF((x) => ({ ...x, dia_semana: v }))}>
                {Object.entries(DIAS_DA_SEMANA).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </NativeSelect>
            </FormField>
            <FormField label="Início"><Input type="time" value={f.inicio} onChange={(e) => setF((x) => ({ ...x, inicio: e.target.value }))} required /></FormField>
            <FormField label="Fim"><Input type="time" value={f.fim} onChange={(e) => setF((x) => ({ ...x, fim: e.target.value }))} required /></FormField>
            <FormField label="Disciplina">
              <NativeSelect value={f.disciplina_id} onChange={(v) => setF((x) => ({ ...x, disciplina_id: v }))} required>
                <option value="">— escolher —</option>
                {discs.map((d) => <option key={d.id} value={d.id}>{d.nome}</option>)}
              </NativeSelect>
            </FormField>
            {salas.length ? (
              <FormField label="Sala">
                <NativeSelect value={f.sala_id} onChange={(v) => setF((x) => ({ ...x, sala_id: v }))}>
                  <option value="">—</option>
                  {salas.map((s) => <option key={s.id} value={s.id}>{s.nome}</option>)}
                </NativeSelect>
              </FormField>
            ) : (
              <FormField label="Sala"><Input value={f.sala} onChange={(e) => setF((x) => ({ ...x, sala: e.target.value }))} maxLength={40} /></FormField>
            )}
            <Button type="submit"><Plus className="mr-1 h-4 w-4" />Juntar</Button>
          </form>
          {linhas.length > 0 && (
            <DataTable head={['Dia', 'Hora', 'Disciplina', 'Sala', '']}>
              {linhas.map((h) => (
                <tr key={h.id}>
                  <td className="px-3 py-1.5">{DIAS_DA_SEMANA[h.dia_semana]}</td>
                  <td className="px-3 py-1.5 tabular-nums">{String(h.inicio).slice(0, 5)}–{String(h.fim).slice(0, 5)}</td>
                  <td className="px-3 py-1.5">{nomeDe.get(h.disciplina_id)}</td>
                  <td className="px-3 py-1.5">{h.sala || '—'}</td>
                  <td className="px-3 py-1.5 text-right">
                    <Button variant="ghost" size="icon" aria-label="Tirar do horário" onClick={async () => { if (await correr(() => apagarHorario(h.id), 'Tirado do horário')) ler(); }}>
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </td>
                </tr>
              ))}
            </DataTable>
          )}
          <p className="text-xs text-muted-foreground">A base de dados não deixa sobrepor tempos na mesma turma, pôr um professor em duas turmas à mesma hora nem duas aulas na mesma sala ao mesmo tempo.</p>
        </>
      )}
    </div>
  );
}

function somarMinutos(hhmm, minutos) {
  const [h, m] = String(hhmm).split(':').map(Number);
  const t = Math.min(23 * 60 + 59, h * 60 + m + minutos);
  return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;
}

const PROFESSOR_NOVO = { nome: '', telefone: '', email: '', habilitacoes: '', carga_maxima: 0, activo: true };

function Professores({ lista, perms, correr, onMudou }) {
  const [busca, setBusca] = useState('');
  const [editar, setEditar] = useState(null);
  const pode = perms.escolaPedagogico;
  const visiveis = lista.filter((p) => !busca || normalizar(p.nome).includes(normalizar(busca)) || normalizar(p.email).includes(normalizar(busca)));
  return (
    <div>
      <Toolbar>
        <SearchBox value={busca} onChange={setBusca} placeholder="Nome ou email…" />
        {pode && <Button size="sm" className="ml-auto" onClick={() => setEditar(PROFESSOR_NOVO)}><Plus className="mr-1.5 h-4 w-4" />Novo professor</Button>}
      </Toolbar>
      <DataTable head={['Nome', 'Telefone', 'Email', 'Habilitações', 'Carga máx.', 'Estado', '']} count={visiveis.length} empty="Ainda não há professores.">
        {visiveis.map((p) => (
          <tr key={p.id}>
            <td className="px-3 py-2 font-medium">{p.nome}</td>
            <td className="px-3 py-2 tabular-nums">{p.telefone || '—'}</td>
            <td className="px-3 py-2">{p.email || '—'}</td>
            <td className="px-3 py-2 text-muted-foreground">{p.habilitacoes || '—'}</td>
            <td className="px-3 py-2 tabular-nums">{Number(p.carga_maxima) > 0 ? `${p.carga_maxima} tempos` : '—'}</td>
            <td className="space-x-1 px-3 py-2">
              <Pill tone={p.activo ? 'green' : 'muted'}>{p.activo ? 'Activo' : 'Inactivo'}</Pill>
              {p.profile_id && <Pill tone="blue">Tem conta</Pill>}
            </td>
            <td className="px-3 py-2 text-right"><Button variant="ghost" size="sm" onClick={() => setEditar(p)}>{pode ? 'Editar' : 'Ver'}</Button></td>
          </tr>
        ))}
      </DataTable>
      {editar && (
        <Dialog open onOpenChange={(o) => !o && setEditar(null)}>
          <DialogContent className="max-h-[92vh] max-w-xl overflow-y-auto">
            <DialogHeader>
              <DialogTitle>{editar.id ? editar.nome : 'Novo professor'}</DialogTitle>
              <DialogDescription>Com a conta do site ligada, o professor lança as notas e as faltas das suas turmas em «A minha escola».</DialogDescription>
            </DialogHeader>
            <FormDoProfessor inicial={editar} pode={pode} correr={correr} onGravado={(p) => { onMudou(); setEditar(p); }}
              onApagado={() => { onMudou(); setEditar(null); }} />
            {editar.id && (
              <div className="mt-4 border-t border-border pt-4">
                <ContaDoSite tipo="professor" id={editar.id} ligada={!!editar.profile_id} emailSugerido={editar.email}
                  podeEscrever={perms.escolaPedagogico || perms.escolaSecretaria} correr={correr} onMudou={() => { onMudou(); setEditar(null); }} />
              </div>
            )}
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}

function FormDoProfessor({ inicial, pode, correr, onGravado, onApagado }) {
  const [f, setF] = useState(() => ({ ...inicial, carga_maxima: inicial.carga_maxima ?? 0 }));
  const [confirmar, setConfirmar] = useState(false);
  const mudar = (k) => (v) => setF((x) => ({ ...x, [k]: v?.target ? v.target.value : v }));
  const gravar = async (e) => {
    e.preventDefault();
    const out = await correr(() => guardarProfessor(f), f.id ? 'Professor gravado' : 'Professor criado');
    if (out) onGravado(out);
  };
  const apagar = async () => {
    if (await correr(() => apagarProfessor(f.id), (nome) => `${nome} apagado da lista dos professores`)) onApagado();
  };
  if (confirmar) {
    return (
      <div className="space-y-3">
        <p className="text-sm">
          Apagar {f.nome}? Só se apaga um professor que não dá disciplinas, não é director de turma, não coordena um curso
          e nunca deu aulas; senão, desactive-o (fica no histórico).
        </p>
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={() => setConfirmar(false)}>Voltar</Button>
          <Button variant="destructive" onClick={apagar}>Apagar o professor</Button>
        </div>
      </div>
    );
  }
  return (
    <form onSubmit={gravar} className="space-y-3">
      <fieldset disabled={!pode} className="grid gap-3 sm:grid-cols-2">
        <FormField label="Nome *" className="sm:col-span-2"><Input value={f.nome} onChange={mudar('nome')} required minLength={3} maxLength={120} /></FormField>
        <FormField label="Telefone"><CampoTelefone value={f.telefone} onChange={mudar('telefone')} /></FormField>
        <FormField label="Email"><Input type="email" value={f.email} onChange={mudar('email')} /></FormField>
        <FormField label="Habilitações" className="sm:col-span-2" hint="Ex.: Licenciatura em Matemática (ISCED)"><Input value={f.habilitacoes} onChange={mudar('habilitacoes')} maxLength={300} /></FormField>
        <FormField label="Carga máxima (tempos por semana)" hint="0 = sem limite. As «Cargas horárias» avisam quando passa.">
          <Input type="number" min="0" max="60" value={f.carga_maxima} onChange={mudar('carga_maxima')} />
        </FormField>
        {f.id && (
          <FormField label="Estado">
            <NativeSelect value={f.activo ? '1' : '0'} onChange={(v) => setF((x) => ({ ...x, activo: v === '1' }))}>
              <option value="1">Activo</option><option value="0">Inactivo (saiu da escola)</option>
            </NativeSelect>
          </FormField>
        )}
      </fieldset>
      {pode && (
        <div className="flex justify-between gap-2">
          {f.id ? <Button type="button" variant="ghost" className="text-destructive" onClick={() => setConfirmar(true)}><Trash2 className="mr-1.5 h-4 w-4" />Apagar</Button> : <span />}
          <Button type="submit">{f.id ? 'Gravar' : 'Criar professor'}</Button>
        </div>
      )}
    </form>
  );
}
