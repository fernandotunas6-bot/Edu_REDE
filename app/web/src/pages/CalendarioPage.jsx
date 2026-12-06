// Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).

import React, { useEffect, useMemo, useState } from 'react';
import { Helmet } from 'react-helmet';
import { Link, useSearchParams } from 'react-router-dom';
import { CalendarDays, ChevronLeft, ChevronRight, Download, Loader2, Newspaper } from 'lucide-react';
import { Button } from '@/components/ui/button';
import Header from '@/components/Header.jsx';
import Footer from '@/components/Footer.jsx';
import ShoppingCart from '@/components/ShoppingCart.jsx';
import CabecaDaPagina from '@/components/site/CabecaDaPagina.jsx';
import EventosDoCalendario from '@/components/site/EventosDoCalendario.jsx';
import { nomeDoSite, pageTitle } from '@/lib/brand';
import { hojeEmAngola } from '@/lib/escola';
import {
  DIAS_CURTOS, MESES, TIPOS_DE_EVENTO, calendarioIcs, calendarioPublico, eventosDoDia, grelhaDoMes, limitesDoMes, outroMes,
  somarDias,
} from '@/lib/siteDaEscola';

/** O mês da página: ?mes=AAAA-MM, ou o mês de hoje (em Angola). */
function mesDaPagina(valor, hoje) {
  const m = /^(\d{4})-(\d{2})$/.exec(valor || '');
  if (m && Number(m[2]) >= 1 && Number(m[2]) <= 12) return { ano: Number(m[1]), mes: Number(m[2]) - 1 };
  return { ano: Number(hoje.slice(0, 4)), mes: Number(hoje.slice(5, 7)) - 1 };
}
const comoParametro = ({ ano, mes }) => `${ano}-${String(mes + 1).padStart(2, '0')}`;

