// Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Helmet } from 'react-helmet';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { BookOpen, LayoutDashboard } from 'lucide-react';
import { Button } from '@/components/ui/button';
import Header from '@/components/Header.jsx';
import Footer from '@/components/Footer.jsx';
import ShoppingCart from '@/components/ShoppingCart.jsx';
import { DataTable, FormField, NativeSelect, Pill } from '@/components/admin/igreja/registryUi';
import { PedirMotivo, Separadores } from '@/components/admin/escola/escolaUi';
import GrelhaDeNotas from '@/components/escola/GrelhaDeNotas';
import LancarRecursos from '@/components/escola/LancarRecursos';
import Pauta from '@/components/escola/Pauta';
import RegistoDeAula from '@/components/escola/RegistoDeAula';
import { useDisciplinas } from '@/components/escola/useDisciplinas';
import PortalDoAluno from '@/components/escola/portal/PortalDoAluno';
import { Carregando, Erro, HorarioDaTurma } from '@/components/escola/portal/partes';
import SalaDeAula from '@/components/escola/sala/SalaDeAula';
import { pageTitle } from '@/lib/brand';
import { useAuth } from '@/hooks/useAuth';
import { useToast } from '@/hooks/use-toast';
import { ESTADOS_DE_PRESENCA, TURNOS } from '@/lib/escola';
import {
  alunosDaTurma, aulasDaTurma, justificarFalta, minhaArea, pauta as lerPauta, pedidosDeJustificacao, responderJustificacao,
  temAreaNaEscola, trimestres as lerTrimestres, turma as lerTurma,
} from '@/lib/escolaApi';
import { iniciais } from '@/lib/portalDaFamilia';
import { cn } from '@/lib/utils';

/**
 * «A minha escola» (/escola). O aluno e o encarregado têm o portal do aluno (Fase C, como o portal da família do
 * PowerSchool): o resumo, a sala de aula (Fase D, como o Google Classroom: os trabalhos, os materiais e os avisos da
 * turma, com as entregas), as notas publicadas, as faltas com os pedidos de justificação, as propinas e os recibos, o
 * horário, o percurso e os professores. O professor publica na sala e corrige as entregas, lança as notas e regista as
 * aulas das suas turmas; o director de turma vê a pauta, justifica faltas e responde aos pedidos dos encarregados. A
 * equipa da escola trabalha no painel. As regras estão na base de dados (migrações gestao_escolar, portal_da_familia
 * e escola_sala_de_aula).
 */
