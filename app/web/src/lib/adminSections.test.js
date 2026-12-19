// Livraria Editora Adventista — Desenvolvido por Valentino Canguele · 926 445 277 · valentinocanguele@gmail.com
// © 2026 Valentino Canguele. Todos os direitos reservados. Proibido copiar, alterar ou redistribuir sem autorização escrita do autor.

import { describe, expect, it } from 'vitest';
import {
  ADMIN_GROUPS, ADMIN_SECTIONS, DEFAULT_SECTION, adminHref, adminOnlySections, adminPermissions, badgeLabel, buildAdminNav,
  defaultView, findSection, findView, flattenNav, flattenViews, navAreas, permissionsOfAccount, resolveSection, resolveView,
  searchSections, searchViews, sectionsOpenedBy, withViewBadges,
} from '@/lib/adminSections';
import { PERMISSIONS } from '@/lib/permissions';

const ids = (nav) => flattenNav(nav).map((i) => i.id);
const perms = (keys = [], isAdmin = false) => adminPermissions({ isAdmin, hasPermission: (k) => keys.includes(k) });

describe('registo das secções', () => {
  it('cada secção dos grupos existe, com título, descrição e ícone, e aparece uma só vez', () => {
    const all = ADMIN_GROUPS.flatMap((g) => g.sections);
    expect(new Set(all).size).toBe(all.length);
    for (const id of all) {
      const s = ADMIN_SECTIONS[id];
      expect(s, id).toBeTruthy();
      expect(s.label && s.title && s.description, id).toBeTruthy();
      expect(s.icon, id).toBeTruthy();
    }
    expect(Object.keys(ADMIN_SECTIONS).sort()).toEqual([...all].sort());
  });

  it('mantém os identificadores que as ligações do site já usam', () => {
    for (const id of ['seguranca', 'support', 'pagamentos-caixa', 'documentos-kangest', 'financas', 'payments']) {
      expect(ADMIN_SECTIONS[id], id).toBeTruthy();
    }
  });

  it('as secções das vendas saíram', () => {
    for (const id of ['books', 'orders', 'acompanhamento', 'vendas-huambo', 'colportagem', 'producao', 'painel-gestao', 'stores']) {
      expect(ADMIN_SECTIONS[id], id).toBeUndefined();
    }
  });
});

describe('adminPermissions', () => {
  it('o administrador vê tudo', () => {
    const p = perms([], true);
    expect(Object.values(p).every(Boolean)).toBe(true);
  });

  it('a chave antiga da colportagem só deixa ler o registo da Igreja', () => {
    const p = perms(['manage_colporteurs']);
    expect(p.churchRegistry).toBe(true);
    expect(p.churchRegistryEdit).toBe(false);
    expect(ids(buildAdminNav(p))).toEqual(['inicio', 'igreja']);
  });
});

describe('buildAdminNav', () => {
  it('o administrador vê todas as secções, pela ordem dos grupos, com o Início primeiro', () => {
    const nav = buildAdminNav(perms([], true));
    expect(ids(nav)[0]).toBe('inicio');
    expect(ids(nav)).toHaveLength(Object.keys(ADMIN_SECTIONS).length);
    expect(nav.map((g) => g.id)).toEqual(ADMIN_GROUPS.map((g) => g.id));
  });

  it('um gestor só de marketing vê o Início, os contactos, a publicidade e a faixa de aviso — e os grupos vazios não aparecem', () => {
    const nav = buildAdminNav(perms(['manage_marketing']));
    expect(ids(nav)).toEqual(['inicio', 'contacts', 'publicidade', 'notices']);
    expect(nav.map((g) => g.id)).toEqual(['inicio', 'pessoas', 'site']);
  });

  it('integrações e registo de segurança só para o administrador', () => {
    const nav = buildAdminNav(perms(['manage_settings', 'manage_orders', 'manage_users', 'manage_catalog', 'manage_payments', 'manage_marketing']));
    expect(ids(nav)).not.toContain('apps');
    expect(ids(nav)).not.toContain('seguranca');
    expect(ids(nav)).toContain('settings');
  });

  it('pagamentos e caixa também para quem só confirma pagamentos', () => {
    expect(ids(buildAdminNav(perms(['confirm_payments'])))).toEqual(['inicio', 'pagamentos-caixa']);
  });

  it('os números só aparecem quando há alguma coisa a tratar', () => {
    const nav = buildAdminNav(perms([], true), {
      support: { count: 3 },
      funcionarios: { count: 2, tone: 'warning' },
      'pagamentos-caixa': { count: 0 },
    });
    expect(findSection(nav, 'support').badge).toEqual({ count: 3, tone: 'info' });
    expect(findSection(nav, 'funcionarios').badge).toEqual({ count: 2, tone: 'warning' });
    expect(findSection(nav, 'pagamentos-caixa').badge).toBeNull();
    expect(badgeLabel(findSection(nav, 'support').badge)).toBe('3 por tratar');
    expect(badgeLabel(findSection(nav, 'funcionarios').badge)).toBe('2 com alerta');
    expect(badgeLabel(null)).toBe('');
  });
});

