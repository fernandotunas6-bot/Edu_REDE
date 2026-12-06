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
    for (const id of ['books', 'orders', 'acompanhamento', 'vendas-huambo', 'seguranca', 'support', 'escola', 'preceptoria', 'pagamentos-caixa']) {
      expect(ADMIN_SECTIONS[id], id).toBeTruthy();
    }
  });
});

describe('adminPermissions', () => {
  it('o administrador vê tudo', () => {
    const p = perms([], true);
    expect(Object.values(p).every(Boolean)).toBe(true);
  });

  it('a Preceptoria: o preceptor vê os alunos e escreve no registo das igrejas', () => {
    const p = perms(['escola_preceptoria']);
    expect(p.preceptoria && p.churchRegistry && p.churchRegistryEdit).toBe(true);
    expect(p.escolaSecretaria).toBe(false);
    const sec = findSection(buildAdminNav(p), 'preceptoria');
    expect(sec.views.map((v) => v.id)).toEqual(['resumo', 'alunos', 'igrejas', 'distritos', 'pastores', 'campos', 'importar']);
    expect(ids(buildAdminNav(p))).toEqual(['inicio', 'preceptoria']);
  });

  it('a secretaria vê os alunos por igreja e lê o registo; quem só gere o registo não vê os alunos', () => {
    const sec = perms(['escola_secretaria']);
    expect(sec.preceptoria && sec.churchRegistry).toBe(true);
    expect(sec.churchRegistryEdit).toBe(false);
    expect(findSection(buildAdminNav(sec), 'preceptoria').views.map((v) => v.id)).not.toContain('importar');
    const registo = perms(['manage_church_registry']);
    expect(registo.preceptoria).toBe(false);
    expect(findSection(buildAdminNav(registo), 'preceptoria').views.map((v) => v.id)).toEqual(['resumo', 'igrejas', 'distritos', 'pastores', 'campos', 'importar']);
    // as permissões da colportagem já não abrem nada
    expect(ids(buildAdminNav(perms(['manage_colporteurs', 'colportagem_missao'])))).toEqual(['inicio']);
  });

  it('os endereços antigos do registo da Igreja abrem a Preceptoria', () => {
    const nav = buildAdminNav(perms(['escola_preceptoria']));
    expect(resolveSection(nav, 'igreja')).toBe('preceptoria');
  });
});

describe('buildAdminNav', () => {
  it('o administrador vê todas as secções, pela ordem dos grupos, com o Início primeiro', () => {
    const nav = buildAdminNav(perms([], true));
    expect(ids(nav)[0]).toBe('inicio');
    expect(ids(nav)).toHaveLength(Object.keys(ADMIN_SECTIONS).length);
    expect(nav.map((g) => g.id)).toEqual(ADMIN_GROUPS.map((g) => g.id));
  });

  it('um gestor só de marketing vê o Início, a publicidade, os contactos, o site da escola e a faixa de aviso — e os grupos vazios não aparecem', () => {
    const nav = buildAdminNav(perms(['manage_marketing']));
    expect(ids(nav)).toEqual(['inicio', 'publicidade', 'contacts', 'site-escola', 'notices']);
    expect(nav.map((g) => g.id)).toEqual(['inicio', 'catalogo', 'clientes', 'escola', 'sistema']);
  });

  it('o site da escola (as notícias e o calendário): a direcção, a secretaria e o marketing, como a base de dados', () => {
    expect(ids(buildAdminNav(perms(['escola_direccao'])))).toContain('site-escola');
    expect(ids(buildAdminNav(perms(['escola_secretaria'])))).toContain('site-escola');
    expect(ids(buildAdminNav(perms(['escola_tesouraria'])))).not.toContain('site-escola');
    expect(ids(buildAdminNav(perms(['escola_pedagogico'])))).not.toContain('site-escola');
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
      orders: { count: 3 },
      books: { count: 2, tone: 'warning' },
      'pagamentos-caixa': { count: 0 },
    });
    expect(findSection(nav, 'orders').badge).toEqual({ count: 3, tone: 'info' });
    expect(findSection(nav, 'books').badge).toEqual({ count: 2, tone: 'warning' });
    expect(findSection(nav, 'pagamentos-caixa').badge).toBeNull();
    expect(badgeLabel(findSection(nav, 'orders').badge)).toBe('3 por tratar');
    expect(badgeLabel(findSection(nav, 'books').badge)).toBe('2 com alerta');
    expect(badgeLabel(null)).toBe('');
  });
});

describe('resolveSection', () => {
  const nav = buildAdminNav(perms(['manage_orders']));

  it('abre a pedida quando a pessoa a pode ver', () => {
    expect(resolveSection(nav, 'orders')).toBe('orders');
  });

  it('pedida sem acesso ou desconhecida: o Início', () => {
    expect(resolveSection(nav, 'settings')).toBe(DEFAULT_SECTION);
    expect(resolveSection(nav, 'nao-existe')).toBe(DEFAULT_SECTION);
    expect(resolveSection(nav, null)).toBe(DEFAULT_SECTION);
  });

  it('sem Início na lista, a primeira que houver', () => {
    const semInicio = nav.filter((g) => g.id !== 'inicio');
    expect(resolveSection(semInicio, null)).toBe('orders');
  });
});