export default function EscolaPage() {
  const { ready, isAuthed } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [area, setArea] = useState(undefined);
  const [erro, setErro] = useState('');
  const [quem, setQuem] = useState('');

  useEffect(() => {
    if (!ready || !isAuthed) return undefined;
    let vivo = true;
    minhaArea().then((a) => { if (vivo) setArea(a || null); }).catch((e) => { if (vivo) { setErro(e.message); setArea(null); } });
    return () => { vivo = false; };
  }, [ready, isAuthed]);

  const perfis = useMemo(() => {
    if (!area) return [];
    const out = [];
    const turmaDe = (a) => (a.matricula ? `${a.matricula.classe} ${a.matricula.turma}` : 'Sem matrícula este ano');
    if (area.professor) {
      const p = area.professor;
      const turmas = new Set([...(p.aulas || []), ...(p.direccao_de_turma || [])].map((t) => t.turma_id)).size;
      out.push({ id: 'professor', label: 'As minhas turmas', detalhe: turmas === 1 ? '1 turma' : `${turmas} turmas`, professor: true });
    }
    if (area.aluno) out.push({ id: `aluno:${area.aluno.id}`, label: area.aluno.nome.split(' ')[0], detalhe: `Eu · ${turmaDe(area.aluno)}`, aluno: area.aluno });
    for (const e of area.educandos || []) out.push({ id: `aluno:${e.id}`, label: e.nome.split(' ')[0], detalhe: turmaDe(e), aluno: e, educando: true });
    return out;
  }, [area]);
  // Os avisos da escola abrem /escola?aluno=…&aba=propinas|notas|faltas|sala (o educando certo, no separador certo) e, ao
  // director de turma, /escola?turma=…&aba=faltas (os pedidos de justificação dessa turma).
  const [params] = useSearchParams();
  const alunoPedido = params.get('aluno') || '';
  const turmaPedida = params.get('turma') || '';
  const abaPedida = params.get('aba') || '';
  useEffect(() => {
    if (!perfis.length) return;
    const pedido = perfis.find((p) => p.id === `aluno:${alunoPedido}`) || (turmaPedida ? perfis.find((p) => p.professor) : null);
    setQuem((agora) => (pedido ? pedido.id : perfis.some((p) => p.id === agora) ? agora : perfis[0].id));
  }, [perfis, alunoPedido, turmaPedida]);

  const equipa = area?.equipa && Object.values(area.equipa).some(Boolean);
  let corpo;
  if (!ready || (isAuthed && area === undefined)) {
    corpo = <Carregando />;
  } else if (!isAuthed) {
    corpo = (
      <div className="rounded-2xl border border-border p-6">
        <h1 className="mb-2 text-xl font-bold">A minha escola</h1>
        <p className="mb-4 text-muted-foreground">Alunos, encarregados de educação e professores: entre na sua conta para ver as notas, as faltas, as propinas e o horário.</p>
        <Button onClick={() => navigate(`/login?redirect=${encodeURIComponent(`/escola${location.search}`)}`)}>Entrar</Button>
      </div>
    );
  } else if (!temAreaNaEscola(area)) {
    corpo = (
      <div className="rounded-2xl border border-border p-6">
        <h1 className="mb-2 text-xl font-bold">Esta conta ainda não está ligada à escola</h1>
        {erro && <div className="mb-3"><Erro>{erro}</Erro></div>}
        <p className="mb-3 text-muted-foreground">
          Peça à secretaria da escola para ligar esta conta (pelo seu email) à ficha do aluno, do encarregado de educação ou do professor.
          Depois disso, aqui vê:
        </p>
        <ul className="list-disc space-y-1 pl-5 text-sm">
          <li>Encarregados e alunos: a sala de aula (trabalhos, materiais e avisos da turma), as notas de cada trimestre (quando a escola as publica), as faltas, as propinas, os recibos e o horário.</li>
          <li>Professores: as suas turmas, publicar e corrigir trabalhos na sala de aula, lançar MAC, NPP e NPT, registar as aulas e as faltas.</li>
        </ul>
        {equipa && <Button asChild variant="outline" className="mt-4"><Link to="/admin?tab=escola"><LayoutDashboard className="mr-2 h-4 w-4" />Abrir a gestão escolar no painel</Link></Button>}
      </div>
    );
  } else {
    const perfil = perfis.find((p) => p.id === quem);
    corpo = (
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h1 className="text-2xl font-bold">A minha escola</h1>
            {area.ano_lectivo && <p className="text-sm text-muted-foreground">Ano lectivo {area.ano_lectivo.nome}</p>}
          </div>
          {equipa && <Button asChild variant="outline" size="sm"><Link to="/admin?tab=escola"><LayoutDashboard className="mr-2 h-4 w-4" />Gestão escolar</Link></Button>}
        </div>
        {perfis.length > 1 && <Perfis perfis={perfis} quem={quem} onEscolher={setQuem} />}
        {perfil?.professor && (
          <AreaDoProfessor key={`professor:${turmaPedida}:${abaPedida}`} professor={area.professor} ano={area.ano_lectivo}
            turmaPedida={turmaPedida} abaPedida={abaPedida} />
        )}
        {perfil?.aluno && (
          <PortalDoAluno key={`${perfil.id}:${perfil.aluno.id === alunoPedido ? abaPedida : ''}`} aluno={perfil.aluno} educando={perfil.educando} abaInicial={perfil.aluno.id === alunoPedido ? abaPedida : ''} />
        )}
      </div>
    );
  }

  return (
    <>
      <Helmet><title>{pageTitle('A minha escola')}</title></Helmet>
      <Header pinned onCartOpen={() => setIsCartOpen(true)} />
      <ShoppingCart isCartOpen={isCartOpen} setIsCartOpen={setIsCartOpen} />
      <main className="bg-background">
        <section className="container mx-auto max-w-5xl px-4 py-8">{corpo}</section>
      </main>
      <Footer />
    </>
  );
}

