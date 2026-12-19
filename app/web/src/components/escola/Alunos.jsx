// REDE — os alunos da escola da sessão: procurar, criar, encarregados e matricular.
import React, { useEffect, useState } from 'react';
import { Plus, Search, UserRound } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  actualizarAluno, anularMatricula, criarAluno, criarEncarregado, listarAlunos, matricular, matriculaActiva, mensagemAcademica,
  mudarDeTurma, validarAluno, validarEncarregado,
} from '@/lib/academicoApi';

const campo = 'rounded-md border border-input bg-background px-2 py-2 text-sm';

function NovoAluno({ escolaId, onCriado }) {
  const vazio = { nome: '', numero: '', data_nascimento: '', genero: '' };
  const [form, setForm] = useState(vazio);
  const [erro, setErro] = useState('');
  const enviar = async (e) => {
    e.preventDefault();
    const inv = validarAluno(form);
    if (inv) { setErro(inv); return; }
    try {
      await criarAluno(escolaId, form);
      toast.success('Aluno criado.');
      setForm(vazio);
      setErro('');
      onCriado();
    } catch (err) { setErro(mensagemAcademica(err)); }
  };
  return (
    <form onSubmit={enviar} aria-label="Novo aluno" className="grid gap-2 rounded-xl border bg-background p-3 sm:grid-cols-5">
      <Input className="sm:col-span-2" aria-label="Nome do aluno" placeholder="Nome completo" value={form.nome} onChange={(e) => setForm({ ...form, nome: e.target.value })} />
      <Input aria-label="Número do aluno" placeholder="N.º" value={form.numero} onChange={(e) => setForm({ ...form, numero: e.target.value })} />
      <Input type="date" aria-label="Data de nascimento" value={form.data_nascimento} onChange={(e) => setForm({ ...form, data_nascimento: e.target.value })} />
      <select aria-label="Género" className={campo} value={form.genero} onChange={(e) => setForm({ ...form, genero: e.target.value })}>
        <option value="">Género</option><option value="F">Feminino</option><option value="M">Masculino</option>
      </select>
      <Button type="submit" className="sm:col-span-5 sm:justify-self-start"><Plus className="mr-1 h-4 w-4" aria-hidden="true" /> Criar aluno</Button>
      {erro && <p role="alert" className="text-sm text-destructive sm:col-span-5">{erro}</p>}
    </form>
  );
}

function NovoEncarregado({ escolaId, aluno, onCriado }) {
  const vazio = { nome: '', parentesco: '', telefone: '', email: '' };
  const [form, setForm] = useState(vazio);
  const [erro, setErro] = useState('');
  const enviar = async (e) => {
    e.preventDefault();
    const inv = validarEncarregado(form);
    if (inv) { setErro(inv); return; }
    try {
      await criarEncarregado(escolaId, aluno.id, { ...form, principal: !(aluno.aluno_encarregados || []).some((x) => x.principal) });
      toast.success('Encarregado acrescentado.');
      setForm(vazio);
      setErro('');
      onCriado();
    } catch (err) { setErro(mensagemAcademica(err)); }
  };
  return (
    <form onSubmit={enviar} aria-label={`Novo encarregado de ${aluno.nome}`} className="mt-2 grid gap-2 sm:grid-cols-5">
      <Input aria-label="Nome do encarregado" placeholder="Nome" value={form.nome} onChange={(e) => setForm({ ...form, nome: e.target.value })} />
      <Input aria-label="Parentesco" placeholder="Parentesco" value={form.parentesco} onChange={(e) => setForm({ ...form, parentesco: e.target.value })} />
      <Input aria-label="Telefone do encarregado" placeholder="Telefone" value={form.telefone} onChange={(e) => setForm({ ...form, telefone: e.target.value })} />
      <Input type="email" aria-label="Email do encarregado" placeholder="Email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
      <Button type="submit" size="sm">Acrescentar</Button>
      {erro && <p role="alert" className="text-sm text-destructive sm:col-span-5">{erro}</p>}
    </form>
  );
}

