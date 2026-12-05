// Livraria Editora Adventista — Desenvolvido por Valentino Canguele
// © 2026 Valentino Canguele. Todos os direitos reservados. Proibido copiar, alterar ou redistribuir sem autorização escrita do autor.
import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { BookOpen, CalendarDays, Globe, Loader2, LogIn, LogOut, RefreshCw, Truck, UserPlus, Wallet, WifiOff } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { CANONICAL_ORIGIN } from '@/lib/canonicalHost';
import { pluginBrowser } from '@/lib/nativeApp';
import {
  RAZOES_DA_PORTA, abreSemSessao, esquecerPorta, lembrarPorta, portaLembrada, veredictoDaPorta,
} from '@/lib/portaDaApp';
import { useMarca } from '@/hooks/useMarca';
import { temAreaNaEscola } from '@/lib/escola';

const O_QUE_TRAZ = [
  [BookOpen, 'Notas e faltas', 'Do aluno, por disciplina e por trimestre.'],
  [CalendarDays, 'O horário', 'As aulas da turma, dia a dia.'],
  [Wallet, 'As propinas', 'O que está pago e o que falta pagar.'],
  [Truck, 'Colportores e equipa', 'O trabalho do dia, as entregas e o painel.'],
];

async function abrirOSite() {
  const browser = await pluginBrowser();
  if (browser?.open) await browser.open({ url: CANONICAL_ORIGIN });
  else window.open(CANONICAL_ORIGIN, '_blank', 'noopener');
}

/** O ecrã que cobre a app: o fundo da marca, o logótipo e o conteúdo de cada caso. */
function Ecra({ titulo, children, rotulo = 'porta-da-app-titulo' }) {
  const marca = useMarca();
  return (
    <div
      role="dialog" aria-modal="true" aria-labelledby={rotulo} data-porta-da-app
      className="safe-overlay fixed inset-0 z-[70] overflow-y-auto bg-[linear-gradient(160deg,hsl(216_55%_14%)_0%,hsl(216_55%_24%)_55%,hsl(191_87%_30%)_100%)] text-white"
    >
      <div className="mx-auto flex min-h-full w-full max-w-md flex-col px-6 py-8">
        <div className="flex items-center gap-3">
          <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/95 shadow-lg shadow-black/20">
            <img src={marca.emblema} alt="" className="h-8 w-8 object-contain" />
          </span>
          <div className="leading-tight">
            <p className="text-sm font-semibold">{marca.nome}</p>
            <p className="text-xs text-white/70">A app da escola</p>
          </div>
        </div>
        <h1 id={rotulo} className="mt-10 text-[1.75rem] font-bold leading-tight tracking-tight">{titulo}</h1>
        {children}
      </div>
    </div>
  );
}

const botaoClaro = 'control-press flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-white px-4 text-base font-semibold text-[hsl(216_55%_20%)] shadow-lg shadow-black/20 transition-colors hover:bg-white/90 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-white/70';
const botaoVidro = 'control-press flex h-12 w-full items-center justify-center gap-2 rounded-xl border border-white/25 bg-white/10 px-4 text-sm font-medium text-white backdrop-blur-xs transition-colors hover:bg-white/15 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-white/70';

/**
 * A porta da app (só dentro da app Android ou iOS, App.jsx): a app é da escola, dos colportores e da equipa
 * (lib/portaDaApp.js).
 * Quem entrou e já foi confirmado neste aparelho passa logo, mesmo sem rede; a confirmação refaz-se em cada arranque.
 */
