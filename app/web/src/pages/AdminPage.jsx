// Livraria Editora Adventista — Desenvolvido por Valentino Canguele · 926 445 277 · valentinocanguele@gmail.com
// © 2026 Valentino Canguele. Todos os direitos reservados. Proibido copiar, alterar ou redistribuir sem autorização escrita do autor.

import React, { useState, useEffect, useCallback, useMemo, useRef, lazy, Suspense } from 'react';
import { Helmet } from 'react-helmet';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { SeccaoCarregando } from '@/components/ui/carregando';
import { pageTitle } from '@/lib/brand';
import { useAuth } from '@/hooks/useAuth';
import SessionGate from '@/components/SessionGate.jsx';
import { sessionDecision } from '@/lib/authSession';
import AdminShell from '@/components/admin/shell/AdminShell';
import AdminOverview from '@/components/admin/AdminOverview';
import { adminPermissions, buildAdminNav, findView, resolveSection, resolveView } from '@/lib/adminSections';
import { useAdminLayout } from '@/hooks/useAdminLayout';
import { useEditoraAttention } from '@/hooks/useEditoraAttention';
import { useLojasAttention } from '@/hooks/useLojasAttention';
import { loadStaffRoleName } from '@/lib/staffRolesApi';
import SeccaoExpansivel from '@/components/admin/shell/SeccaoExpansivel';

const SlidesTab = lazy(() => import('@/components/admin/SlidesTab'));
const PublicidadeTab = lazy(() => import('@/components/admin/publicidade/PublicidadeTab'));
const SettingsTab = lazy(() => import('@/components/admin/SettingsTab'));
const UsersTab = lazy(() => import('@/components/admin/UsersTab'));
const PaymentsTab = lazy(() => import('@/components/admin/PaymentsTab'));
const AppsTab = lazy(() => import('@/components/admin/AppsTab'));
const SecurityLogTab = lazy(() => import('@/components/admin/SecurityLogTab'));
const PaymentsReportTab = lazy(() => import('@/components/admin/PaymentsReportTab'));
const CommunityTab = lazy(() => import('@/components/admin/CommunityTab'));
const DownloadsTab = lazy(() => import('@/components/admin/DownloadsTab'));
const NoticesTab = lazy(() => import('@/components/admin/NoticesTab'));
const ReleasesTab = lazy(() => import('@/components/admin/ReleasesTab'));
const SiteHealthTab = lazy(() => import('@/components/admin/SiteHealthTab'));
const ContactsManager = lazy(() => import('@/components/ContactsManager'));
const SupportCenter = lazy(() => import('@/components/SupportCenter'));
const KanGestTab = lazy(() => import('@/components/admin/KanGestTab'));
const KanGestDocumentos = lazy(() => import('@/components/admin/KanGestDocumentos'));
const KanGestFichas = lazy(() => import('@/components/admin/KanGestFichas'));
const ChurchRegistryTab = lazy(() => import('@/components/admin/igreja/ChurchRegistryTab'));
const FuncionariosTab = lazy(() => import('@/components/admin/funcionarios/FuncionariosTab'));
const FinanceTab = lazy(() => import('@/components/admin/FinanceTab'));

/**
 * Uma secção do painel: só monta quando é a aberta. Fora do componente da página de propósito —
 * definida lá dentro seria um componente novo a cada pintura, e o React desmontava e voltava a
 * montar o conteúdo (perdendo o que se estava a escrever) sempre que a página actualizasse.
 */
// Cada secção pode expandir-se para o ecrã inteiro (components/admin/shell/SeccaoExpansivel.jsx).
function AdminSection({ active, value, children }) {
  return active === value ? <SeccaoExpansivel key={value}>{children}</SeccaoExpansivel> : null;
}

/**
 * O painel da escola. As vendas (produtos, encomendas, lojas, Editora, colportagem) saíram do
 * REDE; os pagamentos, a caixa, as finanças e os documentos e facturas do KanGest ficam como
 * estavam. Cada secção carrega os seus próprios dados, do servidor.
 */