/** Quem se vê: um cartão por educando (com as iniciais e a turma) e, ao professor, as suas turmas. */
function Perfis({ perfis, quem, onEscolher }) {
  return (
    <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3" role="tablist" aria-label="Quem">
      {perfis.map((p) => {
        const escolhido = p.id === quem;
        return (
          <button key={p.id} type="button" role="tab" aria-selected={escolhido} onClick={() => onEscolher(p.id)}
            className={cn('flex items-center gap-3 rounded-2xl border p-3 text-left transition-colors',
              escolhido ? 'border-primary bg-primary/5 ring-1 ring-primary' : 'border-border hover:border-primary/50 hover:bg-muted/40')}>
            <span aria-hidden="true" className={cn('flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-sm font-semibold',
              escolhido ? 'bg-escuro text-dourado' : 'bg-muted text-foreground')}>
              {p.professor ? <BookOpen className="h-5 w-5" /> : iniciais(p.aluno.nome)}
            </span>
            <span className="min-w-0">
              <span className="block truncate font-semibold">{p.label}</span>
              <span className="block truncate text-xs text-muted-foreground">{p.detalhe}</span>
            </span>
          </button>
        );
      })}
    </div>
  );
}

/** O professor: as suas turmas e disciplinas; em cada uma, a sala de aula, lançar notas, registar aulas e ver a pauta. */
export function AreaDoProfessor({ professor, ano, turmaPedida = '', abaPedida = '' }) {
  const aulas = professor.aulas || [];
  const direccao = professor.direccao_de_turma || [];
  const opcoes = [
    ...aulas.map((a) => ({ id: `${a.turma_id}:${a.disciplina_id}`, turmaId: a.turma_id, disciplinaId: a.disciplina_id, label: `${a.classe} ${a.turma} · ${a.disciplina}`, turno: a.turno })),
    ...direccao.filter((d) => !aulas.some((a) => a.turma_id === d.turma_id)).map((d) => ({ id: `${d.turma_id}:`, turmaId: d.turma_id, disciplinaId: null, label: `${d.classe} ${d.turma} · direcção de turma` })),
  ];
  // O aviso de um pedido de justificação abre a turma dele (e, em TurmaDoProfessor, as faltas da turma).
  const [escolha, setEscolha] = useState(((turmaPedida && opcoes.find((o) => o.turmaId === turmaPedida)) || opcoes[0])?.id || '');
  const atual = opcoes.find((o) => o.id === escolha);

  if (!opcoes.length) {
    return (
      <div className="rounded-2xl border border-border p-6 text-sm">
        <p className="font-semibold">Olá, {professor.nome.split(' ')[0]}.</p>
        <p className="mt-1 text-muted-foreground">Ainda não tem turmas atribuídas{ano ? ` em ${ano.nome}` : ''}. A área pedagógica atribui-as no painel.</p>
      </div>
    );
  }
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {opcoes.map((o) => (
          <Button key={o.id} size="sm" variant={o.id === escolha ? 'default' : 'outline'} onClick={() => setEscolha(o.id)}>
            <BookOpen className="mr-1.5 h-4 w-4" />{o.label}{o.turno ? ` · ${TURNOS[o.turno]}` : ''}
          </Button>
        ))}
      </div>
      {atual && (
        <TurmaDoProfessor key={atual.id} turmaId={atual.turmaId} disciplinaId={atual.disciplinaId}
          director={direccao.some((d) => d.turma_id === atual.turmaId)} abaInicial={atual.turmaId === turmaPedida ? abaPedida : ''} />
      )}
    </div>
  );
}

