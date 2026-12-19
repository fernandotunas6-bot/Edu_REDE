// REDE — anos lectivos e turmas da escola da sessão.
import React, { useEffect, useState } from 'react';
import { CalendarDays, Plus } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  actualizarTurma, alunosNaTurma, apagarTurma, criarAnoLectivo, criarTurma, mensagemAcademica, sugerirAnoLectivo, validarAnoLectivo,
  validarTurma,
} from '@/lib/academicoApi';

const TURNOS = { manha: 'Manhã', tarde: 'Tarde', noite: 'Noite' };
const campo = 'rounded-md border border-input bg-background px-2 py-2 text-sm';

function NovoAno({ escolaId, temCorrente, onCriado }) {
  const [form, setForm] = useState(() => ({ ...sugerirAnoLectivo(), corrente: !temCorrente }));
  const [erro, setErro] = useState('');
  const enviar = async (e) => {
    e.preventDefault();
    const inv = validarAnoLectivo(form);
    if (inv) { setErro(inv); return; }
    try {
      const ano = await criarAnoLectivo(escolaId, form);
      toast.success(`Ano lectivo ${ano.nome} criado.`);
      setErro('');
      onCriado(ano);
    } catch (err) { setErro(mensagemAcademica(err)); }
  };
  return (
    <form onSubmit={enviar} aria-label="Novo ano lectivo" className="grid gap-2 rounded-xl border bg-background p-3 sm:grid-cols-4">
      <Input aria-label="Nome do ano lectivo" value={form.nome} onChange={(e) => setForm({ ...form, nome: e.target.value })} />
      <Input type="date" aria-label="Início" value={form.inicio} onChange={(e) => setForm({ ...form, inicio: e.target.value })} />
      <Input type="date" aria-label="Fim" value={form.fim} onChange={(e) => setForm({ ...form, fim: e.target.value })} />
      <Button type="submit"><Plus className="mr-1 h-4 w-4" aria-hidden="true" /> Criar ano</Button>
      {!temCorrente && <p className="text-xs text-muted-foreground sm:col-span-4">Fica como o ano lectivo corrente.</p>}
      {erro && <p role="alert" className="text-sm text-destructive sm:col-span-4">{erro}</p>}
    </form>
  );
}

