import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Bus, CalendarDays, ClipboardList, Clock, GraduationCap, Newspaper, Phone } from 'lucide-react';
import { Button } from '@/components/ui/button';
import PaginaEscola, { Cartao, TituloSeccao } from '@/components/escola/PaginaEscola';
import CartaoNoticia from '@/components/escola/CartaoNoticia';
import { calendario, cursosPorNivel, dataPorExtenso, escola, noticias, proximosEventos } from '@/lib/escola';

const ATALHOS = [
  { to: '/cursos', icon: GraduationCap, titulo: 'Cursos', texto: 'Do Ensino Primário ao II Ciclo e ao curso técnico: classes, turnos e disciplinas.' },
  { to: '/noticias', icon: Newspaper, titulo: 'Notícias', texto: 'Avisos, provas, reuniões e a vida da escola.' },
  { to: '/horarios', icon: Clock, titulo: 'Horários', texto: 'Os tempos de cada turno e o atendimento da secretaria.' },
  { to: '/transportes', icon: Bus, titulo: 'Transportes', texto: 'As rotas do autocarro escolar, as paragens e as horas.' },
  { to: '/calendario', icon: CalendarDays, titulo: 'Calendário', texto: 'Trimestres, provas, férias e feriados do ano lectivo.' },
  { to: '/matriculas', icon: ClipboardList, titulo: 'Matrículas', texto: 'Como se inscreve um aluno novo e que documentos levar.' },
];

/**
 * Início do site da escola. No mesmo desenho do resto do site: a faixa azul da marca por
 * cima, cartões com a borda e o raio dos do FAQ, e o rodapé de sempre.
 */
export default function EscolaInicioPage() {
  const ultimas = noticias.slice(0, 3);
  const proximas = proximosEventos(calendario.eventos, undefined, 4);
  const niveis = cursosPorNivel();

  return (
    <PaginaEscola
      titulo={escola.nomeCompleto}
      separador={null}
      descricao={`${escola.nomeCompleto}: ${escola.descricao}`}
      exemplo={escola.exemplo === true}
      largura="max-w-6xl"
      banner={(
        <>
          <p className="mb-2 text-sm font-semibold text-[#22d3ee]">Ano lectivo {escola.anoLectivo}</p>
          <h1 className="mb-3 text-3xl font-bold leading-tight sm:text-4xl/10 md:text-5xl/none">{escola.nomeCompleto}</h1>
          <p className="max-w-2xl text-base text-white/85 sm:text-lg">{escola.lema} {escola.descricao}</p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Button asChild size="lg" className="rounded-full bg-white text-[#0c4a6e] hover:bg-white/90">
              <Link to="/cursos">Ver os cursos</Link>
            </Button>
            <Button asChild size="lg" variant="outline" className="rounded-full border-white/60 bg-transparent text-white hover:bg-white/10 hover:text-white">
              <Link to="/matriculas">Matrículas</Link>
            </Button>
          </div>
        </>
      )}
    >
      <section aria-labelledby="atalhos" className="mb-14">
        <h2 id="atalhos" className="sr-only">Atalhos</h2>
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {ATALHOS.map(({ to, icon: Icon, titulo, texto }) => (
            <li key={to}>
              <Link
                to={to}
                className="group flex h-full gap-4 rounded-xl border border-border bg-card p-5 transition-all hover:border-primary/50 hover:shadow-md"
              >
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-marca/10 text-primary">
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </span>
                <span className="min-w-0">
                  <span className="flex items-center gap-1 font-semibold text-foreground">
                    {titulo}
                    <ArrowRight className="h-3.5 w-3.5 text-primary transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                  </span>
                  <span className="mt-1 block text-sm text-muted-foreground">{texto}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="ultimas-noticias" className="mb-14">
        <div className="mb-4 flex items-end justify-between gap-4">
          <TituloSeccao id="ultimas-noticias" className="mb-0">Últimas notícias</TituloSeccao>
          <Link to="/noticias" className="inline-flex shrink-0 items-center gap-1 text-sm font-semibold text-primary hover:underline">
            Todas as notícias <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>
        <div className="grid gap-4 md:grid-cols-3">
          {ultimas.map((n) => <CartaoNoticia key={n.id} noticia={n} />)}
        </div>
      </section>

      <div className="mb-14 grid gap-6 lg:grid-cols-2">
        <section aria-labelledby="proximas-datas">
          <TituloSeccao id="proximas-datas">Próximas datas</TituloSeccao>
          <Cartao>
            {proximas.length > 0 ? (
              <ul className="divide-y divide-border">
                {proximas.map((e) => (
                  <li key={`${e.data}-${e.titulo}`} className="flex flex-col gap-0.5 py-3 first:pt-0 last:pb-0 sm:flex-row sm:gap-4">
                    <time dateTime={e.data} className="shrink-0 text-sm font-semibold text-primary sm:w-44">{dataPorExtenso(e.data)}</time>
                    <span className="text-sm text-foreground">{e.titulo}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted-foreground">Sem datas marcadas para os próximos tempos.</p>
            )}
            <Link to="/calendario" className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-primary hover:underline">
              Ver o calendário do ano <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </Cartao>
        </section>

        <section aria-labelledby="secretaria">
          <TituloSeccao id="secretaria">Secretaria</TituloSeccao>
          <Cartao>
            <ul className="space-y-2">
              {escola.secretaria.map((s) => (
                <li key={s.dias} className="flex justify-between gap-4 text-sm">
                  <span className="text-foreground">{s.dias}</span>
                  <span className="font-semibold tabular-nums text-foreground">{s.horas}</span>
                </li>
              ))}
            </ul>
            <p className="mt-4 text-sm text-muted-foreground">
              Matrículas, transporte escolar, declarações e atendimento aos encarregados de educação.
            </p>
            <Link to="/contactos" className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-primary hover:underline">
              <Phone className="h-3.5 w-3.5" aria-hidden="true" /> Contactos da escola
            </Link>
          </Cartao>
        </section>
      </div>

      <section aria-labelledby="niveis">
        <TituloSeccao id="niveis">Níveis de ensino</TituloSeccao>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {niveis.map((nivel) => (
            <Cartao key={nivel.id}>
              <h3 className="mb-3 text-lg font-semibold text-foreground">{nivel.nome}</h3>
              <ul className="space-y-1.5">
                {nivel.cursos.map((c) => (
                  <li key={c.id}>
                    <Link to={`/cursos/${c.id}`} className="text-sm text-primary hover:underline">{c.nome}</Link>
                    <span className="block text-xs text-muted-foreground">{c.classes}</span>
                  </li>
                ))}
              </ul>
            </Cartao>
          ))}
        </div>
      </section>
    </PaginaEscola>
  );
}