function TurmaDoProfessor({ turmaId, disciplinaId, director, abaInicial = '' }) {
  const [turma, setTurma] = useState(null);
  const [tris, setTris] = useState([]);
  const [erro, setErro] = useState('');
  const [aba, setAba] = useState(abaInicial === 'faltas' && director ? 'faltas'
    : ['sala', 'notas', 'aula', 'pauta', 'horario'].includes(abaInicial) && (disciplinaId || !['notas', 'aula'].includes(abaInicial)) ? abaInicial
      : disciplinaId ? 'sala' : 'pauta');
  useEffect(() => {
    // A turma e os trimestres chegam juntos: a grelha escolhe o trimestre aberto quando aparece, e com a turma sozinha
    // aparecia sem trimestres e ficava no 1.º (fechado a meio do ano).
    lerTurma(turmaId)
      .then(async (t) => {
        const ts = await lerTrimestres(t.ano_lectivo_id);
        setTris(ts);
        setTurma(t);
      })
      .catch((e) => setErro(e.message));
  }, [turmaId]);
  if (erro) return <Erro>{erro}</Erro>;
  if (!turma) return <Carregando />;
  return (
    <div>
      <Separadores activo={aba} onChange={setAba} itens={[
        { id: 'sala', label: 'Sala de aula' },
        disciplinaId && { id: 'notas', label: 'Lançar notas' },
        disciplinaId && { id: 'aula', label: 'Registar aula' },
        { id: 'pauta', label: 'Pauta' },
        director && { id: 'faltas', label: 'Faltas da turma' },
        { id: 'horario', label: 'Horário' },
      ]} />
      {aba === 'sala' && <SalaDoProfessor turma={turma} disciplinaId={disciplinaId} />}
      {aba === 'notas' && disciplinaId && <NotasDoProfessor turma={turma} disciplinaId={disciplinaId} trimestres={tris} />}
      {aba === 'aula' && disciplinaId && <AulaDoProfessor turma={turma} disciplinaId={disciplinaId} />}
      {aba === 'pauta' && <PautaDoProfessor turmaId={turma.id} />}
      {aba === 'faltas' && director && <FaltasDaTurma turma={turma} />}
      {aba === 'horario' && <HorarioDaTurma turmaId={turma.id} />}
    </div>
  );
}

/** A sala de aula da turma, aberta na disciplina do professor (o director de turma sem disciplina vê a turma toda). */
function SalaDoProfessor({ turma, disciplinaId }) {
  const discs = useDisciplinas(turma);
  if (!discs) return <Carregando />;
  return <SalaDeAula turmaId={turma.id} disciplinaId={disciplinaId} disciplinasDaTurma={discs} />;
}

/** A disciplina do professor nesta turma (o nome vem da atribuição): `undefined` enquanto lê, null se já não é dele. */
function useDisciplinaDaTurma(turma, disciplinaId) {
  const discs = useDisciplinas(turma);
  return discs ? discs.find((d) => d.id === disciplinaId) || null : undefined;
}

function NotasDoProfessor({ turma, disciplinaId, trimestres }) {
  const disc = useDisciplinaDaTurma(turma, disciplinaId);
  const aberto = trimestres.find((t) => t.estado === 'aberto');
  const [periodo, setPeriodo] = useState(String(aberto?.numero || 1));
  if (disc === undefined) return <Carregando />;
  if (!disc) return <Erro>Esta disciplina já não está atribuída a esta turma.</Erro>;
  const tri = trimestres.find((t) => String(t.numero) === (periodo === 'exame' || periodo === 'recurso' ? '3' : periodo));
  const fechado = tri?.estado === 'fechado';
  return (
    <div className="space-y-3">
      <div className="max-w-xs">
        <FormField label="Período">
          <NativeSelect value={periodo} onChange={setPeriodo}>
            {[1, 2, 3].map((n) => {
              const t = trimestres.find((x) => x.numero === n);
              return <option key={n} value={String(n)}>{n}.º trimestre{t?.estado === 'fechado' ? ' (fechado)' : ''}</option>;
            })}
            {disc.com_exame && <option value="exame">Exame</option>}
            {Number(turma.classe?.recurso_max ?? 2) > 0 && <option value="recurso">Exame de recurso</option>}
          </NativeSelect>
        </FormField>
      </div>
      {fechado && periodo !== 'recurso' && <p className="rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-200">Este trimestre está fechado: as notas já não se mudam.</p>}
      {disc && periodo === 'recurso' && <LancarRecursos key={`${disc.id}-recurso`} turma={turma} disciplina={disc} trimestre3={tri} />}
      {disc && periodo !== 'recurso' && <GrelhaDeNotas key={`${disc.id}-${periodo}`} turma={turma} disciplina={disc} periodo={periodo === 'exame' ? 'exame' : Number(periodo)} podeLancar={!fechado} />}
    </div>
  );
}

function AulaDoProfessor({ turma, disciplinaId }) {
  const disc = useDisciplinaDaTurma(turma, disciplinaId);
  const [volta, setVolta] = useState(0);
  if (disc === undefined) return <Carregando />;
  if (!disc) return <Erro>Esta disciplina já não está atribuída a esta turma.</Erro>;
  return (
    <div className="space-y-6">
      <RegistoDeAula turma={turma} disciplina={disc} onRegistada={() => setVolta((v) => v + 1)} />
      <UltimasAulas key={volta} turmaId={turma.id} disciplinaId={disc.id} />
    </div>
  );
}

