// Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).

// A demonstração do site: o build verdadeiro, com a loja falsa dos testes de ponta a ponta (e2e/lojaFalsa.js) a
// responder no próprio navegador em vez do Supabase. Serve para ver o site antes de haver o projecto Supabase da
// escola. Corre antes do site (vite.config.js põe-no à frente do main.jsx) e troca o `fetch`: o que vai para o
// Supabase falso responde a loja falsa; o resto segue para a rede.
//
// Os dados são de exemplo e vivem na memória da página: recarregar a página começa de novo. Uma barra no canto diz
// que é uma demonstração e deixa ver o site como visitante, como encarregada de educação ou como professora.
import './buffer.js';
import { LojaFalsa, SUPABASE_FALSO, livro } from '../e2e/lojaFalsa.js';
import { CONTA_DA_ENCARREGADA, CONTA_DA_PROFESSORA } from '../e2e/escolaFalsa.js';
import { produtosDaDemonstracao } from './produtos.js';

const CHAVE_DA_SESSAO = `sb-${new URL(SUPABASE_FALSO).hostname.split('.')[0]}-auth-token`;
const CHAVE_DO_PERFIL = 'livraria_profile';

const CONTAS = {
  encarregada: { ...CONTA_DA_ENCARREGADA, email: 'encarregada@demonstracao.invalid' },
  professora: { ...CONTA_DA_PROFESSORA, email: 'professora@demonstracao.invalid' },
};

const loja = new LojaFalsa();
loja.livros = produtosDaDemonstracao(livro);
Object.assign(loja.definicoes, {
  site_name: 'Colégio Adventista do Huambo', tagline: 'Educação Adventista, rumo à excelência',
  contact_address: 'Rua Bié (Igreja Central Adventista), Huambo',
  contact_email: 'secretaria@demonstracao.invalid', order_number_prefix: 'CA-',
  shipping_free_threshold: 30000, shipping_cost: 1500,
});
loja.lojas = [
  {
    id: 'campus-luanda', name: 'Campus de Luanda', province: 'Luanda', address: 'Rua da Missão, 12 — Maianga', phone: '',
    hours: 'Seg–Sex 7h30–17h', active: true, pickup_enabled: true, sort_order: 1,
  },
  {
    id: 'campus-huambo', name: 'Campus do Huambo', province: 'Huambo', address: 'Av. da Independência, 40',
    hours: 'Seg–Sex 7h30–17h', active: true, pickup_enabled: true, sort_order: 2,
  },
];
const balcao = loja.pagamentos.find((p) => p.code === 'balcao');
if (balcao) balcao.name = 'Pagar na secretaria da escola';
loja.serieDasEncomendas = '2027-';

// As encomendas e o stock sobrevivem ao recarregar (a página de sucesso e o rastreio abrem em página nova), e o que a
// escola mudou também (trocar de conta recarrega: o pedido de justificação da encarregada chega à directora de turma);
// fechar o separador começa de novo.
const CHAVE_DO_ESTADO = 'demonstracao-estado';
try {
  const estado = JSON.parse(sessionStorage.getItem(CHAVE_DO_ESTADO) || 'null');
  if (estado) {
    loja.encomendas = estado.encomendas || [];
    loja.sequencia = estado.sequencia || 0;
    for (const l of loja.livros) if (estado.stock?.[l.id] != null) l.stock = estado.stock[l.id];
    if (estado.escola) Object.assign(loja.escola, estado.escola);
  }
} catch { /* começa de novo */ }
function guardarEstado() {
  try {
    sessionStorage.setItem(CHAVE_DO_ESTADO, JSON.stringify({
      encomendas: loja.encomendas, sequencia: loja.sequencia, stock: Object.fromEntries(loja.livros.map((l) => [l.id, l.stock])),
      escola: {
        aulas: loja.escola.aulas, notas: loja.escola.notas, justificacoes: loja.escola.justificacoes, recebeAvisos: loja.escola.recebeAvisos,
      },
    }));
  } catch { /* sem espaço: fica só na memória */ }
}

// A conta com que se entrou na demonstração (a barra guarda-a como o «Entrar» guardaria).
try {
  const perfil = JSON.parse(localStorage.getItem(CHAVE_DO_PERFIL) || 'null');
  const conta = Object.values(CONTAS).find((c) => c.id === perfil?.id);
  if (conta) loja.perfis.push({ ...conta });
} catch { /* sem conta */ }

