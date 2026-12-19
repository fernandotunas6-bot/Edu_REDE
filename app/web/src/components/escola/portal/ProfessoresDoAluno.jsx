// Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).

import React from 'react';
import { BookOpen, UserRound } from 'lucide-react';
import { iniciais } from '@/lib/portalDaFamilia';

/**
 * Os professores da turma (como os «Teachers» do PowerSchool): a direcção de turma primeiro e, depois, quem dá cada
 * disciplina. Só os nomes: para falar com um professor, a família passa pela direcção de turma ou pela secretaria.
 */
export default function ProfessoresDoAluno({ portal }) {
  const m = portal.matricula;
  if (!m) return <p className="text-sm text-muted-foreground">Ainda não há matrícula este ano.</p>;
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3 rounded-2xl border border-primary/30 bg-primary/5 p-4">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-escuro font-semibold text-dourado" aria-hidden="true">
          {m.director ? iniciais(m.director) : <UserRound className="h-5 w-5" />}
        </span>
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Direcção de turma · {m.classe} {m.turma}</p>
          <p className="font-semibold">{m.director || 'Ainda por atribuir'}</p>
          <p className="text-sm text-muted-foreground">É quem acompanha a turma e responde aos pedidos de justificação das faltas.</p>
        </div>
      </div>
      <ul className="grid gap-2 sm:grid-cols-2" aria-label="As disciplinas e os professores">
        {portal.professores.map((p) => (
          <li key={p.disciplina} className="flex items-center gap-3 rounded-xl border border-border p-3">
            <BookOpen className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
            <div className="min-w-0">
              <p className="font-medium">{p.disciplina}</p>
              <p className="truncate text-sm text-muted-foreground">{p.professor || 'Ainda por atribuir'}</p>
            </div>
          </li>
        ))}
      </ul>
      <p className="text-sm text-muted-foreground">Para falar com um professor, fale com a direcção de turma ou com a secretaria da escola.</p>
    </div>
  );
}
