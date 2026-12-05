// Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { DataTable, FormField, NativeSelect, Pill, SearchBox, Spinner, Toolbar } from '@/components/admin/igreja/registryUi';
import HorarioSemanal from '@/components/escola/HorarioSemanal';
import { DIAS_DA_SEMANA, TURNOS, disciplinasDaTurma, nomeDaTurma, normalizar } from '@/lib/escola';
import {
  alunosDaTurma, apagarHorario, atribuicoesDaTurma, atribuir, guardarHorario, guardarProfessor, guardarTurma, horario,
  horariosDaTurma, planoDaClasse, professores as lerProfessores, turmasDoAno,
} from '@/lib/escolaApi';
import { ContaDoSite } from './FichaDoAluno';
import { CampoTelefone, Separadores, Vazio } from './escolaUi';

/** As turmas do ano (com alunos, disciplinas, professores e horário) e a lista dos professores. */
export default function TurmasPanel({ referencia, ano, perms, correr }) {
  const [aba, setAba] = useState('turmas');
  const [turmas, setTurmas] = useState(null);
  const [profs, setProfs] = useState([]);
  const [aberta, setAberta] = useState(null);
  const [erro, setErro] = useState('');
  const podeTurmas = perms.escolaSecretaria || perms.escolaPedagogico;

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
            {podeTurmas && <Button size="sm" className="ml-auto" onClick={() => setAberta('nova')}><Plus className="mr-1.5 h-4 w-4" />Nova turma</Button>}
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
          onFechar={() => setAberta(null)}
        />
      )}
    </div>
  );
}

function FichaDaTurma({ turma, referencia, ano, profs, perms, correr, onMudou, onCriada, onFechar }) {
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
            correr={correr} onGravada={(t) => (turma ? onMudou() : onCriada(t))} />
        )}
        {turma && aba === 'alunos' && <AlunosDaTurma turma={turma} />}
        {turma && aba === 'disciplinas' && <Atribuicoes turma={turma} referencia={referencia} profs={profs} podeEscrever={perms.escolaPedagogico} correr={correr} />}
        {turma && aba === 'horario' && <Horario turma={turma} referencia={referencia} podeEscrever={perms.escolaPedagogico} correr={correr} />}
      </DialogContent>
    </Dialog>
  );
}

