// Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Helmet } from 'react-helmet';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { BookOpen, GraduationCap, LayoutDashboard, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import Header from '@/components/Header.jsx';
import Footer from '@/components/Footer.jsx';
import ShoppingCart from '@/components/ShoppingCart.jsx';
import { DataTable, FormField, NativeSelect, Pill } from '@/components/admin/igreja/registryUi';
import { PedirMotivo, Separadores } from '@/components/admin/escola/escolaUi';
import Boletim from '@/components/escola/Boletim';
import GrelhaDeNotas from '@/components/escola/GrelhaDeNotas';
import HorarioSemanal from '@/components/escola/HorarioSemanal';
import Pauta from '@/components/escola/Pauta';
import RegistoDeAula from '@/components/escola/RegistoDeAula';
import { useDisciplinas } from '@/components/escola/useDisciplinas';
import { pageTitle } from '@/lib/brand';
import { useAuth } from '@/hooks/useAuth';
import { useToast } from '@/hooks/use-toast';
import {
  ESTADOS_DA_COBRANCA, ESTADOS_DE_PRESENCA, METODOS_DE_PAGAMENTO, PARENTESCOS, TURNOS, emFalta, hojeEmAngola, kz, resumoDaDivida,
} from '@/lib/escola';
import {
  alunosDaTurma, aulasDaTurma, boletim as lerBoletim, cobrancasDoAluno, horario as lerHorario, justificarFalta, minhaArea,
  pauta as lerPauta, recibosDoAluno, temAreaNaEscola, trimestres as lerTrimestres, turma as lerTurma,
} from '@/lib/escolaApi';

const Carregando = () => <div className="flex justify-center py-16"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>;
const Erro = ({ children }) => <p className="rounded-lg bg-destructive/10 p-3 text-sm text-destructive">{children}</p>;

/**
 * «A minha escola» (/escola): o aluno e o encarregado vêem as notas publicadas, as faltas, as propinas, os recibos e o
 * horário; o professor lança as notas e regista as aulas das suas turmas; o director de turma vê a pauta e justifica
 * faltas. A equipa da escola trabalha no painel. As regras estão na base de dados (migração gestao_escolar).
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
    if (area.professor) out.push({ id: 'professor', label: 'As minhas turmas' });
    if (area.aluno) out.push({ id: `aluno:${area.aluno.id}`, label: 'O meu percurso', aluno: area.aluno });
    for (const e of area.educandos || []) out.push({ id: `aluno:${e.id}`, label: e.nome.split(' ')[0], aluno: e, educando: true });
    return out;
  }, [area]);
  // Os avisos da escola abrem /escola?aluno=…&aba=propinas|notas: o educando certo, no separador certo.
  const [params] = useSearchParams();
  const alunoPedido = params.get('aluno') || '';
  const abaPedida = params.get('aba') || '';
  useEffect(() => {
    if (!perfis.length) return;
    const pedido = perfis.find((p) => p.id === `aluno:${alunoPedido}`);
    setQuem((agora) => (pedido ? pedido.id : perfis.some((p) => p.id === agora) ? agora : perfis[0].id));
  }, [perfis, alunoPedido]);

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
          <li>Encarregados e alunos: as notas de cada trimestre (quando a escola as publica), as faltas, as propinas, os recibos e o horário.</li>
          <li>Professores: as suas turmas, lançar MAC, NPP e NPT, registar as aulas e as faltas.</li>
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
        {perfis.length > 1 && (
          <div className="flex flex-wrap gap-2" role="tablist" aria-label="Quem">
            {perfis.map((p) => (
              <Button key={p.id} size="sm" variant={p.id === quem ? 'default' : 'outline'} onClick={() => setQuem(p.id)}>{p.label}</Button>
            ))}
          </div>
        )}
        {perfil?.id === 'professor' && <AreaDoProfessor professor={area.professor} ano={area.ano_lectivo} />}
        {perfil?.aluno && (
          <AreaDoAluno key={`${perfil.id}:${perfil.aluno.id === alunoPedido ? abaPedida : ''}`} aluno={perfil.aluno} educando={perfil.educando} abaInicial={perfil.aluno.id === alunoPedido ? abaPedida : ''} />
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

/** O aluno (ou o educando): boletim, propinas e recibos, horário. */
export function AreaDoAluno({ aluno, educando = false, abaInicial = '' }) {
  const [aba, setAba] = useState(['notas', 'propinas', 'horario'].includes(abaInicial) ? abaInicial : 'notas');
  const m = aluno.matricula;
  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-border p-4">
        <p className="flex items-center gap-2 text-lg font-semibold"><GraduationCap className="h-5 w-5 text-primary" />{aluno.nome}</p>
        <p className="text-sm text-muted-foreground">
          Processo {aluno.numero_processo}
          {m ? ` · ${m.classe} ${m.turma} · ${m.ano}` : ' · sem matrícula este ano'}
          {educando && aluno.parentesco ? ` · ${PARENTESCOS[aluno.parentesco] || ''}` : ''}
        </p>
      </div>
      <Separadores activo={aba} onChange={setAba} itens={[
        { id: 'notas', label: 'Notas e faltas' }, { id: 'propinas', label: 'Propinas' }, m && { id: 'horario', label: 'Horário' },
      ]} />
      {aba === 'notas' && (m ? <NotasDoAluno matriculaId={m.id} /> : <p className="text-sm text-muted-foreground">Ainda não há matrícula.</p>)}
      {aba === 'propinas' && <PropinasDoAluno alunoId={aluno.id} />}
      {aba === 'horario' && m && <HorarioDaTurma turmaId={m.turma_id} />}
    </div>
  );
}

