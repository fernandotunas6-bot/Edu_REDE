// REDE — a escola da sessão, partilhada pelo site e pelo painel.
//
// Carrega as escolas da conta (minhas_escolas) quando há sessão e escolhe uma: a última que a
// pessoa usou, se ainda for sua, ou a primeira. Os módulos escolares lêem `escola.id` para filtrar
// e `pode(chave)` para mostrar ou esconder; quem decide o acesso é sempre a RLS.
import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useAuth } from '@/hooks/useAuth';
import { escolaDaSessao, guardarEscola, lerEscolaGuardada, minhasEscolas } from '@/lib/escolasApi';
import { podeNaEscola } from '@/lib/permissoesEscola';

const EscolaContext = createContext({
  escolas: [], escola: null, estado: 'sem-sessao', erro: null, escolher: () => {}, pode: () => false, recarregar: () => {},
});

export function EscolaProvider({ children, carregar = minhasEscolas }) {
  const { user, ready } = useAuth();
  const userId = user?.id || null;
  const [dados, setDados] = useState({ userId: null, escolas: [], erro: null, carregado: false });
  const [guardada, setGuardada] = useState(() => lerEscolaGuardada());
  const [versao, setVersao] = useState(0);

  useEffect(() => {
    if (!ready || !userId) return undefined;
    let vivo = true;
    carregar()
      .then((escolas) => { if (vivo) setDados({ userId, escolas, erro: null, carregado: true }); })
      .catch((erro) => { if (vivo) setDados({ userId, escolas: [], erro, carregado: true }); });
    return () => { vivo = false; };
  }, [ready, userId, carregar, versao]);

  const escolher = useCallback((id) => { guardarEscola(id); setGuardada(id); }, []);
  const recarregar = useCallback(() => setVersao((v) => v + 1), []);

  const value = useMemo(() => {
    const daConta = dados.userId === userId && userId;
    const escolas = daConta ? dados.escolas : [];
    const escola = escolaDaSessao(escolas, guardada);
    let estado = 'sem-sessao';
    if (userId) {
      if (!daConta || !dados.carregado) estado = 'a-carregar';
      else if (dados.erro) estado = 'erro';
      else estado = escolas.length ? 'pronta' : 'sem-escola';
    }
    return {
      escolas, escola, estado, erro: daConta ? dados.erro : null, escolher, recarregar,
      pode: (chave) => podeNaEscola(escola, chave),
    };
  }, [dados, userId, guardada, escolher, recarregar]);

  return <EscolaContext.Provider value={value}>{children}</EscolaContext.Provider>;
}

export const useEscola = () => useContext(EscolaContext);
