import React from 'react';
import { Clock, Mail, MapPin, MessageCircle, Phone, Users } from 'lucide-react';
import PaginaEscola, { Cartao, TituloSeccao } from '@/components/escola/PaginaEscola';
import { POR_DEFINIR, escola, ligacaoEmail, ligacaoTelefone, ligacaoWhatsapp } from '@/lib/escola';
import { safeLinkUrl } from '@/lib/safeLink';

function Linha({ icon: Icon, rotulo, children }) {
  return (
    <li className="flex gap-3">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-marca/10 text-primary">
        <Icon className="h-5 w-5" aria-hidden="true" />
      </span>
      <span className="min-w-0 text-sm">
        <span className="block text-xs text-muted-foreground">{rotulo}</span>
        <span className="block font-medium text-foreground wrap-break-word">{children}</span>
      </span>
    </li>
  );
}

const porDefinir = <span className="font-normal text-muted-foreground">{POR_DEFINIR}</span>;

/** Os contactos da escola. Enquanto a escola não os der, cada um diz «Por definir». */
export default function ContactosEscolaPage() {
  const { telefones = [], whatsapp, email, morada, mapa } = escola.contactos || {};
  const mapaUrl = safeLinkUrl(mapa);
  const portal = safeLinkUrl(escola.portalEncarregados);

  return (
    <PaginaEscola
      titulo="Contactos"
      subtitulo="A secretaria atende alunos e encarregados de educação: matrículas, transporte, declarações e informações."
      descricao={`Contactos da ${escola.nomeCompleto}: telefone, WhatsApp, email, morada e horário da secretaria.`}
      exemplo={escola.exemplo === true}
      largura="max-w-4xl"
    >
      <div className="grid gap-6 md:grid-cols-2">
        <section aria-labelledby="contactos">
          <TituloSeccao id="contactos">Fale connosco</TituloSeccao>
          <Cartao>
            <ul className="space-y-4">
              <Linha icon={Phone} rotulo="Telefone">
                {telefones.length > 0
                  ? telefones.map((t) => (
                    <a key={t} href={ligacaoTelefone(t) || undefined} className="mr-3 text-primary hover:underline">{t}</a>
                  ))
                  : porDefinir}
              </Linha>
              <Linha icon={MessageCircle} rotulo="WhatsApp">
                {ligacaoWhatsapp(whatsapp)
                  ? <a href={ligacaoWhatsapp(whatsapp)} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">{whatsapp}</a>
                  : porDefinir}
              </Linha>
              <Linha icon={Mail} rotulo="Email">
                {ligacaoEmail(email) ? <a href={ligacaoEmail(email)} className="text-primary hover:underline">{email}</a> : porDefinir}
              </Linha>
              <Linha icon={MapPin} rotulo="Morada">
                {morada || porDefinir}
                {mapaUrl && (
                  <a href={mapaUrl} target="_blank" rel="noopener noreferrer" className="ml-2 text-xs font-semibold text-primary hover:underline">Ver no mapa</a>
                )}
              </Linha>
            </ul>
          </Cartao>
        </section>

        <section aria-labelledby="horario">
          <TituloSeccao id="horario">Horário da secretaria</TituloSeccao>
          <Cartao>
            <ul className="space-y-4">
              {escola.secretaria.map((s) => (
                <Linha key={s.dias} icon={Clock} rotulo={s.dias}>
                  <span className="tabular-nums">{s.horas}</span>
                </Linha>
              ))}
              <Linha icon={Users} rotulo="Directores de turma">
                Atendimento aos encarregados por marcação, na secretaria.
              </Linha>
            </ul>
          </Cartao>
          {portal && (
            <Cartao className="mt-6">
              <p className="text-sm text-foreground">
                Notas, faltas e propinas dos alunos:{' '}
                <a href={portal} target="_blank" rel="noopener noreferrer" className="font-semibold text-primary hover:underline">Portal do encarregado</a>
              </p>
            </Cartao>
          )}
        </section>
      </div>
    </PaginaEscola>
  );
}
