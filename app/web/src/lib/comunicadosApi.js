// REDE — comunicados da escola: avisos para a escola toda, a equipa, as famílias ou uma turma.
//
// Quem envia: `enviar_comunicados` para qualquer destino; o professor, só para as turmas que lecciona.
// Quem lê: a RLS (private.ve_comunicado_linha) decide; aqui só se mostra o que a base de dados devolve.
// As leituras (comunicado_leituras) dão o «lido» de cada pessoa e, ao autor, quantos já leram.
// Os comunicados novos chegam em tempo real (publicação supabase_realtime, com a mesma RLS).
import { supabase } from '@/lib/supabaseClient';

const ok = ({ data, error }) => { if (error) throw error; return data; };

export const DESTINOS = {
  escola: 'Toda a escola',
  equipa: 'Equipa',
  familias: 'Famílias',
  turma: 'Uma turma',
};

export function validarComunicado({ titulo, corpo, destino, turmaId }) {
  const t = String(titulo || '').trim();
  const c = String(corpo || '').trim();
  if (t.length < 3 || t.length > 120) return 'Escreva um título (3 a 120 letras).';
  if (!c || c.length > 5000) return 'Escreva a mensagem (até 5000 letras).';
  if (!DESTINOS[destino]) return 'Escolha a quem se destina.';
  if (destino === 'turma' && !turmaId) return 'Escolha a turma.';
  return null;
}

/**
 * Junta a cada comunicado se a pessoa já o leu e quantas leituras se vêem (o autor e quem envia
 * comunicados vêem todas; os outros, só a sua). Os importantes por ler vêm primeiro; depois, do mais novo.
 */
export function prepararFeed(comunicados, userId) {
  return comunicados
    .map((c) => {
      const leituras = c.comunicado_leituras || [];
      return { ...c, lido: c.autor === userId || leituras.some((l) => l.user_id === userId), leituras: leituras.length };
    })
    .sort((a, b) => (Number(b.importante && !b.lido) - Number(a.importante && !a.lido))
      || String(b.created_at).localeCompare(String(a.created_at)));
}

export const porLer = (feed) => feed.filter((c) => !c.lido).length;

export async function listarComunicados(escolaId, { limite = 50 } = {}, client = supabase) {
  return ok(await client.from('comunicados')
    .select('*, turmas(nome), comunicado_leituras(user_id)')
    .eq('escola_id', escolaId)
    .order('created_at', { ascending: false })
    .limit(limite)) || [];
}

export async function enviarComunicado(escolaId, { titulo, corpo, destino, turmaId = null, importante = false }, client = supabase) {
  return ok(await client.from('comunicados').insert({
    escola_id: escolaId,
    titulo: String(titulo).trim(),
    corpo: String(corpo).trim(),
    destino,
    turma_id: destino === 'turma' ? turmaId : null,
    importante: !!importante,
  }).select().single());
}

export async function marcarComoLido(escolaId, comunicadoId, userId, client = supabase) {
  ok(await client.from('comunicado_leituras').upsert(
    { comunicado_id: comunicadoId, escola_id: escolaId, user_id: userId },
    { onConflict: 'comunicado_id,user_id', ignoreDuplicates: true },
  ));
}

export async function apagarComunicado(comunicadoId, client = supabase) {
  const linhas = ok(await client.from('comunicados').delete().eq('id', comunicadoId).select('id'));
  if (!linhas?.length) throw new Error('Não foi possível apagar este comunicado.');
}

/** Chama `aoMudar` quando um comunicado da escola entra, muda ou sai. Devolve a função que desliga. */
export function seguirComunicados(escolaId, aoMudar, client = supabase) {
  if (!escolaId || typeof client?.channel !== 'function') return () => {};
  const canal = client.channel(`comunicados:${escolaId}`)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'comunicados', filter: `escola_id=eq.${escolaId}` }, () => aoMudar())
    .subscribe();
  return () => { client.removeChannel(canal); };
}

export function mensagemComunicados(err) {
  const m = String(err?.message || '');
  if (/row-level security|permission denied/i.test(m)) return 'Não tem permissão para enviar para esse destino.';
  if (/comunicados_titulo_check/.test(m)) return 'Escreva um título (3 a 120 letras).';
  if (/comunicados_corpo_check/.test(m)) return 'Escreva a mensagem (até 5000 letras).';
  if (/foreign key/i.test(m)) return 'Essa turma não pertence a esta escola.';
  return m || 'Algo correu mal. Tente outra vez.';
}
