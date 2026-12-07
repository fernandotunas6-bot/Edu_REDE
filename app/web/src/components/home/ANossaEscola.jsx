// Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).

import React from 'react';
import { Link } from 'react-router-dom';
import { Award, BookOpenCheck, HeartHandshake } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useSiteSettings } from '@/hooks/useSiteSettings';
import { BRAND, nomeDoSite } from '@/lib/brand';

const PILARES = [
  { Icone: BookOpenCheck, titulo: 'Fé e valores', texto: 'A educação adventista: o desenvolvimento harmonioso do corpo, da mente e do espírito.' },
  { Icone: Award, titulo: 'Excelência académica', texto: 'O plano curricular angolano, da iniciação à 12.ª classe, com professores dedicados.' },
  { Icone: HeartHandshake, titulo: 'Escola e família', texto: 'As notas, as faltas e os avisos no telemóvel dos encarregados, a cada dia.' },
];

/** «A nossa escola» na página inicial: uma fotografia da escola, o lema, os três pilares e as ligações para saber mais. */
export default function ANossaEscola() {
  const { settings } = useSiteSettings();
  const imagem = settings.about_side_image_url || '/images/site/sobre-escola.webp';
  const lema = settings.tagline || BRAND.tagline;

  return (
    <section aria-labelledby="a-nossa-escola" className="section-spacing bg-background">
      <div className="container-custom grid items-center gap-10 lg:grid-cols-2 lg:gap-16">
        <div className="relative">
          <div className="aspect-4/3 overflow-hidden rounded-3xl shadow-xl">
            <img
              src={imagem}
              alt={settings.about_side_image_url ? '' : 'Alunos a entrar na carrinha da escola'}
              loading="lazy"
              decoding="async"
              className="h-full w-full object-cover"
            />
          </div>
          {/* As faixas do «A» do logotipo, a sair do canto da fotografia. */}
          <span aria-hidden="true" className="absolute -bottom-3 left-8 h-3 w-40 rounded-full faixa-do-logotipo" />
          <span aria-hidden="true" className="absolute -bottom-7 left-20 h-2 w-24 rounded-full faixa-do-logotipo opacity-80" />
        </div>

        <div>
          <p className="rotulo text-primary">A nossa escola</p>
          <h2 id="a-nossa-escola" className="mt-2 text-3xl font-bold text-balance md:text-4xl">{lema}</h2>
          <p className="mt-4 text-lg text-muted-foreground">
            {nomeDoSite()} educa crianças e jovens com excelência académica e valores cristãos, em parceria com as famílias e a
            comunidade.
          </p>
          <ul className="mt-6 space-y-4">
            {PILARES.map(({ Icone, titulo, texto }) => (
              <li key={titulo} className="flex gap-4">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-dourado/20 text-escuro dark:text-dourado">
                  <Icone className="h-5 w-5" aria-hidden="true" />
                </span>
                <span>
                  <span className="block font-semibold text-foreground">{titulo}</span>
                  <span className="block text-sm text-muted-foreground">{texto}</span>
                </span>
              </li>
            ))}
          </ul>
          <div className="mt-8 flex flex-wrap gap-3">
            <Button asChild size="lg"><Link to="/about">Conhecer a escola</Link></Button>
            <Button asChild size="lg" variant="outline"><Link to="/oferta-formativa">A oferta formativa</Link></Button>
          </div>
        </div>
      </div>
    </section>
  );
}