export default function PortaDaApp() {
  const { user, ready, logout } = useAuth() || {};
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const [tentativa, setTentativa] = useState(0);
  const [estado, setEstado] = useState({ id: null, v: 'a-ver', codigo: '' });
  const id = user?.id || null;
  const role = user?.role || '';

  useEffect(() => {
    if (!id) return undefined;
    let vivo = true;
    (async () => {
      // A equipa não precisa da ficha de colportor.
      if (veredictoDaPorta({ role }).ok) {
        lembrarPorta(id);
        if (vivo) setEstado({ id, v: 'ok', codigo: '' });
        return;
      }
      try {
        // na escola (aluno, encarregado, professor)? Sem a migração ou sem resposta, não; a ficha de colportor decide
        const escola = await import('@/lib/escolaApi').then(({ minhaArea }) => minhaArea()).catch(() => null);
        const { colporteurMe } = await import('@/lib/colporteurApi');
        const ficha = temAreaNaEscola(escola) ? null : await colporteurMe();
        const r = veredictoDaPorta({ role, ficha, escola });
        if (r.ok) lembrarPorta(id);
        else esquecerPorta();
        if (vivo) setEstado({ id, v: r.ok ? 'ok' : 'fechada', codigo: r.codigo || '' });
      } catch {
        // Sem rede (ou o servidor falhou): quem já foi confirmado aqui continua; os outros tentam outra vez.
        if (vivo) setEstado({ id, v: 'sem-rede', codigo: '' });
      }
    })();
    return () => { vivo = false; };
  }, [id, role, tentativa]);

  if (!ready || abreSemSessao(pathname)) return null;

  if (!id) {
    return (
      <Ecra titulo="A app da escola">
        <p className="mt-3 text-base leading-relaxed text-white/80">Entre com a conta que a secretaria ligou ao aluno, ao encarregado ou ao professor, ou com a sua conta de colportor ou da equipa.</p>
        <ul className="mt-8 grid grid-cols-2 gap-3">
          {O_QUE_TRAZ.map(([Icone, titulo, texto]) => (
            <li key={titulo} className="rounded-2xl border border-white/15 bg-white/[0.07] p-3.5">
              <Icone className="h-5 w-5 text-[#67e8f9]" aria-hidden="true" />
              <p className="mt-2 text-sm font-semibold leading-snug">{titulo}</p>
              <p className="mt-1 text-xs leading-relaxed text-white/70">{texto}</p>
            </li>
          ))}
        </ul>
        <div className="mt-auto space-y-3 pt-10">
          <Link to="/login?redirect=%2F" className={botaoClaro} data-porta-entrar><LogIn className="h-5 w-5" aria-hidden="true" />Entrar</Link>
          <Link to="/colportor/candidatura" className={botaoVidro}><UserPlus className="h-4 w-4" aria-hidden="true" />Quero ser colportor</Link>
          <button type="button" onClick={abrirOSite} className="w-full py-2 text-center text-sm text-white/75 underline-offset-4 hover:underline">
            A loja escolar? Abra o site
          </button>
        </div>
      </Ecra>
    );
  }

  const confirmada = estado.id === id && estado.v === 'ok';
  const fechada = estado.id === id && estado.v === 'fechada';
  if (confirmada || (!fechada && portaLembrada(id))) return null;

  const sair = async () => {
    try { await logout?.(); } finally { navigate('/login?redirect=%2F', { replace: true }); }
  };

  if (fechada) {
    const razao = RAZOES_DA_PORTA[estado.codigo] || RAZOES_DA_PORTA.nao_e_colportor;
    return (
      <Ecra titulo={razao.titulo}>
        <p className="mt-3 text-base leading-relaxed text-white/80" data-porta-razao={estado.codigo}>{razao.texto}</p>
        <p className="mt-4 rounded-xl border border-white/15 bg-white/[0.07] px-3.5 py-2.5 text-sm text-white/80">
          Entrou como <b className="font-semibold text-white">{user?.email || user?.name || 'esta conta'}</b>.
        </p>
        <div className="mt-auto space-y-3 pt-10">
          <button type="button" onClick={abrirOSite} className={botaoClaro}><Globe className="h-5 w-5" aria-hidden="true" />Abrir o site no navegador</button>
          {estado.codigo === 'nao_e_colportor' && (
            <Link to="/colportor/candidatura" className={botaoVidro}><UserPlus className="h-4 w-4" aria-hidden="true" />Quero ser colportor</Link>
          )}
          <button type="button" onClick={sair} className={botaoVidro}><LogOut className="h-4 w-4" aria-hidden="true" />Entrar com outra conta</button>
        </div>
      </Ecra>
    );
  }

  if (estado.id === id && estado.v === 'sem-rede') {
    return (
      <Ecra titulo="Ligue a Internet uma vez">
        <p className="mt-3 text-base leading-relaxed text-white/80">
          Na primeira vez, a app confirma a sua conta com a escola. Depois disso, funciona mesmo sem Internet.
        </p>
        <WifiOff className="mx-auto mt-12 h-16 w-16 text-white/40" aria-hidden="true" />
        <div className="mt-auto space-y-3 pt-10">
          <button type="button" onClick={() => setTentativa((n) => n + 1)} className={botaoClaro}><RefreshCw className="h-5 w-5" aria-hidden="true" />Tentar outra vez</button>
          <button type="button" onClick={sair} className={botaoVidro}><LogOut className="h-4 w-4" aria-hidden="true" />Entrar com outra conta</button>
        </div>
      </Ecra>
    );
  }

  return (
    <Ecra titulo="A confirmar a sua conta…">
      <Loader2 className="mx-auto mt-16 h-10 w-10 animate-spin text-white/70" aria-label="A confirmar" />
    </Ecra>
  );
}