describe('resolveSection', () => {
  const nav = buildAdminNav(perms(['manage_orders']));

  it('abre a pedida quando a pessoa a pode ver', () => {
    expect(resolveSection(nav, 'support')).toBe('support');
  });

  it('pedida sem acesso ou desconhecida: o Início', () => {
    expect(resolveSection(nav, 'settings')).toBe(DEFAULT_SECTION);
    expect(resolveSection(nav, 'nao-existe')).toBe(DEFAULT_SECTION);
    expect(resolveSection(nav, null)).toBe(DEFAULT_SECTION);
  });

  it('sem Início na lista, a primeira que houver', () => {
    const semInicio = nav.filter((g) => g.id !== 'inicio');
    expect(resolveSection(semInicio, null)).toBe('support');
  });
});

describe('searchSections', () => {
  const nav = buildAdminNav(perms([], true));

  it('encontra sem acentos nem maiúsculas, pelo nome, pela descrição ou pelo grupo', () => {
    expect(searchSections(nav, 'PERMISSOES').map((i) => i.id)).toEqual(expect.arrayContaining(['users', 'seguranca']));
    // os recibos e a 2.ª via dos documentos do KanGest
    expect(searchSections(nav, 'segunda via').map((i) => i.id)).toEqual(['documentos-kangest']);
    // as vendas saíram: nada se encontra por elas
    expect(searchSections(nav, 'relatorios de vendas')).toEqual([]);
  });

  it('entende as palavras que as pessoas usam para a mesma coisa', () => {
    expect(searchSections(nav, 'iban').map((i) => i.id)).toEqual(['payments']);
    expect(searchSections(nav, 'faturação').map((i) => i.id)).toEqual(['kangest']);
    expect(searchSections(nav, 'senha').map((i) => i.id)).toEqual(['users']);
    expect(searchSections(nav, 'banner').map((i) => i.id)).toEqual(['slides', 'notices']);
  });

  it('várias palavras têm de estar todas; vazio devolve tudo', () => {
    expect(searchSections(nav, 'faixa aviso').map((i) => i.id)).toEqual(['notices']);
    expect(searchSections(nav, '  ')).toHaveLength(flattenNav(nav).length);
    expect(searchSections(nav, 'xyzzy')).toEqual([]);
  });
});

describe('vistas (sub-secções)', () => {
  const admin = buildAdminNav(perms([], true));

  it('cada vista tem identificador único na secção, nome, ícone e descrição', () => {
    for (const [id, s] of Object.entries(ADMIN_SECTIONS)) {
      if (!s.views) continue;
      const vids = s.views.map((v) => v.id);
      expect(new Set(vids).size, id).toBe(vids.length);
      for (const v of s.views) {
        expect(v.label && v.description, `${id}/${v.id}`).toBeTruthy();
        expect(v.icon, `${id}/${v.id}`).toBeTruthy();
      }
    }
  });

  it('mantém os identificadores que as ligações e os separadores de antes já usam', () => {
    expect(ADMIN_SECTIONS.settings.views.map((v) => v.id)).toEqual(
      ['brand', 'images', 'theme', 'contact', 'messaging', 'header', 'footer', 'pwa'],
    );
    expect(ADMIN_SECTIONS['documentos-kangest'].views.map((v) => v.id)).toEqual(['documentos', 'fechos', 'dividas', 'dinheiro']);
    expect(ADMIN_SECTIONS.apps.views.map((v) => v.id)).toEqual(['apps', 'templates', 'logs']);
    expect(ADMIN_SECTIONS.users.views.map((v) => v.id)).toEqual(['customers', 'team', 'cargos']);
  });

  it('as vistas de um grupo (Configurações) ficam seguidas', () => {
    const groups = ADMIN_SECTIONS.settings.views.map((v) => v.group);
    const seen = new Set();
    groups.forEach((g, i) => {
      if (g !== groups[i - 1]) {
        expect(seen.has(g), g).toBe(false);
        seen.add(g);
      }
    });
  });

  it('só aparecem as vistas que a pessoa pode abrir: Importar só para quem edita o registo da Igreja', () => {
    const editor = findSection(buildAdminNav(perms(['manage_church_registry'])), 'igreja');
    expect(editor.views.map((v) => v.id)).toContain('importar');
    expect(editor.readOnly).toBe(false);
    const leitor = findSection(buildAdminNav(perms(['manage_colporteurs'])), 'igreja');
    expect(leitor.views.map((v) => v.id)).not.toContain('importar');
    expect(leitor.readOnly).toBe(true);
  });

  it('resolveView: a pedida se existir nesta secção; senão a primeira; sem vistas, null', () => {
    const igreja = findSection(admin, 'igreja');
    expect(resolveView(igreja, 'pastores')).toBe('pastores');
    expect(resolveView(igreja, 'brand')).toBe('resumo');
    expect(resolveView(igreja, null)).toBe('resumo');
    expect(defaultView(igreja)).toBe('resumo');
    expect(resolveView(findSection(admin, 'support'), 'pastores')).toBeNull();
    expect(findView(igreja, 'pastores').label).toBeTruthy();
    expect(findView(igreja, 'nada')).toBeNull();
  });

  it('adminHref: o endereço de uma secção e vista', () => {
    expect(adminHref('igreja', 'pastores')).toBe('/admin?tab=igreja&vista=pastores');
    expect(adminHref('support')).toBe('/admin?tab=support');
    expect(adminHref('inicio')).toBe('/admin');
  });

  it('os números das vistas: os que pedem acção vão para a navegação; os totais só se pedidos', () => {
    const nav = withViewBadges(admin, { community: { denuncias: { count: 2, tone: 'warning' }, publicacoes: { count: 9, tone: 'count' } } });
    const com = findSection(nav, 'community');
    expect(findView(com, 'denuncias').badge).toEqual({ count: 2, tone: 'warning' });
    expect(findView(com, 'publicacoes').badge).toBeNull();
    const withCounts = findSection(withViewBadges(admin, { community: { publicacoes: { count: 9, tone: 'count' } } }, { counts: true }), 'community');
    expect(findView(withCounts, 'publicacoes').badge).toEqual({ count: 9, tone: 'count' });
    expect(badgeLabel({ count: 9, tone: 'count' })).toBe('9 no total');
  });

  it('a procura encontra vistas pelo nome, pela secção e pelos sinónimos — e vazia não devolve nenhuma', () => {
    const ids = (q) => searchViews(admin, q).map((v) => `${v.section}/${v.id}`);
    expect(ids('pastores')).toEqual(expect.arrayContaining(['igreja/pastores']));
    expect(ids('')).toEqual([]);
    // as vistas sem acesso não aparecem
    expect(ids('importar igreja')).toContain('igreja/importar');
    expect(searchViews(buildAdminNav(perms(['manage_colporteurs'])), 'importar')).toEqual([]);
    expect(flattenViews(admin).length).toBeGreaterThan(30);
  });
});

