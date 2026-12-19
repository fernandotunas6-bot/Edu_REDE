// Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).

// A demonstração do site: o build verdadeiro, com a loja falsa dos testes de ponta a ponta (e2e/lojaFalsa.js) a
// responder no próprio navegador em vez do Supabase. Serve para ver o site antes de haver o projecto Supabase da
// escola. Corre antes do site (vite.config.js põe-no à frente do main.jsx) e troca o `fetch`: o que vai para o
// Supabase falso responde a loja falsa; o resto segue para a rede.
//
// Os dados são de exemplo e vivem na memória da página: recarregar a página começa de novo. Uma barra no canto diz
// que é uma demonstração e deixa ver o site como visitante, como encarregada de educação, como professora ou como a
// administração da escola.
//
// A administração abre o painel de gestão escolar com uma escola inteira de exemplo (mais de 400 alunos, turmas,
// notas, pautas, pagamentos): aí, as tabelas e as funções da escola respondem numa base de dados verdadeira que corre
// no navegador (escola/base.js, com as migrações reais) e fica guardada entre visitas; «Recomeçar» repõe-na.
import './buffer.js';
import { LojaFalsa, SUPABASE_FALSO, livro } from '../e2e/lojaFalsa.js';
import { CONTA_DA_ENCARREGADA, CONTA_DA_PROFESSORA } from '../e2e/escolaFalsa.js';
import { produtosDaDemonstracao } from './produtos.js';

const CHAVE_DA_SESSAO = `sb-${new URL(SUPABASE_FALSO).hostname.split('.')[0]}-auth-token`;
const CHAVE_DO_PERFIL = 'livraria_profile';

const CONTAS = {
  encarregada: { ...CONTA_DA_ENCARREGADA, email: 'encarregada@demonstracao.invalid' },
  professora: { ...CONTA_DA_PROFESSORA, email: 'professora@demonstracao.invalid' },
  // A administração da escola: o painel inteiro (as quatro áreas da gestão escolar, o site, as configurações), sobre a
  // escola de exemplo (escola/dados.sql cria a mesma conta).
  administracao: {
    id: '00000000-0000-4000-8000-000000009010', name: 'Helena Sacatepe', email: 'administracao@demonstracao.invalid', role: 'admin',
    permissions: { escola_direccao: true, escola_secretaria: true, escola_pedagogico: true, escola_tesouraria: true, manage_settings: true },
  },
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
        publicacoes: loja.escola.publicacoes, entregas: loja.escola.entregas,
      },
    }));
  } catch { /* sem espaço: fica só na memória */ }
}

// A conta com que se entrou na demonstração (a barra guarda-a como o «Entrar» guardaria).
let contaActual = null;
try {
  const perfil = JSON.parse(localStorage.getItem(CHAVE_DO_PERFIL) || 'null');
  contaActual = Object.values(CONTAS).find((c) => c.id === perfil?.id) || null;
  if (contaActual) loja.perfis.push({ ...contaActual });
} catch { /* sem conta */ }
const naBaseDaEscola = contaActual?.id === CONTAS.administracao.id;

// A loja falsa liga-se a um «contexto» do Playwright: aqui o contexto só guarda quem responde (de imediato: o
// `ligar` chama o `route` antes de esperar por ele).
let responder = null;
loja.ligar({ route: async (_padrao, manipulador) => { responder = manipulador; } });