function NovaTurma({ escolaId, anoLectivoId, onCriada }) {
  const vazio = { nome: '', classe: '', turno: 'manha', sala: '', capacidade: '' };
  const [form, setForm] = useState(vazio);
  const [erro, setErro] = useState('');
  const enviar = async (e) => {
    e.preventDefault();
    const inv = validarTurma(form);
    if (inv) { setErro(inv); return; }
    try {
      await criarTurma(escolaId, {
        anoLectivoId, nome: form.nome, classe: form.classe, turno: form.turno,
        sala: form.sala.trim() || null, capacidade: form.capacidade ? Number(form.capacidade) : null,
      });
      toast.success('Turma criada.');
      setForm(vazio);
      setErro('');
      onCriada();
    } catch (err) { setErro(mensagemAcademica(err)); }
  };
  return (
    <form onSubmit={enviar} aria-label="Nova turma" className="grid gap-2 rounded-xl border bg-background p-3 sm:grid-cols-6">
      <Input aria-label="Nome da turma" placeholder="7.ª A" value={form.nome} onChange={(e) => setForm({ ...form, nome: e.target.value })} />
      <Input aria-label="Classe" placeholder="7.ª" value={form.classe} onChange={(e) => setForm({ ...form, classe: e.target.value })} />
      <select aria-label="Turno" className={campo} value={form.turno} onChange={(e) => setForm({ ...form, turno: e.target.value })}>
        {Object.entries(TURNOS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
      </select>
      <Input aria-label="Sala" placeholder="Sala" value={form.sala} onChange={(e) => setForm({ ...form, sala: e.target.value })} />
      <Input type="number" min="1" max="200" aria-label="Capacidade" placeholder="Lugares" value={form.capacidade}
        onChange={(e) => setForm({ ...form, capacidade: e.target.value })} />
      <Button type="submit"><Plus className="mr-1 h-4 w-4" aria-hidden="true" /> Criar turma</Button>
      {erro && <p role="alert" className="text-sm text-destructive sm:col-span-6">{erro}</p>}
    </form>
  );
}

function EditarTurma({ turma, onFeito, onFechar }) {
  const [form, setForm] = useState({ nome: turma.nome, classe: turma.classe, turno: turma.turno, sala: turma.sala || '', capacidade: turma.capacidade ?? '' });
  const [erro, setErro] = useState('');
  const guardar = async (e) => {
    e.preventDefault();
    const inv = validarTurma(form);
    if (inv) { setErro(inv); return; }
    try {
      await actualizarTurma(turma.id, {
        nome: form.nome.trim(), classe: form.classe.trim(), turno: form.turno, sala: form.sala.trim() || null,
        capacidade: form.capacidade === '' ? null : Number(form.capacidade),
      });
      toast.success('Turma guardada.');
      onFechar();
      onFeito();
    } catch (err) { setErro(mensagemAcademica(err)); }
  };
  const apagar = async () => {
    if (!window.confirm(`Apagar a turma ${turma.nome}?`)) return;
    try { await apagarTurma(turma.id); toast.success('Turma apagada.'); onFeito(); } catch (err) { setErro(mensagemAcademica(err)); }
  };
  return (
    <form onSubmit={guardar} aria-label={`Editar ${turma.nome}`} className="mt-2 grid w-full gap-2 sm:grid-cols-5">
      <Input aria-label="Nome da turma" value={form.nome} onChange={(e) => setForm({ ...form, nome: e.target.value })} />
      <Input aria-label="Classe" value={form.classe} onChange={(e) => setForm({ ...form, classe: e.target.value })} />
      <select aria-label="Turno" className={campo} value={form.turno} onChange={(e) => setForm({ ...form, turno: e.target.value })}>
        {Object.entries(TURNOS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
      </select>
      <Input aria-label="Sala" placeholder="Sala" value={form.sala} onChange={(e) => setForm({ ...form, sala: e.target.value })} />
      <Input type="number" min="1" max="200" aria-label="Capacidade" placeholder="Lugares" value={form.capacidade}
        onChange={(e) => setForm({ ...form, capacidade: e.target.value })} />
      <div className="flex gap-2 sm:col-span-5">
        <Button type="submit" size="sm">Guardar</Button>
        <Button type="button" size="sm" variant="ghost" className="text-destructive" onClick={apagar}>Apagar turma</Button>
      </div>
      {erro && <p role="alert" className="text-sm text-destructive sm:col-span-5">{erro}</p>}
    </form>
  );
}

/**
 * `anos`/`turmas` vêm da página (partilhados com os alunos, para matricular); `anoId` é o ano
 * escolhido. Quem tem `gerir_turmas` cria anos e turmas.
 */
export default function Turmas({ escolaId, anos, anoId, onAno, turmas, podeGerir, onMudou }) {
  const [criarAno, setCriarAno] = useState(false);
  const [aEditar, setAEditar] = useState(null);
  useEffect(() => { if (!anos.length) setCriarAno(true); }, [anos.length]);
  const temCorrente = anos.some((a) => a.corrente);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <CalendarDays className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
        {anos.length > 0 ? (
          <select aria-label="Ano lectivo" className={campo} value={anoId || ''} onChange={(e) => onAno(e.target.value)}>
            {anos.map((a) => <option key={a.id} value={a.id}>{a.nome}{a.corrente ? ' (corrente)' : ''}</option>)}
          </select>
        ) : <span className="text-sm text-muted-foreground">Ainda não há anos lectivos.</span>}
        {podeGerir && anos.length > 0 && (
          <Button size="sm" variant="outline" onClick={() => setCriarAno((v) => !v)}>{criarAno ? 'Fechar' : 'Novo ano lectivo'}</Button>
        )}
      </div>
      {podeGerir && criarAno && (
        <NovoAno escolaId={escolaId} temCorrente={temCorrente} onCriado={(ano) => { setCriarAno(false); onAno(ano.id); onMudou(); }} />
      )}

      {anoId && (
        <>
          {turmas.length === 0
            ? <p className="text-sm text-muted-foreground">Ainda não há turmas neste ano lectivo.</p>
            : (
              <ul className="divide-y rounded-xl border bg-background" aria-label="Turmas">
                {turmas.map((t) => (
                  <li key={t.id} className="flex flex-wrap items-center justify-between gap-2 p-3" data-turma={t.nome}>
                    <div>
                      <p className="font-medium">{t.nome}</p>
                      <p className="text-xs text-muted-foreground">
                        {t.classe} · {TURNOS[t.turno] || t.turno}{t.sala ? ` · ${t.sala}` : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <p className="text-sm text-muted-foreground">
                        {alunosNaTurma(t)}{t.capacidade ? `/${t.capacidade}` : ''} alunos
                      </p>
                      {podeGerir && (
                        <Button size="sm" variant="ghost" aria-expanded={aEditar === t.id} onClick={() => setAEditar(aEditar === t.id ? null : t.id)}>
                          {aEditar === t.id ? 'Fechar' : 'Editar'}
                        </Button>
                      )}
                    </div>
                    {podeGerir && aEditar === t.id && <EditarTurma turma={t} onFeito={onMudou} onFechar={() => setAEditar(null)} />}
                  </li>
                ))}
              </ul>
            )}
          {podeGerir && <NovaTurma escolaId={escolaId} anoLectivoId={anoId} onCriada={onMudou} />}
        </>
      )}
    </div>
  );
}