describe('permissões arrumadas pelas áreas do painel', () => {
  it('cada permissão mora numa área do painel e abre pelo menos uma secção (as do KanGest valem no programa; as antigas da Livraria não)', () => {
    const areas = ADMIN_GROUPS.map((g) => g.id);
    for (const [key, p] of Object.entries(PERMISSIONS)) {
      expect(areas, key).toContain(p.area);
      if (p.foraDoPainel) expect(sectionsOpenedBy(key), key).toEqual([]);
      else if (!p.legado) expect(sectionsOpenedBy(key).length, key).toBeGreaterThan(0);
    }
  });

  it('o que cada permissão abre sai do registo das secções', () => {
    const labels = (key) => sectionsOpenedBy(key).map((s) => s.id);
    expect(labels('manage_catalog')).toEqual(['community', 'fichas-kangest', 'slides', 'downloads']);
    expect(labels('manage_marketing')).toEqual(['contacts', 'publicidade', 'notices']);
    expect(labels('manage_settings')).toEqual(['fichas-kangest', 'notices', 'settings', 'versoes', 'saude', 'kangest']);
    expect(labels('manage_settings')).not.toContain('apps');
    expect(labels('manage_staff')).toEqual(['funcionarios']);
    expect(labels('manage_finance')).toEqual(['financas', 'funcionarios']);
    expect(sectionsOpenedBy('manage_finance').find((s) => s.id === 'funcionarios').readOnly).toBe(true);
    expect(labels('confirm_payments')).toEqual(['pagamentos-caixa']);
    expect(labels('view_reports')).toEqual(['pagamentos-caixa', 'documentos-kangest']);
    expect(labels('manage_store_stock')).toEqual([]);
    expect(labels('manage_production')).toEqual([]);
  });

  it('só o administrador abre as Integrações e o Registo de segurança', () => {
    expect(adminOnlySections().map((s) => s.id)).toEqual(['apps', 'seguranca']);
  });

  it('permissionsOfAccount: um gestor só com as suas; o administrador com todas; o cliente sem nenhuma', () => {
    const gestor = permissionsOfAccount({ role: 'manager', permissions: { manage_orders: true, manage_users: false } });
    expect(gestor.orders).toBe(true);
    expect(gestor.users).toBe(false);
    expect(permissionsOfAccount({ role: 'admin' }).isAdmin).toBe(true);
    expect(Object.values(permissionsOfAccount({ role: 'member', permissions: { manage_orders: true } })).some(Boolean)).toBe(false);
    expect(navAreas(buildAdminNav(gestor))).toEqual(['Pessoas']);
    const comRelatorios = permissionsOfAccount({ role: 'manager', permissions: { manage_orders: true, view_reports: true } });
    expect(navAreas(buildAdminNav(comRelatorios))).toEqual(['Pagamentos e facturas', 'Pessoas']);
  });
});
