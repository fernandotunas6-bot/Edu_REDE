// REDE — «A minha escola»: a escola da sessão e, para quem gere os membros, quem lá pertence.
import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { School, UserPlus } from 'lucide-react';
import { toast } from 'sonner';
import Header from '@/components/Header.jsx';
import Footer from '@/components/Footer.jsx';
import SeletorDeEscola from '@/components/SeletorDeEscola';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import Turmas from '@/components/escola/Turmas';
import Alunos from '@/components/escola/Alunos';
import Disciplinas from '@/components/escola/Disciplinas';
import MinhasTurmas from '@/components/escola/MinhasTurmas';
import Notas from '@/components/escola/Notas';
import Boletim from '@/components/escola/Boletim';
import Assiduidade from '@/components/escola/Assiduidade';
import Comunicados, { useComunicados } from '@/components/escola/Comunicados';
import { listarAnosLectivos, listarTurmas } from '@/lib/academicoApi';
import { useAuth } from '@/hooks/useAuth';
import { useEscola } from '@/hooks/useEscola';
import { sessionDecision } from '@/lib/authSession';
import { PAPEIS_ESCOLA, PERMISSOES_ESCOLA, permissoesDoPapel } from '@/lib/permissoesEscola';
import {
  actualizarMembro, adicionarMembro, listarMembros, mensagemDeErro, retirarMembro, validarNovoMembro,
} from '@/lib/escolaMembrosApi';

const NOVO = { email: '', papel: 'professor', permissoes: {} };

// Quem tem o separador dos alunos. A escola inteira abre-se a gerir_alunos, gerir_turmas, ver_pautas e
// gerir_propinas; com lancar_notas ou gerir_assiduidade, a RLS só devolve os alunos das turmas que a
// pessoa lecciona ou dirige (migração disciplinas_e_leccionacao).
const VEEM_ALUNOS = ['gerir_alunos', 'gerir_turmas', 'lancar_notas', 'ver_pautas', 'gerir_assiduidade', 'gerir_propinas'];

/** Os anos lectivos e as turmas do ano escolhido (o corrente, por omissão). */
function useAcademico(escolaId, versao) {
  const [anos, setAnos] = useState({ escolaId: null, lista: [] });
  const [anoEscolhido, setAnoEscolhido] = useState(null);
  const [turmas, setTurmas] = useState({ chave: null, lista: [] });

  useEffect(() => {
    if (!escolaId) return undefined;
    let vivo = true;
    listarAnosLectivos(escolaId)
      .then((lista) => { if (vivo) setAnos({ escolaId, lista }); })
      .catch(() => { if (vivo) setAnos({ escolaId, lista: [] }); });
    return () => { vivo = false; };
  }, [escolaId, versao]);

  const lista = anos.escolaId === escolaId ? anos.lista : [];
  const anoId = (lista.find((a) => a.id === anoEscolhido) || lista.find((a) => a.corrente) || lista[0])?.id || null;
  const chave = `${escolaId}|${anoId}|${versao}`;

  useEffect(() => {
    if (!escolaId || !anoId) return undefined;
    let vivo = true;
    listarTurmas(escolaId, anoId)
      .then((l) => { if (vivo) setTurmas({ chave, lista: l }); })
      .catch(() => { if (vivo) setTurmas({ chave, lista: [] }); });
    return () => { vivo = false; };
  }, [escolaId, anoId, versao, chave]);

  return { anos: lista, anoId, escolherAno: setAnoEscolhido, turmas: turmas.chave === chave ? turmas.lista : [] };
}

