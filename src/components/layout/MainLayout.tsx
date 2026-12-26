import { useState, useEffect, useMemo, useRef } from 'react';
import type { ElementType } from 'react';
import { Outlet, NavLink, useNavigate, useLocation } from 'react-router-dom'
import { RouteErrorBoundary } from './RouteErrorBoundary'
import { LayoutDashboard, MessageSquareText, Users, Calendar, Settings, Package, FileText, Menu, X, LogOut, LayoutGrid, Plus, Zap, Sun, Moon, Bot, ShieldCheck, CreditCard, ShoppingBag, LayoutList, Mail, GraduationCap, Handshake, FolderOpen, Sparkles, Headset, Blocks, BadgeCheck, Eye, Search, PanelLeftClose, PanelLeftOpen, Volume2, VolumeX } from 'lucide-react'
import { motion } from 'framer-motion'
import { useUIStore } from '@/stores/uiStore'
import { useAuthStore } from '@/stores/authStore'
import { useSettingsStore } from '@/stores/settingsStore'
import { useThemeStore } from '@/stores/themeStore'
import { usePresenceTracker } from '@/hooks/usePresenceTracker'
import { OperationalStatusSelector } from '@/components/layout/OperationalStatusSelector'
import { isImpersonatingTenant } from '@/utils/presenceStatus'
import { ToastContainer } from '@/components/ui/Toast'
import { TenantFeatures } from '@/types'
import { CreateTenantModal } from '@/modules/superadmin/CreateTenantModal'
import SupportAgent from '../support/SupportAgent'
import { OnboardingBanner } from '../onboarding/OnboardingBanner'
import { ToolOnboardingBar } from '../onboarding/ToolOnboardingBar'
import { NotificationBell } from './NotificationBell'
import { HeaderMoreMenu } from './HeaderMoreMenu'
import { InboundSoundToggle } from './InboundSoundToggle'
import { useInboundAlerts } from '@/hooks/useInboundAlerts'
import { getEffectiveTools, ToolKey, isAdminRole } from '@/utils/permissions'
import { filterNavigation, groupNavigationByPillar, NavPillarKey } from './navigationAccess'
import { CommandPalette } from './CommandPalette'
import { CommandActionId, CommandPaletteItem } from './commandPaletteItems'
import { FluidNavCurtain } from './FluidNavCurtain'
import { CockpitRouteTransition } from './CockpitRouteTransition'
import { getPillarMeta } from './commandDeckMeta'
import { isUiSoundMuted, playHoverTickSound, playMenuCloseSound, playMenuOpenSound, playModuleLaunchSound, playPanelOpenSound, setUiSoundMuted } from '@/utils/uiSounds'