function NotasDoAluno({ matriculaId }) {
  const [b, setB] = useState(null);
  const [erro, setErro] = useState('');
  useEffect(() => { lerBoletim(matriculaId).then(setB).catch((e) => setErro(e.message)); }, [matriculaId]);
  if (erro) return <Erro>{erro}</Erro>;
  if (!b) return <Carregando />;
  return (
    <div className="space-y-2">
      {!b.trimestres_publicados?.length && <p className="text-sm text-muted-foreground">A escola ainda não publicou as notas do 1.º trimestre.</p>}
      <Boletim boletim={b} />
    </div>
  );
}

function PropinasDoAluno({ alunoId }) {
  const [c, setC] = useState(null);
  const [r, setR] = useState([]);
  const [erro, setErro] = useState('');
  useEffect(() => {
    Promise.all([cobrancasDoAluno(alunoId), recibosDoAluno(alunoId)]).then(([x, y]) => { setC(x); setR(y); }).catch((e) => setErro(e.message));
  }, [alunoId]);
  const resumo = useMemo(() => resumoDaDivida(c || [], hojeEmAngola()), [c]);
  if (erro) return <Erro>{erro}</Erro>;
  if (!c) return <Carregando />;
  const abertas = c.filter((x) => x.estado === 'por_pagar' || x.estado === 'parcial');
  return (
    <div className="space-y-4">
      <div className={`rounded-2xl border p-4 ${resumo.vencido > 0 ? 'border-red-300 bg-red-50 dark:border-red-900 dark:bg-red-950/40' : 'border-border'}`}>
        <p className="text-sm text-muted-foreground">Em dívida</p>
        <p className="text-2xl font-bold tabular-nums">{kz(resumo.total)}</p>
        {resumo.vencido > 0
          ? <p className="text-sm text-red-700 dark:text-red-300">{kz(resumo.vencido)} já venceram. Pague na tesouraria da escola ou por transferência (leve o comprovativo).</p>
          : <p className="text-sm text-muted-foreground">Nada vencido. Obrigado!</p>}
      </div>
      <DataTable head={['Descrição', 'Vence', 'Valor', 'Em falta', 'Estado']} empty="Sem propinas por pagar.">
        {abertas.map((x) => (
          <tr key={x.id}>
            <td className="px-3 py-2">{x.descricao}</td>
            <td className="px-3 py-2 tabular-nums">{x.vencimento}</td>
            <td className="px-3 py-2 tabular-nums">{kz(x.valor)}</td>
            <td className="px-3 py-2 tabular-nums">{kz(emFalta(x))}</td>
            <td className="px-3 py-2"><Pill tone={ESTADOS_DA_COBRANCA[x.estado]?.tone}>{ESTADOS_DA_COBRANCA[x.estado]?.label}</Pill></td>
          </tr>
        ))}
      </DataTable>
      {r.length > 0 && (
        <div>
          <p className="mb-2 text-sm font-semibold">Recibos</p>
          <DataTable head={['Recibo', 'Data', 'Forma', 'Valor']}>
            {r.map((x) => (
              <tr key={x.id} className={x.anulado ? 'opacity-60' : ''}>
                <td className="px-3 py-2 tabular-nums">{x.recibo} {x.anulado && <Pill tone="red">Anulado</Pill>}</td>
                <td className="px-3 py-2 tabular-nums">{new Date(x.recebido_em).toLocaleDateString('pt-AO', { timeZone: 'Africa/Luanda' })}</td>
                <td className="px-3 py-2">{METODOS_DE_PAGAMENTO[x.metodo]}</td>
                <td className="px-3 py-2 tabular-nums">{kz(x.valor)}</td>
              </tr>
            ))}
          </DataTable>
        </div>
      )}
    </div>
  );
}