function UltimasAulas({ turmaId, disciplinaId }) {
  const [aulas, setAulas] = useState(null);
  useEffect(() => { aulasDaTurma(turmaId, { limite: 30 }).then((a) => setAulas(a.filter((x) => x.disciplina_id === disciplinaId))).catch(() => setAulas([])); }, [turmaId, disciplinaId]);
  if (!aulas?.length) return null;
  return (
    <div>
      <p className="mb-2 text-sm font-semibold">Últimas aulas</p>
      <DataTable head={['Dia', 'Tempo', 'Sumário', 'Faltas']}>
        {aulas.map((a) => (
          <tr key={a.id}>
            <td className="px-3 py-2 tabular-nums">{a.data}</td>
            <td className="px-3 py-2">{a.tempo}.º</td>
            <td className="px-3 py-2 text-muted-foreground">{a.sumario}</td>
            <td className="px-3 py-2 tabular-nums">{(a.presencas || []).filter((p) => p.estado === 'falta' || p.estado === 'falta_justificada').length}</td>
          </tr>
        ))}
      </DataTable>
    </div>
  );
}

function PautaDoProfessor({ turmaId }) {
  const [periodo, setPeriodo] = useState('final');
  const [p, setP] = useState(null);
  const [erro, setErro] = useState('');
  useEffect(() => {
    setP(null);
    lerPauta(turmaId, periodo === 'final' ? null : Number(periodo)).then(setP).catch((e) => setErro(e.message));
  }, [turmaId, periodo]);
  return (
    <div className="space-y-3">
      <div className="max-w-xs">
        <FormField label="Pauta">
          <NativeSelect value={periodo} onChange={setPeriodo}>
            <option value="1">1.º trimestre</option><option value="2">2.º trimestre</option><option value="3">3.º trimestre</option>
            <option value="final">Final</option>
          </NativeSelect>
        </FormField>
      </div>
      {erro ? <Erro>{erro}</Erro> : p ? <Pauta pauta={p} /> : <Carregando />}
    </div>
  );
}

const chaveDaFalta = (x) => `${x.aula_id}:${x.matricula_id}`;
const diaDoPedido = (iso) => new Date(iso).toLocaleDateString('pt-AO', { timeZone: 'Africa/Luanda', day: '2-digit', month: '2-digit' });

/**
 * O director de turma: os pedidos de justificação dos encarregados (aceitar justifica a falta com o motivo; recusar
 * pede o porquê, que o encarregado vê) e as faltas da turma, para as justificar.
 */
