// Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).

import React from 'react';
import { Link } from 'react-router-dom';
import { ClipboardList, MessageCircle } from 'lucide-react';
import { useSiteSettings } from '@/hooks/useSiteSettings';

/**
 * A faixa das inscrições, no fim da página inicial: o amarelo e o laranja das faixas do logotipo, com o convite para a
 * pré-inscrição e o contacto da secretaria (o WhatsApp, se a escola o tem).
 */
export default function FaixaDasInscricoes() {
  const { settings } = useSiteSettings();
  const whatsapp = String(settings.whatsapp || '').replace(/\D/g, '');

  return (
    <section aria-labelledby="faixa-inscricoes" className="faixa-do-logotipo text-dourado-foreground">
      <div className="container-custom flex flex-col items-start justify-between gap-6 py-10 md:flex-row md:items-center md:py-12">
        <div className="max-w-2xl">
          <h2 id="faixa-inscricoes" className="text-3xl font-bold md:text-4xl">Matrículas e pré-inscrições</h2>
          <p className="mt-2 text-lg opacity-90">
            Quer inscrever um filho ou uma filha? Faça a pré-inscrição no site: a secretaria entra em contacto para marcar a entrevista e pedir os documentos.
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          <Link
            to="/pre-inscricao"
            className="inline-flex h-12 items-center gap-2 rounded-full bg-escuro px-6 font-semibold text-white shadow-lg transition hover:bg-escuro/90"
          >
            <ClipboardList className="h-5 w-5 text-dourado" aria-hidden="true" />Fazer a pré-inscrição
          </Link>
          {whatsapp ? (
            <a
              href={`https://wa.me/${whatsapp}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-12 items-center gap-2 rounded-full border-2 border-escuro/70 px-6 font-semibold transition hover:bg-escuro/10"
            >
              <MessageCircle className="h-5 w-5" aria-hidden="true" />Falar com a secretaria
            </a>
          ) : (
            <Link
              to="/contact"
              className="inline-flex h-12 items-center gap-2 rounded-full border-2 border-escuro/70 px-6 font-semibold transition hover:bg-escuro/10"
            >
              <MessageCircle className="h-5 w-5" aria-hidden="true" />Falar com a secretaria
            </Link>
          )}
        </div>
      </div>
    </section>
  );
}