const AdminPage = () => {
  const { user, ready, isAuthed, isAdmin, canAccessAdmin, hasPermission, logout } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();

  // Mudar de secção ou de vista acrescenta uma entrada ao histórico: o «voltar» do navegador (e do
  // telemóvel) regressa ao contexto anterior em vez de sair do painel.
  const updateParams = useCallback((patch, { replace = true } = {}) => setSearchParams((prev) => {
    const next = new URLSearchParams(prev);
    for (const [key, value] of Object.entries(patch)) {
      if (value == null || value === '' || value === 'all') next.delete(key);
      else next.set(key, String(value));
    }
    return next;
  }, { replace }), [setSearchParams]);

  // `sessionDecision` garante a ordem: nada é decidido antes de se saber se há sessão.
  const access = sessionDecision({ ready, isAuthed, allowed: canAccessAdmin });

  useEffect(() => {
    if (access === 'login') navigate('/login', { state: { from: '/admin' } });
    else if (access === 'forbidden') navigate('/profile');
  }, [access, navigate]);

  // As permissões e as secções vêm do registo central (lib/adminSections.js), que as duas
  // disposições do painel, a gaveta do telemóvel e a procura (Ctrl+K) partilham.
  const perms = adminPermissions({ isAdmin, hasPermission });
  const canManageCatalog = perms.catalog;
  const canManageSettings = perms.settings;
  // Os documentos e os fechos do KanGest: quem vê os relatórios, todos os postos; o gerente de um posto, o seu.
  const canSeeKanGestDocs = perms.salesReports || perms.storeDashboard;
  const canSeeKanGestFichas = perms.settings || perms.users || perms.catalog || perms.storeDashboard;
  const canConfirmPayments = perms.confirmPayments;
  const { layout, setLayout, sidebarOpen, setSidebarOpen } = useAdminLayout(user?.id);
  // O cargo de quem está no painel (Secretaria, Tesouraria…), no menu da conta.
  const [myCargo, setMyCargo] = useState(null);
  useEffect(() => {
    if (!user?.id || isAdmin) { setMyCargo(null); return undefined; }
    let alive = true;
    loadStaffRoleName(user.id).then((name) => { if (alive) setMyCargo(name); }).catch(() => {});
    return () => { alive = false; };
  }, [user?.id, isAdmin]);

  // Os avisos das finanças (salários por pagar) e dos postos do KanGest, ao lado das secções e no Início.
  const editora = useEditoraAttention(perms, { enabled: access === 'allow' });
  const avisosDasLojas = useLojasAttention(perms, { enabled: access === 'allow' });
  const avisosExtra = useMemo(() => [...editora.items, ...avisosDasLojas], [editora.items, avisosDasLojas]);
  const nav = buildAdminNav(perms, { funcionarios: editora.badges.funcionarios });
  // A secção fica no endereço (/admin?tab=financas): os avisos, os emails e outras páginas
  // ligam directamente a uma. Sem secção, ou sem acesso a ela, abre o Início.
  const activeTab = resolveSection(nav, searchParams.get('tab'));
  const currentSection = nav.flatMap((g) => g.items).find((i) => i.id === activeTab);
  const requestedView = searchParams.get('vista');
  const activeView = resolveView(currentSection, requestedView);
  const viewExplicit = !!findView(currentSection, requestedView);
  // A última vista aberta em cada secção, nesta visita.
  const lastViews = useRef({});
  if (activeView && viewExplicit) lastViews.current[activeTab] = activeView;
  const goToSection = (id, opts = {}) => {
    const view = opts.view !== undefined ? opts.view : (lastViews.current[id] ?? null);
    if (id === activeTab && (view || null) === (requestedView || null)) return;
    updateParams({ tab: id, vista: view }, { replace: !!opts.replace });
  };
  // a espera de uma secção: a forma dela e a barra fina do topo (SPEC-COMPONENTES §7c)
  const spinner = <SeccaoCarregando />;

  if (access === 'wait') return <SessionGate />;
  if (access !== 'allow') return null;

  const seccao = (value, allowed, content) => allowed && (
    <AdminSection active={activeTab} value={value}>
      <Suspense fallback={spinner}>{content}</Suspense>
    </AdminSection>
  );

  return (
    <>
      <Helmet><title>{pageTitle(`${activeView ? `${findView(currentSection, activeView)?.label} · ` : ''}${currentSection?.label || 'Painel'} · Painel`)}</title></Helmet>
      <AdminShell
        nav={nav}
        active={activeTab}
        view={activeView}
        viewExplicit={viewExplicit}
        onNavigate={goToSection}
        layout={layout}
        onLayoutChange={setLayout}
        sidebarOpen={sidebarOpen}
        onSidebarOpenChange={setSidebarOpen}
        user={user}
        roleLabel={isAdmin ? 'Administrador' : myCargo ? `Gestor · ${myCargo}` : 'Gestor'}
        onProfile={() => navigate('/profile')}
        onLogout={() => { logout(); navigate('/'); }}
      >
        <AdminSection active={activeTab} value="inicio">
          <AdminOverview userName={user?.name} perms={perms} extraAttention={avisosExtra} onNavigate={goToSection} />
        </AdminSection>

        {seccao('settings', canManageSettings, <SettingsTab />)}
        {seccao('users', perms.users, <UsersTab />)}
        {seccao('payments', perms.payments, <PaymentsTab />)}
        {seccao('contacts', perms.marketing, <ContactsManager />)}
        {seccao('support', perms.orders, <SupportCenter />)}
        {seccao('notices', canManageSettings || perms.marketing, <NoticesTab />)}
        {seccao('versoes', canManageSettings, <ReleasesTab />)}
        {seccao('kangest', canManageSettings, <KanGestTab />)}
        {seccao('saude', canManageSettings, <SiteHealthTab />)}
        {seccao('downloads', canManageCatalog, <DownloadsTab />)}
        {seccao('community', canManageCatalog, <CommunityTab />)}
        {seccao('apps', isAdmin, <AppsTab />)}
        {seccao('pagamentos-caixa', perms.reports || canConfirmPayments, <PaymentsReportTab canConfirm={canConfirmPayments} currentUserName={user?.name || user?.email || ''} />)}
        {seccao('seguranca', isAdmin, <SecurityLogTab />)}
        {seccao('igreja', perms.churchRegistry, <ChurchRegistryTab />)}
        {seccao('funcionarios', perms.staff || perms.finance, <FuncionariosTab />)}
        {seccao('financas', perms.finance, <FinanceTab />)}
        {seccao('documentos-kangest', canSeeKanGestDocs, <KanGestDocumentos />)}
        {seccao('fichas-kangest', canSeeKanGestFichas, <KanGestFichas />)}
        {seccao('slides', canManageCatalog, <SlidesTab />)}
        {seccao('publicidade', perms.marketing, <PublicidadeTab />)}
      </AdminShell>
    </>
  );
};

export default AdminPage;
