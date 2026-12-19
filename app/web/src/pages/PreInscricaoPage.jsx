// Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).

import React, { useEffect, useMemo, useState } from 'react';
import { Helmet } from 'react-helmet';
import { Link, useSearchParams } from 'react-router-dom';
import { CheckCircle2, ClipboardList, Loader2, Phone, School, UserRound } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Checkbox } from '@/components/ui/checkbox';
import Header from '@/components/Header.jsx';
import Footer from '@/components/Footer.jsx';
import ShoppingCart from '@/components/ShoppingCart.jsx';
import { NativeSelect } from '@/components/admin/igreja/registryUi';
import TurnstileWidget, { TURNSTILE_WAIT, mensagemSemToken, useTurnstileToken } from '@/components/TurnstileWidget';
import { useSiteSettings } from '@/hooks/useSiteSettings';
import { nomeDoSite, pageTitle } from '@/lib/brand';
import { PARENTESCOS } from '@/lib/escola';
import {
  CICLOS, FORMULARIO_VAZIO, TIPOS_DE_PRE_INSCRICAO, cursosDaClasse, enviarPreInscricao, erroDaPreInscricao, ofertaPublica,
  precisaDeCurso,
} from '@/lib/escolaPublica';

/**
 * A pré-inscrição (/pre-inscricao, e ?classe=<id> vindo da oferta formativa). Sem conta: o encarregado preenche, a
 * secretaria é avisada e contacta a família. A matrícula faz-se depois, na escola.
 */
