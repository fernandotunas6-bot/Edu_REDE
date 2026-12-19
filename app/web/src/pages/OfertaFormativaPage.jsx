// Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).

import React, { useEffect, useMemo, useState } from 'react';
import { Helmet } from 'react-helmet';
import { Link } from 'react-router-dom';
import { BookOpenCheck, Briefcase, CalendarDays, ClipboardList, GraduationCap, Loader2, MapPin, Users } from 'lucide-react';
import { Button } from '@/components/ui/button';
import Header from '@/components/Header.jsx';
import Footer from '@/components/Footer.jsx';
import ShoppingCart from '@/components/ShoppingCart.jsx';
import { nomeDoSite, pageTitle } from '@/lib/brand';
import { TIPOS_DE_CURSO, classesDoCurso, kz } from '@/lib/escola';
import { cargaSemanal, ofertaPorCiclo, ofertaPublica } from '@/lib/escolaPublica';

/**
 * A oferta formativa (/oferta-formativa): as classes de cada ciclo, os cursos do II ciclo e as disciplinas de cada
 * uma (o plano curricular do painel), com os preços se a direcção os mostra. Leva à pré-inscrição quando está aberta.
 */
export default function OfertaFormativaPage() {
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [oferta, setOferta] = useState(null);
  const [erro, setErro] = useState('');
  useEffect(() => { ofertaPublica().then(setOferta, (e) => setErro(e.message)); }, []);
  const blocos = useMemo(() => ofertaPorCiclo(oferta), [oferta]);
  const abertas = !!oferta?.pre_inscricoes.abertas;
  const ano = oferta?.pre_inscricoes.ano;
  const escola = oferta?.escola || nomeDoSite();

  return (
    <>
      <Helmet>
        <title>{pageTitle('Oferta formativa')}</title>
        <meta name="description" content={`${nomeDoSite()}: as classes, os cursos e as disciplinas, do primário ao secundário.`} />
      </Helmet>
      <Header pinned onCartOpen={() => setIsCartOpen(true)} />
      <ShoppingCart isCartOpen={isCartOpen} setIsCartOpen={setIsCartOpen} />
      <main className="bg-background">
        <section className="border-b border-border bg-linear-to-b from-primary/10 to-background">
          <div className="container mx-auto max-w-5xl px-4 py-10 sm:py-14">
            <p className="mb-2 text-sm font-semibold uppercase tracking-wider text-primary">Oferta formativa{ano ? ` · ${ano.nome}` : ''}</p>
            <h1 className="mb-3 text-3xl font-bold sm:text-4xl">O que se aprende connosco</h1>
            <p className="max-w-3xl text-lg text-muted-foreground">
              {escola}: uma educação que edifica e transforma: o currículo nacional, com valores cristãos, do primário ao secundário. Veja as classes, os cursos e as disciplinas de cada ano.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              {abertas ? (
                <Button asChild size="lg"><Link to="/pre-inscricao"><ClipboardList className="mr-2 h-5 w-5" />Fazer a pré-inscrição</Link></Button>
              ) : (
                <Button asChild size="lg"><Link to="/contact">Falar com a secretaria</Link></Button>
              )}
              <Button asChild size="lg" variant="outline"><Link to="/campus"><MapPin className="mr-2 h-5 w-5" />Onde estamos</Link></Button>
            </div>
            {blocos.length > 0 && (
              <nav aria-label="Ciclos" className="mt-6 flex flex-wrap gap-2 text-sm">
                {blocos.map((b) => (
                  <a key={b.ciclo} href={`#${b.ciclo}`} className="rounded-full border border-border bg-background px-3 py-1 hover:border-primary hover:text-primary">{b.nome}</a>
                ))}
              </nav>
            )}
          </div>
        </section>

        <section className="container mx-auto max-w-5xl px-4 py-10">
          {erro ? (
            <p className="rounded-xl border border-destructive/40 bg-destructive/5 p-4 text-sm">{erro}</p>
          ) : !oferta ? (
            <div className="flex justify-center py-16"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>
          ) : !blocos.length ? (
            <div className="rounded-xl border border-dashed border-border p-8 text-center text-muted-foreground">
              A oferta formativa será publicada em breve. Entretanto, <Link to="/contact" className="text-primary hover:underline">fale com a secretaria</Link>.
            </div>
          ) : (
            <div className="space-y-12">
              {blocos.map((b) => (
                <section key={b.ciclo} id={b.ciclo} aria-labelledby={`t-${b.ciclo}`} className="scroll-mt-24">
                  <div className="mb-4 flex items-start gap-3">
                    <GraduationCap className="mt-1 h-6 w-6 shrink-0 text-primary" aria-hidden="true" />
                    <div>
                      <h2 id={`t-${b.ciclo}`} className="text-2xl font-bold">{b.nome}</h2>
                      <p className="text-muted-foreground">{b.resumo}</p>
                    </div>
                  </div>
                  {b.cursos.length > 0 && <OsCursos cursos={b.cursos} />}
                  <div className="grid gap-4 md:grid-cols-2">
                    {b.classes.map((c) => <CartaoDaClasse key={c.id} classe={c} abertas={abertas} />)}
                  </div>
                </section>
              ))}
              <p className="flex items-start gap-2 rounded-xl bg-muted/60 p-4 text-sm text-muted-foreground">
                <CalendarDays className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                Os tempos são por semana. As disciplinas marcadas «exame» têm exame no fim do ano. O plano pode ser ajustado pela escola no início de cada ano lectivo.
              </p>
            </div>
          )}
        </section>
      </main>
      <Footer />
    </>
  );
}

