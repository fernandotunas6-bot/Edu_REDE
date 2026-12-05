// Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).

import { useEffect, useState } from 'react';

// O que a conta é na escola (escola_minha_area), para os menus mostrarem «A minha escola» só a alunos, encarregados e
// professores. Uma ida à rede por conta e por visita, partilhada por quem pergunta; sem a migração ou sem rede vale
// null: o atalho não aparece.

const cache = new Map(); // id da conta → Promise<área | null>

function carregar(userId) {
  if (!cache.has(userId)) {
    cache.set(userId, import('@/lib/escolaApi')
      .then(({ minhaArea }) => minhaArea())
      .then((a) => (a && typeof a === 'object' ? a : null))
      .catch(() => null));
  }
  return cache.get(userId);
}

/** Esquece a resposta (depois de a secretaria ligar a conta, por exemplo). */
export function esquecerMinhaEscola(userId) {
  if (userId) cache.delete(userId);
  else cache.clear();
}

/** `undefined` enquanto não se sabe; depois, a área (`{ ano_lectivo, equipa, professor, aluno, educandos }`) ou null. */
export function useMinhaEscola(userId, { enabled = true } = {}) {
  const [estado, setEstado] = useState({ userId: null, area: undefined });
  useEffect(() => {
    if (!enabled || !userId) return undefined;
    let vivo = true;
    carregar(userId).then((area) => { if (vivo) setEstado({ userId, area }); });
    return () => { vivo = false; };
  }, [userId, enabled]);
  return estado.userId === userId ? estado.area : undefined;
}
