// Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).

import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, CalendarDays, ClipboardList, GraduationCap, ShoppingBag } from 'lucide-react';

export const ATALHOS_DA_INICIAL = [
  { to: '/escola', titulo: 'A minha escola', texto: 'Notas, faltas, horário e propinas', Icone: GraduationCap },
  { to: '/pre-inscricao', titulo: 'Pré-inscrição', texto: 'Inscrever um novo aluno', Icone: ClipboardList },
  { to: '/calendario', titulo: 'Calendário escolar', texto: 'Provas, reuniões, feriados e férias', Icone: CalendarDays },
  { to: '/shop', titulo: 'Loja escolar', texto: 'Uniformes, material e lanches', Icone: ShoppingBag },
];

/**
 * O acesso rápido da página inicial, logo a seguir aos diapositivos: os quatro sítios a que os alunos, os encarregados
 * e quem quer inscrever um filho vão mais vezes. No computador sobe um pouco por cima dos diapositivos.
 */
export default function AcessoRapido() {
  return (
    <section aria-label="Acesso rápido" className="relative z-10 bg-background">
      <div className="container-custom pt-6 lg:-mt-14 lg:pt-0">
        <ul className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
          {ATALHOS_DA_INICIAL.map(({ to, titulo, texto, Icone }) => (
            <li key={to}>
              <Link
                to={to}
                className="group relative flex h-full flex-col overflow-hidden rounded-2xl border border-border bg-card p-4 shadow-md transition hover:-translate-y-0.5 hover:shadow-xl sm:p-5"
              >
                <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-escuro text-dourado transition group-hover:scale-105">
                  <Icone className="h-5 w-5" aria-hidden="true" />
                </span>
                <span className="mt-3 flex items-center gap-1 font-bold text-foreground">
                  {titulo}
                  <ArrowRight className="h-4 w-4 -translate-x-1 opacity-0 transition group-hover:translate-x-0 group-hover:opacity-100" aria-hidden="true" />
                </span>
                <span className="mt-0.5 text-sm text-muted-foreground">{texto}</span>
                <span aria-hidden="true" className="absolute inset-x-0 bottom-0 h-1 origin-left scale-x-0 faixa-do-logotipo transition-transform duration-300 group-hover:scale-x-100" />
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