export default function PreInscricaoPage() {
  const [params] = useSearchParams();
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [oferta, setOferta] = useState(null);
  const [erroOferta, setErroOferta] = useState('');
  const [form, setForm] = useState(FORMULARIO_VAZIO);
  const [enviando, setEnviando] = useState(false);
  const [aConfirmar, setAConfirmar] = useState(false);
  const [erro, setErro] = useState('');
  const [feito, setFeito] = useState(null);
  // Fora do fornecedor das definições (testes, páginas soltas) não há chave: sem Turnstile.
  const { settings = {} } = useSiteSettings() || {};
  const human = useTurnstileToken();
  const mudar = (patch) => setForm((f) => ({ ...f, ...patch }));

  useEffect(() => {
    ofertaPublica().then((o) => {
      setOferta(o);
      const pedida = params.get('classe');
      if (pedida && o.classes.some((c) => c.id === pedida)) setForm((f) => ({ ...f, classe_id: pedida }));
      if (o.campus.length === 1) setForm((f) => ({ ...f, escola_id: o.campus[0].id }));
    }, (e) => setErroOferta(e.message));
  }, [params]);

  const classes = useMemo(() => oferta?.classes || [], [oferta]);
  const cursos = useMemo(() => oferta?.cursos || [], [oferta]);
  const classe = classes.find((c) => c.id === form.classe_id);
  const cursosDela = cursosDaClasse(classe, cursos);
  const porCiclo = useMemo(() => Object.keys(CICLOS)
    .map((k) => ({ k, nome: CICLOS[k].nome, classes: classes.filter((c) => c.ciclo === k) }))
    .filter((g) => g.classes.length), [classes]);
  const ano = oferta?.pre_inscricoes.ano;

  const enviar = async (e) => {
    e.preventDefault();
    setErro('');
    const problema = erroDaPreInscricao(form, { classes, cursos });
    if (problema) return setErro(problema);
    setEnviando(true);
    // O token do Cloudflare: se ainda não chegou, espera-se por ele e a pré-inscrição segue sozinha quando chega.
    let tokenHumano = '';
    if (settings.turnstile_site_key) {
      setAConfirmar(true);
      tokenHumano = human.token || await human.aguardar();
      setAConfirmar(false);
      if (!tokenHumano) {
        setEnviando(false);
        return setErro(mensagemSemToken(human.ultimoErro()));
      }
    }
    try {
      setFeito(await enviarPreInscricao({ ...form, ...(tokenHumano ? { turnstileToken: tokenHumano } : {}) }, classes, cursos));
      window.scrollTo?.({ top: 0, behavior: 'smooth' });
    } catch (err) {
      setErro(err.message);
    } finally {
      setEnviando(false);
      human.reset();
    }
  };

  return (
    <>
      <Helmet>
        <title>{pageTitle('Pré-inscrição')}</title>
        <meta name="description" content={`${nomeDoSite()}: pré-inscreva o seu educando online, e a secretaria contacta-o.`} />
      </Helmet>
      <Header pinned onCartOpen={() => setIsCartOpen(true)} />
      <ShoppingCart isCartOpen={isCartOpen} setIsCartOpen={setIsCartOpen} />
      <main className="bg-background">
        <section className="border-b border-border bg-linear-to-b from-primary/10 to-background">
          <div className="container mx-auto max-w-3xl px-4 py-10 sm:py-14">
            <p className="mb-2 text-sm font-semibold uppercase tracking-wider text-primary">Pré-inscrição{ano ? ` · ano lectivo ${ano.nome}` : ''}</p>
            <h1 className="mb-3 text-3xl font-bold sm:text-4xl">Quer estudar connosco?</h1>
            <p className="text-lg text-muted-foreground">
              Preencha os dados do aluno e do encarregado de educação. A secretaria da escola contacta-o para marcar a entrevista e dizer que documentos trazer. A matrícula faz-se depois, na escola.
            </p>
            <p className="mt-4 text-sm">
              Ainda a escolher? Veja a <Link to="/oferta-formativa" className="font-medium text-primary underline-offset-4 hover:underline">oferta formativa</Link>.
            </p>
          </div>
        </section>

        <section className="container mx-auto max-w-3xl px-4 py-10">
          {feito ? (
            <div className="rounded-2xl border border-emerald-300 bg-emerald-50 p-6 dark:border-emerald-800 dark:bg-emerald-950/40">
              <CheckCircle2 className="mb-3 h-8 w-8 text-emerald-600" />
              <h2 className="mb-2 text-xl font-bold">Pré-inscrição recebida</h2>
              <p className="mb-4">{feito.message}</p>
              {feito.numero && <p className="mb-4 text-sm">Guarde o número <strong className="tabular-nums">{feito.numero}</strong>: é por ele que a secretaria encontra o pedido.</p>}
              <ol className="mb-6 list-decimal space-y-1 pl-5 text-sm">
                <li>A secretaria contacta-o pelo telefone indicado, normalmente em poucos dias úteis.</li>
                <li>Marca-se a entrevista e diz-se que documentos trazer (bilhete ou cédula, declaração ou certificado da classe anterior, fotografias).</li>
                <li>Na escola, faz-se a matrícula e o aluno recebe o número de processo e o acesso a «A minha escola».</li>
              </ol>
              <div className="flex flex-wrap gap-2">
                <Button asChild variant="outline"><Link to="/">Voltar ao início</Link></Button>
                <Button variant="ghost" onClick={() => { setFeito(null); setForm((f) => ({ ...FORMULARIO_VAZIO, encarregado_nome: f.encarregado_nome, parentesco: f.parentesco, encarregado_telefone: f.encarregado_telefone, encarregado_email: f.encarregado_email, escola_id: f.escola_id })); }}>
                  Pré-inscrever outro educando
                </Button>
              </div>
            </div>
          ) : erroOferta ? (
            <p className="rounded-xl border border-destructive/40 bg-destructive/5 p-4 text-sm">{erroOferta}</p>
          ) : !oferta ? (
            <div className="flex justify-center py-16"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>
          ) : !oferta.pre_inscricoes.abertas ? (
            <div className="rounded-xl border border-border p-6">
              <h2 className="mb-2 text-xl font-bold">Pré-inscrições fechadas de momento</h2>
              <p className="text-muted-foreground">{oferta.pre_inscricoes.texto || 'Fale com a secretaria da escola para saber quando abrem.'}</p>
              <Button asChild variant="outline" className="mt-4"><Link to="/contact">Falar com a secretaria</Link></Button>
            </div>
          ) : (
            <form onSubmit={enviar} className="space-y-8" noValidate>
              {oferta.pre_inscricoes.texto && <p className="whitespace-pre-line rounded-xl bg-muted/60 p-4 text-sm">{oferta.pre_inscricoes.texto}</p>}

              <fieldset className="space-y-4">
                <legend className="mb-2 flex items-center gap-2 text-lg font-bold"><UserRound className="h-5 w-5" />1. O aluno</legend>
                <div className="space-y-1.5"><Label htmlFor="pi-nome">Nome completo do aluno *</Label>
                  <Input id="pi-nome" value={form.aluno_nome} onChange={(e) => mudar({ aluno_nome: e.target.value })} maxLength={120} required /></div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5"><Label htmlFor="pi-nasc">Data de nascimento *</Label>
                    <Input id="pi-nasc" type="date" value={form.data_nascimento} onChange={(e) => mudar({ data_nascimento: e.target.value })} required /></div>
                  <div className="space-y-1.5"><Label htmlFor="pi-sexo">Sexo</Label>
                    <NativeSelect id="pi-sexo" value={form.sexo} onChange={(v) => mudar({ sexo: v })}>
                      <option value="">— escolher —</option><option value="F">Feminino</option><option value="M">Masculino</option>
                    </NativeSelect></div>
                </div>
              </fieldset>

              <fieldset className="space-y-4">
                <legend className="mb-2 flex items-center gap-2 text-lg font-bold"><School className="h-5 w-5" />2. A classe</legend>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5"><Label htmlFor="pi-classe">Classe pretendida *</Label>
                    <NativeSelect id="pi-classe" value={form.classe_id} onChange={(v) => mudar({ classe_id: v, curso_id: '' })}>
                      <option value="">— escolher —</option>
                      {porCiclo.map((g) => (
                        <optgroup key={g.k} label={g.nome}>
                          {g.classes.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
                        </optgroup>
                      ))}
                    </NativeSelect></div>
                  {precisaDeCurso(classe, cursos) && (
                    <div className="space-y-1.5"><Label htmlFor="pi-curso">Curso *</Label>
                      <NativeSelect id="pi-curso" value={form.curso_id} onChange={(v) => mudar({ curso_id: v })}>
                        <option value="">— escolher —</option>
                        {cursosDela.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
                      </NativeSelect></div>
                  )}
                  {oferta.campus.length > 1 && (
                    <div className="space-y-1.5"><Label htmlFor="pi-campus">Campus preferido</Label>
                      <NativeSelect id="pi-campus" value={form.escola_id} onChange={(v) => mudar({ escola_id: v })}>
                        <option value="">— qualquer —</option>
                        {oferta.campus.map((c) => <option key={c.id} value={c.id}>{c.nome}{c.provincia ? ` · ${c.provincia}` : ''}</option>)}
                      </NativeSelect></div>
                  )}
                </div>
                <div className="grid gap-3 sm:grid-cols-2" role="radiogroup" aria-label="Situação do aluno">
                  {Object.entries(TIPOS_DE_PRE_INSCRICAO).map(([k, label]) => (
                    <label key={k} className={`cursor-pointer rounded-xl border p-3 text-sm ${form.tipo === k ? 'border-primary bg-primary/5' : 'border-border'}`}>
                      <input type="radio" name="pi-tipo" className="sr-only" checked={form.tipo === k} onChange={() => mudar({ tipo: k })} />
                      <span className="font-semibold">{label}</span>
                    </label>
                  ))}
                </div>
                <div className="space-y-1.5"><Label htmlFor="pi-anterior">Escola e classe anteriores{form.tipo === 'transferencia' ? ' *' : ' (se houver)'}</Label>
                  <Input id="pi-anterior" value={form.escola_anterior} onChange={(e) => mudar({ escola_anterior: e.target.value })} maxLength={160} placeholder="Ex.: Escola Primária n.º 12, 6.ª classe" /></div>
                <div className="space-y-1.5"><Label htmlFor="pi-nee">Necessidades especiais ou de saúde (opcional)</Label>
                  <Textarea id="pi-nee" value={form.necessidades_especiais} onChange={(e) => mudar({ necessidades_especiais: e.target.value })} rows={2} maxLength={1000} />
                  <p className="text-xs text-muted-foreground">Só o que a escola deve saber para acolher bem o aluno.</p></div>
              </fieldset>

              <fieldset className="space-y-4">
                <legend className="mb-2 flex items-center gap-2 text-lg font-bold"><Phone className="h-5 w-5" />3. O encarregado de educação</legend>
                <div className="grid gap-4 sm:grid-cols-3">
                  <div className="space-y-1.5 sm:col-span-2"><Label htmlFor="pi-enc">Nome completo *</Label>
                    <Input id="pi-enc" value={form.encarregado_nome} onChange={(e) => mudar({ encarregado_nome: e.target.value })} maxLength={120} autoComplete="name" required /></div>
                  <div className="space-y-1.5"><Label htmlFor="pi-par">Parentesco</Label>
                    <NativeSelect id="pi-par" value={form.parentesco} onChange={(v) => mudar({ parentesco: v })}>
                      {Object.entries(PARENTESCOS).map(([k, label]) => <option key={k} value={k}>{label}</option>)}
                    </NativeSelect></div>
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5"><Label htmlFor="pi-tel">Telefone (WhatsApp) *</Label>
                    <Input id="pi-tel" value={form.encarregado_telefone} onChange={(e) => mudar({ encarregado_telefone: e.target.value })} inputMode="tel" autoComplete="tel" placeholder="923 456 789" required /></div>
                  <div className="space-y-1.5"><Label htmlFor="pi-email">Email (opcional)</Label>
                    <Input id="pi-email" type="email" value={form.encarregado_email} onChange={(e) => mudar({ encarregado_email: e.target.value })} autoComplete="email" maxLength={160} /></div>
                </div>
                <div className="space-y-1.5"><Label htmlFor="pi-obs">Alguma coisa a acrescentar? (opcional)</Label>
                  <Textarea id="pi-obs" value={form.observacoes} onChange={(e) => mudar({ observacoes: e.target.value })} rows={3} maxLength={1000} placeholder="Ex.: tem um irmão na escola; melhor hora para ligar" /></div>
              </fieldset>

              {/* Isco para robôs: escondido de quem vê a página. */}
              <div aria-hidden="true" className="absolute left-[-9999px] h-0 w-0 overflow-hidden">
                <label htmlFor="pi-site">Website</label>
                <input id="pi-site" tabIndex={-1} autoComplete="off" value={form.website} onChange={(e) => mudar({ website: e.target.value })} />
              </div>

              <label className="flex items-start gap-3 text-sm">
                <Checkbox checked={form.consentimento} onCheckedChange={(v) => mudar({ consentimento: v === true })} className="mt-0.5" />
                <span>Sou o encarregado de educação (ou tenho a sua autorização) e aceito que a escola ({oferta?.escola || nomeDoSite()}) use estes dados para tratar a pré-inscrição e me contactar (<Link to="/privacidade#escola" className="text-primary underline-offset-4 hover:underline">política de privacidade</Link>).</span>
              </label>

              <TurnstileWidget siteKey={settings.turnstile_site_key} onToken={human.setToken} onErro={human.setErro} resetKey={human.resetKey} action="pre_inscricao" />
              {aConfirmar && (
                <p role="status" className="flex items-start gap-2 rounded-lg bg-muted p-3 text-sm text-muted-foreground">
                  <Loader2 className="mt-0.5 h-4 w-4 shrink-0 animate-spin" aria-hidden="true" />{TURNSTILE_WAIT} A pré-inscrição segue sozinha.
                </p>
              )}
              {erro && <p role="alert" className="rounded-lg bg-destructive/10 p-3 text-sm text-destructive">{erro}</p>}
              <Button type="submit" size="lg" disabled={enviando} className="w-full sm:w-auto">
                {enviando ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <ClipboardList className="mr-2 h-4 w-4" />}
                {aConfirmar ? 'A confirmar…' : 'Enviar a pré-inscrição'}
              </Button>
              <p className="text-sm text-muted-foreground">Já é aluno ou encarregado? Veja as notas e as propinas em <Link to="/escola" className="text-primary hover:underline">A minha escola</Link>.</p>
            </form>
          )}
        </section>
      </main>
      <Footer />
    </>
  );
}