describe('searchSections', () => {
  const nav = buildAdminNav(perms([], true));

  it('encontra sem acentos nem maiúsculas, pelo nome, pela descrição ou pelo grupo', () => {
    expect(searchSections(nav, 'igrejas').map((i) => i.id)).toEqual(['preceptoria']);
    expect(searchSections(nav, 'PERMISSOES').map((i) => i.id)).toEqual(expect.arrayContaining(['users', 'seguranca']));
    // o grupo "Relatórios"
    expect(searchSections(nav, 'relatorios').map((i) => i.id)).toEqual(['painel-gestao', 'relatorios-lojas', 'vendas-huambo', 'documentos-kangest', 'imagens-videos', 'pagamentos-caixa', 'financas']);
    // o painel ao vivo, pelas palavras de quem o procura
    expect(searchSections(nav, 'ao vivo').map((i) => i.id)).toEqual(['painel-gestao']);
    // a biblioteca de imagens dos vídeos
    expect(searchSections(nav, 'paisagens').map((i) => i.id)).toEqual(['imagens-videos']);
    // o relatório conjunto encontra-se pelas palavras de quem o procura
    expect(searchSections(nav, 'consolidado').map((i) => i.id)).toEqual(['relatorios-lojas']);
    expect(searchSections(nav, 'todas as lojas').map((i) => i.id)).toEqual(['relatorios-lojas']);
    // os recibos e a 2.ª via dos documentos do KanGest
    expect(searchSections(nav, 'segunda via').map((i) => i.id)).toEqual(['documentos-kangest']);
  });

  it('entende as palavras que as pessoas usam para a mesma coisa', () => {
    expect(searchSections(nav, 'iban').map((i) => i.id)).toEqual(['payments']);
    // e o programa de facturação das livrarias (Ligação ao KanGest)
    expect(searchSections(nav, 'faturação').map((i) => i.id)).toEqual(['vendas-huambo', 'kangest']);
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
    // as do antigo Registo da Igreja continuam com o mesmo nome na Preceptoria (?tab=igreja&vista=pastores)
    expect(ADMIN_SECTIONS.preceptoria.views.map((v) => v.id)).toEqual(
      ['resumo', 'alunos', 'igrejas', 'distritos', 'pastores', 'campos', 'importar'],
    );
    expect(ADMIN_SECTIONS.settings.views.map((v) => v.id)).toEqual(
      ['brand', 'images', 'theme', 'shop', 'shipping', 'rules', 'contact', 'messaging', 'header', 'footer', 'pwa'],
    );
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

  it('só aparecem as vistas que a pessoa pode abrir: Importar só para quem edita o registo das igrejas', () => {
    const editor = findSection(buildAdminNav(perms(['manage_church_registry'])), 'preceptoria');
    expect(editor.views.map((v) => v.id)).toContain('importar');
    const leitor = findSection(buildAdminNav(perms(['escola_direccao'])), 'preceptoria');
    expect(leitor.views.map((v) => v.id)).not.toContain('importar');
  });

  it('resolveView: a pedida se existir nesta secção; senão a primeira; sem vistas, null', () => {
    const esc = findSection(admin, 'escola');
    expect(resolveView(esc, 'tesouraria')).toBe('tesouraria');
    expect(resolveView(esc, 'brand')).toBe('alunos');
    expect(resolveView(esc, null)).toBe('alunos');
    expect(defaultView(esc)).toBe('alunos');
    expect(resolveView(findSection(admin, 'orders'), 'tesouraria')).toBeNull();
    expect(findView(esc, 'tesouraria').label).toBe('Tesouraria');
    expect(findView(esc, 'nada')).toBeNull();
  });

  it('adminHref: o endereço de uma secção e vista', () => {
    expect(adminHref('escola', 'tesouraria')).toBe('/admin?tab=escola&vista=tesouraria');
    expect(adminHref('orders')).toBe('/admin?tab=orders');
    expect(adminHref('inicio')).toBe('/admin');
  });

  it('os números das vistas: os que pedem acção vão para a navegação; os totais só se pedidos', () => {
    const nav = withViewBadges(admin, { preceptoria: { alunos: { count: 2, tone: 'warning' }, igrejas: { count: 9, tone: 'count' } } });
    const prec = findSection(nav, 'preceptoria');
    expect(findView(prec, 'alunos').badge).toEqual({ count: 2, tone: 'warning' });
    expect(findView(prec, 'igrejas').badge).toBeNull();
    const withCounts = findSection(withViewBadges(admin, { preceptoria: { igrejas: { count: 9, tone: 'count' } } }, { counts: true }), 'preceptoria');
    expect(findView(withCounts, 'igrejas').badge).toEqual({ count: 9, tone: 'count' });
    expect(badgeLabel({ count: 9, tone: 'count' })).toBe('9 no total');
  });

  it('a procura encontra vistas pelo nome, pela secção e pelos sinónimos — e vazia não devolve nenhuma', () => {
    const ids = (q) => searchViews(admin, q).map((v) => `${v.section}/${v.id}`);
    expect(ids('tesouraria escola')).toEqual(['escola/tesouraria']);
    expect(ids('portes')).toEqual(['settings/shipping']);
    expect(ids('pastores')).toEqual(expect.arrayContaining(['preceptoria/pastores']));
    expect(ids('')).toEqual([]);
    // as vistas sem acesso não aparecem
    expect(searchViews(buildAdminNav(perms(['escola_direccao'])), 'importar')).toEqual([]);
    expect(flattenViews(admin).length).toBeGreaterThan(30);
  });
});

describe('permissões arrumadas pelas áreas do painel', () => {
  it('cada permissão mora numa área do painel e abre pelo menos uma secção (as do KanGest valem no programa)', () => {
    const areas = ADMIN_GROUPS.map((g) => g.id);
    for (const [key, p] of Object.entries(PERMISSIONS)) {
      expect(areas, key).toContain(p.area);
      if (p.foraDoPainel) expect(sectionsOpenedBy(key), key).toEqual([]);
      else expect(sectionsOpenedBy(key).length, key).toBeGreaterThan(0);
    }
  });

  it('o que cada permissão abre sai do registo das secções', () => {
    const labels = (key) => sectionsOpenedBy(key).map((s) => s.id);
    expect(labels('manage_catalog')).toEqual(['books', 'disponibilidade', 'slides', 'downloads', 'imagens-videos', 'fichas-kangest']);
    // «Stock da loja» abre só a disponibilidade (migração lojas_donas_dos_dados).
    expect(labels('manage_store_stock')).toEqual(['disponibilidade']);
    expect(labels('manage_marketing')).toEqual(['publicidade', 'contacts', 'site-escola', 'notices']);
    expect(labels('manage_settings')).toEqual(['stores', 'fichas-kangest', 'settings', 'notices', 'versoes', 'saude', 'kangest']);
    expect(labels('manage_settings')).not.toContain('apps');
    // Produção, funcionários e finanças (migrações funcionarios, producao e saidas).
    expect(labels('manage_production')).toEqual(['producao']);
    expect(labels('manage_staff')).toEqual(['funcionarios']);
    expect(labels('manage_finance')).toEqual(['producao', 'financas', 'funcionarios']);
    expect(sectionsOpenedBy('manage_finance').find((s) => s.id === 'funcionarios').readOnly).toBe(true);
    expect(labels('escola_preceptoria')).toEqual(['preceptoria']);
    expect(labels('manage_church_registry')).toEqual(['preceptoria']);
    expect(labels('escola_secretaria')).toEqual(['escola', 'site-escola', 'preceptoria']);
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
    // Os relatórios de dinheiro já não vêm com as encomendas (precisam de «Ver relatórios»).
    expect(navAreas(buildAdminNav(gestor))).toEqual(['Vendas', 'Clientes']);
    const comRelatorios = permissionsOfAccount({ role: 'manager', permissions: { manage_orders: true, view_reports: true } });
    expect(navAreas(buildAdminNav(comRelatorios))).toEqual(['Vendas', 'Relatórios', 'Clientes']);
  });
});

describe('relatórios de vendas: ver e editar', () => {
  it('«Editar relatórios de vendas» abre os dois painéis de vendas e as imagens dos vídeos, sem o caixa nem as finanças', () => {
    const ids = sectionsOpenedBy('edit_reports').map((x) => x.id);
    expect(ids).toEqual(['painel-gestao', 'relatorios-lojas', 'vendas-huambo', 'documentos-kangest', 'imagens-videos']);
    expect(sectionsOpenedBy('edit_reports').every((x) => x.readOnly === false)).toBe(true);
  });

  it('«Ver relatórios» abre os painéis de vendas só de leitura, e o caixa', () => {
    const v = sectionsOpenedBy('view_reports');
    expect(v.map((x) => x.id)).toEqual(['painel-gestao', 'relatorios-lojas', 'vendas-huambo', 'documentos-kangest', 'imagens-videos', 'pagamentos-caixa']);
    expect(v.find((x) => x.id === 'imagens-videos').readOnly).toBe(true);
    expect(v.find((x) => x.id === 'relatorios-lojas').readOnly).toBe(true);
    expect(v.find((x) => x.id === 'vendas-huambo').readOnly).toBe(true);
  });

  it('«Painel da sua loja» abre o Painel de Gestão, de leitura, e os documentos e as fichas do KanGest da sua loja', () => {
    const v = sectionsOpenedBy('view_store_dashboard');
    expect(v.map((x) => x.id)).toEqual(['painel-gestao', 'documentos-kangest', 'fichas-kangest']);
    expect(v[0].readOnly).toBe(true);
  });

  it('o administrador vê e edita', () => {
    const p = adminPermissions({ isAdmin: true });
    expect(p.salesReports && p.salesReportsEdit).toBe(true);
  });
});
