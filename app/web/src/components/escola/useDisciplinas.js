// Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).

import { useEffect, useState } from 'react';
import { disciplinasDaTurma } from '@/lib/escola';
import { atribuicoesDaTurma, planoDaClasse } from '@/lib/escolaApi';

const SEM_REFERENCIA = [];

/**
 * As disciplinas de uma turma (o plano da classe e as atribuições), para os selectores: `null` enquanto lê.
 * `disciplinas` é a lista de referência (para os nomes das que estão no plano sem professor); sem ela, os nomes vêm
 * das atribuições.
 */
export function useDisciplinas(turma, disciplinas = SEM_REFERENCIA) {
  const [lista, setLista] = useState(null);
  useEffect(() => {
    let vivo = true;
    setLista(null);
    Promise.all([planoDaClasse(turma.classe_id), atribuicoesDaTurma(turma.id)])
      .then(([p, a]) => vivo && setLista(disciplinasDaTurma(turma, p, a, disciplinas)))
      .catch(() => vivo && setLista([]));
    return () => { vivo = false; };
  }, [turma, disciplinas]);
  return lista;
}
