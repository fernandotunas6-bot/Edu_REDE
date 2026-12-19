// Livraria Editora Adventista — Desenvolvido por Valentino Canguele · 926 445 277 · valentinocanguele@gmail.com
// © 2026 Valentino Canguele. Todos os direitos reservados. Proibido copiar, alterar ou redistribuir sem autorização escrita do autor.

import { describe, expect, it } from 'vitest';
import { adminPermissions } from '@/lib/adminSections';
import {
  ACCOUNT_VIEWS, accountHref, accountViews, resolveAccountView, staffShortcuts,
} from '@/lib/siteAreas';

const perms = (keys = [], isAdmin = false) => adminPermissions({ isAdmin, hasPermission: (k) => keys.includes(k) });

describe('A minha conta', () => {
  it('mantém os identificadores que o rodapé, os emails e a política de privacidade usam', () => {
    expect(ACCOUNT_VIEWS.map((v) => v.id)).toEqual(['notifications', 'settings', 'security', 'workspace', 'crm']);
  });

  it('as ferramentas da equipa só para quem as pode abrir', () => {
    expect(accountViews({}).map((v) => v.id)).not.toContain('workspace');
    expect(accountViews({ canAccessAdmin: true }).map((v) => v.id)).toContain('workspace');
    expect(accountViews({ canAccessAdmin: true }).map((v) => v.id)).not.toContain('crm');
    expect(accountViews({ canManageContacts: true }).map((v) => v.id)).toContain('crm');
  });

  it('uma vista desconhecida ou sem acesso abre os dados pessoais (as encomendas saíram)', () => {
    expect(resolveAccountView('notifications')).toBe('notifications');
    expect(resolveAccountView('crm')).toBe('settings');
    expect(resolveAccountView('orders')).toBe('settings');
    expect(resolveAccountView('wishlist')).toBe('settings');
    expect(resolveAccountView('crm', { canManageContacts: true })).toBe('crm');
    expect(resolveAccountView('nada')).toBe('settings');
    expect(accountHref('settings')).toBe('/profile?tab=settings');
    expect(accountHref()).toBe('/profile');
  });
});

describe('staffShortcuts', () => {
  it('só as secções que a pessoa pode abrir, pela ordem de uso', () => {
    const financas = staffShortcuts(perms(['view_reports', 'confirm_payments', 'manage_finance']));
    expect(financas.map((s) => s.id)).toEqual(['pagamentos-caixa', 'documentos-kangest', 'financas', 'funcionarios']);
    expect(financas[0].to).toBe('/admin?tab=pagamentos-caixa');
    const site = staffShortcuts(perms(['manage_orders', 'manage_catalog']), 3).map((s) => s.id);
    expect(site).toEqual(['support', 'slides', 'community']);
    // as secções das vendas já não existem
    expect(staffShortcuts(perms([], true)).map((s) => s.id)).not.toEqual(expect.arrayContaining(['orders']));
    expect(staffShortcuts(perms([], true)).map((s) => s.id).some((id) => ['orders', 'books', 'colportagem', 'stores', 'vendas-huambo'].includes(id))).toBe(false);
  });

  it('ninguém sem ser administrador vê atalhos para as Integrações', () => {
    const todos = Object.keys({
      manage_catalog: 1, manage_orders: 1, manage_settings: 1, manage_users: 1, manage_payments: 1,
      confirm_payments: 1, manage_marketing: 1, manage_church_registry: 1, manage_colporteurs: 1,
    });
    expect(staffShortcuts(perms(todos)).map((s) => s.id)).not.toContain('apps');
    expect(staffShortcuts(perms([], true)).map((s) => s.id)).toContain('apps');
  });
});
