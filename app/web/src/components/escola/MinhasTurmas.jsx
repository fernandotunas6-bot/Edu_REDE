// REDE — o que o professor da sessão lecciona no ano lectivo escolhido.
import React, { useEffect, useState } from 'react';
import { minhasDisciplinas, mensagemDisciplinas } from '@/lib/disciplinasApi';

const TURNOS = { manha: 'Manhã', tarde: 'Tarde', noite: 'Noite' };

/** Agrupa as linhas de turma_disciplinas por turma, ordenadas pelo nome da turma. */
export function agruparPorTurma(linhas, anoId) {
  const porTurma = new Map();
  for (const l of linhas) {
    if (anoId && l.turmas?.ano_lectivo_id !== anoId) continue;
    if (!porTurma.has(l.turma_id)) porTurma.set(l.turma_id, { id: l.turma_id, turma: l.turmas, disciplinas: [] });
    porTurma.get(l.turma_id).disciplinas.push({ nome: l.disciplinas?.nome, carga: l.carga_horaria });
  }
  return [...porTurma.values()]
    .map((g) => ({ ...g, disciplinas: g.disciplinas.sort((a, b) => String(a.nome).localeCompare(String(b.nome), 'pt')) }))
    .sort((a, b) => String(a.turma?.nome).localeCompare(String(b.turma?.nome), 'pt', { numeric: true }));
}

export default function MinhasTurmas({ escolaId, userId, anoId, versao = 0 }) {
  const chave = `${escolaId}|${userId}|${versao}`;
  const [estado, setEstado] = useState({ chave: null, linhas: [], erro: '' });

  useEffect(() => {
    if (!escolaId || !userId) return undefined;
    let vivo = true;
    minhasDisciplinas(userId, escolaId)
      .then((linhas) => { if (vivo) setEstado({ chave, linhas, erro: '' }); })
      .catch((err) => { if (vivo) setEstado({ chave, linhas: [], erro: mensagemDisciplinas(err) }); });
    return () => { vivo = false; };
  }, [escolaId, userId, chave]);

  if (estado.chave !== chave) return <p className="text-sm text-muted-foreground" aria-busy="true">A carregar…</p>;
  if (estado.erro) return <p role="alert" className="text-sm text-destructive">{estado.erro}</p>;
  const grupos = agruparPorTurma(estado.linhas, anoId);
  if (!grupos.length) {
    return <p className="text-sm text-muted-foreground">Não tem turmas atribuídas neste ano lectivo. A direcção atribui-as no separador Disciplinas.</p>;
  }
  return (
    <ul className="grid gap-3 sm:grid-cols-2" aria-label="As minhas turmas">
      {grupos.map((g) => (
        <li key={g.id} className="rounded-xl border bg-background p-4" data-minha-turma={g.turma?.nome}>
          <p className="font-semibold">{g.turma?.nome}</p>
          <p className="text-xs text-muted-foreground">{g.turma?.classe} · {TURNOS[g.turma?.turno] || g.turma?.turno}</p>
          <ul className="mt-2 space-y-1 text-sm">
            {g.disciplinas.map((d) => (
              <li key={d.nome}>{d.nome}{d.carga ? <span className="text-muted-foreground"> · {d.carga} tempos</span> : null}</li>
            ))}
          </ul>
        </li>
      ))}
    </ul>
  );
}