// A loja falsa liga-se a um «contexto» do Playwright: aqui o contexto só guarda quem responde (de imediato: o
// `ligar` chama o `route` antes de esperar por ele).
let responder = null;
loja.ligar({ route: async (_padrao, manipulador) => { responder = manipulador; } });

// Rotas que os testes não usam e o site pede ao abrir algumas páginas: respostas vazias, como numa escola sem dados.
const VAZIAS = {
  'GET /announcements': { announcements: [] },
  'GET /slides': { slides: [] },
  'GET /faqs': { faqs: [] },
};

const fetchDaRede = globalThis.fetch.bind(globalThis);

async function respostaDaLoja(pedido) {
  const corpo = ['GET', 'HEAD'].includes(pedido.method) ? '' : await pedido.clone().text();
  const url = new URL(pedido.url);
  const rota = `${pedido.method} ${url.pathname.replace('/functions/v1/app', '')}`;
  if (VAZIAS[rota]) {
    return new Response(JSON.stringify(VAZIAS[rota]), { status: 200, headers: { 'content-type': 'application/json' } });
  }
  const cabecalhos = {};
  pedido.headers.forEach((v, k) => { cabecalhos[k.toLowerCase()] = v; });
  return new Promise((resolve, reject) => {
    const request = {
      url: () => pedido.url,
      method: () => pedido.method,
      headers: () => cabecalhos,
      postData: () => corpo || null,
      postDataJSON: () => (corpo ? JSON.parse(corpo) : null),
    };
    responder({
      request: () => request,
      fulfill: ({ status = 200, headers = {}, body = '' }) => {
        const semCorpo = status === 204 || status === 304;
        resolve(new Response(semCorpo ? null : body, { status, headers }));
      },
      continue: () => resolve(fetchDaRede(pedido)),
      abort: () => reject(new TypeError('Failed to fetch')),
    });
  });
}

globalThis.fetch = function fetchDaDemonstracao(entrada, opcoes) {
  const pedido = new Request(entrada, opcoes);
  if (new URL(pedido.url).origin !== SUPABASE_FALSO) return fetchDaRede(entrada, opcoes);
  return respostaDaLoja(pedido).finally(() => { if (pedido.method !== 'GET') guardarEstado(); });
};

// O canal em tempo real do Supabase não tem para onde ligar: fica «a ligar», calado, em vez de falhar e tentar outra
// vez sem fim (com erros na consola a cada tentativa).
class SocketCalado extends EventTarget {
  constructor(url) {
    super();
    Object.assign(this, { url: String(url), readyState: 0, protocol: '', extensions: '', bufferedAmount: 0, binaryType: 'blob' });
  }

  send() {}

  close() { this.readyState = 3; }
}
const WebSocketDaRede = globalThis.WebSocket;
globalThis.WebSocket = new Proxy(WebSocketDaRede, {
  construct(alvo, args) {
    if (String(args[0] || '').includes(new URL(SUPABASE_FALSO).hostname)) return new SocketCalado(args[0]);
    return Reflect.construct(alvo, args);
  },
});

/** Entra (ou sai) com uma conta de exemplo, como depois de «Entrar», e recarrega na página certa. */
function verComo(qual) {
  localStorage.removeItem(CHAVE_DA_SESSAO);
  localStorage.removeItem(CHAVE_DO_PERFIL);
  const conta = CONTAS[qual];
  if (conta) {
    const b64 = (o) => btoa(JSON.stringify(o)).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
    const agora = Math.floor(Date.now() / 1000);
    const expira = agora + 7 * 86400;
    const token = [
      b64({ alg: 'HS256', typ: 'JWT' }),
      b64({ sub: conta.id, email: conta.email, aud: 'authenticated', role: 'authenticated', exp: expira, amr: [{ method: 'password', timestamp: agora }] }),
      'demonstracao',
    ].join('.');
    const user = { id: conta.id, email: conta.email, aud: 'authenticated', role: 'authenticated', app_metadata: { provider: 'email' }, user_metadata: {} };
    localStorage.setItem(CHAVE_DA_SESSAO, JSON.stringify({
      access_token: token, refresh_token: 'demonstracao', token_type: 'bearer', expires_in: 7 * 86400, expires_at: expira, user,
    }));
    localStorage.setItem(CHAVE_DO_PERFIL, JSON.stringify({ ...conta, collectionName: 'users', collectionId: 'users', verified: true }));
  }
  location.assign(conta ? '/escola' : '/');
}