function DadosDaTurma({ turma, referencia, ano, profs, podeEscrever, correr, onGravada }) {
  const [f, setF] = useState(() => ({
    ano_lectivo_id: ano.id, classe_id: '', curso_id: '', escola_id: '', nome: '', turno: 'manha', sala: '', capacidade: 40, director_id: '',
    ...(turma ? { ...turma, curso_id: turma.curso_id || '', escola_id: turma.escola_id || '', director_id: turma.director_id || '' } : {}),
  }));
  const mudar = (k) => (v) => setF((x) => ({ ...x, [k]: v?.target ? v.target.value : v }));
  const classe = referencia.classes.find((c) => c.id === f.classe_id);
  const comCurso = classe && ['ii_ciclo'].includes(classe.ciclo);
  const escolas = referencia.escolas.filter((e) => e.active !== false);
  const gravar = async (e) => {
    e.preventDefault();
    const out = await correr(() => guardarTurma(f), turma ? 'Turma gravada' : 'Turma criada');
    if (out) onGravada(out);
  };
  return (
    <form onSubmit={gravar} className="space-y-3">
      <fieldset disabled={!podeEscrever} className="grid gap-3 sm:grid-cols-2">
        <FormField label="Classe *">
          <NativeSelect value={f.classe_id} onChange={mudar('classe_id')} required disabled={!!turma?.alunos}>
            <option value="">— escolher —</option>
            {referencia.classes.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
          </NativeSelect>
        </FormField>
        <FormField label="Nome da turma *" hint="Ex.: A, B, C1"><Input value={f.nome} onChange={mudar('nome')} required maxLength={40} /></FormField>
        {comCurso && (
          <FormField label="Curso">
            <NativeSelect value={f.curso_id} onChange={mudar('curso_id')} disabled={!!turma?.alunos}>
              <option value="">— sem curso —</option>
              {referencia.cursos.filter((c) => c.activo !== false).map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
            </NativeSelect>
          </FormField>
        )}
        <FormField label="Turno">
          <NativeSelect value={f.turno} onChange={mudar('turno')}>
            {Object.entries(TURNOS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </NativeSelect>
        </FormField>
        <FormField label="Sala"><Input value={f.sala} onChange={mudar('sala')} maxLength={40} /></FormField>
        <FormField label="Lugares"><Input type="number" min="1" max="120" value={f.capacidade} onChange={mudar('capacidade')} /></FormField>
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
      {podeEscrever && <div className="flex justify-end"><Button type="submit">{turma ? 'Gravar turma' : 'Criar turma'}</Button></div>}
    </form>
  );
}

function AlunosDaTurma({ turma }) {
  const [lista, setLista] = useState(null);
  useEffect(() => { alunosDaTurma(turma.id).then(setLista).catch(() => setLista([])); }, [turma.id]);
  if (!lista) return <Spinner />;
  return (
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

function Horario({ turma, referencia, podeEscrever, correr }) {
  const [discs] = useDisciplinasDaTurma(turma, referencia);
  const [linhas, setLinhas] = useState(null);
  const [vista, setVista] = useState([]);
  const [f, setF] = useState({ dia_semana: '1', inicio: '07:00', fim: '07:45', disciplina_id: '', sala: turma.sala || '' });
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
            <FormField label="Sala"><Input value={f.sala} onChange={(e) => setF((x) => ({ ...x, sala: e.target.value }))} maxLength={40} /></FormField>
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
          <p className="text-xs text-muted-foreground">A base de dados não deixa sobrepor tempos na mesma turma nem pôr um professor em duas turmas à mesma hora.</p>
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

const PROFESSOR_NOVO = { nome: '', telefone: '', email: '', habilitacoes: '', activo: true };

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
      <DataTable head={['Nome', 'Telefone', 'Email', 'Habilitações', 'Estado', '']} count={visiveis.length} empty="Ainda não há professores.">
        {visiveis.map((p) => (
          <tr key={p.id}>
            <td className="px-3 py-2 font-medium">{p.nome}</td>
            <td className="px-3 py-2 tabular-nums">{p.telefone || '—'}</td>
            <td className="px-3 py-2">{p.email || '—'}</td>
            <td className="px-3 py-2 text-muted-foreground">{p.habilitacoes || '—'}</td>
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
            <FormDoProfessor inicial={editar} pode={pode} correr={correr} onGravado={(p) => { onMudou(); setEditar(p); }} />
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

function FormDoProfessor({ inicial, pode, correr, onGravado }) {
  const [f, setF] = useState(inicial);
  const mudar = (k) => (v) => setF((x) => ({ ...x, [k]: v?.target ? v.target.value : v }));
  const gravar = async (e) => {
    e.preventDefault();
    const out = await correr(() => guardarProfessor(f), f.id ? 'Professor gravado' : 'Professor criado');
    if (out) onGravado(out);
  };
  return (
    <form onSubmit={gravar} className="space-y-3">
      <fieldset disabled={!pode} className="grid gap-3 sm:grid-cols-2">
        <FormField label="Nome *" className="sm:col-span-2"><Input value={f.nome} onChange={mudar('nome')} required minLength={3} maxLength={120} /></FormField>
        <FormField label="Telefone"><CampoTelefone value={f.telefone} onChange={mudar('telefone')} /></FormField>
        <FormField label="Email"><Input type="email" value={f.email} onChange={mudar('email')} /></FormField>
        <FormField label="Habilitações" className="sm:col-span-2" hint="Ex.: Licenciatura em Matemática (ISCED)"><Input value={f.habilitacoes} onChange={mudar('habilitacoes')} maxLength={300} /></FormField>
        {f.id && (
          <FormField label="Estado">
            <NativeSelect value={f.activo ? '1' : '0'} onChange={(v) => setF((x) => ({ ...x, activo: v === '1' }))}>
              <option value="1">Activo</option><option value="0">Inactivo (saiu da escola)</option>
            </NativeSelect>
          </FormField>
        )}
      </fieldset>
      {pode && <div className="flex justify-end"><Button type="submit">{f.id ? 'Gravar' : 'Criar professor'}</Button></div>}
    </form>
  );
}
