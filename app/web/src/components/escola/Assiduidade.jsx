// REDE — assiduidade: a chamada do professor, a fila de justificações e as faltas do educando.
//
// Cada parte só aparece a quem a RLS deixa usá-la: o professor marca nas disciplinas que lecciona; o
// director de turma, a secretaria (gerir_alunos) e a direcção decidem as justificações; a família vê
// as faltas do seu aluno e pede a justificação. A base de dados confirma tudo de novo.
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AlarmClock, Check, CheckCircle2, ClipboardCheck, Inbox, MessageSquareText, UserX, XCircle } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { listarAlunos } from '@/lib/academicoApi';
import { listarLeccionacao, minhasDisciplinas } from '@/lib/disciplinasApi';
import { alunosDaTurma } from '@/lib/notasApi';
import {
  ESTADOS_FALTA, TIPOS_FALTA, decidirJustificacao, guardarChamada, hoje, listarFaltas, marcasIniciais, mensagemAssiduidade,
  pedirJustificacao, resumirFaltas, validarChamada, validarJustificacao,
} from '@/lib/assiduidadeApi';

const campo = 'rounded-md border border-input bg-background px-2 py-2 text-sm';
const dataCurta = (d) => {
  const [a, m, dia] = String(d).split('-').map(Number);
  return new Date(a, m - 1, dia).toLocaleDateString('pt-PT', { weekday: 'short', day: 'numeric', month: 'short' });
};
const COR_ESTADO = {
  por_justificar: 'bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-200',
  pedida: 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-200',
  justificada: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200',
  recusada: 'bg-muted text-muted-foreground',
};
const Estado = ({ estado }) => (
  <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${COR_ESTADO[estado] || ''}`} data-estado={estado}>{ESTADOS_FALTA[estado] || estado}</span>
);

/** Carrega quando a chave muda; enquanto não é a da chave actual, devolve o vazio. */
function useCarga(carregar, chave, vazio) {
  const [estado, setEstado] = useState({ chave: null, dados: vazio, erro: '' });
  useEffect(() => {
    if (!chave) return undefined;
    let vivo = true;
    carregar()
      .then((dados) => { if (vivo) setEstado({ chave, dados, erro: '' }); })
      .catch((err) => { if (vivo) setEstado({ chave, dados: vazio, erro: mensagemAssiduidade(err) }); });
    return () => { vivo = false; };
  }, [carregar, chave]); // eslint-disable-line react-hooks/exhaustive-deps
  return estado.chave === chave ? { ...estado, pronto: true } : { dados: vazio, erro: '', pronto: false };
}

// ---------------------------------------------------------------------------------------------------
// A chamada

const BOTOES = [
  { marca: 'presente', rot: 'P', nome: 'Presente', activo: 'bg-emerald-600 text-white border-emerald-600' },
  { marca: 'falta', rot: 'F', nome: 'Falta', activo: 'bg-rose-600 text-white border-rose-600' },
  { marca: 'atraso', rot: 'A', nome: 'Atraso', activo: 'bg-amber-500 text-white border-amber-500' },
];

function Chamada({ escolaId, userId, anoId, euDireccao }) {
  const dataDeHoje = hoje();
  const [aula, setAula] = useState({ leccionacaoId: '', data: dataDeHoje, tempo: '1' });
  const [marcas, setMarcas] = useState({});
  const [versao, setVersao] = useState(0);
  const [aGravar, setAGravar] = useState(false);

  const carregarLec = useCallback(async () => {
    const l = euDireccao ? await listarLeccionacao(escolaId, anoId) : await minhasDisciplinas(userId, escolaId);
    return l.filter((x) => x.turmas?.ano_lectivo_id === anoId)
      .sort((a, b) => `${a.turmas?.nome}${a.disciplinas?.nome}`.localeCompare(`${b.turmas?.nome}${b.disciplinas?.nome}`, 'pt', { numeric: true }));
  }, [escolaId, userId, anoId, euDireccao]);
  const lec = useCarga(carregarLec, anoId ? `${escolaId}|${userId}|${anoId}` : null, []);
  const leccionacaoId = aula.leccionacaoId || lec.dados[0]?.id || '';
  const escolhida = lec.dados.find((l) => l.id === leccionacaoId);

  const invalida = validarChamada({ ...aula, leccionacaoId }, dataDeHoje);
  const chaveAula = escolhida && !invalida ? `${leccionacaoId}|${aula.data}|${aula.tempo}|${versao}` : null;
  const carregarAula = useCallback(async () => {
    const [alunos, faltas] = await Promise.all([
      alunosDaTurma(escolaId, escolhida.turma_id),
      listarFaltas(escolaId, { leccionacaoId, data: aula.data, tempo: aula.tempo }),
    ]);
    return { alunos, faltas };
  }, [escolaId, escolhida?.turma_id, leccionacaoId, aula.data, aula.tempo]);
  const dadosAula = useCarga(carregarAula, chaveAula, { alunos: [], faltas: [] });

  useEffect(() => {
    if (dadosAula.pronto) setMarcas(marcasIniciais(dadosAula.dados.alunos, dadosAula.dados.faltas));
  }, [dadosAula.pronto, dadosAula.dados]);

  if (!lec.pronto) return <p className="text-sm text-muted-foreground" aria-busy="true">A carregar as suas aulas…</p>;
  if (!lec.dados.length) return <p className="text-sm text-muted-foreground">Não tem disciplinas atribuídas neste ano lectivo.</p>;

  const { alunos, faltas } = dadosAula.dados;
  const conta = (m) => alunos.filter((a) => (marcas[a.id] || 'presente') === m).length;
  const porAluno = new Map(faltas.map((f) => [f.aluno_id, f]));

  const gravar = async () => {
    setAGravar(true);
    try {
      const r = await guardarChamada(escolaId, { leccionacaoId, data: aula.data, tempo: aula.tempo }, marcas, faltas);
      const partes = [r.marcadas && `${r.marcadas} marcada(s)`, r.mudadas && `${r.mudadas} mudada(s)`, r.tiradas && `${r.tiradas} tirada(s)`].filter(Boolean);
      toast.success(partes.length ? `Chamada gravada: ${partes.join(', ')}.` : 'Chamada gravada, sem mudanças.');
      if (r.presas.length) toast.message('Há faltas com justificação pedida ou decidida que já não se tiram aqui.');
      setVersao((v) => v + 1);
    } catch (err) { toast.error(mensagemAssiduidade(err)); } finally { setAGravar(false); }
  };

  return (
    <section aria-label="Chamada" className="space-y-4 rounded-2xl border bg-background p-4 shadow-sm">
      <div className="flex flex-wrap items-end gap-2">
        <h3 className="mr-auto flex items-center gap-2 font-semibold"><ClipboardCheck className="h-5 w-5 text-primary" aria-hidden="true" /> Chamada</h3>
        <select aria-label="Aula" className={campo} value={leccionacaoId} onChange={(e) => setAula({ ...aula, leccionacaoId: e.target.value })}>
          {lec.dados.map((l) => <option key={l.id} value={l.id}>{l.turmas?.nome} · {l.disciplinas?.nome}</option>)}
        </select>
        <Input type="date" aria-label="Data da aula" className="w-auto" max={dataDeHoje} value={aula.data}
          onChange={(e) => setAula({ ...aula, data: e.target.value })} />
        <select aria-label="Tempo" className={campo} value={aula.tempo} onChange={(e) => setAula({ ...aula, tempo: e.target.value })}>
          {Array.from({ length: 12 }, (_, i) => <option key={i + 1} value={i + 1}>{i + 1}.º tempo</option>)}
        </select>
      </div>

      {invalida && <p role="alert" className="text-sm text-destructive">{invalida}</p>}
      {dadosAula.erro && <p role="alert" className="text-sm text-destructive">{dadosAula.erro}</p>}
      {chaveAula && !dadosAula.pronto && <p className="text-sm text-muted-foreground" aria-busy="true">A carregar a turma…</p>}

      {dadosAula.pronto && (
        <>
          <div className="grid grid-cols-3 gap-2 text-center" aria-label="Resumo da chamada">
            {[['presente', 'Presentes', 'text-emerald-600'], ['falta', 'Faltas', 'text-rose-600'], ['atraso', 'Atrasos', 'text-amber-600']].map(([m, rot, cor]) => (
              <div key={m} className="rounded-xl bg-muted/40 p-2" data-total={m}>
                <p className={`text-2xl font-bold tabular-nums ${cor}`}>{conta(m)}</p>
                <p className="text-xs text-muted-foreground">{rot}</p>
              </div>
            ))}
          </div>
          {!alunos.length
            ? <p className="text-sm text-muted-foreground">Esta turma não tem alunos matriculados.</p>
            : (
              <ul className="divide-y rounded-xl border" aria-label="Alunos da chamada">
                {alunos.map((a) => {
                  const f = porAluno.get(a.id);
                  return (
                    <li key={a.id} className="flex items-center gap-3 px-3 py-2" data-chamada-aluno={a.nome} data-marca={marcas[a.id] || 'presente'}>
                      <span className="w-6 text-right text-xs tabular-nums text-muted-foreground">{a.numero_na_turma ?? ''}</span>
                      <span className="min-w-0 flex-1 truncate">{a.nome}</span>
                      {f && f.estado !== 'por_justificar' && <Estado estado={f.estado} />}
                      <div className="flex gap-1" role="group" aria-label={`Marca de ${a.nome}`}>
                        {BOTOES.map((b) => {
                          const activo = (marcas[a.id] || 'presente') === b.marca;
                          return (
                            <button key={b.marca} type="button" aria-pressed={activo} aria-label={`${b.nome}: ${a.nome}`} title={b.nome}
                              onClick={() => setMarcas({ ...marcas, [a.id]: b.marca })}
                              className={`h-8 w-8 rounded-lg border text-sm font-semibold transition ${activo ? b.activo : 'bg-background text-muted-foreground hover:bg-muted'}`}>
                              {b.rot}
                            </button>
                          );
                        })}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" onClick={() => setMarcas(Object.fromEntries(alunos.map((a) => [a.id, 'presente'])))}>
              <Check className="mr-1 h-4 w-4" aria-hidden="true" /> Todos presentes
            </Button>
            <Button size="sm" className="ml-auto" onClick={gravar} disabled={aGravar || !alunos.length}>
              {aGravar ? 'A gravar…' : 'Gravar chamada'}
            </Button>
          </div>
        </>
      )}
    </section>
  );
}

// ---------------------------------------------------------------------------------------------------
// A fila de justificações (director de turma, secretaria, direcção)

function Justificacoes({ escolaId, turmasQueDirijo, todas }) {
  const [versao, setVersao] = useState(0);
  const [notas, setNotas] = useState({});
  const carregar = useCallback(() => listarFaltas(escolaId, { estados: ['pedida'] }), [escolaId]);
  const fila = useCarga(carregar, `${escolaId}|${versao}`, []);
  const pedidas = todas ? fila.dados : fila.dados.filter((f) => turmasQueDirijo.includes(f.turma_disciplinas?.turma_id));

  const decidir = async (f, aceite) => {
    try {
      await decidirJustificacao(f.id, aceite, notas[f.id]);
      toast.success(aceite ? 'Falta justificada.' : 'Justificação recusada.');
      setVersao((v) => v + 1);
    } catch (err) { toast.error(mensagemAssiduidade(err)); }
  };

  return (
    <section aria-label="Justificações por decidir" className="space-y-3 rounded-2xl border bg-background p-4 shadow-sm">
      <h3 className="flex items-center gap-2 font-semibold">
        <Inbox className="h-5 w-5 text-primary" aria-hidden="true" /> Justificações por decidir
        {pedidas.length > 0 && <span className="rounded-full bg-amber-500 px-2 text-xs font-semibold text-white" data-pendentes={pedidas.length}>{pedidas.length}</span>}
      </h3>
      {fila.erro && <p role="alert" className="text-sm text-destructive">{fila.erro}</p>}
      {fila.pronto && !pedidas.length && <p className="text-sm text-muted-foreground">Nenhuma justificação à espera. Tudo em dia.</p>}
      <ul className="space-y-2">
        {pedidas.map((f) => (
          <li key={f.id} className="space-y-2 rounded-xl border p-3" data-justificacao={f.alunos?.nome}>
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <span className="font-medium">{f.alunos?.nome}</span>
              <span className="text-muted-foreground">
                {f.turma_disciplinas?.turmas?.nome} · {f.turma_disciplinas?.disciplinas?.nome} · {dataCurta(f.data)}, {f.tempo}.º tempo · {TIPOS_FALTA[f.tipo]}
              </span>
            </div>
            <p className="flex gap-2 rounded-lg bg-muted/40 p-2 text-sm"><MessageSquareText className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />{f.justificacao}</p>
            <div className="flex flex-wrap gap-2">
              <Input className="min-w-[12rem] flex-1" aria-label={`Nota para ${f.alunos?.nome}`} placeholder="Nota para a família (opcional)" maxLength={300}
                value={notas[f.id] || ''} onChange={(e) => setNotas({ ...notas, [f.id]: e.target.value })} />
              <Button size="sm" onClick={() => decidir(f, true)}><CheckCircle2 className="mr-1 h-4 w-4" aria-hidden="true" /> Aceitar</Button>
              <Button size="sm" variant="outline" onClick={() => decidir(f, false)}><XCircle className="mr-1 h-4 w-4" aria-hidden="true" /> Recusar</Button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

// ---------------------------------------------------------------------------------------------------
// As faltas do educando (família)

function PedirJustificacao({ falta, onPedida }) {
  const [aberto, setAberto] = useState(false);
  const [texto, setTexto] = useState(falta.justificacao || '');
  const [erro, setErro] = useState('');
  if (!aberto) {
    return (
      <Button size="sm" variant="outline" onClick={() => setAberto(true)}>
        {falta.estado === 'pedida' ? 'Mudar o motivo' : 'Pedir justificação'}
      </Button>
    );
  }
  const enviar = async (e) => {
    e.preventDefault();
    const inv = validarJustificacao(texto);
    if (inv) { setErro(inv); return; }
    try {
      await pedirJustificacao(falta.id, texto);
      toast.success('Pedido enviado à escola.');
      setAberto(false);
      onPedida();
    } catch (err) { setErro(mensagemAssiduidade(err)); }
  };
  return (
    <form onSubmit={enviar} className="w-full space-y-2" aria-label="Pedir justificação">
      <textarea aria-label="Motivo da falta" rows={2} maxLength={500} className={`${campo} w-full`} placeholder="Ex.: consulta médica (levo a declaração)"
        value={texto} onChange={(e) => setTexto(e.target.value)} />
      {erro && <p role="alert" className="text-sm text-destructive">{erro}</p>}
      <div className="flex gap-2">
        <Button type="submit" size="sm">Enviar pedido</Button>
        <Button type="button" size="sm" variant="ghost" onClick={() => setAberto(false)}>Cancelar</Button>
      </div>
    </form>
  );
}

function FaltasDoEducando({ aluno, faltas, onMudou }) {
  const leccionacoes = useMemo(() => {
    const m = new Map();
    for (const f of faltas) if (f.turma_disciplinas) m.set(f.turma_disciplina_id, { id: f.turma_disciplina_id, disciplinas: f.turma_disciplinas.disciplinas });
    return [...m.values()];
  }, [faltas]);
  const { linhas, total } = resumirFaltas(faltas, leccionacoes);
  return (
    <article className="space-y-4 rounded-2xl border bg-background p-4 shadow-sm" data-faltas-aluno={aluno.nome}>
      <header className="flex flex-wrap items-center gap-3">
        <span className="flex h-10 w-10 items-center justify-center rounded-full bg-primary/10 text-primary"><UserX className="h-5 w-5" aria-hidden="true" /></span>
        <div className="mr-auto">
          <p className="font-semibold">{aluno.nome}</p>
          <p className="text-xs text-muted-foreground">Assiduidade do ano</p>
        </div>
      </header>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {[['Faltas', total.faltas, 'text-rose-600', 'faltas'], ['Atrasos', total.atrasos, 'text-amber-600', 'atrasos'],
          ['Justificadas', total.justificadas, 'text-emerald-600', 'justificadas'], ['Por resolver', total.porResolver, 'text-foreground', 'por-resolver']].map(([rot, n, cor, k]) => (
          <div key={k} className="rounded-xl bg-muted/40 p-3" data-total-familia={k}>
            <p className={`text-2xl font-bold tabular-nums ${cor}`}>{n}</p>
            <p className="text-xs text-muted-foreground">{rot}</p>
          </div>
        ))}
      </div>
      {!faltas.length && <p className="flex items-center gap-2 text-sm text-emerald-700 dark:text-emerald-400"><CheckCircle2 className="h-4 w-4" aria-hidden="true" /> Sem faltas registadas. Excelente!</p>}
      {linhas.length > 0 && (
        <ul className="space-y-1" aria-label="Faltas por disciplina">
          {linhas.map((l) => (
            <li key={l.id} className="flex items-center gap-3 text-sm">
              <span className="w-40 truncate">{l.nome}</span>
              <span className="h-2 flex-1 overflow-hidden rounded-full bg-muted">
                <span className="block h-full rounded-full bg-rose-500" style={{ width: `${Math.min(100, (l.faltas / Math.max(1, linhas[0].faltas)) * 100)}%` }} />
              </span>
              <span className="w-24 text-right tabular-nums text-muted-foreground">{l.faltas} F · {l.atrasos} A</span>
            </li>
          ))}
        </ul>
      )}
      {faltas.length > 0 && (
        <ul className="divide-y rounded-xl border" aria-label={`Faltas de ${aluno.nome}`}>
          {faltas.map((f) => (
            <li key={f.id} className="flex flex-wrap items-center gap-2 p-3 text-sm" data-falta={`${f.data}|${f.tempo}`}>
              {f.tipo === 'atraso' ? <AlarmClock className="h-4 w-4 text-amber-600" aria-hidden="true" /> : <UserX className="h-4 w-4 text-rose-600" aria-hidden="true" />}
              <span className="font-medium">{f.turma_disciplinas?.disciplinas?.nome}</span>
              <span className="text-muted-foreground">{dataCurta(f.data)} · {f.tempo}.º tempo · {TIPOS_FALTA[f.tipo]}</span>
              <span className="ml-auto"><Estado estado={f.estado} /></span>
              {f.nota_da_escola && <p className="w-full text-xs text-muted-foreground">Nota da escola: {f.nota_da_escola}</p>}
              {['por_justificar', 'pedida'].includes(f.estado) && <PedirJustificacao falta={f} onPedida={onMudou} />}
            </li>
          ))}
        </ul>
      )}
    </article>
  );
}

function Familia({ escolaId }) {
  const [versao, setVersao] = useState(0);
  const carregar = useCallback(async () => {
    const alunos = await listarAlunos(escolaId, { limite: 20 });
    const faltas = alunos.length ? await listarFaltas(escolaId, { alunoIds: alunos.map((a) => a.id) }) : [];
    return { alunos, faltas };
  }, [escolaId]);
  const d = useCarga(carregar, `${escolaId}|${versao}`, { alunos: [], faltas: [] });
  if (!d.pronto) return <p className="text-sm text-muted-foreground" aria-busy="true">A carregar as faltas…</p>;
  if (d.erro) return <p role="alert" className="text-sm text-destructive">{d.erro}</p>;
  if (!d.dados.alunos.length) return <p className="text-sm text-muted-foreground">Ainda não há nenhum aluno ligado a esta conta.</p>;
  return (
    <div className="space-y-4">
      {d.dados.alunos.map((a) => (
        <FaltasDoEducando key={a.id} aluno={a} faltas={d.dados.faltas.filter((f) => f.aluno_id === a.id)} onMudou={() => setVersao((v) => v + 1)} />
      ))}
    </div>
  );
}

/**
 * lecciona: marca faltas. tratajustificacoes: direcção, gerir_alunos ou director de turma.
 * familia: encarregado ou aluno (vê as faltas e pede justificação).
 */
export default function Assiduidade({ escolaId, userId, anoId, lecciona, euDireccao, podeGerirAlunos, turmasQueDirijo = [], familia }) {
  if (!anoId) return <p className="text-sm text-muted-foreground">A escola ainda não abriu o ano lectivo.</p>;
  const decide = euDireccao || podeGerirAlunos || turmasQueDirijo.length > 0;
  return (
    <div className="space-y-5">
      {familia && <Familia escolaId={escolaId} />}
      {decide && <Justificacoes escolaId={escolaId} turmasQueDirijo={turmasQueDirijo} todas={euDireccao || podeGerirAlunos} />}
      {lecciona && <Chamada escolaId={escolaId} userId={userId} anoId={anoId} euDireccao={euDireccao} />}
    </div>
  );
}