function barra() {
  const perfil = (() => { try { return JSON.parse(localStorage.getItem(CHAVE_DO_PERFIL) || 'null'); } catch { return null; } })();
  const actual = Object.entries(CONTAS).find(([, c]) => c.id === perfil?.id)?.[0] || 'visitante';
  const estreito = matchMedia('(max-width: 640px)').matches;

  const el = document.createElement('div');
  el.setAttribute('role', 'region');
  el.setAttribute('aria-label', 'Demonstração');
  el.dataset.demonstracao = '';
  // No telemóvel fica a meio da margem esquerda, recolhida: em baixo tapava a barra de compra e os botões do carrinho.
  el.style.cssText = [
    'position:fixed', estreito ? 'left:0' : 'left:12px', estreito ? 'top:42%' : 'bottom:12px', 'z-index:2147483000', 'display:flex',
    'align-items:center', 'gap:8px', 'padding:6px 8px 6px 12px', 'border-radius:999px', 'background:#052757', 'color:#fff',
    'font:600 12px/1.2 system-ui,sans-serif', 'box-shadow:0 6px 20px rgba(0,0,0,.25)', 'max-width:calc(100vw - 24px)',
  ].join(';');

  const abrir = document.createElement('button');
  abrir.type = 'button';
  abrir.textContent = 'Demo';
  abrir.setAttribute('aria-label', 'Abrir a barra da demonstração');
  abrir.style.cssText = 'border:0;background:transparent;color:#fff;font:700 12px system-ui,sans-serif;cursor:pointer;padding:2px 4px';

  const rotulo = document.createElement('label');
  rotulo.textContent = 'Demonstração · ver como';
  rotulo.htmlFor = 'demonstracao-conta';
  const escolha = document.createElement('select');
  escolha.id = 'demonstracao-conta';
  escolha.style.cssText = 'border:0;border-radius:999px;padding:4px 8px;font:600 12px system-ui,sans-serif;color:#052757;background:#fff;max-width:52vw';
  for (const [valor, texto] of [['visitante', 'Visitante'], ['encarregada', 'Encarregada (Joana Kiala)'], ['professora', 'Professora (Marta Chissola)']]) {
    const o = document.createElement('option');
    o.value = valor;
    o.textContent = texto;
    o.selected = valor === actual;
    escolha.append(o);
  }
  escolha.addEventListener('change', () => verComo(escolha.value));
  const recolher = document.createElement('button');
  recolher.type = 'button';
  recolher.textContent = '×';
  recolher.setAttribute('aria-label', 'Recolher a barra da demonstração');
  recolher.style.cssText = 'border:0;background:transparent;color:#fff;font:700 16px system-ui;cursor:pointer;padding:0 4px';

  const mostrar = (aberta) => {
    abrir.hidden = aberta;
    rotulo.hidden = !aberta;
    escolha.hidden = !aberta;
    recolher.hidden = !aberta;
    el.style.padding = aberta ? '6px 8px 6px 12px' : '6px 10px';
    // Recolhida no telemóvel, é uma aba encostada à margem.
    el.style.borderRadius = estreito && !aberta ? '0 999px 999px 0' : '999px';
  };
  abrir.addEventListener('click', () => mostrar(true));
  recolher.addEventListener('click', () => mostrar(false));
  el.append(abrir, rotulo, escolha, recolher);
  mostrar(!estreito);
  document.body.append(el);

  // Com uma janela aberta (o carrinho, a pesquisa, o menu), a barra sai do caminho.
  let pendente = false;
  new MutationObserver(() => {
    if (pendente) return;
    pendente = true;
    requestAnimationFrame(() => {
      pendente = false;
      el.style.display = document.querySelector('[role="dialog"], [role="alertdialog"]') ? 'none' : 'flex';
    });
  }).observe(document.body, { childList: true, subtree: true });
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', barra);
else barra();

// Para ver na consola do navegador o que a demonstração respondeu (rotas desconhecidas, encomendas, pré-inscrições).
globalThis.demonstracao = { loja };
