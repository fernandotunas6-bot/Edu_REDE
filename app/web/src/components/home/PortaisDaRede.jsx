// A entrada dos portais da REDE na página inicial: quem é cada um e por onde entra.

import React from 'react';
import { Link } from 'react-router-dom';
import { GraduationCap, LayoutDashboard, School, Users } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';

const PORTAIS = [
  { id: 'encarregados', titulo: 'Encarregados de educação', texto: 'As notas, as faltas, as propinas e os avisos dos seus educandos.', icon: Users },
  { id: 'alunos', titulo: 'Alunos', texto: 'As suas notas, o horário e os avisos da turma.', icon: GraduationCap },
  { id: 'professores', titulo: 'Professores', texto: 'As turmas, o lançamento das notas e das faltas, e as pautas.', icon: School },
];

/** Os três portais e, para a equipa da escola, o painel. Cada cartão leva à conta (ou à entrada). */
export default function PortaisDaRede() {
  const { isAuthed, canAccessAdmin } = useAuth();
  const destino = isAuthed ? '/profile' : '/login';

  return (
    <section aria-labelledby="portais-titulo" className="container-custom py-12 md:py-16">
      <div className="mb-8 max-w-2xl">
        <p className="rotulo text-primary">Gestão escolar</p>
        <h2 id="portais-titulo" className="mt-1 text-2xl font-bold md:text-3xl">Os portais da REDE</h2>
        <p className="mt-2 text-muted-foreground">Cada pessoa entra com a sua conta e vê só o que é da sua escola.</p>
      </div>
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {PORTAIS.map(({ id, titulo, texto, icon: Icon }) => (
          <li key={id}>
            <Link
              to={destino}
              state={isAuthed ? undefined : { from: '/profile' }}
              className="group flex h-full flex-col gap-3 rounded-2xl border bg-card p-5 transition-colors hover:border-marca/40"
            >
              <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-marca/10 text-primary">
                <Icon className="h-5 w-5" aria-hidden="true" />
              </span>
              <span className="text-lg font-semibold">{titulo}</span>
              <span className="text-sm text-muted-foreground">{texto}</span>
              <span className="mt-auto text-sm font-medium text-primary group-hover:underline">{isAuthed ? 'Abrir' : 'Entrar'}</span>
            </Link>
          </li>
        ))}
        <li>
          <Link
            to={canAccessAdmin ? '/admin' : '/login'}
            state={canAccessAdmin ? undefined : { from: '/admin' }}
            className="group flex h-full flex-col gap-3 rounded-2xl border border-marca/30 bg-marca/5 p-5 transition-colors hover:border-marca/60"
          >
            <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-marca/15 text-primary">
              <LayoutDashboard className="h-5 w-5" aria-hidden="true" />
            </span>
            <span className="text-lg font-semibold">Direcção e secretaria</span>
            <span className="text-sm text-muted-foreground">O painel da escola: alunos, turmas, pautas, propinas, pagamentos e facturas.</span>
            <span className="mt-auto text-sm font-medium text-primary group-hover:underline">{canAccessAdmin ? 'Abrir o painel' : 'Entrar'}</span>
          </Link>
        </li>
      </ul>
    </section>
  );
}