// Rotas que os testes não usam e o site pede ao abrir algumas páginas: respostas vazias, como numa escola sem dados.
const VAZIAS = {
  'GET /announcements': { announcements: [] },
  'GET /slides': { slides: [] },
  'GET /faqs': { faqs: [] },
  // o «Precisa de atenção» das lojas e dos postos do KanGest no Início: nada a ver
  'GET /admin/inicio/lojas': {},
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

// A base da escola (só na conta da administração): as tabelas da gestão escolar e as funções escola_*. As notícias, os
// eventos e o que o site mostra a toda a gente continuam na escola falsa, como para os visitantes.
const TABELAS_DA_ESCOLA = new Set([
  'anos_lectivos', 'trimestres', 'classes', 'disciplinas', 'cursos', 'plano_curricular', 'professores', 'salas', 'turmas',
  'atribuicoes', 'horarios', 'alunos', 'encarregados', 'aluno_encarregados', 'precos', 'matriculas', 'cobrancas',
  'pagamentos_escolares', 'pagamento_cobrancas', 'notas', 'exames', 'recursos', 'aulas', 'presencas', 'escola_justificacoes',
  'escola_pre_inscricoes', 'escola_avisos', 'escola_configuracoes', 'physical_stores',
]);
const FUNCOES_DO_SITE = new Set(['escola_oferta_publica', 'escola_noticias_publicas', 'escola_noticia', 'escola_calendario_publico']);

function vaiParaABase(url) {
  if (!naBaseDaEscola) return false;
  const m = url.pathname.match(/^\/rest\/v1\/(rpc\/)?([a-z0-9_]+)$/);
  if (!m) return false;
  return m[1] ? m[2].startsWith('escola_') && !FUNCOES_DO_SITE.has(m[2]) : TABELAS_DA_ESCOLA.has(m[2]);
}

async function respostaDaBase(pedido, url) {
  const { responderNaBase } = await import('./escola/base.js');
  const headers = {};
  pedido.headers.forEach((v, k) => { headers[k.toLowerCase()] = v; });
  const body = ['GET', 'HEAD'].includes(pedido.method) ? '' : await pedido.text();
  try {
    const r = await responderNaBase({ method: pedido.method, path: url.pathname, params: url.searchParams, headers, body }, contaActual, aviso.progresso);
    const semCorpo = r.status === 204 || r.status === 304 || pedido.method === 'HEAD';
    return new Response(semCorpo ? null : r.body, { status: r.status, headers: r.headers });
  } catch (e) {
    aviso.erro(e);
    return new Response(JSON.stringify({ code: 'DEMO1', message: `A base de dados da demonstração não abriu: ${e.message}`, details: null, hint: null }),
      { status: 503, headers: { 'content-type': 'application/json' } });
  }
}

// Os ficheiros da sala de aula. O Supabase falso não guarda nada e a ligação «assinada» que a página abre numa janela
// nova é dele (não existe na rede): o que se envia fica na memória deste separador e a janela recebe-o daqui; os
// anexos de exemplo, que não existem, abrem uma página a dizê-lo.
const PASTA_DOS_FICHEIROS = '/storage/v1/object/';
const ficheirosEnviados = new Map();
async function guardarFicheiro(pedido, url) {
  const caminho = decodeURIComponent(url.pathname.slice(PASTA_DOS_FICHEIROS.length));
  try {
    const formulario = (pedido.headers.get('content-type') || '').includes('multipart/form-data') ? await pedido.clone().formData() : null;
    const ficheiro = formulario ? [...formulario.values()].find((v) => v instanceof Blob) : await pedido.clone().blob();
    // Um texto sem o charset abria com os acentos trocados.
    const texto = ficheiro?.type.startsWith('text/') && !/charset/i.test(ficheiro.type);
    if (ficheiro) ficheirosEnviados.set(caminho, texto ? new Blob([ficheiro], { type: `${ficheiro.type};charset=utf-8` }) : ficheiro);
  } catch { /* fica sem o ficheiro: abre a página de exemplo */ }
}
function enderecoParaAJanela(endereco) {
  let url;
  try { url = new URL(endereco, location.href); } catch { return endereco; }
  if (url.origin !== SUPABASE_FALSO || !url.pathname.startsWith(`${PASTA_DOS_FICHEIROS}sign/`)) return endereco;
  const caminho = decodeURIComponent(url.pathname.slice(`${PASTA_DOS_FICHEIROS}sign/`.length));
  const ficheiro = ficheirosEnviados.get(caminho);
  if (ficheiro) return URL.createObjectURL(ficheiro);
  const caminhoSemPasta = caminho.slice(caminho.indexOf('/') + 1);
  const anexo = [...loja.escola.publicacoes, ...loja.escola.entregas].flatMap((p) => p.anexos || []).find((a) => a.caminho === caminhoSemPasta);
  const nome = anexo?.nome || caminho.split('/').pop();
  const escapar = (t) => t.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const pagina = `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${escapar(nome)}</title>
<body style="font:16px/1.5 system-ui,sans-serif;max-width:32rem;margin:15vh auto;padding:0 1.5rem;color:#1e293b">
<h1 style="font-size:1.25rem">${escapar(nome)}</h1>
<p>Este anexo é um exemplo da demonstração: o ficheiro não existe. Os ficheiros que juntar a um trabalho ou a uma
resposta abrem-se a sério enquanto este separador estiver aberto.</p></body>`;
  return URL.createObjectURL(new Blob([pagina], { type: 'text/html' }));
}
// A janela vazia que a sala abre no clique (window.open('', '_blank')) e para onde manda depois a ligação: só a mudança
// de endereço passa pela troca; o resto (fechar, escrever, imprimir) vai direito à janela.
const abrirJanela = window.open.bind(window);
window.open = function abrirNaDemonstracao(endereco, ...resto) {
  const janela = abrirJanela(endereco, ...resto);
  if (!janela || endereco) return janela;
  const localizacao = {
    get href() { return janela.location.href; },
    set href(u) { janela.location.href = enderecoParaAJanela(u); },
    assign: (u) => janela.location.assign(enderecoParaAJanela(u)),
    replace: (u) => janela.location.replace(enderecoParaAJanela(u)),
  };
  return new Proxy(janela, {
    get(alvo, nome) {
      if (nome === 'location') return localizacao;
      const v = Reflect.get(alvo, nome);
      return typeof v === 'function' ? v.bind(alvo) : v;
    },
    set(alvo, nome, v) {
      if (nome === 'location') { alvo.location.href = enderecoParaAJanela(String(v)); return true; }
      return Reflect.set(alvo, nome, v);
    },
  });
};

globalThis.fetch = function fetchDaDemonstracao(entrada, opcoes) {
  const pedido = new Request(entrada, opcoes);
  const url = new URL(pedido.url);
  if (url.origin !== SUPABASE_FALSO) return fetchDaRede(entrada, opcoes);
  if (vaiParaABase(url)) return respostaDaBase(pedido, url);
  if (['POST', 'PUT'].includes(pedido.method) && url.pathname.startsWith(PASTA_DOS_FICHEIROS) && !url.pathname.startsWith(`${PASTA_DOS_FICHEIROS}sign/`)) {
    return guardarFicheiro(pedido, url).then(() => respostaDaLoja(pedido));
  }
  return respostaDaLoja(pedido).finally(() => { if (pedido.method !== 'GET') guardarEstado(); });
};

// O aviso da base da escola enquanto se prepara (a primeira vez leva uns segundos) ou se não abrir.
const aviso = (() => {
  let el = null;
  let fim = null;
  const caixa = () => {
    if (el) return el;
    el = document.createElement('div');
    el.setAttribute('role', 'status');
    el.dataset.demonstracaoBase = '';
    el.style.cssText = [
      'position:fixed', 'top:12px', 'left:50%', 'transform:translateX(-50%)', 'z-index:2147483001', 'width:min(420px,calc(100vw - 24px))',
      'padding:12px 16px', 'border-radius:14px', 'background:#052757', 'color:#fff', 'font:500 13px/1.4 system-ui,sans-serif',
      'box-shadow:0 10px 30px rgba(0,0,0,.3)',
    ].join(';');
    document.body.append(el);
    return el;
  };
  return {
    progresso({ texto, fraccao }) {
      if (!document.body) return;
      clearTimeout(fim);
      const c = caixa();
      const pct = Math.round(Math.min(1, Math.max(0, fraccao)) * 100);
      c.innerHTML = '';
      const t = document.createElement('div');
      t.textContent = pct >= 100 ? 'A base de dados da escola está pronta.' : `${texto} ${pct}%`;
      const nota = document.createElement('div');
      nota.style.cssText = 'opacity:.75;font-size:12px;margin-top:2px';
      nota.textContent = 'Escola de exemplo da demonstração: só da primeira vez demora.';
      const barraP = document.createElement('div');
      barraP.style.cssText = 'height:6px;border-radius:999px;background:rgba(255,255,255,.2);margin-top:8px;overflow:hidden';
      const enchido = document.createElement('div');
      enchido.style.cssText = `height:100%;width:${pct}%;background:#f5a623;transition:width .2s`;
      barraP.append(enchido);
      c.append(t, nota, barraP);
      if (pct >= 100) fim = setTimeout(() => { el?.remove(); el = null; }, 1200);
    },
    erro(e) {
      if (!document.body) return;
      clearTimeout(fim);
      const c = caixa();
      c.style.background = '#8a1c1c';
      c.textContent = `A base de dados da demonstração não abriu: ${e.message || e}`;
      const tentar = document.createElement('button');
      tentar.type = 'button';
      tentar.textContent = 'Tentar de novo';
      tentar.style.cssText = 'display:block;margin-top:8px;border:0;border-radius:999px;padding:4px 12px;font:600 12px system-ui;cursor:pointer';
      tentar.addEventListener('click', () => location.reload());
      c.append(tentar);
    },
  };
})();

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
  location.assign(!conta ? '/' : qual === 'administracao' ? '/admin?tab=escola&vista=estado' : '/escola');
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
  for (const [valor, texto] of [['visitante', 'Visitante'], ['encarregada', 'Encarregada (Joana Kiala)'], ['professora', 'Professora (Marta Chissola)'], ['administracao', 'Administração (painel de gestão)']]) {
    const o = document.createElement('option');
    o.value = valor;
    o.textContent = texto;
    o.selected = valor === actual;
    escolha.append(o);
  }
  escolha.addEventListener('change', () => verComo(escolha.value));
  // Na administração: repor a escola de exemplo tal como veio (o que se mudou no painel fica guardado até lá).
  const recomecar = document.createElement('button');
  recomecar.type = 'button';
  recomecar.textContent = 'Recomeçar';
  recomecar.title = 'Repor a escola de exemplo tal como veio';
  recomecar.style.cssText = 'border:1px solid rgba(255,255,255,.5);border-radius:999px;background:transparent;color:#fff;font:600 12px system-ui,sans-serif;cursor:pointer;padding:3px 10px';
  recomecar.addEventListener('click', async () => {
    if (!confirm('Repor a escola de exemplo tal como veio? O que mudou no painel perde-se.')) return;
    recomecar.disabled = true;
    const { recomecar: apagar } = await import('./escola/base.js');
    await apagar();
    location.reload();
  });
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
    recomecar.hidden = !aberta || !naBaseDaEscola;
    el.style.padding = aberta ? '6px 8px 6px 12px' : '6px 10px';
    // Recolhida no telemóvel, é uma aba encostada à margem.
    el.style.borderRadius = estreito && !aberta ? '0 999px 999px 0' : '999px';
  };
  abrir.addEventListener('click', () => mostrar(true));
  recolher.addEventListener('click', () => mostrar(false));
  el.append(abrir, rotulo, escolha, recomecar, recolher);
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