function descarregar(nome, texto) {
  const url = URL.createObjectURL(new Blob([texto], { type: 'text/calendar;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = nome;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * O calendário escolar (/calendario): a grelha do mês (de segunda a domingo) com os eventos de cada dia, a lista do mês
 * por baixo, os tipos como filtros e o ficheiro .ics para juntar ao calendário do telemóvel. O ano lectivo e os
 * trimestres vêm do painel da escola; os outros eventos, do «Site da escola» no painel.
 */
export default function CalendarioPage() {
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [params, setParams] = useSearchParams();
  const hoje = hojeEmAngola();
  const mes = mesDaPagina(params.get('mes'), hoje);
  const grelha = useMemo(() => grelhaDoMes(mes.ano, mes.mes), [mes.ano, mes.mes]);
  const [eventos, setEventos] = useState(null);
  const [erro, setErro] = useState('');
  const [escondidos, setEscondidos] = useState(() => new Set());
  const [aDescarregar, setADescarregar] = useState(false);

  const primeiro = grelha[0][0].dia;
  const ultimo = grelha[grelha.length - 1][6].dia;
  useEffect(() => {
    let vivo = true;
    setEventos(null);
    setErro('');
    calendarioPublico(primeiro, ultimo).then((e) => vivo && setEventos(e), (e) => { if (vivo) { setErro(e.message); setEventos([]); } });
    return () => { vivo = false; };
  }, [primeiro, ultimo]);

  const visiveis = useMemo(() => (eventos || []).filter((e) => !escondidos.has(e.tipo)), [eventos, escondidos]);
  const { de, ate } = limitesDoMes(mes.ano, mes.mes);
  const doMes = visiveis.filter((e) => e.inicio <= ate && (e.fim || e.inicio) >= de);
  const tiposPresentes = Object.keys(TIPOS_DE_EVENTO).filter((t) => (eventos || []).some((e) => e.tipo === t));

  const irPara = (m) => setParams(comoParametro(m) === comoParametro(mesDaPagina('', hoje)) ? {} : { mes: comoParametro(m) }, { replace: true });
  const alternar = (tipo) => setEscondidos((s) => {
    const n = new Set(s);
    if (n.has(tipo)) n.delete(tipo); else n.add(tipo);
    return n;
  });

  const paraOTelemovel = async () => {
    setADescarregar(true);
    try {
      // Um mês para trás e um ano para a frente (a base de dados dá no máximo 400 dias de cada vez).
      const todos = await calendarioPublico(somarDias(hoje, -30), somarDias(hoje, 365));
      descarregar('calendario-escolar.ics', calendarioIcs(todos, nomeDoSite()));
    } catch (e) {
      setErro(e.message);
    } finally {
      setADescarregar(false);
    }
  };

  const titulo = `${MESES[mes.mes]} de ${mes.ano}`;

  return (
    <>
      <Helmet>
        <title>{pageTitle('Calendário escolar')}</title>
        <meta name="description" content={`O calendário escolar de ${nomeDoSite()}: o ano lectivo, os trimestres, as provas, as reuniões, os feriados, as férias e os eventos.`} />
      </Helmet>
      <Header pinned onCartOpen={() => setIsCartOpen(true)} />
      <ShoppingCart isCartOpen={isCartOpen} setIsCartOpen={setIsCartOpen} />

      <main className="bg-background">
        <CabecaDaPagina
          antetitulo="Calendário escolar"
          titulo="As datas do ano lectivo"
          descricao="O início e o fim do ano e dos trimestres, as provas, as reuniões de encarregados, os feriados, as férias e os eventos da escola."
          imagem="/images/site/sobre-escola.webp"
        >
          <div className="mt-6 flex flex-wrap gap-3">
            <Button onClick={paraOTelemovel} disabled={aDescarregar} className="faixa-do-logotipo faixa-do-logotipo-hover border-0 text-dourado-foreground font-semibold">
              {aDescarregar ? <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" /> : <Download className="mr-2 h-4 w-4" aria-hidden="true" />}
              Juntar ao calendário do telemóvel
            </Button>
            <Button asChild variant="outline" className="border-white/30 bg-transparent text-white hover:bg-white/10 hover:text-white">
              <Link to="/noticias"><Newspaper className="mr-2 h-4 w-4" aria-hidden="true" />Notícias</Link>
            </Button>
          </div>
        </CabecaDaPagina>

        <section className="container-custom py-8 sm:py-12">
          {erro && <p role="alert" className="mb-6 rounded-xl border border-destructive/40 bg-destructive/5 p-4 text-sm">{erro}</p>}

          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Button variant="outline" size="icon" onClick={() => irPara(outroMes(mes, -1))} aria-label="Mês anterior">
                <ChevronLeft className="h-5 w-5" />
              </Button>
              <h2 className="min-w-48 text-center text-2xl font-bold" aria-live="polite">{titulo}</h2>
              <Button variant="outline" size="icon" onClick={() => irPara(outroMes(mes, 1))} aria-label="Mês seguinte">
                <ChevronRight className="h-5 w-5" />
              </Button>
              <Button variant="ghost" size="sm" onClick={() => irPara(mesDaPagina('', hoje))}>Hoje</Button>
            </div>
            {tiposPresentes.length > 1 && (
              <div className="flex flex-wrap gap-1.5" role="group" aria-label="Mostrar os tipos de evento">
                {tiposPresentes.map((t) => (
                  <button
                    key={t}
                    type="button"
                    aria-pressed={!escondidos.has(t)}
                    onClick={() => alternar(t)}
                    className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition ${escondidos.has(t)
                      ? 'border-border text-muted-foreground line-through opacity-60'
                      : 'border-border bg-card text-foreground hover:border-marca'}`}
                  >
                    <span aria-hidden="true" className={`h-2.5 w-2.5 rounded-full ${TIPOS_DE_EVENTO[t].ponto}`} />
                    {TIPOS_DE_EVENTO[t].rotulo}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-xs" aria-busy={!eventos}>
            <table className="w-full table-fixed border-collapse">
              <caption className="sr-only">{titulo}</caption>
              <thead className="bg-escuro text-white">
                <tr>
                  {DIAS_CURTOS.map((d) => <th key={d} scope="col" className="py-2 text-center text-xs font-semibold uppercase tracking-wide">{d}</th>)}
                </tr>
              </thead>
              <tbody>
                {grelha.map((semana) => (
                  <tr key={semana[0].dia}>
                    {semana.map(({ dia, doMes }) => {
                      const doDia = eventosDoDia(visiveis, dia);
                      const eHoje = dia === hoje;
                      return (
                        <td
                          key={dia}
                          aria-current={eHoje ? 'date' : undefined}
                          className={`h-16 border-b border-r border-border p-1 align-top last:border-r-0 sm:h-28 sm:p-1.5 ${doMes ? '' : 'bg-muted/40 text-muted-foreground'}`}
                        >
                          <span className={`inline-flex h-7 w-7 items-center justify-center rounded-full text-sm ${eHoje ? 'bg-dourado font-bold text-dourado-foreground' : ''}`}>
                            {Number(dia.slice(8))}
                          </span>
                          {doDia.length > 0 && <span className="sr-only">: {doDia.map((e) => e.titulo).join('; ')}</span>}
                          {/* No telemóvel só os pontos (a lista do mês está por baixo); no computador, os títulos. */}
                          <span className="mt-0.5 flex flex-wrap gap-0.5 sm:hidden" aria-hidden="true">
                            {doDia.slice(0, 4).map((e) => <span key={e.id} className={`h-1.5 w-1.5 rounded-full ${TIPOS_DE_EVENTO[e.tipo]?.ponto || 'bg-marca'}`} />)}
                          </span>
                          <span className="mt-0.5 hidden space-y-0.5 sm:block" aria-hidden="true">
                            {doDia.slice(0, 3).map((e) => (
                              <span key={e.id} className={`block truncate rounded px-1.5 py-0.5 text-[0.7rem] font-medium leading-tight ${TIPOS_DE_EVENTO[e.tipo]?.tom || ''}`} title={e.titulo}>
                                {e.hora && e.inicio === dia ? `${e.hora} ` : ''}{e.titulo}
                              </span>
                            ))}
                            {doDia.length > 3 && <span className="block px-1.5 text-[0.7rem] text-muted-foreground">+{doDia.length - 3}</span>}
                          </span>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="mt-10 grid gap-8 lg:grid-cols-3">
            <div className="lg:col-span-2">
              <h2 className="mb-2 text-2xl font-bold">Em {MESES[mes.mes]}</h2>
              {!eventos ? (
                <div className="flex justify-center py-10"><Loader2 className="h-6 w-6 animate-spin text-primary" aria-label="A carregar" /></div>
              ) : doMes.length ? (
                <EventosDoCalendario eventos={doMes} />
              ) : (
                <p className="rounded-xl border border-dashed border-border p-6 text-center text-muted-foreground">
                  {escondidos.size ? 'Não há eventos dos tipos escolhidos neste mês.' : 'Não há nada marcado neste mês.'}
                </p>
              )}
            </div>
            <aside className="space-y-4">
              <div className="rounded-2xl bg-escuro p-6 text-white">
                <CalendarDays className="mb-3 h-7 w-7 text-dourado" aria-hidden="true" />
                <h2 className="text-xl font-bold">No calendário do telemóvel</h2>
                <p className="mt-2 text-sm text-white/80">
                  Descarregue o ficheiro e abra-o: as datas do próximo ano entram no calendário do Android, do iPhone ou do Outlook.
                </p>
                <Button onClick={paraOTelemovel} disabled={aDescarregar} className="mt-4 bg-dourado text-dourado-foreground hover:bg-dourado/90">
                  <Download className="mr-2 h-4 w-4" aria-hidden="true" />Descarregar (.ics)
                </Button>
              </div>
              <div className="rounded-2xl border border-border p-6">
                <h2 className="text-lg font-bold">As notas, as faltas e o horário</h2>
                <p className="mt-2 text-sm text-muted-foreground">
                  O calendário de cada turma (as provas, o horário e os trabalhos) está em «A minha escola», para os alunos e os encarregados.
                </p>
                <Button asChild variant="outline" className="mt-4"><Link to="/escola">Abrir «A minha escola»</Link></Button>
              </div>
            </aside>
          </div>
        </section>
      </main>
      <Footer />
    </>
  );
}
