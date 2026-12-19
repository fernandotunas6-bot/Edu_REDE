// Livraria Editora Adventista — Desenvolvido por Valentino Canguele · 926 445 277 · valentinocanguele@gmail.com
// © 2026 Valentino Canguele. Todos os direitos reservados. Proibido copiar, alterar ou redistribuir sem autorização escrita do autor.

import React, { useState, useEffect, useRef } from 'react';
import { Helmet } from 'react-helmet';
import { Link, useNavigate, useLocation, useSearchParams } from 'react-router-dom';
import { m as motion } from 'framer-motion';
import { Mail, Shield, LogOut, Loader2, ChevronRight, LayoutDashboard, Bell, Copy, Check, BadgeCheck } from 'lucide-react';
import { toast as notify } from 'sonner';
import NotificationsTab from '@/components/community/NotificationsTab';
import SeletorDeEscola from '@/components/SeletorDeEscola';
import Header from '@/components/Header';
import Footer from '@/components/Footer';
import AreaBreadcrumb from '@/components/AreaBreadcrumb';
import { adminPermissions, buildAdminNav, navAreas } from '@/lib/adminSections';
import { ACCOUNT_VIEW_ALIASES, DEFAULT_ACCOUNT_VIEW, accountViews, resolveAccountView } from '@/lib/siteAreas';
import AccountPrivacy from '@/components/account/AccountPrivacy';
import { pageTitle } from '@/lib/brand';
import { ALLOWED_IMAGE_ACCEPT, ALLOWED_IMAGE_LABEL, imageFileError } from '@/lib/imageTypes';
import { useAuth } from '@/hooks/useAuth';
import SessionGate from '@/components/SessionGate.jsx';
import { sessionDecision } from '@/lib/authSession';
import { useToast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import UserAvatar from '@/components/UserAvatar';
import { getUserDisplayName } from '@/lib/userUtils';
import { formatAngolaPhone } from '@/lib/angolaPhone';
import PhoneInput from '@/components/PhoneInput';
import PhoneVerify from '@/components/account/PhoneVerify';
import MfaSettings from '@/components/MfaSettings';
import GoogleWorkspaceHub from '@/components/GoogleWorkspaceHub';
import { GOOGLE_PROFILE_TABS, hasStoreScriptPolicy } from '@/lib/storeCsp';
import ContactsManager from '@/components/ContactsManager';
import { useSiteSettings } from '@/hooks/useSiteSettings';
import { Switch } from '@/components/ui/switch';
import {
  appUpdatesWanted, desligarPushNativo, isPushSupported, pushDisponivel, pushNativoLigado, pushNativoNoServidor, setAppUpdatesPush,
  subscribeToPush, requestPushPermission,
} from '@/lib/pushNotifications';
import { eAppAndroid, eAppNativa } from '@/lib/nativeApp';
import { ROLES } from '@/lib/permissions';
import { cn } from '@/lib/utils';

const dateOnly = (value) => {
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString('pt-AO');
};

/** Código (CLI-… ou FUN-…) com botão de copiar: é o que se dita ao telefone à loja. */
function CodeChip({ label, code, icon: Icon }) {
  const [copied, setCopied] = useState(false);
  if (!code) return null;
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      notify(code);
    }
  };
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-muted py-0.5 pl-2.5 pr-1 text-xs font-medium text-muted-foreground">
      <Icon className="h-3 w-3" aria-hidden="true" />
      {label} <span className="font-mono text-foreground">{code}</span>
      <button
        type="button" onClick={copy}
        className="ml-0.5 inline-flex h-6 w-6 items-center justify-center rounded-full hover:bg-background focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
        aria-label={`Copiar ${code}`} title="Copiar"
      >
        {copied ? <Check className="h-3 w-3 text-emerald-600" aria-hidden="true" /> : <Copy className="h-3 w-3" aria-hidden="true" />}
      </button>
    </span>
  );
}