function FaltasDaTurma({ turma }) {
  const { toast } = useToast();
  const [aulas, setAulas] = useState(null);
  const [alunos, setAlunos] = useState([]);
  const [pedidos, setPedidos] = useState([]);
  const [pedido, setPedido] = useState(null);
  const [aResponder, setAResponder] = useState('');
  const ler = useCallback(async () => {
    const [a, l] = await Promise.all([aulasDaTurma(turma.id, { limite: 100 }), alunosDaTurma(turma.id)]);
    const p = await pedidosDeJustificacao(l.map((x) => x.matricula_id)).catch(() => []);
    setAulas(a);
    setAlunos(l);
    setPedidos(p);
  }, [turma.id]);
  useEffect(() => { ler().catch(() => setAulas([])); }, [ler]);
  const nomeDe = useMemo(() => new Map(alunos.map((a) => [a.matricula_id, a.nome])), [alunos]);
  const comPedido = useMemo(() => new Set(pedidos.map(chaveDaFalta)), [pedidos]);
  if (!aulas) return <Carregando />;
  const faltas = aulas.flatMap((a) => (a.presencas || []).filter((p) => p.estado !== 'presente').map((p) => ({ ...p, aula_id: a.id, aula: a })));

  const aceitar = async (j) => {
    setAResponder(chaveDaFalta(j));
    try {
      await responderJustificacao(j.aula_id, j.matricula_id, true);
      toast({ title: 'Falta justificada', description: `O encarregado de ${nomeDe.get(j.matricula_id) || 'aluno'} recebe o aviso.` });
      await ler();
    } catch (e) {
      toast({ title: 'Não foi possível', description: e.message, variant: 'destructive' });
    } finally {
      setAResponder('');
    }
  };
  const recusar = (j) => setPedido({
    titulo: `Recusar a justificação de ${nomeDe.get(j.matricula_id) || 'aluno'}`,
    descricao: 'O encarregado vê a resposta em «A minha escola» e recebe um aviso. Pode pedir outra vez, com outro motivo.',
    rotulo: 'Porque recusa *',
    botao: 'Recusar',
    perigo: true,
    accao: async (resposta) => {
      try {
        await responderJustificacao(j.aula_id, j.matricula_id, false, resposta);
        toast({ title: 'Justificação recusada' });
        ler();
        return true;
      } catch (e) {
        toast({ title: 'Não foi possível', description: e.message, variant: 'destructive' });
        return null;
      }
    },
  });

  return (
    <div className="space-y-5">
      {pedidos.length > 0 && (
        <section aria-label="Pedidos de justificação" className="rounded-2xl border border-amber-300 bg-amber-50/60 p-4 dark:border-amber-900 dark:bg-amber-950/30">
          <h3 className="font-semibold">Pedidos de justificação</h3>
          <p className="mb-3 text-sm text-muted-foreground">Os encarregados pediram para justificar estas faltas. Aceitar justifica a falta com o motivo dado.</p>
          <ul className="space-y-2">
            {pedidos.map((j) => {
              const au = j.presenca?.aula;
              const nome = nomeDe.get(j.matricula_id) || 'Aluno';
              return (
                <li key={chaveDaFalta(j)} aria-label={`Pedido de ${nome}`} className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-border bg-background p-3">
                  <div className="min-w-0">
                    <p className="font-medium">{nome}</p>
                    <p className="text-sm text-muted-foreground">
                      {au ? `${au.data} · ${au.tempo}.º tempo · ${au.disciplina?.nome || ''}` : 'Aula'} · pedido a {diaDoPedido(j.pedido_em)}
                    </p>
                    <p className="mt-1 text-sm">«{j.texto}»</p>
                  </div>
                  <div className="flex gap-2">
                    <Button size="sm" disabled={!!aResponder} onClick={() => aceitar(j)}>{aResponder === chaveDaFalta(j) ? 'Um momento…' : 'Aceitar'}</Button>
                    <Button size="sm" variant="outline" disabled={!!aResponder} onClick={() => recusar(j)}>Recusar</Button>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      )}
      <DataTable head={['Aluno', 'Dia', 'Disciplina', 'Estado', '']} empty="Sem faltas nas últimas aulas.">
        {faltas.map((f) => (
          <tr key={chaveDaFalta(f)}>
            <td className="px-3 py-2">{nomeDe.get(f.matricula_id) || 'Aluno'}</td>
            <td className="px-3 py-2 tabular-nums">{f.aula.data} · {f.aula.tempo}.º</td>
            <td className="px-3 py-2">{f.aula.disciplina?.nome}</td>
            <td className="px-3 py-2">
              <Pill tone={ESTADOS_DE_PRESENCA[f.estado]?.tone}>{ESTADOS_DE_PRESENCA[f.estado]?.label}</Pill>
              {f.estado === 'falta' && comPedido.has(chaveDaFalta(f)) && <span className="ml-2"><Pill tone="amber">Pedido do encarregado</Pill></span>}
              {f.justificacao && <span className="ml-2 text-xs text-muted-foreground">{f.justificacao}</span>}
            </td>
            <td className="px-3 py-2 text-right">
              {f.estado === 'falta' && (
                <Button variant="ghost" size="sm" onClick={() => setPedido({
                  titulo: `Justificar a falta de ${nomeDe.get(f.matricula_id) || 'aluno'}`, rotulo: 'Justificação *', botao: 'Justificar',
                  accao: async (m) => {
                    try {
                      await justificarFalta(f.aula.id, f.matricula_id, m);
                      toast({ title: 'Falta justificada' });
                      ler();
                      return true;
                    } catch (e) {
                      toast({ title: 'Não foi possível', description: e.message, variant: 'destructive' });
                      return null;
                    }
                  },
                })}>Justificar</Button>
              )}
            </td>
          </tr>
        ))}
      </DataTable>
      <PedirMotivo pedido={pedido} onFechar={() => setPedido(null)} />
    </div>
  );
}
