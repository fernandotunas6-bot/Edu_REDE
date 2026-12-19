// REDE — os membros de uma escola (migrações escolas_multi_tenant e membros_da_escola).
//
// Ler e acrescentar passam por funções da base de dados, que só respondem a quem tem
// `gerir_membros` nessa escola. Activar, desactivar, mudar permissões e retirar vão à tabela, e a
// RLS recusa o que a pessoa não pode (tocar na direcção, dar o que não tem, outra escola).
import { supabase } from '@/lib/supabaseClient';
import { CHAVES_PERMISSOES_ESCOLA, PAPEIS_ESCOLA } from '@/lib/permissoesEscola';

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

export async function listarMembros(escolaId, client = supabase) {
  const { data, error } = await client.rpc('membros_da_escola', { p_escola: escolaId });
  if (error) throw error;
  return Array.isArray(data) ? data : [];
}

/** Só as chaves conhecidas, só as ligadas, e nenhuma para encarregados e alunos. */
export function limparPermissoes(papel, permissoes = {}) {
  if (!PAPEIS_ESCOLA[papel]?.gestao || PAPEIS_ESCOLA[papel]?.todas) return {};
  return Object.fromEntries(CHAVES_PERMISSOES_ESCOLA.filter((k) => permissoes?.[k] === true).map((k) => [k, true]));
}

/** O erro do formulário, antes de ir à rede; `null` se estiver bem. */
export function validarNovoMembro({ email, papel }) {
  if (!EMAIL.test(String(email || '').trim())) return 'Escreva o email da conta da pessoa.';
  if (!PAPEIS_ESCOLA[papel]) return 'Escolha o papel.';
  return null;
}

export async function adicionarMembro({ escolaId, email, papel, permissoes }, client = supabase) {
  const { data, error } = await client.rpc('adicionar_membro_por_email', {
    p_escola: escolaId, p_email: String(email).trim(), p_papel: papel, p_permissoes: limparPermissoes(papel, permissoes),
  });
  if (error) throw error;
  return data;
}

export async function actualizarMembro(id, campos, client = supabase) {
  const { data, error } = await client.from('escola_membros').update(campos).eq('id', id).select('id');
  if (error) throw error;
  if (!data?.length) throw new Error('Não foi possível mudar este membro.');
}

export async function retirarMembro(id, client = supabase) {
  const { data, error } = await client.from('escola_membros').delete().eq('id', id).select('id');
  if (error) throw error;
  if (!data?.length) throw new Error('Não foi possível retirar este membro.');
}

/** A mensagem que se mostra: as da base de dados já estão em português; as outras, genéricas. */
export function mensagemDeErro(err) {
  const m = String(err?.message || '');
  if (/row-level security|permission denied/i.test(m)) return 'Não tem permissão para isso nesta escola.';
  if (/check constraint/i.test(m)) return 'Esses dados não são válidos para este papel.';
  return m || 'Algo correu mal. Tente outra vez.';
}