export const allNavItems = [
  // --- CORE SECTION ---
  // Dashboard/Mis Tareas sin toolKey a propósito: son el aterrizaje post-login,
  // nunca se restringen por herramienta (ver src/utils/permissions.ts).
  { name: 'Dashboard',       href: '/dashboard',      icon: LayoutDashboard,    feature: null },
  { name: 'Mis Tareas',      href: '/tareas',          icon: LayoutList,         feature: null },
  { name: 'Inbox Admin',     href: '/admin-mail',      icon: Mail,               feature: null, superAdminOnly: true },
  { name: 'CRM',             href: '/crm',             icon: Users,              feature: null, toolKey: 'crm' as ToolKey },
  { name: 'Paquetes',        href: '/paquetes',        icon: FolderOpen,         feature: null, adminOnly: true },
  { name: 'Tienda Hub',      href: '/tienda',          icon: ShoppingBag,        feature: null, adminOnly: true },
  { name: 'Mi Suscripción', href: '/suscripcion',     icon: BadgeCheck,         feature: null, adminOnly: true },
  { name: 'Usuarios',        href: '/usuarios',        icon: Users,              feature: null, toolKey: 'usuarios' as ToolKey },
  { name: 'Configuración',   href: '/configuracion',   icon: Settings,           feature: null, toolKey: 'configuracion' as ToolKey },
  { name: 'Academia',        href: '/academia',        icon: GraduationCap,      feature: null, superAdminOnly: true },
  { name: 'Partners',        href: '/partners',        icon: Handshake,          feature: null, superAdminOnly: true },

  // --- TOOLS SECTION ---
  { name: 'WhatsApp',        href: '/conversaciones',  icon: MessageSquareText,  feature: 'hasMultiAgent' as keyof TenantFeatures, toolKey: 'conversaciones' as ToolKey },
  { name: 'Multi-Agente',    href: '/multi-agent',     icon: Headset,            feature: 'hasMultiAgentPanel' as keyof TenantFeatures, toolKey: 'multi-agent' as ToolKey },
  { name: 'Agente IA',       href: '/ai-agent',        icon: Bot,                feature: 'hasAiAgent' as keyof TenantFeatures, toolKey: 'ai-agent' as ToolKey },
  { name: 'Auditor IA',      href: '/auditoria',       icon: ShieldCheck,        feature: 'hasQualityAuditor' as keyof TenantFeatures, toolKey: 'auditoria' as ToolKey },
  { name: 'Cobros',          href: '/pagos',           icon: CreditCard,         feature: 'hasPaymentLinks' as keyof TenantFeatures, toolKey: 'pagos' as ToolKey },
  { name: 'Cotizaciones',    href: '/cotizaciones',    icon: FileText,           feature: 'hasQuotes' as keyof TenantFeatures, toolKey: 'cotizaciones' as ToolKey },
  { name: 'Catálogo',        href: '/catalogo',        icon: Package,            feature: 'hasCatalog' as keyof TenantFeatures, toolKey: 'catalogo' as ToolKey },
  { name: 'Agenda',          href: '/agenda',          icon: Calendar,           feature: 'hasAgenda' as keyof TenantFeatures, toolKey: 'agenda' as ToolKey },
  { name: 'Integraciones',   href: '/integraciones',   icon: Blocks,             feature: 'hasIntegrations' as keyof TenantFeatures, toolKey: 'integraciones' as ToolKey },
]


