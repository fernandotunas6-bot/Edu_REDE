import React from 'react';
import { Link } from 'react-router-dom';
import { Bus, CheckCircle2, FileText, MapPin } from 'lucide-react';
import PaginaEscola, { Cartao, TituloSeccao } from '@/components/escola/PaginaEscola';
import { POR_DEFINIR, transportes } from '@/lib/escola';

/** As rotas do autocarro escolar, com as paragens e as horas, a inscrição e as regras. */
export default function TransportesPage() {
  const { rotas, inscricao, regras } = transportes;
  return (
    <PaginaEscola
      titulo="Transportes"
      subtitulo={transportes.resumo}
      descricao="Transporte escolar: rotas, paragens, horas de passagem, inscrição e regras."
      exemplo={transportes.exemplo === true}
    >
      <section aria-labelledby="rotas" className="mb-12">
        <TituloSeccao id="rotas">Rotas e paragens</TituloSeccao>
        <div className="grid gap-6 lg:grid-cols-3">
          {rotas.map((rota) => (
            <Cartao key={rota.id} className="p-0 sm:p-0">
              <div className="flex items-center gap-3 border-b border-border px-5 py-4">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-marca/10 text-primary">
                  <Bus className="h-5 w-5" aria-hidden="true" />
                </span>
                <span>
                  <h3 className="text-lg font-semibold text-foreground">{rota.nome}</h3>
                  <span className="text-xs text-muted-foreground">Turno da {rota.turnos.map((t) => t.toLowerCase()).join(' e da ')}</span>
                </span>
              </div>
              <table className="w-full text-sm">
                <caption className="sr-only">Paragens e horas da {rota.nome}</caption>
                <thead>
                  <tr className="text-left text-xs text-muted-foreground">
                    <th scope="col" className="px-5 py-2 font-medium">Paragem</th>
                    <th scope="col" className="px-2 py-2 text-right font-medium">Ida</th>
                    <th scope="col" className="px-5 py-2 text-right font-medium">Volta</th>
                  </tr>
                </thead>
                <tbody>
                  {rota.paragens.map((p) => (
                    <tr key={p.local} className="border-t border-border">
                      <th scope="row" className="px-5 py-2 text-left font-normal text-foreground">
                        <span className="inline-flex items-start gap-1.5">
                          <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" /> {p.local}
                        </span>
                      </th>
                      <td className="px-2 py-2 text-right tabular-nums text-foreground">{p.ida}</td>
                      <td className="px-5 py-2 text-right tabular-nums text-foreground">{p.volta}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Cartao>
          ))}
        </div>
      </section>

      <div className="grid gap-6 md:grid-cols-2">
        <section aria-labelledby="inscricao">
          <TituloSeccao id="inscricao">Inscrição</TituloSeccao>
          <Cartao>
            <dl className="space-y-3 text-sm">
              <div>
                <dt className="font-semibold text-foreground">Onde</dt>
                <dd className="text-muted-foreground">{inscricao.onde}</dd>
              </div>
              <div>
                <dt className="font-semibold text-foreground">Quando</dt>
                <dd className="text-muted-foreground">{inscricao.quando}</dd>
              </div>
              <div>
                <dt className="font-semibold text-foreground">Preço por trimestre</dt>
                <dd className="text-muted-foreground">{inscricao.preco || `${POR_DEFINIR} — pergunte na secretaria.`}</dd>
              </div>
              <div>
                <dt className="font-semibold text-foreground">O que levar</dt>
                <dd>
                  <ul className="mt-1 space-y-1">
                    {inscricao.documentos.map((d) => (
                      <li key={d} className="flex items-start gap-2 text-muted-foreground">
                        <FileText className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" /> {d}
                      </li>
                    ))}
                  </ul>
                </dd>
              </div>
            </dl>
          </Cartao>
        </section>
        <section aria-labelledby="regras">
          <TituloSeccao id="regras">Regras</TituloSeccao>
          <Cartao>
            <ul className="space-y-3">
              {regras.map((r) => (
                <li key={r} className="flex items-start gap-2 text-sm text-foreground">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" /> {r}
                </li>
              ))}
            </ul>
          </Cartao>
        </section>
      </div>

      <p className="mt-10 text-sm text-muted-foreground">
        Avisos de mudanças de rota ou de horas saem nas{' '}
        <Link to="/noticias" className="font-semibold text-primary hover:underline">Notícias</Link>.
      </p>
    </PaginaEscola>
  );
}
