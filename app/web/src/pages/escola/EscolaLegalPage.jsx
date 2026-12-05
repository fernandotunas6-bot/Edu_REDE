import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import PaginaEscola, { Cartao } from '@/components/escola/PaginaEscola';
import { escola } from '@/lib/escola';

const TITULOS = { privacidade: 'Política de privacidade', termos: 'Termos e condições' };

/**
 * A política de privacidade e os termos do site da escola. Os da livraria (PrivacyPage,
 * TermsPage) falam de encomendas, pagamentos e colportagem e não servem à escola; até a escola
 * dar os seus, a página diz que estão em preparação e leva aos contactos.
 */
export default function EscolaLegalPage({ tipo = 'privacidade' }) {
  const titulo = TITULOS[tipo] || TITULOS.privacidade;
  return (
    <PaginaEscola titulo={titulo} subtitulo={escola.nomeCompleto} descricao={`${titulo} — ${escola.nomeCompleto}.`} largura="max-w-3xl">
      <Cartao className="space-y-3 text-sm text-foreground">
        <p>
          {tipo === 'termos' ? 'Os termos e condições' : 'A política de privacidade'} da {escola.nomeCompleto} estão a ser
          preparados pela escola e vão ser publicados nesta página.
        </p>
        <p>Até lá, para qualquer pergunta sobre os seus dados ou sobre a utilização deste site, fale com a secretaria.</p>
        <Link to="/contactos" className="inline-flex items-center gap-1 font-semibold text-primary hover:underline">
          Contactos da escola <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
      </Cartao>
    </PaginaEscola>
  );
}
