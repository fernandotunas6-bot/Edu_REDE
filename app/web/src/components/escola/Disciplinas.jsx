// REDE — disciplinas da escola e quem as lecciona em cada turma do ano escolhido.
import React, { useCallback, useEffect, useState } from 'react';
import { BookOpen, Plus } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  actualizarDisciplina, apagarDisciplina, criarDisciplina, juntarDisciplinaATurma, listarDisciplinas, listarLeccionacao,
  listarProfessores, mensagemDisciplinas, mudarLeccionacao, tirarDisciplinaDaTurma, validarCarga, validarDisciplina,
} from '@/lib/disciplinasApi';

const campo = 'rounded-md border border-input bg-background px-2 py-2 text-sm';

/** Carrega uma lista sempre que a chave muda; devolve [] enquanto não é a da chave actual. */
function useLista(carregar, chave) {
  const [estado, setEstado] = useState({ chave: null, lista: [], erro: '' });
  useEffect(() => {
    if (!chave) return undefined;
    let vivo = true;
    carregar()
      .then((lista) => { if (vivo) setEstado({ chave, lista, erro: '' }); })
      .catch((err) => { if (vivo) setEstado({ chave, lista: [], erro: mensagemDisciplinas(err) }); });
    return () => { vivo = false; };
  }, [carregar, chave]);
  return estado.chave === chave ? estado : { lista: [], erro: '' };
}

function NovaDisciplina({ escolaId, onCriada }) {
  const [form, setForm] = useState({ nome: '', sigla: '' });
  const [erro, setErro] = useState('');
  const enviar = async (e) => {
    e.preventDefault();
    const inv = validarDisciplina(form);
    if (inv) { setErro(inv); return; }
    try {
      await criarDisciplina(escolaId, form);
      toast.success('Disciplina criada.');
      setForm({ nome: '', sigla: '' });
      setErro('');
      onCriada();
    } catch (err) { setErro(mensagemDisciplinas(err)); }
  };
  return (
    <form onSubmit={enviar} aria-label="Nova disciplina" className="grid gap-2 rounded-xl border bg-background p-3 sm:grid-cols-[1fr_8rem_auto]">
      <Input aria-label="Nome da disciplina" placeholder="Matemática" value={form.nome} onChange={(e) => setForm({ ...form, nome: e.target.value })} />
      <Input aria-label="Sigla" placeholder="MAT" value={form.sigla} onChange={(e) => setForm({ ...form, sigla: e.target.value })} />
      <Button type="submit"><Plus className="mr-1 h-4 w-4" aria-hidden="true" /> Criar</Button>
      {erro && <p role="alert" className="text-sm text-destructive sm:col-span-3">{erro}</p>}
    </form>
  );
}

function ListaDeDisciplinas({ disciplinas, podeGerir, onMudou }) {
  const mudar = async (fn, msg) => {
    try { await fn(); toast.success(msg); onMudou(); } catch (err) { toast.error(mensagemDisciplinas(err)); }
  };
  if (!disciplinas.length) return <p className="text-sm text-muted-foreground">Ainda não há disciplinas.</p>;
  return (
    <ul className="divide-y rounded-xl border bg-background" aria-label="Disciplinas da escola">
      {disciplinas.map((d) => (
        <li key={d.id} className="flex flex-wrap items-center gap-3 p-3" data-disciplina={d.nome}>
          <div className="min-w-0 flex-1">
            <p className="font-medium">{d.nome}{d.sigla && <span className="ml-2 text-xs text-muted-foreground">{d.sigla}</span>}</p>
            {!d.activa && <p className="text-xs text-muted-foreground">Desactivada</p>}
          </div>
          {podeGerir && (
            <div className="flex gap-2">
              <Button size="sm" variant="outline"
                onClick={() => mudar(() => actualizarDisciplina(d.id, { activa: !d.activa }), d.activa ? 'Disciplina desactivada.' : 'Disciplina activada.')}>
                {d.activa ? 'Desactivar' : 'Activar'}
              </Button>
              <Button size="sm" variant="ghost" className="text-destructive"
                onClick={() => {
                  if (window.confirm(`Apagar ${d.nome}? Sai também de todas as turmas.`)) mudar(() => apagarDisciplina(d.id), 'Disciplina apagada.');
                }}>
                Apagar
              </Button>
            </div>
          )}
        </li>
      ))}
    </ul>
  );
}