function EditarAluno({ aluno, onFeito }) {
  const [form, setForm] = useState({
    nome: aluno.nome || '', numero: aluno.numero || '', telefone: aluno.telefone || '', data_nascimento: aluno.data_nascimento || '',
  });
  const [erro, setErro] = useState('');
  const guardar = async (e) => {
    e.preventDefault();
    const inv = validarAluno(form);
    if (inv) { setErro(inv); return; }
    try { await actualizarAluno(aluno.id, form); toast.success('Ficha guardada.'); setErro(''); onFeito(); } catch (err) { setErro(mensagemAcademica(err)); }
  };
  const activar = async () => {
    try {
      await actualizarAluno(aluno.id, { activo: !aluno.activo });
      toast.success(aluno.activo ? 'Aluno desactivado.' : 'Aluno activado.');
      onFeito();
    } catch (err) { toast.error(mensagemAcademica(err)); }
  };
  return (
    <form onSubmit={guardar} aria-label={`Editar ${aluno.nome}`} className="grid gap-2 sm:grid-cols-4">
      <Input className="sm:col-span-2" aria-label="Nome" value={form.nome} onChange={(e) => setForm({ ...form, nome: e.target.value })} />
      <Input aria-label="Número" placeholder="N.º" value={form.numero} onChange={(e) => setForm({ ...form, numero: e.target.value })} />
      <Input aria-label="Telefone" placeholder="Telefone" value={form.telefone} onChange={(e) => setForm({ ...form, telefone: e.target.value })} />
      <div className="flex gap-2 sm:col-span-4">
        <Button type="submit" size="sm">Guardar</Button>
        <Button type="button" size="sm" variant="outline" onClick={activar}>{aluno.activo ? 'Desactivar' : 'Activar'}</Button>
      </div>
      {erro && <p role="alert" className="text-sm text-destructive sm:col-span-4">{erro}</p>}
    </form>
  );
}

function AcoesDaMatricula({ aluno, matricula, turmas, onFeito }) {
  const outras = turmas.filter((t) => t.id !== matricula.turma_id);
  const [turmaId, setTurmaId] = useState('');
  const mudar = async (e) => {
    e.preventDefault();
    if (!turmaId) return;
    try { await mudarDeTurma(matricula.id, turmaId); toast.success(`${aluno.nome} mudou de turma.`); setTurmaId(''); onFeito(); } catch (err) { toast.error(mensagemAcademica(err)); }
  };
  const anular = async () => {
    if (!window.confirm(`Anular a matrícula de ${aluno.nome} neste ano lectivo?`)) return;
    try { await anularMatricula(matricula.id); toast.success('Matrícula anulada.'); onFeito(); } catch (err) { toast.error(mensagemAcademica(err)); }
  };
  return (
    <form onSubmit={mudar} aria-label={`Matrícula de ${aluno.nome}`} className="flex flex-wrap items-center gap-2">
      {outras.length > 0 && (
        <>
          <select aria-label="Nova turma" className={campo} value={turmaId} onChange={(e) => setTurmaId(e.target.value)}>
            <option value="">Mudar para…</option>
            {outras.map((t) => <option key={t.id} value={t.id}>{t.nome}</option>)}
          </select>
          <Button type="submit" size="sm" variant="outline" disabled={!turmaId}>Mudar de turma</Button>
        </>
      )}
      <Button type="button" size="sm" variant="ghost" className="text-destructive" onClick={anular}>Anular matrícula</Button>
    </form>
  );
}

function Matricular({ escolaId, aluno, anoId, turmas, onFeito }) {
  const [turmaId, setTurmaId] = useState('');
  const [erro, setErro] = useState('');
  if (!turmas.length) return <p className="text-xs text-muted-foreground">Crie uma turma neste ano lectivo para matricular.</p>;
  const enviar = async (e) => {
    e.preventDefault();
    if (!turmaId) { setErro('Escolha a turma.'); return; }
    try {
      await matricular(escolaId, { alunoId: aluno.id, turmaId, anoLectivoId: anoId });
      toast.success(`${aluno.nome} matriculado.`);
      setErro('');
      onFeito();
    } catch (err) { setErro(mensagemAcademica(err)); }
  };
  return (
    <form onSubmit={enviar} aria-label={`Matricular ${aluno.nome}`} className="flex flex-wrap items-center gap-2">
      <select aria-label="Turma" className={campo} value={turmaId} onChange={(e) => setTurmaId(e.target.value)}>
        <option value="">Turma…</option>
        {turmas.map((t) => <option key={t.id} value={t.id}>{t.nome}</option>)}
      </select>
      <Button type="submit" size="sm" variant="outline">Matricular</Button>
      {erro && <p role="alert" className="w-full text-sm text-destructive">{erro}</p>}
    </form>
  );
}

