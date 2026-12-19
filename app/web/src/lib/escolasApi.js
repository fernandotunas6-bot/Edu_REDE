// REDE — as escolas da sessão (migração escolas_multi_tenant).
//
// `public.minhas_escolas()` devolve as escolas activas onde a conta tem um papel activo, com os
// papéis e as permissões que lá tem. A escola escolhida guarda-se no navegador só como
// preferência: a base de dados volta a confirmar a pertença em cada pedido (RLS), por isso uma
// escola guardada que já não é da pessoa é simplesmente ignorada.
import { supabase } from '@/lib/supabaseClient';

export const CHAVE_ESCOLA_GUARDADA = 'rede-escola';

/** [{ id, nome, slug, logo_url, papeis: [], permissoes: [] }] (vazia sem sessão ou sem escolas). */
export async function minhasEscolas(client = supabase) {
  const { data, error } = await client.rpc('minhas_escolas');
  if (error) throw error;
  return (Array.isArray(data) ? data : []).map((e) => ({
    id: e.id,
    nome: e.nome,
    slug: e.slug,
    logo_url: e.logo_url || null,
    papeis: Array.isArray(e.papeis) ? e.papeis : [],
    permissoes: Array.isArray(e.permissoes) ? e.permissoes : [],
  }));
}

/** A escola da sessão: a guardada, se ainda for uma das da pessoa; senão a primeira. */
export function escolaDaSessao(escolas, guardadaId) {
  if (!Array.isArray(escolas) || escolas.length === 0) return null;
  return escolas.find((e) => e.id === guardadaId) || escolas[0];
}

export function lerEscolaGuardada(storage = globalThis.localStorage) {
  try { return storage?.getItem(CHAVE_ESCOLA_GUARDADA) || null; } catch { return null; }
}

export function guardarEscola(id, storage = globalThis.localStorage) {
  try {
    if (id) storage?.setItem(CHAVE_ESCOLA_GUARDADA, id);
    else storage?.removeItem(CHAVE_ESCOLA_GUARDADA);
  } catch { /* navegação privada: fica só nesta visita */ }
}
