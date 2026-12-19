// REDE — notas: o professor lança as da sua disciplina; a pauta da turma para quem a acompanha.
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Lock, LockOpen, Plus } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { listarLeccionacao } from '@/lib/disciplinasApi';
import {
  ESCALAS, TIPOS_AVALIACAO, alunosDaTurma, apagarAvaliacao, calcularPauta, criarAvaliacao, criarTrimestres, fecharPeriodo,
  guardarNotas, lerNota, listarAvaliacoes, listarNotas, listarPeriodos, mediaPonderada, mensagemNotas, positiva,
  publicarAvaliacao, validarAvaliacao,
} from '@/lib/notasApi';

const campo = 'rounded-md border border-input bg-background px-2 py-2 text-sm';
const mostrar = (m) => (m === null || m === undefined ? '—' : String(m).replace('.', ','));
const textoDaNota = (n) => (!n ? '' : n.falta ? 'F' : String(Number(n.valor)).replace('.', ','));

/** Carrega quando a chave muda; enquanto não é a da chave actual, devolve o vazio. */
function useCarga(carregar, chave, vazio) {
  const [estado, setEstado] = useState({ chave: null, dados: vazio, erro: '' });
  useEffect(() => {
    if (!chave) return undefined;
    let vivo = true;
    carregar()
      .then((dados) => { if (vivo) setEstado({ chave, dados, erro: '' }); })
      .catch((err) => { if (vivo) setEstado({ chave, dados: vazio, erro: mensagemNotas(err) }); });
    return () => { vivo = false; };
  }, [carregar, chave]); // eslint-disable-line react-hooks/exhaustive-deps
  return estado.chave === chave ? { ...estado, pronto: true } : { dados: vazio, erro: '', pronto: false };
}

function Periodos({ periodos, periodoId, onPeriodo, podeGerir, onCriarTrimestres, onFechar }) {
  if (!periodos.length) {
    return (
      <div className="rounded-xl border bg-background p-4 text-sm">
        <p>Este ano lectivo ainda não tem períodos.</p>
        {podeGerir
          ? <Button className="mt-2" size="sm" onClick={onCriarTrimestres}>Criar os três trimestres</Button>
          : <p className="text-muted-foreground">A direcção cria-os.</p>}
      </div>
    );
  }
  const actual = periodos.find((p) => p.id === periodoId);
  return (
    <div className="flex flex-wrap items-center gap-2">
      <select aria-label="Período" className={campo} value={periodoId || ''} onChange={(e) => onPeriodo(e.target.value)}>
        {periodos.map((p) => <option key={p.id} value={p.id}>{p.nome}{p.fechado ? ' (fechado)' : ''}</option>)}
      </select>
      {actual && podeGerir && (
        <Button size="sm" variant="outline" onClick={() => onFechar(actual)}>
          {actual.fechado
            ? <><LockOpen className="mr-1 h-4 w-4" aria-hidden="true" /> Reabrir período</>
            : <><Lock className="mr-1 h-4 w-4" aria-hidden="true" /> Fechar período</>}
        </Button>
      )}
      {actual?.fechado && <span className="text-xs text-muted-foreground">Fechado: as notas já não mudam.</span>}
    </div>
  );
}