export default function Alunos({ escolaId, anoId, turmas, podeGerirAlunos, podeMatricular, versao, onMudou }) {
  const [procura, setProcura] = useState('');
  const [estado, setEstado] = useState({ chave: null, lista: [], erro: '' });
  const [aberto, setAberto] = useState(null);
  const chave = `${escolaId}|${procura}|${versao}`;

  useEffect(() => {
    let vivo = true;
    const t = setTimeout(() => {
      listarAlunos(escolaId, { procura })
        .then((lista) => { if (vivo) setEstado({ chave, lista, erro: '' }); })
        .catch((err) => { if (vivo) setEstado({ chave, lista: [], erro: mensagemAcademica(err) }); });
    }, procura ? 250 : 0);
    return () => { vivo = false; clearTimeout(t); };
  }, [escolaId, procura, versao, chave]);

  const nomeTurma = (id) => turmas.find((t) => t.id === id)?.nome || 'turma de outro ano';
  const aCarregar = estado.chave !== chave;

  return (
    <div className="space-y-4">
      <label className="flex items-center gap-2 rounded-md border bg-background px-2">
        <Search className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
        <input className="w-full bg-transparent py-2 text-sm outline-none" placeholder="Procurar por nome ou número"
          aria-label="Procurar alunos" value={procura} onChange={(e) => setProcura(e.target.value)} />
      </label>
      {podeGerirAlunos && <NovoAluno escolaId={escolaId} onCriado={onMudou} />}
      {estado.erro && <p role="alert" className="text-sm text-destructive">{estado.erro}</p>}
      {!aCarregar && !estado.erro && estado.lista.length === 0 && (
        <p className="text-sm text-muted-foreground">{procura ? 'Nenhum aluno encontrado.' : 'Ainda não há alunos.'}</p>
      )}
      <ul className="divide-y rounded-xl border bg-background empty:hidden" aria-label="Alunos" aria-busy={aCarregar}>
        {estado.lista.map((a) => {
          const mat = matriculaActiva(a, anoId);
          const encs = a.aluno_encarregados || [];
          const estaAberto = aberto === a.id;
          return (
            <li key={a.id} className="p-3" data-aluno={a.nome}>
              <div className="flex flex-wrap items-center gap-3">
                <UserRound className="h-5 w-5 text-muted-foreground" aria-hidden="true" />
                <div className="min-w-0 flex-1">
                  <p className="font-medium">
                    {a.nome}{a.numero ? <span className="text-muted-foreground"> · n.º {a.numero}</span> : null}
                    {a.activo === false && <span className="text-muted-foreground"> · desactivado</span>}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {mat ? `Matriculado em ${nomeTurma(mat.turma_id)}` : 'Sem matrícula neste ano lectivo'}
                    {' · '}{encs.length ? `Encarregado: ${(encs.find((x) => x.principal) || encs[0]).nome}` : 'Sem encarregado'}
                  </p>
                </div>
                <Button size="sm" variant="ghost" aria-expanded={estaAberto} onClick={() => setAberto(estaAberto ? null : a.id)}>
                  {estaAberto ? 'Fechar' : 'Ficha'}
                </Button>
              </div>
              {estaAberto && (
                <div className="mt-3 space-y-3 border-t pt-3 text-sm">
                  {podeGerirAlunos && <EditarAluno aluno={a} onFeito={onMudou} />}
                  <div>
                    <p className="font-medium">Encarregados</p>
                    {encs.length === 0 && <p className="text-muted-foreground">Nenhum.</p>}
                    <ul>
                      {encs.map((e) => (
                        <li key={e.id}>{e.nome}{e.parentesco ? ` (${e.parentesco})` : ''}{e.telefone ? ` · ${e.telefone}` : ''}{e.email ? ` · ${e.email}` : ''}{e.principal ? ' · principal' : ''}</li>
                      ))}
                    </ul>
                    {podeGerirAlunos && <NovoEncarregado escolaId={escolaId} aluno={a} onCriado={onMudou} />}
                  </div>
                  {podeMatricular && mat && <AcoesDaMatricula aluno={a} matricula={mat} turmas={turmas} onFeito={onMudou} />}
                  {podeMatricular && anoId && !mat && (
                    <Matricular escolaId={escolaId} aluno={a} anoId={anoId} turmas={turmas} onFeito={onMudou} />
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