/** Os cursos do II ciclo, cada um com o tipo, as classes, a descrição, as saídas e as vagas da 10.ª classe. */
function OsCursos({ cursos }) {
  return (
    <div className="mb-6">
      <h3 className="mb-3 text-lg font-semibold">Os cursos</h3>
      <ul aria-label="Cursos do ensino médio" className="grid gap-4 md:grid-cols-2">
        {cursos.map((c) => {
          const tipo = TIPOS_DE_CURSO[c.tipo] || TIPOS_DE_CURSO.geral;
          return (
            <li key={c.id} aria-label={c.nome} className="flex flex-col rounded-2xl border border-primary/30 bg-primary/5 p-5">
              <div className="flex items-start justify-between gap-3">
                <p className="flex items-center gap-1.5 font-bold">
                  <BookOpenCheck className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />{c.nome}{c.sigla ? ` (${c.sigla})` : ''}
                </p>
                <span className="shrink-0 rounded-full bg-background px-2.5 py-0.5 text-xs font-medium">{tipo.label}</span>
              </div>
              <p className="mt-1 text-sm text-muted-foreground">{classesDoCurso(c)}</p>
              {c.descricao && <p className="mt-2 text-sm">{c.descricao}</p>}
              {(c.saidas || c.vagas) && (
                <dl className="mt-3 space-y-1 text-sm">
                  {c.saidas && (
                    <div className="flex gap-1.5"><dt className="flex items-center gap-1 font-medium"><Briefcase className="h-3.5 w-3.5" aria-hidden="true" />Saídas:</dt><dd>{c.saidas}</dd></div>
                  )}
                  {c.vagas && (
                    <div className="flex gap-1.5"><dt className="flex items-center gap-1 font-medium"><Users className="h-3.5 w-3.5" aria-hidden="true" />Vagas na 10.ª classe:</dt><dd className="tabular-nums">{c.vagas}</dd></div>
                  )}
                </dl>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function ListaDeDisciplinas({ disciplinas }) {
  if (!disciplinas.length) return null;
  return (
    <ul className="mt-2 flex flex-wrap gap-1.5">
      {disciplinas.map((d) => (
        <li key={`${d.curso_id || ''}-${d.sigla || d.disciplina}`} className="rounded-full bg-muted px-2.5 py-0.5 text-xs">
          {d.disciplina}
          {Number(d.carga_semanal) > 0 && <span className="text-muted-foreground"> · {d.carga_semanal}t</span>}
          {d.com_exame && <span className="ml-1 font-semibold text-primary">exame</span>}
        </li>
      ))}
    </ul>
  );
}

function CartaoDaClasse({ classe, abertas }) {
  const semPlano = !classe.comuns.length && !classe.porCurso.length;
  return (
    <article className="flex flex-col rounded-2xl border border-border bg-card p-5">
      <div className="flex items-start justify-between gap-3">
        <h3 className="text-lg font-bold">{classe.nome}</h3>
        {classe.comuns.length > 0 && (
          <span className="shrink-0 text-xs text-muted-foreground">{cargaSemanal(classe.comuns)} tempos por semana</span>
        )}
      </div>
      {semPlano ? (
        <p className="mt-2 text-sm text-muted-foreground">O plano desta classe será publicado em breve.</p>
      ) : (
        <>
          <ListaDeDisciplinas disciplinas={classe.comuns} />
          {classe.porCurso.map(({ curso, disciplinas }) => (
            <div key={curso.id} className="mt-3 border-t border-border pt-3">
              <p className="flex items-center gap-1.5 text-sm font-semibold">
                <BookOpenCheck className="h-4 w-4 text-primary" aria-hidden="true" />{curso.nome}{curso.sigla ? ` (${curso.sigla})` : ''}
              </p>
              <ListaDeDisciplinas disciplinas={disciplinas} />
            </div>
          ))}
        </>
      )}
      {classe.preco && (
        <dl className="mt-4 grid grid-cols-2 gap-2 rounded-xl bg-muted/50 p-3 text-sm">
          <div><dt className="text-xs text-muted-foreground">Propina mensal</dt><dd className="font-semibold tabular-nums">{kz(classe.preco.propina)}</dd></div>
          {Number(classe.preco.taxa_matricula) > 0 && (
            <div><dt className="text-xs text-muted-foreground">Matrícula</dt><dd className="font-semibold tabular-nums">{kz(classe.preco.taxa_matricula)}</dd></div>
          )}
        </dl>
      )}
      {abertas && (
        <div className="mt-auto pt-4">
          <Button asChild variant="outline" size="sm"><Link to={`/pre-inscricao?classe=${encodeURIComponent(classe.id)}`}>Pré-inscrever na {classe.nome}</Link></Button>
        </div>
      )}
    </article>
  );
}