function NovoMembro({ escola, euDireccao, onAdicionado }) {
  const [form, setForm] = useState(NOVO);
  const [aEnviar, setAEnviar] = useState(false);
  const [erro, setErro] = useState('');
  const papeis = Object.entries(PAPEIS_ESCOLA).filter(([k]) => euDireccao || k !== 'direccao');
  const papel = PAPEIS_ESCOLA[form.papel];
  // Quem não é da direcção só pode dar as permissões que tem.
  const disponiveis = Object.entries(PERMISSOES_ESCOLA).filter(([k]) => euDireccao || escola.permissoes.includes(k));

  const enviar = async (e) => {
    e.preventDefault();
    const invalido = validarNovoMembro(form);
    if (invalido) { setErro(invalido); return; }
    setErro('');
    setAEnviar(true);
    try {
      await adicionarMembro({ escolaId: escola.id, ...form });
      toast.success('Membro acrescentado.');
      setForm(NOVO);
      onAdicionado();
    } catch (err) {
      setErro(mensagemDeErro(err));
    } finally {
      setAEnviar(false);
    }
  };

  return (
    <form onSubmit={enviar} className="space-y-3 rounded-xl border bg-background p-4" aria-label="Acrescentar membro">
      <h3 className="flex items-center gap-2 font-semibold"><UserPlus className="h-4 w-4" aria-hidden="true" /> Acrescentar membro</h3>
      <p className="text-sm text-muted-foreground">A pessoa tem de ter criado conta no site. Escreva o email com que entra.</p>
      <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
        <Input type="email" placeholder="email@exemplo.ao" aria-label="Email" value={form.email}
          onChange={(e) => setForm({ ...form, email: e.target.value })} />
        <select aria-label="Papel" className="rounded-md border border-input bg-background px-2 py-2 text-sm" value={form.papel}
          onChange={(e) => setForm({ ...form, papel: e.target.value, permissoes: {} })}>
          {papeis.map(([k, p]) => <option key={k} value={k}>{p.label}</option>)}
        </select>
      </div>
      {papel?.gestao && !papel.todas && (
        <fieldset className="grid gap-2 sm:grid-cols-2">
          <legend className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Permissões</legend>
          {disponiveis.map(([k, p]) => (
            <label key={k} className="flex items-start gap-2 text-sm">
              <Switch checked={!!form.permissoes[k]} aria-label={p.label}
                onCheckedChange={(v) => setForm({ ...form, permissoes: { ...form.permissoes, [k]: v } })} />
              <span>{p.label}</span>
            </label>
          ))}
        </fieldset>
      )}
      {papel?.todas && <p className="text-sm text-muted-foreground">A direcção tem todas as permissões desta escola.</p>}
      {!papel?.gestao && <p className="text-sm text-muted-foreground">Encarregados e alunos não têm permissões de gestão.</p>}
      {erro && <p role="alert" className="text-sm text-destructive">{erro}</p>}
      <Button type="submit" disabled={aEnviar}>{aEnviar ? 'A acrescentar…' : 'Acrescentar'}</Button>
    </form>
  );
}