function LinhaDaTurma({ linha, professores, podeGerir, onMudou }) {
  const [carga, setCarga] = useState(linha.carga_horaria ?? '');
  const nomeDoProfessor = professores.find((p) => p.user_id === linha.professor_id)?.nome;
  const mudar = async (fn, msg) => {
    try { await fn(); toast.success(msg); onMudou(); } catch (err) { toast.error(mensagemDisciplinas(err)); }
  };
  const guardarCarga = () => {
    if (String(carga) === String(linha.carga_horaria ?? '')) return;
    const inv = validarCarga(carga);
    if (inv) { toast.error(inv); return; }
    mudar(() => mudarLeccionacao(linha.id, { carga }), 'Carga horária guardada.');
  };
  return (
    <li className="flex flex-wrap items-center gap-3 p-3" data-leccionacao={linha.disciplinas?.nome}>
      <p className="min-w-0 flex-1 font-medium">{linha.disciplinas?.nome}</p>
      {podeGerir ? (
        <>
          <select aria-label={`Professor de ${linha.disciplinas?.nome}`} className={campo} value={linha.professor_id || ''}
            onChange={(e) => mudar(() => mudarLeccionacao(linha.id, { professorId: e.target.value }), 'Professor atribuído.')}>
            <option value="">Sem professor</option>
            {professores.map((p) => <option key={p.user_id} value={p.user_id}>{p.nome}</option>)}
          </select>
          <Input className="w-24" type="number" min="1" max="40" aria-label={`Carga horária de ${linha.disciplinas?.nome}`}
            placeholder="Tempos" value={carga} onChange={(e) => setCarga(e.target.value)} onBlur={guardarCarga} />
          <Button size="sm" variant="ghost" className="text-destructive"
            onClick={() => mudar(() => tirarDisciplinaDaTurma(linha.id), 'Disciplina tirada da turma.')}>
            Tirar
          </Button>
        </>
      ) : (
        <p className="text-sm text-muted-foreground">
          {linha.professor_id ? nomeDoProfessor || 'Com professor' : 'Sem professor'}
          {linha.carga_horaria ? ` · ${linha.carga_horaria} tempos` : ''}
        </p>
      )}
    </li>
  );
}

function DisciplinasDaTurma({ escolaId, turma, disciplinas, leccionacao, professores, podeGerir, onMudou }) {
  const [nova, setNova] = useState('');
  const daTurma = leccionacao.filter((l) => l.turma_id === turma.id)
    .sort((a, b) => String(a.disciplinas?.nome).localeCompare(String(b.disciplinas?.nome), 'pt'));
  const livres = disciplinas.filter((d) => d.activa && !daTurma.some((l) => l.disciplina_id === d.id));
  const juntar = async () => {
    if (!nova) return;
    try {
      await juntarDisciplinaATurma(escolaId, { turmaId: turma.id, disciplinaId: nova });
      toast.success('Disciplina acrescentada à turma.');
      setNova('');
      onMudou();
    } catch (err) { toast.error(mensagemDisciplinas(err)); }
  };
  return (
    <div className="space-y-2">
      {daTurma.length
        ? (
          <ul className="divide-y rounded-xl border bg-background" aria-label={`Disciplinas da ${turma.nome}`}>
            {daTurma.map((l) => <LinhaDaTurma key={l.id} linha={l} professores={professores} podeGerir={podeGerir} onMudou={onMudou} />)}
          </ul>
        )
        : <p className="text-sm text-muted-foreground">Esta turma ainda não tem disciplinas.</p>}
      {podeGerir && livres.length > 0 && (
        <div className="flex flex-wrap gap-2">
          <select aria-label="Disciplina a acrescentar" className={campo} value={nova} onChange={(e) => setNova(e.target.value)}>
            <option value="">Escolher disciplina…</option>
            {livres.map((d) => <option key={d.id} value={d.id}>{d.nome}</option>)}
          </select>
          <Button size="sm" onClick={juntar} disabled={!nova}><Plus className="mr-1 h-4 w-4" aria-hidden="true" /> Acrescentar à turma</Button>
        </div>
      )}
    </div>
  );
}

export default function Disciplinas({ escolaId, anoId, turmas, podeGerir, versao = 0, onMudou }) {
  const [local, setLocal] = useState(0);
  const [turmaId, setTurmaId] = useState('');
  const mudou = useCallback(() => { setLocal((v) => v + 1); onMudou?.(); }, [onMudou]);

  const disc = useLista(useCallback(() => listarDisciplinas(escolaId), [escolaId]), escolaId && `${escolaId}|${versao}|${local}`);
  const lecc = useLista(useCallback(() => listarLeccionacao(escolaId, anoId), [escolaId, anoId]),
    escolaId && anoId && `${escolaId}|${anoId}|${versao}|${local}`);
  const profs = useLista(useCallback(() => listarProfessores(escolaId), [escolaId]), podeGerir && escolaId && `${escolaId}|${versao}`);

  const turma = turmas.find((t) => t.id === turmaId) || turmas[0];

  return (
    <div className="space-y-6">
      <section className="space-y-3" aria-label="Disciplinas">
        <h2 className="flex items-center gap-2 text-lg font-semibold"><BookOpen className="h-5 w-5" aria-hidden="true" /> Disciplinas</h2>
        {podeGerir && <NovaDisciplina escolaId={escolaId} onCriada={mudou} />}
        {disc.erro ? <p role="alert" className="text-sm text-destructive">{disc.erro}</p>
          : <ListaDeDisciplinas disciplinas={disc.lista} podeGerir={podeGerir} onMudou={mudou} />}
      </section>

      <section className="space-y-3" aria-label="Disciplinas por turma">
        <h2 className="text-lg font-semibold">Por turma</h2>
        {!turmas.length && <p className="text-sm text-muted-foreground">Não há turmas neste ano lectivo.</p>}
        {turma && (
          <>
            <select aria-label="Turma" className={campo} value={turma.id} onChange={(e) => setTurmaId(e.target.value)}>
              {turmas.map((t) => <option key={t.id} value={t.id}>{t.nome}</option>)}
            </select>
            {lecc.erro ? <p role="alert" className="text-sm text-destructive">{lecc.erro}</p> : (
              <DisciplinasDaTurma escolaId={escolaId} turma={turma} disciplinas={disc.lista} leccionacao={lecc.lista}
                professores={profs.lista} podeGerir={podeGerir} onMudou={mudou} />
            )}
          </>
        )}
      </section>
    </div>
  );
}
