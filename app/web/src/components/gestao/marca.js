// Livraria Editora Adventista — Desenvolvido por Valentino Canguele · 926 445 277 · valentinocanguele@gmail.com
// © 2026 Valentino Canguele. Todos os direitos reservados. Proibido copiar, alterar ou redistribuir sem autorização escrita do autor.

/**
 * A marca do Painel de Gestão: o nome e o logótipo da escola (os do painel, em Configurações; sem
 * logotipo, o emblema de omissão, normal e claro para os fundos escuros) e as cores.
 */
import { logoDoSite, nomeDoSite } from '@/lib/brand';

export const MARCA = {
  // Edu_REDE: o nome e o logotipo são os do painel (Configurações), lidos a cada uso.
  get nome() { return nomeDoSite(); },
  get logoAzul() { return logoDoSite(); },
  get logoBranco() { return logoDoSite('claro'); },
  // Edu_REDE: as cores do logotipo do colégio (lib/brand.js, CORES_DO_LOGOTIPO), com o amarelo nos acentos.
  // Os nomes (petróleo, marinho…) ficaram os da Livraria, para os componentes do painel não mudarem.
  petroleo: '#083d87',
  petroleoEscuro: '#052757',
  petroleoProfundo: '#031b3e',
  petroleoClaro: '#9cc3e6',
  ouro: '#f9b61e',
  // o laranja da sombra das faixas do logotipo: vai com o amarelo nos degradês
  laranja: '#f68b1f',
  ouroTexto: '#7a5716',
  tinta: '#1d2a3f',
  papel: '#fffdf8',
  // dourado claro: texto pequeno sobre o azul-marinho (contraste acima de 4,5 na faixa escura)
  ouroClaro: '#fde9b5',
  // os nomes por papel que os componentes usam (faixa, fundos escuros, barras, linhas)
  marinho: '#052757',
  marinhoProfundo: '#031b3e',
  azul: '#083d87',
  ciano: '#083d87',
};

// Cada loja com a sua cor (a mesma na fita, nas últimas vendas e na lista), pela ordem em que o painel as dá.
const CORES_LOJAS = ['#083d87', '#8b5cf6', '#f59e0b', '#ec4899', '#14b8a6', '#6366f1', '#84cc16', '#f97316'];
export const COR_ONLINE = '#10b981';

/** A cor de uma loja: o online é sempre verde; as outras pela posição na lista de lojas. */
export function corDaLoja(id, alvos) {
  if (id === 'online') return COR_ONLINE;
  const i = (alvos || []).filter((a) => a.id !== 'online').findIndex((a) => a.id === id);
  return CORES_LOJAS[(i < 0 ? 0 : i) % CORES_LOJAS.length];
}

/** Medalha do ranking (1.º, 2.º, 3.º). */
export const MEDALHAS = ['#d4a73f', '#c0c7d1', '#c9875a'];
