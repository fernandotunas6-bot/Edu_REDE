// Livraria Editora Adventista — Desenvolvido por Valentino Canguele · 926 445 277 · valentinocanguele@gmail.com
// © 2026 Valentino Canguele. Todos os direitos reservados. Proibido copiar, alterar ou redistribuir sem autorização escrita do autor.

import React, { useMemo } from 'react';
import {
  AlertTriangle, ArrowLeftRight, ArrowRight, CheckCircle2, CreditCard, ExternalLink, IdCard, Info,
  MessageCircle, PanelTop, ReceiptText, Siren, Users, Wallet,
} from 'lucide-react';
import { mergeAttention } from '@/lib/editoraAttention';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

const SEVERITY = {
  critical: { icon: Siren, row: 'border-l-red-600', iconCls: 'text-red-600', label: 'Urgente' },
  warning: { icon: AlertTriangle, row: 'border-l-amber-500', iconCls: 'text-amber-600', label: 'A tratar' },
  info: { icon: Info, row: 'border-l-primary/60', iconCls: 'text-primary', label: 'Sugestão' },
};

/**
 * "Precisa de atenção": as situações que pioram se ninguém fizer nada (lib/adminAttention.js),
 * por ordem de urgência, cada uma com o caminho para a resolver. Sem nenhuma, diz que está tudo
 * em dia — também é informação.
 */
/** "nos pagamentos nem nos salários": o que esta pessoa vê, para o «tudo em dia». */
export function upToDateAreas(perms = {}) {
  const areas = [
    (perms.reports || perms.confirmPayments) && 'nos pagamentos',
    perms.finance && 'nos salários',
    perms.storeDashboard && 'nas lojas',
  ].filter(Boolean);
  if (areas.length < 2) return areas[0] || '';
  return `${areas.slice(0, -1).join(', ')} nem ${areas[areas.length - 1]}`;
}

function AttentionList({ items, onAct, loading, perms }) {
  if (loading) return null;
  if (!items.length) {
    const where = upToDateAreas(perms);
    return (
      <p className="flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-50/70 px-4 py-3 text-sm text-emerald-900 dark:bg-emerald-950/20 dark:text-emerald-200" role="status">
        <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" /> Tudo em dia{where ? `: nada atrasado ${where}` : ''}.
      </p>
    );
  }
  return (
    <section aria-labelledby="painel-atencao" className="rounded-xl border border-border bg-card shadow-xs">
      <h2 id="painel-atencao" className="border-b border-border px-4 py-3 font-sans text-sm font-semibold tracking-normal text-foreground">
        Precisa de atenção <span className="font-normal text-muted-foreground">({items.length})</span>
      </h2>
      <ul className="divide-y divide-border">
        {items.map((item) => {
          const sev = SEVERITY[item.severity] || SEVERITY.info;
          const Icon = sev.icon;
          return (
            <li key={item.id} className={cn('flex items-start gap-3 border-l-4 px-4 py-3', sev.row)}>
              <Icon className={cn('mt-0.5 h-4 w-4 shrink-0', sev.iconCls)} aria-hidden="true" />
              <span className="min-w-0 flex-1">
                <span className="sr-only">{sev.label}: </span>
                <span className="block text-sm font-medium text-foreground">{item.title}</span>
                <span className="block text-xs text-muted-foreground">{item.detail}</span>
              </span>
              <Button size="sm" variant="outline" className="h-8 shrink-0" onClick={() => onAct(item.action)}>
                Ver <ArrowRight className="ml-1 h-3.5 w-3.5" aria-hidden="true" />
              </Button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function Panel({ title, action, children }) {
  return (
    <section className="rounded-xl border border-border bg-card shadow-xs" aria-label={title}>
      <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-3">
        <h2 className="font-sans text-sm font-semibold tracking-normal text-foreground">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

/** "+12%" verde, "−5%" vermelho; sem base de comparação, um traço. Para os cancelamentos, descer é bom. */
/** As secções que a Editora tinha e saíram com as vendas: os avisos delas não aparecem. */
const SECCOES_QUE_SAIRAM = new Set(['producao', 'orders', 'books', 'vendas-huambo', 'acompanhamento']);

export default function AdminOverview({ userName, perms, extraAttention = [], loading = false, onNavigate }) {
  const firstName = String(userName || '').trim().split(/\s+/)[0];
  const todayRaw = new Date().toLocaleDateString('pt-PT', { weekday: 'long', day: 'numeric', month: 'long' });
  const today = todayRaw.charAt(0).toUpperCase() + todayRaw.slice(1);
  // Os avisos das finanças e das lojas do KanGest (lib/editoraAttention.js, hooks/useLojasAttention.js).
  const attention = useMemo(
    () => mergeAttention([], extraAttention).filter((item) => !SECCOES_QUE_SAIRAM.has(item.action?.section)),
    [extraAttention],
  );
  const act = (action) => onNavigate(action.section, { filter: action.filter, view: action.view });

  return (
    <div className="space-y-6">
      <p className="text-sm text-muted-foreground">
        {firstName ? <>Olá, <strong className="font-medium text-foreground">{firstName}</strong>. </> : null}
        {today}.
      </p>

      <AttentionList items={attention} onAct={act} loading={loading} perms={perms} />

      <Panel title="Atalhos">
        <div className="grid gap-1 p-2 sm:grid-cols-2 lg:grid-cols-3">
          {(perms.reports || perms.confirmPayments) && <Shortcut icon={Wallet} label="Pagamentos e caixa" onClick={() => onNavigate('pagamentos-caixa')} />}
          {perms.payments && <Shortcut icon={CreditCard} label="Métodos de pagamento" onClick={() => onNavigate('payments')} />}
          {(perms.salesReports || perms.storeDashboard) && <Shortcut icon={ReceiptText} label="Documentos e facturas (KanGest)" onClick={() => onNavigate('documentos-kangest')} />}
          {perms.finance && <Shortcut icon={ArrowLeftRight} label="Entradas e saídas" onClick={() => onNavigate('financas')} />}
          {(perms.staff || perms.finance) && <Shortcut icon={IdCard} label="Funcionários" onClick={() => onNavigate('funcionarios')} />}
          {perms.users && <Shortcut icon={Users} label="Utilizadores" onClick={() => onNavigate('users')} />}
          {perms.orders && <Shortcut icon={MessageCircle} label="Atendimento" onClick={() => onNavigate('support')} />}
          {(perms.settings || perms.marketing) && <Shortcut icon={PanelTop} label="Faixa de aviso" onClick={() => onNavigate('notices')} />}
          <a
            href="/" target="_blank" rel="noopener noreferrer"
            className="flex h-10 items-center gap-2.5 rounded-md px-2.5 text-sm text-foreground transition-colors hover:bg-muted focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
          >
            <ExternalLink className="h-4 w-4 text-muted-foreground" aria-hidden="true" /> Ver o site
          </a>
        </div>
      </Panel>
    </div>
  );
}

function Shortcut({ icon: Icon, label, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex h-10 items-center gap-2.5 rounded-md px-2.5 text-left text-sm text-foreground transition-colors hover:bg-muted focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
    >
      <Icon className="h-4 w-4 text-muted-foreground" aria-hidden="true" /> {label}
    </button>
  );
}