const ProfilePage = () => {
  const { user, ready, isAuthed, isAdmin, canAccessAdmin, hasPermission, logout, logoutEverywhere, updateProfile, changePassword, updateAvatar } = useAuth();
  // As mesmas permissões que o servidor exige em /contacts/*.
  const canManageContacts = isAdmin || hasPermission('manage_marketing') || hasPermission('manage_users');
  const navigate = useNavigate();
  const location = useLocation();
  const { toast } = useToast();
  const { settings } = useSiteSettings();
  const isStaff = user?.role === 'admin' || user?.role === 'manager';
  // O separador fica no URL (/profile?tab=wishlist), como no painel: permite ligar-lhe
  // directamente do rodapé e do menu, e sobrevive a um recarregamento.
  const [searchParams, setSearchParams] = useSearchParams();
  // As vistas da conta vêm de lib/siteAreas.js; as da equipa (Workspace, CRM) só para quem pode.
  const views = accountViews({ canAccessAdmin, canManageContacts });
  const PROFILE_TABS = views.map((v) => v.id);
  // `?tab=pdfs` (ligações antigas) abre a Biblioteca.
  const requestedTab = ACCOUNT_VIEW_ALIASES[searchParams.get('tab')] || searchParams.get('tab') || '';
  const tabFromUrl = PROFILE_TABS.includes(requestedTab) ? requestedTab : '';
  // O separador vem sempre do endereço: o «voltar» do navegador regressa ao anterior.
  const activeTab = resolveAccountView(tabFromUrl || location.state?.tab || DEFAULT_ACCOUNT_VIEW, { canAccessAdmin, canManageContacts });
  const activeView = views.find((v) => v.id === activeTab);
  // Os separadores da equipa com a Google (Workspace, contactos) precisam dos scripts da Google, que
  // a política da loja bloqueia (lib/storeCsp.js). Vindo de uma página da loja, recarrega-se uma vez:
  // o separador fica no endereço e o perfil abre sem essa política.
  useEffect(() => {
    if (GOOGLE_PROFILE_TABS.includes(activeTab) && hasStoreScriptPolicy()) window.location.reload();
  }, [activeTab]);
  // A outra área da pessoa: o painel (se tem permissões).
  const staffAreas = canAccessAdmin ? navAreas(buildAdminNav(adminPermissions({ isAdmin, hasPermission }))) : [];

  const tabsRef = useRef(null);
  const tabClicked = useRef(false);
  const changeTab = (tab) => {
    if (tab === activeTab) return;
    tabClicked.current = true;
    const next = new URLSearchParams(searchParams);
    next.set('tab', tab);
    // Uma entrada no histórico por separador: o «voltar» regressa ao anterior.
    setSearchParams(next);
  };

  const [saving, setSaving] = useState(false);

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [avatarUploading, setAvatarUploading] = useState(false);
  const [pushLoading, setPushLoading] = useState(false);
  const [pushEnabled, setPushEnabled] = useState(
    () => typeof Notification !== 'undefined' && Notification.permission === 'granted'
  );
  const [appUpdates, setAppUpdates] = useState(() => appUpdatesWanted());
  // No app a permissão é a do telemóvel (o WebView não tem `Notification`), e quem as desligou
  // aqui continua com elas desligadas.
  useEffect(() => {
    if (!eAppNativa()) return undefined;
    let vivo = true;
    pushNativoLigado().then((ligado) => { if (vivo) setPushEnabled(ligado); });
    return () => { vivo = false; };
  }, []);

  const handleAppUpdatesToggle = async (enabled) => {
    setAppUpdates(enabled);
    try {
      await setAppUpdatesPush(settings?.vapid_public_key, enabled);
      toast({ title: enabled ? 'Novidades da app ligadas' : 'Novidades da app desligadas', description: enabled ? undefined : 'Os avisos da escola continuam.' });
    } catch (err) {
      setAppUpdates(!enabled);
      toast({ variant: 'destructive', title: 'Erro', description: err.message });
    }
  };

  const handlePushToggle = async (enabled) => {
    if (!isPushSupported()) {
      toast({ variant: 'destructive', title: 'Não suportado', description: 'O seu browser não suporta notificações push.' });
      return;
    }
    if (!pushDisponivel(settings)) {
      toast({ variant: 'destructive', title: 'Indisponível', description: 'Notificações push não estão activas na loja.' });
      return;
    }
    setPushLoading(true);
    try {
      if (enabled) {
        // Nos apps: o servidor ainda não envia para este telemóvel (APNs ou Firebase por ligar), ou
        // este build não traz as notificações. Dizer «activadas» era prometer avisos que não chegam.
        if (eAppNativa() && !await pushNativoNoServidor()) {
          toast({ variant: 'destructive', title: 'Indisponível', description: 'As notificações da app ainda não estão ligadas na loja.' });
          setPushEnabled(false);
          return;
        }
        const perm = await requestPushPermission();
        if (perm === 'unsupported') {
          toast({ variant: 'destructive', title: 'Indisponível', description: 'Esta versão da app não recebe notificações.' });
          setPushEnabled(false);
          return;
        }
        if (perm !== 'granted') {
          toast({
            variant: 'destructive',
            title: 'Permissão negada',
            description: eAppAndroid()
              ? 'Active as notificações em Definições → Apps → Livraria Adventista → Notificações.'
              : eAppNativa()
                ? 'Active as notificações em Definições do iPhone → Livraria Adventista → Notificações.'
                : 'Active notificações nas definições do browser.',
          });
          setPushEnabled(false);
          return;
        }
        await subscribeToPush(settings.vapid_public_key, { pedida: true });
        setPushEnabled(true);
        toast({ title: 'Notificações activadas', description: 'Receberá os avisos da escola e as novidades.' });
      } else if (eAppNativa()) {
        await desligarPushNativo();
        setPushEnabled(false);
        toast({ title: 'Notificações desactivadas' });
      } else {
        const reg = await navigator.serviceWorker.ready;
        const sub = await reg.pushManager.getSubscription();
        if (sub) await sub.unsubscribe();
        setPushEnabled(false);
        toast({ title: 'Notificações desactivadas' });
      }
    } catch (err) {
      toast({ variant: 'destructive', title: 'Erro', description: err.message });
      setPushEnabled(false);
    } finally {
      setPushLoading(false);
    }
  };

  // `sessionDecision` garante a ordem: nada é decidido antes de se saber se há sessão. Era
  // aqui que o login com a Google acabava de volta no ecrã de entrada, por a sessão vir no
  // endereço e só ser guardada depois de o supabase-js a processar.
  const access = sessionDecision({ ready, isAuthed });

  useEffect(() => {
    if (access === 'login') navigate('/login', { state: { from: '/profile' } });
  }, [access, navigate]);

  useEffect(() => {
    // Chegou por um link para um separador (menu, sino, rodapé): no telemóvel o cartão do
    // perfil ocupa o ecrã todo e o separador ficava escondido lá em baixo; desce até ele.
    // Um clique nos próprios separadores não mexe no scroll.
    const wanted = tabFromUrl || location.state?.tab;
    if (wanted && !tabClicked.current && window.matchMedia?.('(max-width: 767px)').matches) {
      const t = setTimeout(() => tabsRef.current?.scrollIntoView({ block: 'start' }), 150);
      return () => clearTimeout(t);
    }
    tabClicked.current = false;
    return undefined;
  }, [tabFromUrl, location.state?.tab]);

  useEffect(() => {
    if (user) {
      setName(user.name || '');
      setEmail(user.email || '');
      setPhone(user.phone ? formatAngolaPhone(user.phone) : '');
    }
  }, [user]);

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setSaving(true);
    const emailChanged = email.trim().toLowerCase() !== (user?.email || '').toLowerCase();
    try {
      await updateProfile({ name, email, phone });
      if (emailChanged) {
        setEmail(user?.email || '');
        toast({
          title: 'Confirme o novo email',
          description: `Enviámos um link para ${email.trim()}. Até o confirmar, a conta continua no email actual.`,
        });
      } else {
        toast({ title: 'Perfil actualizado' });
      }
    } catch (err) {
      toast({ variant: 'destructive', title: 'Erro', description: err.message });
    } finally {
      setSaving(false);
    }
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    if (newPassword !== confirmPassword) {
      toast({ variant: 'destructive', title: 'As palavras-passe não coincidem' });
      return;
    }
    if (newPassword.length < 8) {
      toast({ variant: 'destructive', title: 'A palavra-passe deve ter pelo menos 8 caracteres' });
      return;
    }
    setSaving(true);
    try {
      await changePassword(currentPassword, newPassword);
      toast({ title: 'Palavra-passe alterada' });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (err) {
      toast({ variant: 'destructive', title: 'Erro', description: err.message });
    } finally {
      setSaving(false);
    }
  };

  const [endingSessions, setEndingSessions] = useState(false);
  const handleLogoutEverywhere = async () => {
    if (!confirm('Terminar a sessão em todos os aparelhos, incluindo este?\n\nVai ter de voltar a entrar com a palavra-passe em cada um.')) return;
    setEndingSessions(true);
    try {
      await logoutEverywhere();
      toast({ title: 'Sessões terminadas', description: 'Saiu da conta em todos os aparelhos.' });
      navigate('/login');
    } catch (err) {
      toast({ variant: 'destructive', title: 'Erro', description: err.message });
      setEndingSessions(false);
    }
  };

  const handleAvatarChange = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    // Tipo e tamanho (lib/imageTypes.js). O tipo é verificado aqui porque o `accept` do
    // input é só uma sugestão da janela de ficheiros: sem isto passava um SVG, que é um
    // documento capaz de levar `<script>`, para um bucket público.
    const problem = imageFileError(file, 2);
    if (problem) {
      toast({ variant: 'destructive', title: 'Foto não aceite', description: problem });
      return;
    }
    setAvatarUploading(true);
    try {
      await updateAvatar(file);
      toast({ title: 'Foto actualizada' });
    } catch (err) {
      toast({ variant: 'destructive', title: 'Erro', description: err.message });
    } finally {
      setAvatarUploading(false);
    }
  };

  if (access === 'wait') return <SessionGate />;
  if (access !== 'allow') return null;

  const roleLabel = ROLES[user?.role]?.label;

  return (
    <>
      <Helmet><title>{pageTitle(`${activeView ? `${activeView.label} · ` : ''}A minha conta`)}</title></Helmet>
      <Header pinned />

      <main className="min-h-screen bg-muted/20">
        <div className="container-custom py-6 md:py-10">
          <AreaBreadcrumb items={[{ label: 'A minha conta', to: '/profile' }, activeView && { label: activeView.label }]} />
          <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }}>
            {/* Cabeçalho do perfil: compacto no telemóvel. */}
            <div className="mb-5 rounded-2xl border bg-linear-to-br from-marca/10 via-background to-background p-4 sm:p-6 md:mb-6 md:p-8">
              <div className="flex flex-wrap items-center gap-4 sm:gap-5">
                <UserAvatar user={user} size="lg" className="h-14 w-14 text-lg ring-4 ring-marca/20 sm:h-20 sm:w-20 sm:text-2xl" />
                <div className="min-w-0 flex-1">
                  <h1 className="truncate text-xl font-bold sm:text-2xl md:text-3xl">{getUserDisplayName(user)}</h1>
                  <p className="mt-0.5 flex min-w-0 items-center gap-1.5 text-sm text-muted-foreground">
                    <Mail className="h-4 w-4 shrink-0" aria-hidden="true" /> <span className="truncate">{user?.email}</span>
                  </p>
                  <SeletorDeEscola className="mt-1.5 max-w-sm text-muted-foreground" />
                </div>
                <div className={cn('flex gap-2', canAccessAdmin ? 'w-full sm:w-auto' : 'ml-auto')}>
                  {canAccessAdmin && (
                    <Button asChild size="sm" className="btn-primary flex-1 sm:flex-none">
                      <Link to="/admin"><LayoutDashboard className="mr-2 h-4 w-4" aria-hidden="true" /> Painel</Link>
                    </Button>
                  )}
                  <Button variant="outline" size="sm" className={cn(canAccessAdmin && 'flex-1 sm:flex-none')} onClick={() => { logout(); navigate('/'); }}>
                    <LogOut className="mr-2 h-4 w-4" aria-hidden="true" /> Sair
                  </Button>
                </div>
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                {isStaff && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-marca/15 px-2.5 py-0.5 text-xs font-medium text-primary">
                    <Shield className="h-3 w-3" aria-hidden="true" /> Equipa · {roleLabel}
                  </span>
                )}
                {isStaff && <CodeChip label="Funcionário" code={user?.staff_code} icon={BadgeCheck} />}
                {dateOnly(user?.created) && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2.5 py-0.5 text-xs font-medium text-muted-foreground">
                    Desde {dateOnly(user?.created)}
                  </span>
                )}
              </div>
            </div>


            {/* Tabs principais */}
            {/* Tabs principais. No computador, o menu da conta à esquerda (a conta, as ferramentas
                da equipa e as outras áreas da pessoa); no telemóvel, a fila de separadores. As
                vistas vêm de lib/siteAreas.js e a aberta fica no endereço (?tab=…). */}
            <Tabs ref={tabsRef} value={activeTab} onValueChange={changeTab} className="w-full scroll-mt-20 grid items-start gap-6 lg:grid-cols-[230px_minmax(0,1fr)]">
              <aside aria-label="Menu da conta" className="space-y-4 lg:sticky lg:top-24 lg:rounded-xl lg:border lg:border-border lg:bg-background lg:p-2">
                <div>
                  <p className="hidden px-2 pb-1 pt-1 text-[10px] font-bold uppercase tracking-wider text-muted-foreground lg:block">A minha conta</p>
                  <TabsList className="flex h-auto w-full flex-wrap justify-start gap-2 lg:flex-col lg:items-stretch lg:gap-0.5 lg:bg-transparent lg:p-0 [&>button]:min-h-10">
                    {views.filter((v) => !v.staff).map((v) => (
                    <TabsTrigger
                      key={v.id}
                      value={v.id}
                      className="lg:justify-start lg:px-2.5 lg:py-2 lg:data-[state=active]:bg-marca/10 lg:data-[state=active]:text-primary lg:data-[state=active]:shadow-none"
                    >
                      <v.icon className="h-4 w-4 mr-2" />{v.label}
                    </TabsTrigger>
                    ))}
                  </TabsList>
                </div>
                {views.some((v) => v.staff) && (
                  <div>
                    <p className="px-2 pb-1 pt-1 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Equipa</p>
                    <TabsList className="flex h-auto w-full flex-wrap justify-start gap-2 lg:flex-col lg:items-stretch lg:gap-0.5 lg:bg-transparent lg:p-0 [&>button]:min-h-10">
                      {views.filter((v) => v.staff).map((v) => (
                    <TabsTrigger
                        key={v.id}
                        value={v.id}
                        className="lg:justify-start lg:px-2.5 lg:py-2 lg:data-[state=active]:bg-marca/10 lg:data-[state=active]:text-primary lg:data-[state=active]:shadow-none"
                      >
                        <v.icon className="h-4 w-4 mr-2" />{v.label}
                      </TabsTrigger>
                      ))}
                    </TabsList>
                  </div>
                )}
                {canAccessAdmin && (
                  <div className="hidden lg:block">
                    <p className="px-2 pb-1 pt-1 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Outras áreas</p>
                    <ul className="space-y-0.5 text-sm">
                      {canAccessAdmin && (
                        <li>
                          <Link to="/admin" className="flex items-center gap-2 rounded-md px-2.5 py-2 font-medium text-muted-foreground hover:bg-muted hover:text-foreground">
                            <LayoutDashboard className="h-4 w-4 shrink-0" />
                            <span className="min-w-0 flex-1">
                              Painel da equipa
                              {/* As áreas que esta pessoa vê no painel, não uma lista fixa. */}
                              <span className="block truncate text-xs font-normal">{isAdmin ? 'Todas as áreas' : staffAreas.join(' · ') || 'Início'}</span>
                            </span>
                            <ChevronRight className="h-4 w-4 shrink-0" />
                          </Link>
                        </li>
                      )}
                    </ul>
                  </div>
                )}
              </aside>

              <div className="min-w-0">
              <TabsContent value="notifications">
                <NotificationsTab userId={user?.id} />
              </TabsContent>

              <TabsContent value="settings">
                <div className="grid gap-6 lg:grid-cols-2">
                  <div className="space-y-6 rounded-xl border bg-card p-6">
                    <div>
                      <h3 className="mb-4 text-lg font-bold">Foto de perfil</h3>
                      <div className="flex items-center gap-4">
                        <UserAvatar user={user} size="lg" className="h-20 w-20" />
                        <div>
                          <p className="mb-2 text-sm text-muted-foreground">
                            {user?.avatar ? 'Foto do Google ou carregada por si' : `Adicione a sua foto (${ALLOWED_IMAGE_LABEL}, máx. 2 MB)`}
                          </p>
                          <label className="cursor-pointer">
                            <input type="file" accept={ALLOWED_IMAGE_ACCEPT} className="hidden" onChange={handleAvatarChange} disabled={avatarUploading} />
                            <Button type="button" variant="outline" size="sm" asChild>
                              <span>{avatarUploading ? 'A carregar…' : 'Alterar foto'}</span>
                            </Button>
                          </label>
                        </div>
                      </div>
                    </div>
                    <div>
                      <h3 className="mb-4 text-lg font-bold">Dados pessoais</h3>
                      <form onSubmit={handleSaveProfile} className="space-y-4">
                        <div className="space-y-2">
                          <Label htmlFor="profile-name">Nome</Label>
                          <Input id="profile-name" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} placeholder="O seu nome" />
                        </div>
                        <div className="space-y-2">
                          <Label htmlFor="profile-email">Email</Label>
                          <Input id="profile-email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
                        </div>
                        <div className="space-y-2">
                          <Label>Telefone</Label>
                          <PhoneInput value={phone} onChange={setPhone} />
                          <PhoneVerify
                            phone={phone}
                            user={user}
                            onConfirmed={async (confirmed) => {
                              // Volta a ler o perfil: o número e a confirmação foram gravados no servidor.
                              await updateProfile({ phone: confirmed });
                              setPhone(formatAngolaPhone(confirmed));
                            }}
                          />
                          <p className="text-[11px] text-muted-foreground">Usado para pré-preencher a compra e para o contacto na entrega.</p>
                        </div>
                        <Button type="submit" className="btn-primary" disabled={saving}>
                          {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />}
                          Guardar alterações
                        </Button>
                      </form>
                    </div>
                  </div>

                  {isPushSupported() && (
                    <div className="h-fit rounded-xl border bg-card p-6">
                      <h3 className="mb-2 flex items-center gap-2 text-lg font-bold">
                        <Bell className="h-5 w-5 text-primary" aria-hidden="true" />
                        Notificações no aparelho
                      </h3>
                      <p className="mb-4 text-sm text-muted-foreground">
                        Receba neste aparelho os avisos de cada passo das encomendas e as respostas da comunidade.
                      </p>
                      <div className="flex items-center justify-between gap-4 rounded-lg border p-3">
                        <div>
                          <p className="text-sm font-medium">Activar notificações</p>
                          {!settings?.push_enabled && (
                            <p className="text-xs text-muted-foreground">A loja ainda não as ligou.</p>
                          )}
                        </div>
                        <Switch
                          checked={pushEnabled}
                          disabled={pushLoading || !settings?.push_enabled}
                          onCheckedChange={handlePushToggle}
                          aria-label="Activar notificações neste aparelho"
                        />
                      </div>
                      <div className="mt-3 flex items-center justify-between gap-4 rounded-lg border p-3">
                        <div>
                          <p className="text-sm font-medium">Novidades da app</p>
                          <p className="text-xs text-muted-foreground">
                            Um aviso quando sai uma versão nova com novidades.{' '}
                            <Link to="/novidades" className="font-medium text-primary hover:underline">Ver as novidades</Link>
                          </p>
                        </div>
                        <Switch
                          checked={pushEnabled && appUpdates}
                          disabled={pushLoading || !pushEnabled}
                          onCheckedChange={handleAppUpdatesToggle}
                          aria-label="Receber as novidades da app neste aparelho"
                        />
                      </div>
                    </div>
                  )}
                </div>
              </TabsContent>

              <TabsContent value="security">
                <div className="grid items-start gap-6 lg:grid-cols-2">
                  {/* A verificação em dois passos à frente e a toda a largura: a activação precisa de espaço para o QR. */}
                  <MfaSettings isStaff={canAccessAdmin} className="lg:col-span-2" />
                  <div className="space-y-6">
                    <div className="rounded-xl border bg-card p-6">
                      <h3 className="mb-4 text-lg font-bold">Alterar a palavra-passe</h3>
                      <form onSubmit={handleChangePassword} className="space-y-4">
                        {/* O utilizador escondido ajuda os gestores de palavras-passe a saber de que conta é. */}
                        <input type="email" autoComplete="username" value={user?.email || ''} readOnly hidden />
                        <div className="space-y-2">
                          <Label htmlFor="pw-current">Palavra-passe actual</Label>
                          <Input id="pw-current" type="password" autoComplete="current-password" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} required />
                        </div>
                        <div className="space-y-2">
                          <Label htmlFor="pw-new">Nova palavra-passe</Label>
                          <Input id="pw-new" type="password" autoComplete="new-password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} required minLength={8} />
                          <p className="text-[11px] text-muted-foreground">Pelo menos 8 caracteres.</p>
                        </div>
                        <div className="space-y-2">
                          <Label htmlFor="pw-confirm">Repita a nova palavra-passe</Label>
                          <Input id="pw-confirm" type="password" autoComplete="new-password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} required />
                        </div>
                        <Button type="submit" variant="outline" disabled={saving}>
                          {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />}
                          Alterar a palavra-passe
                        </Button>
                      </form>
                    </div>
                    <div className="rounded-xl border bg-card p-6">
                      <h3 className="mb-1 text-lg font-bold">Sessões abertas</h3>
                      <p className="mb-4 text-sm text-muted-foreground">
                        Perdeu um telemóvel ou entrou num computador que não é seu? Termine a sessão em todos os aparelhos.
                        Nos outros, a sessão fecha no máximo dentro de uma hora.
                      </p>
                      <Button type="button" variant="outline" onClick={handleLogoutEverywhere} disabled={endingSessions}>
                        {endingSessions ? <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" /> : <LogOut className="mr-2 h-4 w-4" aria-hidden="true" />}
                        Terminar sessão em todos os aparelhos
                      </Button>
                    </div>
                  </div>
                  <div>
                    <AccountPrivacy
                      user={user}
                      isStaff={isStaff}
                      onDeleted={() => { logout(); navigate('/'); }}
                    />
                  </div>
                </div>
              </TabsContent>



              {canAccessAdmin && (
                <TabsContent value="workspace">
                  <GoogleWorkspaceHub />
                </TabsContent>
              )}

              {canManageContacts && (
                <TabsContent value="crm">
                  <ContactsManager />
                </TabsContent>
              )}
              </div>
            </Tabs>
          </motion.div>
        </div>
      </main>
      <Footer />
    </>
  );
};

export default ProfilePage;