function HorarioDaTurma({ turmaId }) {
  const [h, setH] = useState(null);
  const [erro, setErro] = useState('');
  useEffect(() => { lerHorario(turmaId).then(setH).catch((e) => setErro(e.message)); }, [turmaId]);
  if (erro) return <Erro>{erro}</Erro>;
  if (!h) return <Carregando />;
  return <HorarioSemanal horario={h} />;
}

/** O professor: as suas turmas e disciplinas; em cada uma, lançar notas, registar aulas e ver a pauta. */
export function AreaDoProfessor({ professor, ano }) {
  const aulas = professor.aulas || [];
  const direccao = professor.direccao_de_turma || [];
  const opcoes = [
    ...aulas.map((a) => ({ id: `${a.turma_id}:${a.disciplina_id}`, turmaId: a.turma_id, disciplinaId: a.disciplina_id, label: `${a.classe} ${a.turma} · ${a.disciplina}`, turno: a.turno })),
    ...direccao.filter((d) => !aulas.some((a) => a.turma_id === d.turma_id)).map((d) => ({ id: `${d.turma_id}:`, turmaId: d.turma_id, disciplinaId: null, label: `${d.classe} ${d.turma} · direcção de turma` })),
  ];
  const [escolha, setEscolha] = useState(opcoes[0]?.id || '');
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
          director={direccao.some((d) => d.turma_id === atual.turmaId)} />
      )}
    </div>
  );
}

function TurmaDoProfessor({ turmaId, disciplinaId, director }) {
  const [turma, setTurma] = useState(null);
  const [tris, setTris] = useState([]);
  const [erro, setErro] = useState('');
  const [aba, setAba] = useState(disciplinaId ? 'notas' : 'pauta');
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
        disciplinaId && { id: 'notas', label: 'Lançar notas' },
        disciplinaId && { id: 'aula', label: 'Registar aula' },
        { id: 'pauta', label: 'Pauta' },
        director && { id: 'faltas', label: 'Faltas da turma' },
        { id: 'horario', label: 'Horário' },
      ]} />
      {aba === 'notas' && disciplinaId && <NotasDoProfessor turma={turma} disciplinaId={disciplinaId} trimestres={tris} />}
      {aba === 'aula' && disciplinaId && <AulaDoProfessor turma={turma} disciplinaId={disciplinaId} />}
      {aba === 'pauta' && <PautaDoProfessor turmaId={turma.id} />}
      {aba === 'faltas' && director && <FaltasDaTurma turma={turma} />}
      {aba === 'horario' && <HorarioDaTurma turmaId={turma.id} />}
    </div>
  );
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
  const tri = trimestres.find((t) => String(t.numero) === (periodo === 'exame' ? '3' : periodo));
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
          </NativeSelect>
        </FormField>
      </div>
      {fechado && <p className="rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-200">Este trimestre está fechado: as notas já não se mudam.</p>}
      <GrelhaDeNotas key={`${disc.id}-${periodo}`} turma={turma} disciplina={disc} periodo={periodo === 'exame' ? 'exame' : Number(periodo)} podeLancar={!fechado} />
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

/** O director de turma: as faltas da turma, para as justificar. */
function FaltasDaTurma({ turma }) {
  const { toast } = useToast();
  const [aulas, setAulas] = useState(null);
  const [alunos, setAlunos] = useState([]);
  const [pedido, setPedido] = useState(null);
  const ler = useCallback(async () => {
    const [a, l] = await Promise.all([aulasDaTurma(turma.id, { limite: 100 }), alunosDaTurma(turma.id)]);
    setAulas(a);
    setAlunos(l);
  }, [turma.id]);
  useEffect(() => { ler().catch(() => setAulas([])); }, [ler]);
  const nomeDe = useMemo(() => new Map(alunos.map((a) => [a.matricula_id, a.nome])), [alunos]);
  if (!aulas) return <Carregando />;
  const faltas = aulas.flatMap((a) => (a.presencas || []).filter((p) => p.estado !== 'presente').map((p) => ({ ...p, aula: a })));
  return (
    <div>
      <DataTable head={['Aluno', 'Dia', 'Disciplina', 'Estado', '']} empty="Sem faltas nas últimas aulas.">
        {faltas.map((f) => (
          <tr key={`${f.aula.id}-${f.matricula_id}`}>
            <td className="px-3 py-2">{nomeDe.get(f.matricula_id) || 'Aluno'}</td>
            <td className="px-3 py-2 tabular-nums">{f.aula.data} · {f.aula.tempo}.º</td>
            <td className="px-3 py-2">{f.aula.disciplina?.nome}</td>
            <td className="px-3 py-2">
              <Pill tone={ESTADOS_DE_PRESENCA[f.estado]?.tone}>{ESTADOS_DE_PRESENCA[f.estado]?.label}</Pill>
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