export const MainLayout = () => {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { isMobileMenuOpen, toggleMobileMenu } = useUIStore();
  const { user, logout, activeMembership, impersonatedName, exitImpersonation } = useAuthStore();
  const { company, features, branding, subscribe: subscribeSettings } = useSettingsStore();
  const { theme, toggleTheme } = useThemeStore();

  // Suscribir settings del tenant activo (cubre impersonación, cambio de tenant, nueva pestaña)
  useEffect(() => {
    if (!activeMembership?.tenantId) return;
    const unsub = subscribeSettings(activeMembership.tenantId);
    return () => unsub();
  }, [activeMembership?.tenantId]);
  
  const isSuperAdmin = !!user?.isSuperAdmin;
  const effectiveTools = getEffectiveTools(activeMembership);

  // Filtrado del menú: ver src/components/layout/navigationAccess.ts (extraído
  // para poder probarlo — el mismo <aside> sirve escritorio y móvil).
  const navigation = filterNavigation(allNavItems, {
    isSuperAdmin,
    isImpersonating: !!impersonatedName,
    role: activeMembership?.role,
    effectiveTools,
    features,
  });

  // Cortina editorial transparente de navegación (desktop y móvil): cerrada por defecto
  const [activeDeckKey, setActiveDeckKey] = useState<string | null>(null);
  const mainRef = useRef<HTMLElement>(null);
  const [scrollProgress, setScrollProgress] = useState(0);

  const handleOpenDeck = (key: string) => {
    if (activeDeckKey === key) {
      playMenuCloseSound();
      setActiveDeckKey(null);
      return;
    }
    playMenuOpenSound();
    toggleMobileMenu(false);
    setActiveDeckKey(key);
  };

  // Cerrar cortina y reiniciar scroll suave al cambiar de ruta
  useEffect(() => {
    setActiveDeckKey(null);
    if (mainRef.current) {
      mainRef.current.scrollTop = 0;
    }
    setScrollProgress(0);
  }, [pathname]);

  useEffect(() => {
    const el = mainRef.current;
    if (!el) return;
    const onScroll = () => {
      const max = el.scrollHeight - el.clientHeight;
      if (max <= 0) {
        setScrollProgress(0);
        return;
      }
      setScrollProgress(Math.min(1, Math.max(0, el.scrollTop / max)));
    };
    el.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    return () => el.removeEventListener('scroll', onScroll);
  }, [pathname]);

  // Fase 2 — Agrupación UX en 5 pilares + Ajustes (conservando todas las rutas)
  const pillars = groupNavigationByPillar(navigation);

  const hubMaestroItems: { name: string; href: string; icon: any }[] = isSuperAdmin && !impersonatedName
    ? [
        { name: 'Torre de Control', href: '/super-admin', icon: LayoutGrid },
        { name: 'Agente IA Global', href: '/super-admin/agente-global', icon: Bot },
        { name: 'Librería Hub', href: '/super-admin/tools', icon: Zap },
        { name: 'Marketing & Redes', href: '/super-admin/marketing', icon: Sparkles },
        { name: 'Inbox Admin', href: '/admin-mail', icon: Mail },
        { name: 'Academia', href: '/academia', icon: GraduationCap },
        { name: 'Partners', href: '/partners', icon: Handshake },
      ]
    : [];

  const ajustesItems: { name: string; href: string; icon: any }[] = [
    ...pillars.ajustes.filter((i) => !i.superAdminOnly),
  ];

  const sidebarSections: { key: NavPillarKey | 'hubMaestro'; label: string; icon: any; items: { name: string; href: string; icon: any }[] }[] = ([
    ...(hubMaestroItems.length > 0 ? [{ key: 'hubMaestro' as const, label: 'Hub Maestro', icon: ShieldCheck, items: hubMaestroItems }] : []),
    { key: 'atender' as const, label: 'Atender', icon: MessageSquareText, items: pillars.atender },
    { key: 'vender' as const, label: 'Vender', icon: ShoppingBag, items: pillars.vender },
    { key: 'agente' as const, label: 'Mi Agente IA', icon: Bot, items: pillars.agente },
    { key: 'resultados' as const, label: 'Resultados', icon: ShieldCheck, items: pillars.resultados },
    { key: 'ajustes' as const, label: 'Ajustes', icon: Settings, items: ajustesItems },
  ]).filter((sec) => sec.items.length > 0);

  const [showCreateModal, setShowCreateModal] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const [uiSoundMuted, setUiSoundMutedState] = useState<boolean>(() => isUiSoundMuted());
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem('sf_sidebar_collapsed') === '1';
    } catch {
      return false;
    }
  });

  const toggleUiSound = () => {
    setUiSoundMutedState((prev) => {
      const next = !prev;
      setUiSoundMuted(next);
      if (!next) playMenuOpenSound({ muted: false });
      return next;
    });
  };

  const toggleSidebarCollapsed = () => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('sf_sidebar_collapsed', next ? '1' : '0');
      } catch {
        // ignorar
      }
      return next;
    });
  };

  // Atajo global Ctrl+K / Cmd+K
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandOpen((o) => {
          const next = !o;
          if (next) playPanelOpenSound();
          else playMenuCloseSound();
          return next;
        });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const commandItems = useMemo<CommandPaletteItem[]>(() => {
    const items: CommandPaletteItem[] = [];
    pillars.inicio.forEach((item) => {
      items.push({ id: `nav-${item.href}`, label: 'Inicio', group: 'Principal', href: item.href, icon: item.icon, keywords: ['dashboard', 'home', 'resumen'] });
    });
    sidebarSections.forEach((sec) => {
      sec.items.forEach((item) => {
        items.push({
          id: `nav-${item.href}`,
          label: item.name,
          group: sec.label,
          href: item.href,
          icon: item.icon,
          keywords: [sec.label, item.href.replace(/\//g, ' ')],
        });
      });
    });
    items.push({
      id: 'action-theme',
      label: theme === 'dark' ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro',
      group: 'Acciones rápidas',
      actionId: 'toggle_theme',
      icon: theme === 'dark' ? Sun : Moon,
      keywords: ['tema', 'oscuro', 'claro', 'dark', 'light'],
    });
    if (isSuperAdmin && !impersonatedName) {
      items.push({
        id: 'action-create-tenant',
        label: 'Crear nuevo negocio',
        group: 'Acciones rápidas',
        actionId: 'create_tenant',
        icon: Plus,
        keywords: ['tenant', 'cliente', 'empresa', 'nuevo'],
      });
    }
    if (impersonatedName) {
      items.push({
        id: 'action-exit-imp',
        label: 'Salir del negocio (volver a Hub Maestro)',
        group: 'Acciones rápidas',
        actionId: 'exit_impersonation',
        icon: LogOut,
        keywords: ['superadmin', 'salir', 'impersonar'],
      });
    }
    return items;
  }, [pillars.inicio, sidebarSections, theme, isSuperAdmin, impersonatedName]);

  const handleCommandAction = async (actionId: CommandActionId) => {
    if (actionId === 'toggle_theme') toggleTheme();
    else if (actionId === 'create_tenant') {
      playPanelOpenSound();
      setShowCreateModal(true);
    }
    else if (actionId === 'exit_impersonation') {
      await exitImpersonation();
      navigate('/super-admin');
    }
  };

  const { currentPageTitle, currentPageIcon } = useMemo<{ currentPageTitle: string; currentPageIcon: ElementType }>(() => {
    if (pathname === '/dashboard') return { currentPageTitle: 'Inicio', currentPageIcon: LayoutDashboard };
    for (const sec of sidebarSections) {
      const hit = sec.items.find((i) => pathname === i.href || pathname.startsWith(`${i.href}/`));
      if (hit) return { currentPageTitle: hit.name, currentPageIcon: hit.icon };
    }
    return {
      currentPageTitle: activeMembership?.tenantName || company?.tradeName || 'SmartFlow Hub',
      currentPageIcon: LayoutDashboard,
    };
  }, [pathname, sidebarSections, activeMembership?.tenantName, company?.tradeName]);
  
  // Activar rastreo de presencia y actividad
  usePresenceTracker();

  // Sonido + contador en la pestaña para mensajes de WhatsApp entrantes (global).
  useInboundAlerts();

  const userInitials = user?.name ? user.name.substring(0, 2).toUpperCase() : 'AD';

  // Inyectar branding dinámico
  useEffect(() => {
    document.documentElement.style.setProperty('--primary', branding?.primaryColor || '#1877F2');
    if (branding?.secondaryColor) document.documentElement.style.setProperty('--secondary', branding.secondaryColor);
    if (branding?.accentColor) document.documentElement.style.setProperty('--accent', branding.accentColor);
  }, [branding?.primaryColor, branding?.secondaryColor, branding?.accentColor]);

  const handleLogout = () => {
    if (window.confirm('¿Cerrar sesión?')) {
      logout();
    }
  };

  return (
    // 100dvh donde exista: en Chrome Android 100vh mide la pantalla SIN la barra
    // de direcciones, así que con la barra visible la parte de abajo del chat (el
    // clip, la cámara, el micrófono, enviar) quedaba por debajo del borde visible.
    // Navegadores sin dvh se quedan con 100vh, como antes.
    <div className="sf-editorial-canvas flex h-[100vh] supports-[height:100dvh]:h-[100dvh] overflow-hidden relative">
      {/* Orbes aurora orgánicos respirando detrás del lienzo abierto */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden z-0" aria-hidden="true">
        <div className="sf-aurora-orb -top-32 -left-24 w-[480px] h-[480px] bg-blue-500/[0.09] dark:bg-blue-600/[0.20]" />
        <div className="sf-aurora-orb sf-aurora-orb-delayed top-1/4 -right-32 w-[420px] h-[420px] bg-cyan-400/[0.08] dark:bg-cyan-500/[0.15]" />
        <div className="sf-aurora-orb sf-aurora-orb-slow -bottom-32 left-1/3 w-[400px] h-[400px] bg-emerald-400/[0.07] dark:bg-emerald-500/[0.12]" />
      </div>

      {/* Línea superior ultra-fina de progreso de scroll */}
      <div className="pointer-events-none fixed top-0 left-0 right-0 h-[2px] z-[60] bg-transparent" aria-hidden="true">
        <div
          className="h-full bg-gradient-to-r from-[#1877F2] via-cyan-400 to-emerald-400 transition-[width] duration-100 ease-out"
          style={{ width: `${Math.round(scrollProgress * 100)}%` }}
        />
      </div>

      <ToastContainer />

      {/* Backdrop móvil para el drawer izquierdo */}
      {isMobileMenuOpen && (
        <div
          className="fixed inset-0 bg-slate-950/40 backdrop-blur-sm z-40 md:hidden"
          onClick={() => toggleMobileMenu(false)}
        />
      )}

      {/* ═══ Rail Editorial Izquierdo (sin cajas pesadas, solo hairline derecho) ═══ */}
      <aside
        className={`fixed md:relative flex-shrink-0 ${
          sidebarCollapsed ? 'md:w-[72px]' : 'w-60'
        } h-full z-50 flex flex-col border-r sf-hairline bg-white/80 dark:bg-[#050914]/82 backdrop-blur-2xl transition-[width,transform] duration-200 ease-out ${
          isMobileMenuOpen ? 'translate-x-0 w-60' : '-translate-x-full md:translate-x-0'
        }`}
      >
        {/* Cabecera de marca */}
        <div
          className={`h-14 flex items-center shrink-0 border-b sf-hairline ${
            sidebarCollapsed ? 'md:justify-center md:px-2 px-4 justify-between' : 'justify-between px-4'
          }`}
        >
          <button
            type="button"
            onClick={() => {
              playModuleLaunchSound();
              toggleMobileMenu(false);
              navigate(isSuperAdmin && !impersonatedName ? '/super-admin' : '/dashboard');
            }}
            className={`flex items-center gap-2.5 overflow-hidden min-w-0 focus:outline-none ${
              sidebarCollapsed ? 'md:flex-none' : 'flex-1'
            }`}
          >
            {user?.isSuperAdmin && !impersonatedName ? (
              sidebarCollapsed ? (
                <div className="w-8 h-8 rounded-full bg-[#1877F2] text-white font-black text-xs flex items-center justify-center shrink-0 shadow-sm">
                  S
                </div>
              ) : (
                <img
                  src="/brand/logo-smartflow-blue.png"
                  alt="SmartFlow Hub OS"
                  className="dark:brightness-200 flex-shrink-0 h-7 w-auto object-contain object-left"
                />
              )
            ) : branding?.logoUrl ? (
              <img
                src={branding.logoUrl}
                alt="Logo"
                className={`${
                  sidebarCollapsed
                    ? 'md:h-8 md:w-8 md:object-cover md:rounded-full'
                    : 'h-7 w-auto max-w-[140px] object-contain object-left'
                } flex-shrink-0`}
              />
            ) : (
              <div
                className="w-8 h-8 rounded-full flex items-center justify-center text-white text-xs font-black flex-shrink-0 shadow-sm"
                style={{ backgroundColor: 'var(--primary)' }}
              >
                {impersonatedName?.charAt(0).toUpperCase() ||
                  activeMembership?.tenantName?.charAt(0) ||
                  company?.tradeName?.charAt(0) ||
                  'S'}
              </div>
            )}
            {(!user?.isSuperAdmin || impersonatedName) && !sidebarCollapsed && (
              <span className="font-display text-sm font-bold text-slate-900 dark:text-white truncate">
                {impersonatedName || activeMembership?.tenantName || company?.tradeName || 'SmartFlow Hub'}
              </span>
            )}
            {!sidebarCollapsed && (
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse shrink-0" title="En línea" />
            )}
          </button>

          <button
            type="button"
            className="md:hidden sf-orb-btn w-8 h-8 flex items-center justify-center text-slate-600 dark:text-slate-300 shrink-0"
            onClick={() => toggleMobileMenu(false)}
            aria-label="Cerrar menú"
          >
            <X className="w-4 h-4" />
          </button>

          {!sidebarCollapsed && (
            <button
              type="button"
              onClick={toggleSidebarCollapsed}
              title="Colapsar menú"
              aria-label="Colapsar menú"
              className="hidden md:flex sf-orb-btn w-7 h-7 items-center justify-center text-slate-500 dark:text-slate-400 shrink-0"
            >
              <PanelLeftClose className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {sidebarCollapsed && (
          <button
            type="button"
            onClick={toggleSidebarCollapsed}
            title="Expandir menú"
            aria-label="Expandir menú"
            className="hidden md:flex sf-orb-btn mx-auto mt-3 w-8 h-8 items-center justify-center text-slate-500 dark:text-slate-400"
          >
            <PanelLeftOpen className="w-3.5 h-3.5" />
          </button>
        )}

        {/* Navegación vertical en píldoras orgánicas */}
        <nav
          className={`flex-1 overflow-y-auto py-4 space-y-1.5 scrollbar-hide ${
            sidebarCollapsed ? 'md:px-2.5 px-3' : 'px-3'
          }`}
        >
          {pillars.inicio.map((item) => (
            <NavLink
              key={item.name}
              to={item.href}
              title={sidebarCollapsed ? 'Inicio' : undefined}
              onClick={() => {
                playModuleLaunchSound();
                setActiveDeckKey(null);
                toggleMobileMenu(false);
              }}
              onMouseEnter={() => playHoverTickSound()}
              className={({ isActive }) =>
                `sf-pill-btn relative flex items-center ${
                  sidebarCollapsed ? 'md:justify-center md:px-0 px-3' : 'px-3'
                } py-2 text-[13px] font-semibold group ${
                  isActive
                    ? 'bg-[#1877F2]/12 text-[#1877F2] dark:bg-[#1877F2]/25 dark:text-sky-300'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-900/[0.045] dark:hover:bg-white/[0.06] hover:text-slate-900 dark:hover:text-white'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  <span
                    className={`${
                      sidebarCollapsed ? 'md:mr-0 mr-2.5' : 'mr-2.5'
                    } w-8 h-8 rounded-full flex items-center justify-center shrink-0 transition-colors ${
                      isActive
                        ? 'bg-[#1877F2] text-white shadow-sm shadow-blue-500/30'
                        : 'bg-slate-900/[0.05] dark:bg-white/[0.07] text-slate-500 dark:text-slate-300 group-hover:text-[#1877F2] dark:group-hover:text-cyan-300'
                    }`}
                  >
                    <item.icon className="h-4 w-4" />
                  </span>
                  <span className={`flex-1 truncate ${sidebarCollapsed ? 'md:hidden' : ''}`}>Inicio</span>
                  {isActive && !sidebarCollapsed && (
                    <span className="w-1.5 h-1.5 rounded-full bg-[#1877F2] dark:bg-cyan-400" />
                  )}
                </>
              )}
            </NavLink>
          ))}

          <div className="h-px bg-slate-900/[0.07] dark:bg-white/[0.08] mx-3 my-2.5" />

          {sidebarSections.map((section) => {
            const isDeckOpen = activeDeckKey === section.key;
            const hasActiveChild = section.items.some(
              (i) => pathname === i.href || pathname.startsWith(`${i.href}/`),
            );
            const meta = getPillarMeta(section.key);
            const SectionIcon = section.icon;
            return (
              <button
                key={section.key}
                type="button"
                title={sidebarCollapsed ? section.label : undefined}
                onClick={() => handleOpenDeck(section.key)}
                onMouseEnter={() => playHoverTickSound()}
                className={`sf-pill-btn w-full flex items-center ${
                  sidebarCollapsed ? 'md:justify-center md:px-0 px-3' : 'justify-between px-3'
                } py-2 text-[13px] font-semibold group ${
                  isDeckOpen
                    ? 'text-white shadow-md'
                    : hasActiveChild
                      ? 'bg-[#1877F2]/10 text-[#1877F2] dark:bg-[#1877F2]/20 dark:text-sky-300'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-900/[0.045] dark:hover:bg-white/[0.06] hover:text-slate-900 dark:hover:text-white'
                }`}
                style={
                  isDeckOpen
                    ? { background: `linear-gradient(135deg, ${meta.accentFrom}, ${meta.accentTo})` }
                    : undefined
                }
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <span
                    className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 transition-colors ${
                      isDeckOpen
                        ? 'bg-white/20 text-white'
                        : hasActiveChild
                          ? 'bg-[#1877F2] text-white shadow-sm shadow-blue-500/30'
                          : 'bg-slate-900/[0.05] dark:bg-white/[0.07] text-slate-500 dark:text-slate-300 group-hover:text-[#1877F2] dark:group-hover:text-cyan-300'
                    }`}
                  >
                    <SectionIcon className="w-4 h-4" />
                  </span>
                  {!sidebarCollapsed && (
                    <span className="truncate">{section.label}</span>
                  )}
                </span>

                {!sidebarCollapsed && (
                  <span className="flex items-center gap-1.5 shrink-0">
                    {hasActiveChild && !isDeckOpen && (
                      <span className="w-1.5 h-1.5 rounded-full bg-[#1877F2] dark:bg-cyan-400" />
                    )}
                    <span
                      className={`text-[10px] font-bold tabular-nums px-1.5 py-0.5 rounded-full ${
                        isDeckOpen
                          ? 'bg-white/20 text-white'
                          : 'text-slate-400 dark:text-slate-500'
                      }`}
                    >
                      {section.items.length}
                    </span>
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Acción inferior SuperAdmin en píldora */}
        {user?.isSuperAdmin && (
          <div className={`p-3 border-t sf-hairline ${sidebarCollapsed ? 'md:px-2.5' : ''}`}>
            {impersonatedName ? (
              <button
                type="button"
                onClick={async () => {
                  playMenuCloseSound();
                  await exitImpersonation();
                  navigate('/super-admin');
                }}
                title="Salir del negocio"
                className={`sf-pill-btn w-full flex items-center justify-center gap-2 bg-red-500 hover:bg-red-600 text-white ${
                  sidebarCollapsed ? 'md:h-9 md:w-9 md:mx-auto py-2.5' : 'py-2.5 px-4'
                } text-xs font-bold shadow-sm`}
              >
                <LogOut className="w-4 h-4 shrink-0" />
                <span className={sidebarCollapsed ? 'md:hidden' : ''}>Salir del negocio</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  playPanelOpenSound();
                  toggleMobileMenu(false);
                  setShowCreateModal(true);
                }}
                title="Nuevo negocio"
                className={`sf-pill-btn w-full flex items-center justify-center gap-2 bg-slate-900 dark:bg-white text-white dark:text-slate-900 ${
                  sidebarCollapsed ? 'md:h-9 md:w-9 md:mx-auto py-2.5' : 'py-2.5 px-4'
                } text-xs font-bold shadow-sm hover:opacity-90`}
              >
                <Plus className="w-4 h-4 shrink-0" />
                <span className={sidebarCollapsed ? 'md:hidden' : ''}>Nuevo negocio</span>
              </button>
            )}
          </div>
        )}
      </aside>

      {/* ═══ Columna derecha: topbar ligero + lienzo editorial abierto ═══ */}
      <div className="flex-1 flex flex-col w-0 overflow-hidden relative z-10">
        <header className="sf-floating-bar h-14 shrink-0 z-30 px-4 sm:px-8 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => toggleMobileMenu(true)}
              className="sf-orb-btn md:hidden w-9 h-9 flex items-center justify-center text-slate-700 dark:text-slate-200 shrink-0"
              aria-label="Abrir navegación"
            >
              <Menu className="h-4 w-4" />
            </button>
            <span className="font-display text-sm font-bold text-slate-900 dark:text-white truncate">
              {currentPageTitle}
            </span>
            <ToolOnboardingBar pathname={pathname} />
          </div>

          <div className="min-w-0 flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                playPanelOpenSound();
                setCommandOpen(true);
              }}
              className="sf-orb-btn w-9 h-9 flex items-center justify-center text-slate-600 dark:text-slate-300"
              title="Buscar o ir a… (Ctrl+K)"
              aria-label="Buscar (Ctrl+K)"
            >
              <Search className="w-4 h-4" />
            </button>

            {isImpersonatingTenant(impersonatedName, activeMembership) ? (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/12 border border-amber-500/25 text-[11px] font-bold text-amber-700 dark:text-amber-300">
                <Eye className="w-3 h-3" />
                <span className="hidden lg:inline">Vista del negocio</span>
              </span>
            ) : (
              <div className="hidden sm:block">
                <OperationalStatusSelector />
              </div>
            )}

            <div className="hidden sm:block"><InboundSoundToggle /></div>
            <NotificationBell />
            <HeaderMoreMenu theme={theme} onToggleTheme={toggleTheme} onLogout={handleLogout} />

            <button
              type="button"
              onClick={toggleUiSound}
              className={`sf-orb-btn hidden sm:flex w-9 h-9 items-center justify-center ${
                uiSoundMuted
                  ? 'text-slate-400'
                  : 'text-[#1877F2] dark:text-sky-400'
              }`}
              title={uiSoundMuted ? 'Activar sonidos de interfaz' : 'Silenciar sonidos de interfaz'}
              aria-label={uiSoundMuted ? 'Activar sonidos de interfaz' : 'Silenciar sonidos de interfaz'}
            >
              {uiSoundMuted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
            </button>

            <button
              type="button"
              onClick={toggleTheme}
              className="sf-orb-btn hidden sm:flex w-9 h-9 items-center justify-center text-slate-600 dark:text-slate-200"
              title={theme === 'dark' ? 'Modo Claro' : 'Modo Oscuro'}
              aria-label={theme === 'dark' ? 'Modo Claro' : 'Modo Oscuro'}
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            <div
              className="h-9 w-9 shrink-0 rounded-full flex items-center justify-center border text-xs font-bold"
              style={{
                backgroundColor: 'color-mix(in srgb, var(--primary) 12%, transparent)',
                borderColor: 'color-mix(in srgb, var(--primary) 28%, transparent)',
                color: 'var(--primary)',
              }}
              title={user?.name || undefined}
            >
              {userInitials}
            </div>

            <button
              type="button"
              onClick={handleLogout}
              className="sf-orb-btn hidden sm:flex w-9 h-9 items-center justify-center text-slate-500 hover:text-red-500"
              title="Cerrar Sesión"
              aria-label="Cerrar Sesión"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </header>

        {/* Lienzo principal abierto y fluido */}
        <main
          ref={mainRef}
          className={`flex-1 relative z-10 overflow-y-auto focus:outline-none custom-scrollbar ${
            pathname === '/conversaciones'
              ? 'p-0'
              : 'px-5 sm:px-10 lg:px-12 pt-6 pb-24'
          }`}
        >
          {/* Los pasos de onboarding son acciones del DUEÑO */}
          <div className="max-w-6xl mx-auto">{(isSuperAdmin || isAdminRole(activeMembership?.role)) && pathname !== '/conversaciones' && <OnboardingBanner />}</div>
          <RouteErrorBoundary key={pathname}>
            <motion.div
              key={pathname}
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
              className={pathname === '/conversaciones' ? 'h-full' : 'min-h-full'}
            >
              <Outlet />
            </motion.div>
          </RouteErrorBoundary>
        </main>
      </div>

      <CockpitRouteTransition
        pathname={pathname}
        title={currentPageTitle}
        icon={currentPageIcon}
      />

      <CommandPalette
        open={commandOpen}
        items={commandItems}
        onClose={() => setCommandOpen(false)}
        onNavigate={(href) => {
          playModuleLaunchSound();
          navigate(href);
        }}
        onAction={handleCommandAction}
      />

      <FluidNavCurtain
        openKey={activeDeckKey}
        sections={sidebarSections}
        inicioHref={pillars.inicio[0]?.href ?? '/dashboard'}
        currentPath={pathname}
        isSuperAdmin={isSuperAdmin && !impersonatedName}
        onCreateTenant={() => setShowCreateModal(true)}
        onSelectPillar={(key) => setActiveDeckKey(key)}
        onLaunchModule={(href) => navigate(href)}
        onClose={() => setActiveDeckKey(null)}
      />

      {showCreateModal && (
        <CreateTenantModal 
          onClose={() => setShowCreateModal(false)} 
          onCreated={() => {
            setShowCreateModal(false);
            // Si estamos en la lista de negocios, refrescamos los datos
            if (window.location.pathname === '/super-admin') {
              window.location.reload();
            }
          }} 
        />
      )}

      {/* Global AI Support Agent — oculto en conversaciones para no solapar el input */}
      {pathname !== '/conversaciones' && <SupportAgent />}
    </div>
  )
}
