// Livraria Editora Adventista — Desenvolvido por Valentino Canguele
// © 2026 Valentino Canguele. Todos os direitos reservados. Proibido copiar, alterar ou redistribuir sem autorização escrita do autor.
/**
 * A porta da app Android e iOS: a app é dos alunos, dos encarregados e dos professores da escola (Edu_REDE) e da
 * equipa.
 * Quem não entrou vê as boas-vindas e entra; quem entrou com outra conta vê porque não pode usar a app. O site no
 * navegador fica como sempre, para toda a gente.
 *
 * A regra é a da Edge Function (supabase/functions/app/appAndroid.ts, `recusaDaApp`), que decide quem descarrega o APK.
 * Aqui só se fecha o ecrã: os dados continuam protegidos pela base de dados, como no site.
 */

import { temAreaNaEscola } from './escola';

/** As páginas que abrem sem sessão dentro da app: entrar, recuperar a palavra-passe e as regras. */
const SEM_SESSAO = [
  /^\/login(\/|$)/, /^\/forgot-password(\/|$)/, /^\/reset-password(\/|$)/,
  /^\/privacidade(\/|$)/, /^\/privacy(\/|$)/, /^\/politica-de-privacidade(\/|$)/,
  /^\/termos(\/|$)/, /^\/terms(\/|$)/, /^\/termos-e-condicoes(\/|$)/,
];
export const abreSemSessao = (pathname = '/') => SEM_SESSAO.some((re) => re.test(pathname || '/'));

/**
 * Esta conta pode usar a app? A equipa (admin, gestor) e quem está na escola, sim.
 * `escola`: a de escola_minha_area (ou null). Devolve { ok: true } ou { ok: false, codigo }.
 */
export function veredictoDaPorta({ role, escola } = {}) {
  if (role === 'admin' || role === 'manager') return { ok: true };
  if (temAreaNaEscola(escola)) return { ok: true };
  return { ok: false, codigo: 'fora_da_escola' };
}

/** O que a porta diz a quem não passa: título e texto, por razão. */
export const RAZOES_DA_PORTA = {
  fora_da_escola: {
    titulo: 'Esta conta ainda não está na escola',
    texto: 'A app é dos alunos, dos encarregados, dos professores e da equipa. Peça à secretaria que ligue a sua conta ao aluno, ao seu educando ou à sua ficha de professor. A loja da escola está no site, no navegador.',
  },
};

// A última resposta «pode» fica neste aparelho durante 30 dias: a porta não fecha só por falta de rede. Volta a
// confirmar-se em cada arranque com rede.
const CHAVE = 'livraria_app_porta';
const VALIDADE = 30 * 86400000;

export function portaLembrada(userId, agora = Date.now(), armazem = globalThis.localStorage) {
  if (!userId) return false;
  try {
    const v = JSON.parse(armazem?.getItem(CHAVE) || 'null');
    return !!v && v.id === userId && agora - Number(v.em) >= 0 && agora - Number(v.em) < VALIDADE;
  } catch {
    return false;
  }
}

export function lembrarPorta(userId, agora = Date.now(), armazem = globalThis.localStorage) {
  try { armazem?.setItem(CHAVE, JSON.stringify({ id: userId, em: agora })); } catch { /* sem armazenamento */ }
}

export function esquecerPorta(armazem = globalThis.localStorage) {
  try { armazem?.removeItem(CHAVE); } catch { /* sem armazenamento */ }
}