function NovaAvaliacao({ escolaId, leccionacaoId, periodoId, onCriada }) {
  const vazio = { nome: '', tipo: 'teste', peso: '1', escala: '20', data: '' };
  const [form, setForm] = useState(vazio);
  const [erro, setErro] = useState('');
  const enviar = async (e) => {
    e.preventDefault();
    const inv = validarAvaliacao(form);
    if (inv) { setErro(inv); return; }
    try {
      await criarAvaliacao(escolaId, { leccionacaoId, periodoId, ...form, peso: String(form.peso).replace(',', '.') });
      toast.success('Avaliação criada.');
      setForm(vazio);
      setErro('');
      onCriada();
    } catch (err) { setErro(mensagemNotas(err)); }
  };
  return (
    <form onSubmit={enviar} aria-label="Nova avaliação" className="grid gap-2 rounded-xl border bg-background p-3 sm:grid-cols-6">
      <Input className="sm:col-span-2" aria-label="Nome da avaliação" placeholder="1.º teste" value={form.nome}
        onChange={(e) => setForm({ ...form, nome: e.target.value })} />
      <select aria-label="Tipo" className={campo} value={form.tipo} onChange={(e) => setForm({ ...form, tipo: e.target.value })}>
        {Object.entries(TIPOS_AVALIACAO).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
      </select>
      <Input aria-label="Peso" inputMode="decimal" value={form.peso} onChange={(e) => setForm({ ...form, peso: e.target.value })} />
      <select aria-label="Escala" className={campo} value={form.escala} onChange={(e) => setForm({ ...form, escala: e.target.value })}>
        {ESCALAS.map((n) => <option key={n} value={n}>0 a {n}</option>)}
      </select>
      <Button type="submit"><Plus className="mr-1 h-4 w-4" aria-hidden="true" /> Criar</Button>
      {erro && <p role="alert" className="text-sm text-destructive sm:col-span-6">{erro}</p>}
    </form>
  );
}

/** A grelha de uma disciplina numa turma: alunos × avaliações, com a média do período. */
function Lancamento({ escolaId, leccionacao, periodo, podeLancar }) {
  const [versao, setVersao] = useState(0);
  const [escrito, setEscrito] = useState({});
  const [aGuardar, setAGuardar] = useState(false);
  const chave = leccionacao && periodo ? `${leccionacao.id}|${periodo.id}|${versao}` : null;
  const carga = useCarga(useCallback(async () => {
    const [alunos, avaliacoes] = await Promise.all([
      alunosDaTurma(escolaId, leccionacao.turma_id),
      listarAvaliacoes(escolaId, { leccionacaoIds: [leccionacao.id], periodoId: periodo.id }),
    ]);
    const notas = await listarNotas(escolaId, avaliacoes.map((a) => a.id));
    return { alunos, avaliacoes, notas };
  }, [escolaId, leccionacao, periodo]), chave, { alunos: [], avaliacoes: [], notas: [] });

  const { alunos, avaliacoes, notas } = carga.dados;
  const editavel = podeLancar && !periodo?.fechado;
  const recarregar = () => { setEscrito({}); setVersao((v) => v + 1); };
  const valorEscrito = (av, aluno) => escrito[av.id]?.[aluno.id]
    ?? textoDaNota(notas.find((n) => n.avaliacao_id === av.id && n.aluno_id === aluno.id));

  const guardar = async () => {
    setAGuardar(true);
    try {
      let total = 0;
      for (const av of avaliacoes) {
        if (!escrito[av.id]) continue;
        const { gravadas, apagadas } = await guardarNotas(escolaId, av, escrito[av.id], notas);
        total += gravadas + apagadas;
      }
      toast.success(total ? 'Notas guardadas.' : 'Não havia mudanças.');
      recarregar();
    } catch (err) {
      toast.error(mensagemNotas(err));
    } finally {
      setAGuardar(false);
    }
  };
  const mudar = async (fn, msg) => {
    try { await fn(); toast.success(msg); recarregar(); } catch (err) { toast.error(mensagemNotas(err)); }
  };

  if (!carga.pronto) return <p className="text-sm text-muted-foreground" aria-busy="true">A carregar…</p>;
  if (carga.erro) return <p role="alert" className="text-sm text-destructive">{carga.erro}</p>;
  const pendentes = Object.values(escrito).some((l) => Object.keys(l).length);
  const invalidas = avaliacoes.some((av) => Object.values(escrito[av.id] || {}).some((t) => lerNota(t, av.escala).erro));

  return (
    <div className="space-y-3">
      {editavel && <NovaAvaliacao escolaId={escolaId} leccionacaoId={leccionacao.id} periodoId={periodo.id} onCriada={recarregar} />}
      {!alunos.length && <p className="text-sm text-muted-foreground">Não há alunos matriculados nesta turma.</p>}
      {alunos.length > 0 && !avaliacoes.length && <p className="text-sm text-muted-foreground">Ainda não há avaliações neste período.</p>}
      {alunos.length > 0 && avaliacoes.length > 0 && (
        <div className="overflow-x-auto rounded-xl border bg-background">
          <table className="w-full text-sm" aria-label="Notas da turma">
            <thead>
              <tr className="border-b text-left">
                <th className="p-2">Aluno</th>
                {avaliacoes.map((av) => (
                  <th key={av.id} className="p-2 align-bottom" data-avaliacao={av.nome}>
                    <span className="block font-medium">{av.nome}</span>
                    <span className="block text-xs font-normal text-muted-foreground">
                      {TIPOS_AVALIACAO[av.tipo]} · peso {String(av.peso).replace('.', ',')} · 0–{av.escala}
                    </span>
                    {editavel ? (
                      <span className="mt-1 flex gap-1">
                        <Button size="sm" variant="ghost" className="h-7 px-2 text-xs"
                          onClick={() => mudar(() => publicarAvaliacao(av.id, !av.publicada), av.publicada ? 'Escondida das famílias.' : 'Publicada às famílias.')}>
                          {av.publicada ? 'Esconder' : 'Publicar'}
                        </Button>
                        <Button size="sm" variant="ghost" className="h-7 px-2 text-xs text-destructive"
                          onClick={() => { if (window.confirm(`Apagar ${av.nome} e as suas notas?`)) mudar(() => apagarAvaliacao(av.id), 'Avaliação apagada.'); }}>
                          Apagar
                        </Button>
                      </span>
                    ) : av.publicada && <span className="block text-xs font-normal text-muted-foreground">Publicada</span>}
                  </th>
                ))}
                <th className="p-2">Média</th>
              </tr>
            </thead>
            <tbody>
              {alunos.map((aluno) => {
                const media = mediaPonderada(avaliacoes, notas.filter((n) => n.aluno_id === aluno.id));
                return (
                  <tr key={aluno.id} className="border-b last:border-0" data-aluno-nota={aluno.nome}>
                    <td className="p-2">{aluno.numero_na_turma ? `${aluno.numero_na_turma}. ` : ''}{aluno.nome}</td>
                    {avaliacoes.map((av) => {
                      const texto = valorEscrito(av, aluno);
                      const erro = lerNota(texto, av.escala).erro;
                      return (
                        <td key={av.id} className="p-2">
                          {editavel ? (
                            <Input className={`w-20 ${erro ? 'border-destructive' : ''}`} inputMode="decimal" value={texto}
                              aria-label={`${av.nome} de ${aluno.nome}`} aria-invalid={!!erro} title={erro || 'F = faltou'}
                              onChange={(e) => setEscrito((s) => ({ ...s, [av.id]: { ...s[av.id], [aluno.id]: e.target.value } }))} />
                          ) : <span>{texto || '—'}</span>}
                        </td>
                      );
                    })}
                    <td className={`p-2 font-semibold ${media !== null && !positiva(media) ? 'text-destructive' : ''}`} data-media>{mostrar(media)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {editavel && avaliacoes.length > 0 && (
        <div className="flex items-center gap-3">
          <Button onClick={guardar} disabled={!pendentes || invalidas || aGuardar}>{aGuardar ? 'A guardar…' : 'Guardar notas'}</Button>
          <span className="text-xs text-muted-foreground">Escreva F para quem faltou. Apagar o número tira a nota.</span>
        </div>
      )}
    </div>
  );
}

/** A pauta: alunos × disciplinas, com a média do período em cada uma e a média geral. */
function Pauta({ escolaId, turma, periodo }) {
  const chave = turma && periodo ? `${turma.id}|${periodo.id}` : null;
  const carga = useCarga(useCallback(async () => {
    const [alunos, todas] = await Promise.all([alunosDaTurma(escolaId, turma.id), listarLeccionacao(escolaId, turma.ano_lectivo_id)]);
    const leccionacoes = todas.filter((l) => l.turma_id === turma.id)
      .sort((a, b) => String(a.disciplinas?.nome).localeCompare(String(b.disciplinas?.nome), 'pt'));
    const avaliacoes = await listarAvaliacoes(escolaId, { leccionacaoIds: leccionacoes.map((l) => l.id), periodoId: periodo.id });
    const notas = await listarNotas(escolaId, avaliacoes.map((a) => a.id));
    return { linhas: calcularPauta(alunos, leccionacoes, avaliacoes, notas), leccionacoes };
  }, [escolaId, turma, periodo]), chave, { linhas: [], leccionacoes: [] });

  if (!carga.pronto) return <p className="text-sm text-muted-foreground" aria-busy="true">A carregar…</p>;
  if (carga.erro) return <p role="alert" className="text-sm text-destructive">{carga.erro}</p>;
  const { linhas, leccionacoes } = carga.dados;
  if (!linhas.length) return <p className="text-sm text-muted-foreground">Não há alunos matriculados nesta turma.</p>;
  return (
    <div className="overflow-x-auto rounded-xl border bg-background">
      <table className="w-full text-sm" aria-label={`Pauta da ${turma.nome}`}>
        <thead>
          <tr className="border-b text-left">
            <th className="p-2">Aluno</th>
            {leccionacoes.map((l) => <th key={l.id} className="p-2">{l.disciplinas?.sigla || l.disciplinas?.nome}</th>)}
            <th className="p-2">Média</th>
            <th className="p-2">Negativas</th>
          </tr>
        </thead>
        <tbody>
          {linhas.map(({ aluno, medias, geral, negativas }) => (
            <tr key={aluno.id} className="border-b last:border-0" data-pauta={aluno.nome}>
              <td className="p-2">{aluno.numero_na_turma ? `${aluno.numero_na_turma}. ` : ''}{aluno.nome}</td>
              {leccionacoes.map((l) => (
                <td key={l.id} className={`p-2 ${medias[l.id] !== null && !positiva(medias[l.id]) ? 'text-destructive' : ''}`}>{mostrar(medias[l.id])}</td>
              ))}
              <td className={`p-2 font-semibold ${geral !== null && !positiva(geral) ? 'text-destructive' : ''}`}>{mostrar(geral)}</td>
              <td className="p-2">{negativas}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function Notas({ escolaId, userId, anoId, turmas, podeGerirTurmas, vePautas, euDireccao, temLancarNotas }) {
  const [versao, setVersao] = useState(0);
  const [periodoEscolhido, setPeriodo] = useState('');
  const [modo, setModo] = useState('lancar');
  const [leccionacaoId, setLeccionacaoId] = useState('');
  const [turmaId, setTurmaId] = useState('');

  const per = useCarga(useCallback(() => listarPeriodos(escolaId, anoId), [escolaId, anoId]),
    escolaId && anoId ? `${escolaId}|${anoId}|${versao}` : null, []);
  const lec = useCarga(useCallback(() => listarLeccionacao(escolaId, anoId), [escolaId, anoId]),
    escolaId && anoId ? `${escolaId}|${anoId}` : null, []);

  const periodos = per.dados;
  const periodo = periodos.find((p) => p.id === periodoEscolhido) || periodos.find((p) => !p.fechado) || periodos[0];
  const dirijo = useMemo(() => new Set(turmas.filter((t) => t.director_turma === userId).map((t) => t.id)), [turmas, userId]);
  // As disciplinas que a pessoa acompanha: todas com a pauta da escola; senão as suas e as das turmas que dirige.
  const minhas = lec.dados
    .filter((l) => vePautas || euDireccao || l.professor_id === userId || dirijo.has(l.turma_id))
    .sort((a, b) => `${a.turmas?.nome} ${a.disciplinas?.nome}`.localeCompare(`${b.turmas?.nome} ${b.disciplinas?.nome}`, 'pt', { numeric: true }));
  const leccionacao = minhas.find((l) => l.id === leccionacaoId) || minhas[0];
  const turmasDaPauta = turmas.filter((t) => vePautas || euDireccao || dirijo.has(t.id));
  const turma = turmasDaPauta.find((t) => t.id === turmaId) || turmasDaPauta[0];
  const podeLancar = !!leccionacao && (euDireccao || (temLancarNotas && leccionacao.professor_id === userId));

  const mudarPeriodo = async (fn, msg) => {
    try { await fn(); toast.success(msg); setVersao((v) => v + 1); } catch (err) { toast.error(mensagemNotas(err)); }
  };

  if (!anoId) return <p className="text-sm text-muted-foreground">Ainda não há ano lectivo.</p>;
  if (!per.pronto || !lec.pronto) return <p className="text-sm text-muted-foreground" aria-busy="true">A carregar…</p>;
  if (per.erro || lec.erro) return <p role="alert" className="text-sm text-destructive">{per.erro || lec.erro}</p>;

  return (
    <div className="space-y-4">
      <Periodos periodos={periodos} periodoId={periodo?.id} onPeriodo={setPeriodo} podeGerir={podeGerirTurmas}
        onCriarTrimestres={() => mudarPeriodo(() => criarTrimestres(escolaId, anoId), 'Trimestres criados.')}
        onFechar={(p) => mudarPeriodo(() => fecharPeriodo(p.id, !p.fechado), p.fechado ? 'Período reaberto.' : 'Período fechado.')} />

      {periodo && (
        <>
          {turmasDaPauta.length > 0 && (
            <div className="flex gap-2" role="group" aria-label="Ver">
              <Button size="sm" variant={modo === 'lancar' ? 'default' : 'outline'} onClick={() => setModo('lancar')}>Por disciplina</Button>
              <Button size="sm" variant={modo === 'pauta' ? 'default' : 'outline'} onClick={() => setModo('pauta')}>Pauta da turma</Button>
            </div>
          )}

          {modo === 'lancar' && (minhas.length ? (
            <>
              <select aria-label="Turma e disciplina" className={campo} value={leccionacao.id} onChange={(e) => setLeccionacaoId(e.target.value)}>
                {minhas.map((l) => <option key={l.id} value={l.id}>{l.turmas?.nome} · {l.disciplinas?.nome}</option>)}
              </select>
              <Lancamento key={`${leccionacao.id}|${periodo.id}`} escolaId={escolaId} leccionacao={leccionacao} periodo={periodo} podeLancar={podeLancar} />
            </>
          ) : <p className="text-sm text-muted-foreground">Não tem disciplinas atribuídas neste ano lectivo.</p>)}

          {modo === 'pauta' && turma && (
            <>
              <select aria-label="Turma da pauta" className={campo} value={turma.id} onChange={(e) => setTurmaId(e.target.value)}>
                {turmasDaPauta.map((t) => <option key={t.id} value={t.id}>{t.nome}</option>)}
              </select>
              <Pauta escolaId={escolaId} turma={turma} periodo={periodo} />
            </>
          )}
        </>
      )}
    </div>
  );
}