function ListaDeMembros({ membros, euDireccao, onMudou }) {
  const mudar = async (fn, ok) => {
    try { await fn(); toast.success(ok); onMudou(); } catch (err) { toast.error(mensagemDeErro(err)); }
  };
  if (!membros.length) return <p className="text-sm text-muted-foreground">Ainda não há membros.</p>;
  return (
    <ul className="divide-y rounded-xl border bg-background" aria-label="Membros da escola">
      {membros.map((m) => {
        const intocavel = m.papel === 'direccao' && !euDireccao;
        const perms = permissoesDoPapel(m.papel, m.permissoes);
        return (
          <li key={m.id} className="flex flex-wrap items-center gap-3 p-3" data-membro={m.email}>
            <div className="min-w-0 flex-1">
              <p className="truncate font-medium">{m.nome || m.email}</p>
              <p className="truncate text-xs text-muted-foreground">
                {m.email} · {PAPEIS_ESCOLA[m.papel]?.label || m.papel}
                {!m.activo && ' · desactivado'}
              </p>
              {PAPEIS_ESCOLA[m.papel]?.gestao && !PAPEIS_ESCOLA[m.papel]?.todas && (
                <p className="text-xs text-muted-foreground">
                  {perms.length ? perms.map((k) => PERMISSOES_ESCOLA[k].label).join(', ') : 'Sem permissões'}
                </p>
              )}
            </div>
            {!intocavel && (
              <div className="flex gap-2">
                <Button size="sm" variant="outline"
                  onClick={() => mudar(() => actualizarMembro(m.id, { activo: !m.activo }), m.activo ? 'Membro desactivado.' : 'Membro activado.')}>
                  {m.activo ? 'Desactivar' : 'Activar'}
                </Button>
                <Button size="sm" variant="ghost" className="text-destructive"
                  onClick={() => { if (window.confirm(`Retirar ${m.nome || m.email} desta escola?`)) mudar(() => retirarMembro(m.id), 'Membro retirado.'); }}>
                  Retirar
                </Button>
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

export default function EscolaPage() {
  const navigate = useNavigate();
  const { ready, isAuthed, user } = useAuth();
  const { escola, estado, pode } = useEscola();
  const [membros, setMembros] = useState({ escolaId: null, lista: [], erro: '' });
  const [versao, setVersao] = useState(0);
  const access = sessionDecision({ ready, isAuthed });
  const gereMembros = pode('gerir_membros');
  const euDireccao = !!escola?.papeis?.includes('direccao');
  const veAlunos = VEEM_ALUNOS.some((k) => pode(k));
  const lecciona = !!escola?.papeis?.some((p) => p === 'professor' || p === 'direccao');
  // Só a equipa: encarregados e alunos não vêem o separador das disciplinas.
  const daEquipa = !!escola?.papeis?.some((p) => !['encarregado', 'aluno'].includes(p));
  const academico = useAcademico(escola?.id, versao);
  const vePautas = pode('ver_pautas') || pode('gerir_turmas');
  const familia = !!escola?.papeis?.some((p) => p === 'encarregado' || p === 'aluno');
  const turmasQueDirijo = academico.turmas.filter((t) => t.director_turma && t.director_turma === user?.id).map((t) => t.id);
  const mostraNotas = lecciona || vePautas || turmasQueDirijo.length > 0;
  const mostraAssiduidade = lecciona || familia || euDireccao || pode('gerir_alunos') || turmasQueDirijo.length > 0;
  const comunicados = useComunicados(estado === 'pronta' ? escola?.id : null, user?.id);

  useEffect(() => {
    if (access === 'login') navigate('/login', { state: { from: '/escola' } });
  }, [access, navigate]);

  useEffect(() => {
    if (!escola?.id || !gereMembros) return undefined;
    let vivo = true;
    listarMembros(escola.id)
      .then((lista) => { if (vivo) setMembros({ escolaId: escola.id, lista, erro: '' }); })
      .catch((err) => { if (vivo) setMembros({ escolaId: escola.id, lista: [], erro: mensagemDeErro(err) }); });
    return () => { vivo = false; };
  }, [escola?.id, gereMembros, versao]);

  const recarregar = useCallback(() => setVersao((v) => v + 1), []);
  const listaDaEscola = membros.escolaId === escola?.id ? membros : { lista: [], erro: '' };

  return (
    <div className="min-h-screen flex flex-col">
      <Header pinned />
      <main className="flex-1 bg-muted/20">
        <div className="container-custom max-w-5xl py-6 md:py-10 space-y-6">
          <div className="flex items-center gap-3">
            <School className="h-7 w-7 text-primary" aria-hidden="true" />
            <h1 className="text-2xl font-bold">A minha escola</h1>
          </div>

          {estado === 'a-carregar' && <p className="text-muted-foreground" aria-busy="true">A carregar…</p>}
          {estado === 'erro' && <p role="alert" className="text-destructive">Não foi possível carregar as suas escolas. Tente outra vez.</p>}
          {estado === 'sem-escola' && (
            <div className="rounded-xl border bg-background p-5">
              <p className="font-medium">Ainda não pertence a nenhuma escola.</p>
              <p className="mt-1 text-sm text-muted-foreground">
                Peça à secretaria ou à direcção da sua escola que o acrescente, com o email desta conta.
                {' '}<Link className="underline" to="/contact">Precisa de ajuda?</Link>
              </p>
            </div>
          )}

          {estado === 'pronta' && escola && (
            <>
              <div className="rounded-xl border bg-background p-5 space-y-2">
                <p className="text-lg font-semibold" data-escola-nome>{escola.nome}</p>
                <SeletorDeEscola className="text-muted-foreground" />
                <p className="text-sm text-muted-foreground">
                  O seu papel: {escola.papeis.map((p) => PAPEIS_ESCOLA[p]?.label || p).join(', ')}
                </p>
              </div>

              <Tabs defaultValue={familia && !veAlunos ? 'boletim' : veAlunos ? 'alunos' : 'turmas'} className="space-y-4">
                <TabsList className="h-auto flex-wrap">
                  {familia && <TabsTrigger value="boletim">Boletim</TabsTrigger>}
                  <TabsTrigger value="comunicados" className="gap-1.5">
                    Comunicados
                    {comunicados.porLer > 0 && (
                      <span className="rounded-full bg-primary px-1.5 text-[11px] font-semibold leading-5 text-primary-foreground" data-por-ler={comunicados.porLer}
                        aria-label={`${comunicados.porLer} por ler`}>{comunicados.porLer}</span>
                    )}
                  </TabsTrigger>
                  {mostraAssiduidade && <TabsTrigger value="assiduidade">Assiduidade</TabsTrigger>}
                  {veAlunos && <TabsTrigger value="alunos">Alunos</TabsTrigger>}
                  {lecciona && <TabsTrigger value="minhas">As minhas turmas</TabsTrigger>}
                  {mostraNotas && <TabsTrigger value="notas">Notas</TabsTrigger>}
                  <TabsTrigger value="turmas">Turmas</TabsTrigger>
                  {daEquipa && <TabsTrigger value="disciplinas">Disciplinas</TabsTrigger>}
                  {gereMembros && <TabsTrigger value="membros">Membros</TabsTrigger>}
                </TabsList>
                {familia && (
                  <TabsContent value="boletim">
                    <Boletim escolaId={escola.id} anoId={academico.anoId} />
                  </TabsContent>
                )}
                <TabsContent value="comunicados">
                  <Comunicados escolaId={escola.id} userId={user?.id} comunicados={comunicados} podeEnviar={pode('enviar_comunicados')}
                    lecciona={lecciona} euDireccao={euDireccao} turmas={academico.turmas} />
                </TabsContent>
                {mostraAssiduidade && (
                  <TabsContent value="assiduidade">
                    <Assiduidade escolaId={escola.id} userId={user?.id} anoId={academico.anoId} lecciona={lecciona} euDireccao={euDireccao}
                      podeGerirAlunos={pode('gerir_alunos')} turmasQueDirijo={turmasQueDirijo} familia={familia} />
                  </TabsContent>
                )}
                {veAlunos && (
                  <TabsContent value="alunos">
                    <Alunos escolaId={escola.id} anoId={academico.anoId} turmas={academico.turmas}
                      podeGerirAlunos={pode('gerir_alunos')} podeMatricular={pode('gerir_turmas')} versao={versao} onMudou={recarregar} />
                  </TabsContent>
                )}
                {mostraNotas && (
                  <TabsContent value="notas">
                    <Notas escolaId={escola.id} userId={user?.id} anoId={academico.anoId} turmas={academico.turmas}
                      podeGerirTurmas={pode('gerir_turmas')} vePautas={vePautas} euDireccao={euDireccao} temLancarNotas={pode('lancar_notas')} />
                  </TabsContent>
                )}
                <TabsContent value="turmas">
                  <Turmas escolaId={escola.id} anos={academico.anos} anoId={academico.anoId} onAno={academico.escolherAno}
                    turmas={academico.turmas} podeGerir={pode('gerir_turmas')} onMudou={recarregar} />
                </TabsContent>
                {lecciona && (
                  <TabsContent value="minhas">
                    <MinhasTurmas escolaId={escola.id} userId={user?.id} anoId={academico.anoId} versao={versao} />
                  </TabsContent>
                )}
                {daEquipa && (
                  <TabsContent value="disciplinas">
                    <Disciplinas escolaId={escola.id} anoId={academico.anoId} turmas={academico.turmas}
                      podeGerir={pode('gerir_turmas')} versao={versao} onMudou={recarregar} />
                  </TabsContent>
                )}
                {gereMembros && (
                  <TabsContent value="membros" className="space-y-3">
                    <NovoMembro escola={escola} euDireccao={euDireccao} onAdicionado={recarregar} />
                    {listaDaEscola.erro
                      ? <p role="alert" className="text-sm text-destructive">{listaDaEscola.erro}</p>
                      : <ListaDeMembros membros={listaDaEscola.lista} euDireccao={euDireccao} onMudou={recarregar} />}
                  </TabsContent>
                )}
              </Tabs>
            </>
          )}
        </div>
      </main>
      <Footer />
    </div>
  );
}
