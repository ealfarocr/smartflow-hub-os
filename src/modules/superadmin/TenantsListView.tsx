import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Plus, Users, FileText, Package, Calendar, Blocks,
  CheckCircle2, AlertCircle, Clock, MoreVertical, Building2, Loader2,
  Activity, Zap, Bot, Headset, ShieldCheck, CreditCard, LayoutList,
  Search, Filter, Trash2, Phone, RefreshCw, X, Circle, Sparkles, DollarSign, Send, ShieldAlert,
  ArrowRight, ArrowUp,
} from 'lucide-react';
import { AnimatedNumber } from '@/components/ui/AnimatedNumber';
import { playHoverTickSound, playMenuSelectSound, playPanelOpenSound } from '@/utils/uiSounds';
import { collection, getDocs, limit, orderBy, query } from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';
import { db, functions } from '@/lib/firebase';
import { TenantRecord, TenantFeatures } from '@/types';
import { SuperAdminService, WhatsappNumberInfo } from '@/services/firebase/SuperAdminService';
import { useAuthStore } from '@/stores/authStore';
import { CreateTenantModal } from './CreateTenantModal';
import { EditTenantModal } from './EditTenantModal';
import { WhatsAppEmbeddedSignupButton } from '@/components/integrations/WhatsAppEmbeddedSignupButton';
import { deriveStatusFromSuperAdminEntry, WHATSAPP_STATUS_LABEL } from '@/utils/whatsappStatus';
import { calculateSuperAdminMetrics } from './superAdminMetrics';

// ─── Mapeo de features → icono + color ────────────────────
const FEATURE_ICONS: Record<keyof TenantFeatures, { icon: React.ElementType; label: string; color: string }> = {
  hasCrm:          { icon: Users,    label: 'CRM',          color: '#10B981' },
  hasQuotes:       { icon: FileText, label: 'Cotizaciones',  color: '#0EA5E9' },
  hasCatalog:      { icon: Package,  label: 'Catálogo',      color: '#EC4899' },
  hasPackages:     { icon: Package,  label: 'Paquetes',      color: '#F59E0B' },
  hasAgenda:       { icon: Calendar, label: 'Agenda',        color: '#10B981' },
  hasIntegrations: { icon: Blocks,   label: 'Integraciones', color: '#6366F1' },
  hasAiAgent:      { icon: Bot,      label: 'Agente IA',     color: '#8B5CF6' },
  hasMultiAgent:   { icon: Headset,  label: 'WhatsApp API',  color: '#25D366' },
  hasMultiAgentPanel: { icon: Headset, label: 'Multi-Agente', color: '#25D366' },
  hasQualityAuditor: { icon: ShieldCheck, label: 'Auditor IA', color: '#F59E0B' },
  hasPaymentLinks:   { icon: CreditCard, label: 'Pagos',      color: '#1877F2' },
  hasTasks:          { icon: LayoutList, label: 'Tareas',     color: '#1877F2' },
};

const STATUS_CONFIG = {
  active:    { label: 'Activo',    icon: CheckCircle2, color: 'text-emerald-400', bg: 'bg-emerald-500/10 border-emerald-500/20' },
  suspended: { label: 'Suspendido', icon: AlertCircle, color: 'text-red-400',     bg: 'bg-red-500/10 border-red-500/20' },
  pending:   { label: 'Pendiente', icon: Clock,       color: 'text-amber-400',   bg: 'bg-amber-500/10 border-amber-500/20' },
};

const PLAN_COLOR: Record<string, string> = {
  starter:    'text-slate-400 bg-slate-500/10 border-slate-500/20',
  pro:        'text-blue-400 bg-blue-500/10 border-blue-500/20',
  enterprise: 'text-purple-400 bg-purple-500/10 border-purple-500/20',
};

export const TenantsListView = () => {
  const { setActiveTenant } = useAuthStore();
  const [tenants, setTenants] = useState<TenantRecord[]>([]);
  const [waNumbers, setWaNumbers] = useState<Record<string, WhatsappNumberInfo>>({});
  const [isLoadingNumbers, setIsLoadingNumbers] = useState(false);
  const [waLookupFailed, setWaLookupFailed] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [actionMenuId, setActionMenuId] = useState<string | null>(null);
  const [syncingId, setSyncingId] = useState<string | null>(null);
  const [editingTenant, setEditingTenant] = useState<TenantRecord | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [planFilter, setPlanFilter] = useState<'all' | 'starter' | 'pro' | 'enterprise'>('all');
  const [toolsFilter, setToolsFilter] = useState<string>('all');
  const [sortBy, setSortBy] = useState<'name' | 'plan' | 'date'>('name');
  // Estado mobile-only (presentación, sin lógica de negocio nueva): sheet de filtros y sheet de herramientas por tarjeta
  const [showMobileFilters, setShowMobileFilters] = useState(false);
  const [toolsSheetTenant, setToolsSheetTenant] = useState<TenantRecord | null>(null);
  const [managingWaTenantId, setManagingWaTenantId] = useState<string | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const [showScrollDock, setShowScrollDock] = useState(false);

  // Detectar scroll del contenedor principal (<main>) para desplegar dock flotante
  useEffect(() => {
    const scrollEl = rootRef.current?.closest('main');
    if (!scrollEl) return;
    const onScroll = () => setShowScrollDock(scrollEl.scrollTop > 220);
    scrollEl.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    return () => scrollEl.removeEventListener('scroll', onScroll);
  }, []);

  const scrollToTop = () => {
    playMenuSelectSound();
    rootRef.current?.closest('main')?.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Torre de Control: Auditoría de Seguridad + Copiloto Maestro
  const [showAuditModal, setShowAuditModal] = useState(false);
  const [auditEvents, setAuditEvents] = useState<Array<{ id: string; action: string; actorEmail?: string; tenantId?: string; plan?: string; createdAt?: string }>>([]);
  const [isLoadingAudit, setIsLoadingAudit] = useState(false);
  const [showCopilot, setShowCopilot] = useState(false);
  const [copilotInput, setCopilotInput] = useState('');
  const [copilotLoading, setCopilotLoading] = useState(false);
  const [copilotMessages, setCopilotMessages] = useState<Array<{ role: 'user' | 'assistant'; content: string }>>([]);

  const loadAuditEvents = async () => {
    playPanelOpenSound();
    setShowAuditModal(true);
    setIsLoadingAudit(true);
    try {
      const snap = await getDocs(query(collection(db, 'security_audit'), orderBy('createdAt', 'desc'), limit(15)));
      setAuditEvents(snap.docs.map((d) => {
        const data = d.data() as Record<string, any>;
        const rawTs = data.createdAt;
        const createdAt = typeof rawTs?.toDate === 'function'
          ? rawTs.toDate().toISOString()
          : typeof rawTs === 'string'
            ? rawTs
            : undefined;
        return {
          id: d.id,
          action: String(data.action || 'evento'),
          actorEmail: data.actorEmail || undefined,
          tenantId: data.tenantId || undefined,
          plan: data.plan || undefined,
          createdAt,
        };
      }));
    } catch (e) {
      console.error('Error cargando auditoría:', e);
      setAuditEvents([]);
    } finally {
      setIsLoadingAudit(false);
    }
  };

  const askMasterCopilot = async (questionText?: string) => {
    const q = (questionText ?? copilotInput).trim();
    if (!q || copilotLoading) return;
    setCopilotInput('');
    const nextHistory = [...copilotMessages, { role: 'user' as const, content: q }];
    setCopilotMessages(nextHistory);
    setCopilotLoading(true);
    try {
      const fn = httpsCallable<
        { question: string; history: Array<{ role: 'user' | 'assistant'; content: string }> },
        { answer: string; provider?: string }
      >(functions, 'superAdminCopilot');
      const res = await fn({ question: q, history: copilotMessages.slice(-6) });
      setCopilotMessages([...nextHistory, { role: 'assistant', content: res.data?.answer || 'Sin respuesta.' }]);
    } catch (err: any) {
      setCopilotMessages([
        ...nextHistory,
        { role: 'assistant', content: `No pude consultar el Copiloto en este momento: ${err?.message || 'Error de conexión'}.` },
      ]);
    } finally {
      setCopilotLoading(false);
    }
  };

  const navigate = useNavigate();

  const load = async () => {
    setIsLoading(true);
    try {
      const data = await SuperAdminService.listAllTenants();
      setTenants(data);
    } catch (e) {
      console.error(e);
    } finally {
      setIsLoading(false);
    }
  };

  const loadWhatsAppNumbers = async () => {
    setIsLoadingNumbers(true);
    try {
      const { numbers, lookupFailed } = await SuperAdminService.getWhatsAppNumbers();
      setWaNumbers(numbers);
      setWaLookupFailed(lookupFailed);
    } catch (e) {
      console.error(e);
      setWaLookupFailed(true);
    } finally {
      setIsLoadingNumbers(false);
    }
  };

  useEffect(() => {
    load();
    loadWhatsAppNumbers();
  }, []);

  const handleToggleStatus = async (tenantId: string, current: string) => {
    try {
      const next = current === 'active' ? 'suspended' : 'active';
      await SuperAdminService.setTenantStatus(tenantId, next as any);
      await load();
    } finally {
      setActionMenuId(null);
    }
  };

  const handleDelete = async (tenant: TenantRecord) => {
    const confirmed = window.confirm(
      `⚠️ ¿Eliminar "${tenant.name}" (${tenant.ownerEmail})?\n\nEsta acción borra el negocio y su configuración permanentemente. No se pueden recuperar.`
    );
    if (!confirmed) return;
    try {
      await SuperAdminService.deleteTenant(tenant.id);
      setActionMenuId(null);
      await load();
    } catch (e: any) {
      alert('Error al eliminar: ' + e.message);
    }
  };

  const handleSync = async (tenantId: string) => {
    if (!window.confirm('¿Deseas actualizar la configuración de este negocio desde el Machote? Se sobrescribirán Pipeline y Plantillas.')) return;
    setSyncingId(tenantId);
    try {
      await SuperAdminService.syncTenantFromMachote(tenantId);
      alert('Sincronización exitosa.');
    } catch (e: any) {
      alert(e.message);
    } finally {
      setSyncingId(null);
      setActionMenuId(null);
    }
  };

  const handleImpersonate = async (tenantId: string) => {
    await setActiveTenant(tenantId);
    // Forzar impersonatedName para que el botón "SALIR DEL NEGOCIO" siempre aparezca
    const tenant = tenants.find(t => t.id === tenantId);
    if (tenant && !useAuthStore.getState().impersonatedName) {
      useAuthStore.setState({ impersonatedName: tenant.name });
    }
    navigate('/dashboard');
  };

  const activeTenantsCount = tenants.filter(t => t.status === 'active').length;
  const controlMetrics = calculateSuperAdminMetrics(tenants, waNumbers, waLookupFailed);
  const currentHour = new Date().getHours();
  const greeting = currentHour < 12 ? 'Buenos días' : currentHour < 19 ? 'Buenas tardes' : 'Buenas noches';

  // Lógica de Filtrado y Ordenamiento
  const filteredTenants = tenants
    .filter(t => {
      const matchesSearch = t.name.toLowerCase().includes(searchTerm.toLowerCase()) || t.ownerEmail.toLowerCase().includes(searchTerm.toLowerCase());
      const matchesPlan = planFilter === 'all' || t.plan === planFilter;
      const matchesTools = toolsFilter === 'all' || (t.features && (t.features as any)[toolsFilter]);
      return matchesSearch && matchesPlan && matchesTools;
    })
    .sort((a, b) => {
      if (sortBy === 'name') return a.name.localeCompare(b.name);
      if (sortBy === 'plan') return a.plan.localeCompare(b.plan);
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });

  const waTotal = Math.max(
    1,
    controlMetrics.waConnected +
      controlMetrics.waPending +
      controlMetrics.waUnknown +
      controlMetrics.waError +
      controlMetrics.waDisconnected,
  );
  const waPct = (n: number) => `${Math.round((n / waTotal) * 100)}%`;

  return (
    <div ref={rootRef} className="max-w-6xl mx-auto space-y-14 pb-20">
      {/* ═══ ACTO 1 — Hero Editorial Abierto (Cero Cajas) ═══ */}
      <motion.section
        initial={{ opacity: 0, y: 18 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
        className="space-y-8 pt-2 sm:pt-4"
      >
        <div className="flex flex-col gap-5">
          <div className="flex flex-wrap items-center gap-3">
            <span className="inline-flex items-center gap-2 text-[11px] font-mono font-bold uppercase tracking-[0.2em] text-emerald-600 dark:text-emerald-400">
              <span className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500" />
              </span>
              Red operativa en vivo
            </span>
            <span className="h-3.5 w-px bg-slate-900/15 dark:bg-white/15" />
            <span className="text-[11px] font-mono uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">
              {activeTenantsCount} activos · {tenants.length} en red
            </span>
          </div>

          <h1 className="font-display text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight text-slate-900 dark:text-white leading-[1.04]">
            {greeting},{' '}
            <span className="bg-gradient-to-r from-[#1877F2] via-cyan-500 to-emerald-500 bg-clip-text text-transparent">
              Torre de Control.
            </span>
          </h1>

          {/* Acciones en píldoras orgánicas sin rectángulos */}
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="button"
              onClick={() => {
                playPanelOpenSound();
                setShowCopilot(true);
              }}
              className="sf-pill-btn inline-flex items-center gap-2 px-6 py-3 text-sm font-bold text-white bg-gradient-to-r from-[#1877F2] to-cyan-500 shadow-[0_14px_30px_-10px_rgba(24,119,242,0.55)]"
            >
              <Sparkles className="w-4 h-4" />
              Copiloto Maestro
            </button>
            <button
              type="button"
              onClick={loadAuditEvents}
              className="sf-pill-btn inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold text-slate-700 dark:text-slate-200 bg-white/65 dark:bg-white/[0.06] border sf-hairline backdrop-blur-md hover:text-slate-900 dark:hover:text-white"
            >
              <ShieldAlert className="w-4 h-4 text-amber-500" />
              Auditoría
            </button>
            <button
              type="button"
              onClick={() => {
                playPanelOpenSound();
                setShowModal(true);
              }}
              className="sf-pill-btn inline-flex items-center gap-2 px-5 py-3 text-sm font-bold bg-slate-900 dark:bg-white text-white dark:text-slate-900 shadow-sm"
            >
              <Plus className="w-4 h-4" />
              Nuevo negocio
            </button>
          </div>
        </div>

        {/* Franja KPI escultórica sin rectángulos — solo hairlines */}
        <div className="grid grid-cols-2 lg:grid-cols-4 border-y sf-hairline divide-y sm:divide-y-0 lg:divide-x sf-hairline">
          <div className="py-7 sm:pr-6">
            <p className="text-[11px] font-mono uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">
              Negocios activos
            </p>
            <p className="mt-2 font-display tabular-nums text-4xl sm:text-5xl font-extrabold text-slate-900 dark:text-white leading-none">
              <AnimatedNumber value={controlMetrics.activeTenants} />
              <span className="text-xl font-semibold text-slate-400 dark:text-slate-500">
                /{controlMetrics.totalTenants}
              </span>
            </p>
            <p className="mt-2 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {controlMetrics.pendingTenants} pend. · {controlMetrics.suspendedTenants} susp.
            </p>
          </div>

          <div className="py-7 lg:px-7">
            <p className="text-[11px] font-mono uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">
              MRR estimado
            </p>
            <p className="mt-2 font-display tabular-nums text-4xl sm:text-5xl font-extrabold text-emerald-600 dark:text-emerald-400 leading-none">
              <AnimatedNumber
                value={controlMetrics.estimatedMrrUsd}
                prefix="$"
                format={(n) => Math.round(n).toLocaleString('en-US')}
              />
            </p>
            <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
              Módulos activos · tope $197/mes
            </p>
          </div>

          <div className="py-7 sm:pr-6 lg:px-7">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] font-mono uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">
                WhatsApp en línea
              </p>
              <button
                type="button"
                onClick={loadWhatsAppNumbers}
                title="Refrescar estado WhatsApp"
                className="sf-orb-btn w-7 h-7 flex items-center justify-center text-slate-500 hover:text-[#1877F2]"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isLoadingNumbers ? 'animate-spin' : ''}`} />
              </button>
            </div>
            <p className="mt-2 font-display tabular-nums text-4xl sm:text-5xl font-extrabold text-[#1877F2] dark:text-cyan-400 leading-none">
              <AnimatedNumber value={controlMetrics.waConnected} />
            </p>
            <p className="mt-2 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {controlMetrics.waError} error · {controlMetrics.waPending + controlMetrics.waUnknown} pend.
            </p>
          </div>

          <div className="py-7 lg:pl-7">
            <p className="text-[11px] font-mono uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">
              En directorio
            </p>
            <p className="mt-2 font-display tabular-nums text-4xl sm:text-5xl font-extrabold text-slate-900 dark:text-white leading-none">
              <AnimatedNumber value={filteredTenants.length} />
            </p>
            <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
              Resultado de filtros actuales
            </p>
          </div>
        </div>
      </motion.section>

      {/* ═══ ACTO 2 — Espectro de Salud WhatsApp + Controles Abiertos (Scroll Reveal) ═══ */}
      <motion.section
        initial={{ opacity: 0, y: 30 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.12 }}
        transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
        className="space-y-8"
      >
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] font-mono font-bold uppercase tracking-[0.2em] text-slate-500 dark:text-slate-400">
              Pulso de red · WhatsApp Business
            </span>
            <div className="flex flex-wrap items-center gap-4 text-xs font-semibold tabular-nums text-slate-600 dark:text-slate-300">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-emerald-500" />
                Conectados {controlMetrics.waConnected}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-amber-400" />
                Pendientes {controlMetrics.waPending + controlMetrics.waUnknown}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-rose-500" />
                Error {controlMetrics.waError}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-slate-300 dark:bg-slate-600" />
                Sin conectar {controlMetrics.waDisconnected}
              </span>
            </div>
          </div>

          <div className="h-2 w-full rounded-full overflow-hidden flex bg-slate-200/70 dark:bg-white/[0.07]">
            <motion.div
              initial={{ width: 0 }}
              whileInView={{ width: waPct(controlMetrics.waConnected) }}
              viewport={{ once: true }}
              transition={{ duration: 0.8, ease: 'easeOut' }}
              className="h-full bg-emerald-500"
            />
            <motion.div
              initial={{ width: 0 }}
              whileInView={{ width: waPct(controlMetrics.waPending + controlMetrics.waUnknown) }}
              viewport={{ once: true }}
              transition={{ duration: 0.8, delay: 0.1, ease: 'easeOut' }}
              className="h-full bg-amber-400"
            />
            <motion.div
              initial={{ width: 0 }}
              whileInView={{ width: waPct(controlMetrics.waError) }}
              viewport={{ once: true }}
              transition={{ duration: 0.8, delay: 0.2, ease: 'easeOut' }}
              className="h-full bg-rose-500"
            />
            <div className="h-full flex-1 bg-transparent" />
          </div>
        </div>

        {/* Buscador y filtros fluidos sin rectángulos */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div className="relative flex-1 max-w-md group">
            <Search className="w-4 h-4 text-slate-400 group-focus-within:text-[#1877F2] transition-colors absolute left-0 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Buscar negocio por nombre o correo…"
              className="w-full pl-7 pr-4 py-2.5 bg-transparent border-0 border-b border-slate-900/15 dark:border-white/15 focus:border-[#1877F2] dark:focus:border-cyan-400 text-sm sm:text-base font-medium text-slate-900 dark:text-white placeholder:text-slate-400 outline-none transition-colors"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>

          {/* Controles desktop */}
          <div className="hidden md:flex flex-wrap items-center gap-2">
            {([
              ['all', 'Todos'],
              ['starter', 'Starter'],
              ['pro', 'Pro'],
              ['enterprise', 'Enterprise'],
            ] as const).map(([value, label]) => (
              <button
                key={value}
                type="button"
                onClick={() => {
                  playMenuSelectSound();
                  setPlanFilter(value);
                }}
                className={`sf-pill-btn px-3.5 py-1.5 text-xs font-semibold transition-all ${
                  planFilter === value
                    ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 shadow-sm'
                    : 'text-slate-600 dark:text-slate-300 bg-slate-900/[0.04] dark:bg-white/[0.06] hover:bg-slate-900/[0.08] dark:hover:bg-white/[0.12]'
                }`}
              >
                {label}
              </button>
            ))}

            <select
              className="sf-pill-btn px-3.5 py-1.5 text-xs font-semibold bg-slate-900/[0.04] dark:bg-white/[0.06] text-slate-700 dark:text-slate-200 outline-none cursor-pointer"
              value={toolsFilter}
              onChange={(e) => setToolsFilter(e.target.value)}
            >
              <option value="all">Todas las herramientas</option>
              {Object.entries(FEATURE_ICONS).map(([key, t]) => (
                <option key={key} value={key}>{t.label}</option>
              ))}
            </select>

            <span className="h-4 w-px bg-slate-900/10 dark:bg-white/15 mx-1" />

            <button
              type="button"
              onClick={() => {
                playMenuSelectSound();
                setSortBy('name');
              }}
              className={`sf-pill-btn px-3 py-1.5 text-xs font-semibold ${
                sortBy === 'name'
                  ? 'text-[#1877F2] dark:text-cyan-300 bg-[#1877F2]/10 dark:bg-cyan-400/15'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              A–Z
            </button>
            <button
              type="button"
              onClick={() => {
                playMenuSelectSound();
                setSortBy('plan');
              }}
              className={`sf-pill-btn px-3 py-1.5 text-xs font-semibold ${
                sortBy === 'plan'
                  ? 'text-[#1877F2] dark:text-cyan-300 bg-[#1877F2]/10 dark:bg-cyan-400/15'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Plan
            </button>
          </div>

          {/* Controles móvil */}
          <div className="md:hidden flex gap-2">
            <button
              type="button"
              onClick={() => setShowMobileFilters(true)}
              className="sf-pill-btn flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 bg-slate-900/[0.05] dark:bg-white/[0.07] text-xs font-bold text-slate-700 dark:text-slate-200"
            >
              <Filter className="w-3.5 h-3.5" /> Filtros
              {(planFilter !== 'all' || toolsFilter !== 'all') && (
                <span className="w-1.5 h-1.5 rounded-full bg-[#1877F2]" />
              )}
            </button>
          </div>
        </div>
      </motion.section>

      {/* ═══ ACTO 3 — Directorio Editorial Abierto (Scroll Reveal, Cero Tarjetas) ═══ */}
      <motion.section
        initial={{ opacity: 0, y: 30 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.08 }}
        transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
      >
        {/* DESKTOP (md+) */}
        <div className="hidden md:block overflow-visible">
          {isLoading ? (
            <div className="flex items-center justify-center py-28">
              <Loader2 className="w-9 h-9 text-[#1877F2] animate-spin" />
            </div>
          ) : filteredTenants.length === 0 ? (
            <div className="text-center py-24 border-y sf-hairline">
              <p className="text-slate-500 dark:text-slate-400 font-medium">
                No se encontraron negocios con estos filtros.
              </p>
            </div>
          ) : (
            <div>
              {/* Cabecera editorial mínima */}
              <div className="flex items-center gap-6 px-2 pb-3 border-b sf-hairline text-[10px] font-mono font-bold text-slate-400 uppercase tracking-[0.18em]">
                <span className="flex-1">Negocio / Industria</span>
                <span className="w-44 flex items-center gap-1.5">
                  WhatsApp
                  <button
                    onClick={loadWhatsAppNumbers}
                    disabled={isLoadingNumbers}
                    title="Actualizar números desde Meta"
                    className="text-slate-400 hover:text-[#25D366] transition-colors disabled:opacity-50"
                  >
                    <RefreshCw className={`w-2.5 h-2.5 ${isLoadingNumbers ? 'animate-spin' : ''}`} />
                  </button>
                </span>
                <span className="w-24">Plan</span>
                <span className="w-44 text-center">Herramientas</span>
                <span className="w-24 text-center">Estatus</span>
                <span className="w-28 text-right">Acceso</span>
              </div>

              {/* Filas fluidas separadas solo por hairline */}
              <div className="divide-y sf-hairline">
                {filteredTenants.map(tenant => {
                  const status = STATUS_CONFIG[tenant.status as keyof typeof STATUS_CONFIG] || STATUS_CONFIG.pending;
                  const activeTools = (Object.entries(tenant.features || {}) as [keyof TenantFeatures, boolean][])
                    .filter(([, v]) => v);

                  return (
                    <div
                      key={tenant.id}
                      onMouseEnter={() => playHoverTickSound()}
                      className="flex items-center gap-6 py-4.5 px-2 -mx-2 rounded-2xl hover:bg-slate-900/[0.025] dark:hover:bg-white/[0.03] transition-colors group"
                    >
                      {/* Negocio */}
                      <div className="flex-1 flex items-center gap-3.5 min-w-0">
                        <div className="w-10 h-10 rounded-full bg-[#1877F2]/10 dark:bg-cyan-400/12 flex items-center justify-center flex-shrink-0 text-[#1877F2] dark:text-cyan-300 font-display font-extrabold text-sm">
                          {tenant.name?.charAt(0).toUpperCase() || <Building2 className="w-4 h-4" />}
                        </div>
                        <div className="min-w-0">
                          <p className="font-display text-base font-bold text-slate-900 dark:text-white truncate">
                            {tenant.name}
                          </p>
                          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
                            {tenant.industry} · {tenant.ownerEmail}
                          </p>
                        </div>
                      </div>

                      {/* WhatsApp Business Platform */}
                      <div className="w-44 min-w-0">
                        {(() => {
                          const wa = waNumbers[tenant.id];
                          if (isLoadingNumbers && !wa) {
                            return <span className="text-[11px] font-medium text-slate-400">Cargando…</span>;
                          }

                          const waStatus = deriveStatusFromSuperAdminEntry(wa, waLookupFailed);

                          if (waStatus === 'UNKNOWN') {
                            return (
                              <span
                                className="text-[10px] font-bold text-slate-400 uppercase tracking-wide"
                                title="No se pudo leer el estado de WhatsApp (el backend no respondió). No indica que el negocio esté desconectado."
                              >
                                {WHATSAPP_STATUS_LABEL.UNKNOWN}
                              </span>
                            );
                          }

                          if (waStatus === 'CONNECTED') {
                            return (
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5 min-w-0" title={wa?.verifiedName || undefined}>
                                  <Phone className="w-3 h-3 text-[#25D366] flex-shrink-0" />
                                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-200 truncate">
                                    {wa?.displayPhoneNumber || `ID: ${wa?.phoneNumberId}`}
                                  </span>
                                </div>
                                {managingWaTenantId === tenant.id ? (
                                  <WhatsAppEmbeddedSignupButton
                                    tenantId={tenant.id}
                                    connectionType="coexistent"
                                    label="Reconectar"
                                    size="compact"
                                    className="mt-1.5"
                                    onConnected={() => { loadWhatsAppNumbers(); setManagingWaTenantId(null); }}
                                  />
                                ) : (
                                  <button
                                    onClick={() => setManagingWaTenantId(tenant.id)}
                                    className="text-[10px] font-semibold text-slate-400 hover:text-[#1877F2] mt-0.5"
                                  >
                                    Administrar
                                  </button>
                                )}
                              </div>
                            );
                          }

                          if (waStatus === 'PENDING') {
                            return <span className="text-[11px] font-bold text-amber-500">{WHATSAPP_STATUS_LABEL.PENDING}</span>;
                          }

                          if (waStatus === 'ERROR') {
                            return (
                              <div className="min-w-0">
                                <span className="text-[10px] font-bold text-rose-500" title={wa?.error}>Revisar conexión</span>
                                <WhatsAppEmbeddedSignupButton
                                  tenantId={tenant.id}
                                  connectionType="coexistent"
                                  label="Reconectar"
                                  size="compact"
                                  hideDetails
                                  className="mt-1"
                                  onConnected={loadWhatsAppNumbers}
                                />
                              </div>
                            );
                          }

                          return (
                            <WhatsAppEmbeddedSignupButton
                              tenantId={tenant.id}
                              connectionType="coexistent"
                              label="Conectar WhatsApp"
                              size="compact"
                              hideDetails
                              onConnected={loadWhatsAppNumbers}
                            />
                          );
                        })()}
                      </div>

                      {/* Plan */}
                      <div className="w-24">
                        <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider border ${PLAN_COLOR[tenant.plan as keyof typeof PLAN_COLOR] || PLAN_COLOR.starter}`}>
                          {tenant.plan}
                        </span>
                      </div>

                      {/* Herramientas en orbes circulares */}
                      <div className="w-44 flex items-center justify-center gap-1">
                        {activeTools.slice(0, 6).map(([key]) => {
                          const t = FEATURE_ICONS[key];
                          return t ? (
                            <div
                              key={key}
                              className="w-7 h-7 rounded-full flex items-center justify-center bg-slate-900/[0.04] dark:bg-white/[0.06]"
                              title={t.label}
                            >
                              <t.icon className="w-3.5 h-3.5" style={{ color: t.color }} />
                            </div>
                          ) : null;
                        })}
                        {activeTools.length > 6 && (
                          <span className="text-[10px] font-bold text-slate-400 pl-1">+{activeTools.length - 6}</span>
                        )}
                      </div>

                      {/* Estatus */}
                      <div className="w-24 flex justify-center">
                        <span className={`inline-flex items-center gap-1.5 text-[11px] font-bold ${status.color}`}>
                          <span className={`w-1.5 h-1.5 rounded-full ${status.color.replace('text-', 'bg-')}`} />
                          {status.label}
                        </span>
                      </div>

                      {/* Acceso y Menú */}
                      <div className="w-28 flex items-center justify-end gap-1.5">
                        <button
                          onClick={() => window.open(`/enter-tenant/${tenant.id}`, '_blank')}
                          className="sf-pill-btn h-8 px-3.5 bg-[#1877F2] hover:bg-blue-600 text-white inline-flex items-center gap-1 text-[11px] font-bold shadow-sm"
                        >
                          Entrar
                          <ArrowRight className="w-3 h-3" />
                        </button>
                        <div className="relative">
                          <button
                            onClick={() => setActionMenuId(actionMenuId === tenant.id ? null : tenant.id)}
                            className="sf-orb-btn w-8 h-8 flex items-center justify-center text-slate-400 hover:text-slate-900 dark:hover:text-white"
                          >
                            <MoreVertical className="w-3.5 h-3.5" />
                          </button>
                          {actionMenuId === tenant.id && (
                            <div className="absolute right-0 bottom-full mb-2 w-44 rounded-2xl border sf-hairline shadow-2xl z-50 py-1.5 overflow-hidden bg-white/95 dark:bg-[#0B1222]/95 backdrop-blur-2xl">
                              <button
                                onClick={() => {
                                  setEditingTenant(tenant);
                                  setActionMenuId(null);
                                }}
                                className="w-full flex items-center gap-2.5 px-3.5 py-2 text-xs font-semibold text-slate-600 dark:text-slate-200 hover:text-[#1877F2] hover:bg-slate-900/[0.04] dark:hover:bg-white/[0.06] transition-all text-left"
                              >
                                <Package className="w-3.5 h-3.5" />
                                Editar
                              </button>
                              <button
                                onClick={() => handleSync(tenant.id)}
                                disabled={syncingId === tenant.id}
                                className="w-full flex items-center gap-2.5 px-3.5 py-2 text-xs font-semibold text-slate-600 dark:text-slate-200 hover:text-[#1877F2] hover:bg-slate-900/[0.04] dark:hover:bg-white/[0.06] transition-all text-left"
                              >
                                <Zap className="w-3.5 h-3.5" />
                                Sincronizar
                              </button>
                              <div className="h-px bg-slate-900/[0.07] dark:bg-white/[0.08] mx-3 my-1" />
                              <button
                                onClick={() => handleToggleStatus(tenant.id, tenant.status)}
                                className="w-full flex items-center gap-2.5 px-3.5 py-2 text-xs font-semibold text-rose-500 hover:bg-rose-500/10 transition-all text-left"
                              >
                                <Activity className="w-3.5 h-3.5" />
                                {tenant.status === 'active' ? 'Suspender' : 'Activar'}
                              </button>
                              <button
                                onClick={() => handleDelete(tenant)}
                                className="w-full flex items-center gap-2.5 px-3.5 py-2 text-xs font-semibold text-red-600 hover:bg-red-500/10 transition-all text-left"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                Eliminar
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* MOBILE (< md) — filas abiertas separadas por hairline */}
        <div className="md:hidden">
          {isLoading ? (
            <div className="flex items-center justify-center py-20">
              <Loader2 className="w-8 h-8 text-[#1877F2] animate-spin" />
            </div>
          ) : filteredTenants.length === 0 ? (
            <div className="text-center py-16 border-y sf-hairline">
              <p className="text-slate-500 dark:text-slate-400 font-medium text-sm">
                No se encontraron negocios con estos filtros.
              </p>
            </div>
          ) : (
            <div className="divide-y sf-hairline border-y sf-hairline">
              {filteredTenants.map(tenant => {
                const status = STATUS_CONFIG[tenant.status as keyof typeof STATUS_CONFIG] || STATUS_CONFIG.pending;
                const activeTools = (Object.entries(tenant.features || {}) as [keyof TenantFeatures, boolean][])
                  .filter(([, v]) => v);
                const wa = waNumbers[tenant.id];
                const apiLabel = wa?.displayPhoneNumber
                  || (wa?.phoneNumberId ? `ID: ${wa.phoneNumberId}` : (waLookupFailed ? WHATSAPP_STATUS_LABEL.UNKNOWN : '—'));

                return (
                  <div key={tenant.id} className="py-5 space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-display text-base font-bold text-slate-900 dark:text-white truncate">{tenant.name}</p>
                        <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">{tenant.industry}</p>
                      </div>
                      <span className={`shrink-0 inline-flex items-center gap-1 text-[11px] font-bold ${status.color}`}>
                        <span className={`w-1.5 h-1.5 rounded-full ${status.color.replace('text-', 'bg-')}`} />
                        {status.label}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5">
                      <span className={`px-2.5 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-wider border ${PLAN_COLOR[tenant.plan as keyof typeof PLAN_COLOR] || PLAN_COLOR.starter}`}>
                        {tenant.plan}
                      </span>
                      <span className="flex items-center gap-1 text-[11px] font-medium text-slate-500 dark:text-slate-400 min-w-0 truncate">
                        <Phone className="w-3 h-3 shrink-0 text-[#25D366]" />
                        {apiLabel}
                      </span>
                      <button
                        onClick={() => setToolsSheetTenant(tenant)}
                        className="text-xs font-semibold text-[#1877F2]"
                      >
                        {activeTools.length} herr.
                      </button>
                    </div>

                    <div className="flex items-center gap-2 pt-1">
                      <button
                        onClick={() => window.open(`/enter-tenant/${tenant.id}`, '_blank')}
                        className="sf-pill-btn flex-1 h-10 bg-[#1877F2] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5"
                      >
                        Entrar
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => setActionMenuId(tenant.id)}
                        className="sf-orb-btn shrink-0 w-10 h-10 flex items-center justify-center text-slate-500"
                      >
                        <MoreVertical className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </motion.section>

      {/* Dock flotante inferior que emerge al hacer scroll */}
      <AnimatePresence>
        {showScrollDock && (
          <motion.div
            initial={{ opacity: 0, y: 24, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.94 }}
            transition={{ type: 'spring', stiffness: 420, damping: 30 }}
            className="sf-scroll-dock fixed bottom-5 left-1/2 -translate-x-1/2 z-40 px-2.5 py-2 flex items-center gap-1.5"
          >
            <button
              type="button"
              onClick={() => {
                playPanelOpenSound();
                setShowCopilot(true);
              }}
              className="sf-pill-btn inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-white bg-gradient-to-r from-[#1877F2] to-cyan-500"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Copiloto</span>
            </button>
            <button
              type="button"
              onClick={loadAuditEvents}
              className="sf-pill-btn inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-900/[0.06] dark:hover:bg-white/[0.08]"
            >
              <ShieldAlert className="w-3.5 h-3.5 text-amber-500" />
              <span className="hidden sm:inline">Auditoría</span>
            </button>
            <button
              type="button"
              onClick={() => {
                playPanelOpenSound();
                setShowModal(true);
              }}
              className="sf-pill-btn inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold bg-slate-900 dark:bg-white text-white dark:text-slate-900"
            >
              <Plus className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Negocio</span>
            </button>
            <span className="h-5 w-px bg-slate-900/10 dark:bg-white/15 mx-0.5" />
            <button
              type="button"
              onClick={scrollToTop}
              aria-label="Subir al inicio"
              title="Subir"
              className="w-8 h-8 rounded-full flex items-center justify-center text-slate-600 dark:text-slate-200 hover:bg-slate-900/[0.06] dark:hover:bg-white/[0.08] transition-colors"
            >
              <ArrowUp className="w-4 h-4" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Sheet de Herramientas (mobile) — lista de solo lectura, reutiliza FEATURE_ICONS existente */}
      {toolsSheetTenant && (
        <div className="md:hidden fixed inset-0 z-[110] flex items-end" onClick={() => setToolsSheetTenant(null)}>
          <div className="absolute inset-0 bg-slate-900/50" />
          <div
            className="relative w-full max-h-[70vh] overflow-y-auto bg-white dark:bg-slate-800 rounded-t-3xl p-4 shadow-2xl animate-in slide-in-from-bottom duration-200"
            style={{ paddingBottom: 'max(1rem, env(safe-area-inset-bottom))' }}
            onClick={e => e.stopPropagation()}
          >
            <div className="w-10 h-1 bg-slate-300 dark:bg-slate-600 rounded-full mx-auto mb-4" />
            <div className="flex items-center justify-between mb-3 px-1">
              <div>
                <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Herramientas activas</p>
                <p className="font-bold text-sm text-slate-900 dark:text-white">{toolsSheetTenant.name}</p>
              </div>
              <button onClick={() => setToolsSheetTenant(null)} className="p-1.5 text-slate-400"><X className="w-4 h-4" /></button>
            </div>
            <div className="space-y-0.5">
              {(Object.entries(toolsSheetTenant.features || {}) as [keyof TenantFeatures, boolean][])
                .filter(([, v]) => v)
                .map(([key]) => {
                  const t = FEATURE_ICONS[key];
                  if (!t) return null;
                  return (
                    <div key={key} className="flex items-center gap-3 px-2 py-2.5 text-sm font-semibold text-slate-700 dark:text-slate-200">
                      <CheckCircle2 className="w-4 h-4 shrink-0" style={{ color: t.color }} />
                      <t.icon className="w-4 h-4 shrink-0" style={{ color: t.color }} />
                      {t.label}
                    </div>
                  );
                })}
            </div>
          </div>
        </div>
      )}

      {/* Sheet de acciones ⋮ (mobile) — mismos handlers que el menú desktop, sin lógica nueva */}
      {actionMenuId && (() => {
        const tenant = filteredTenants.find(t => t.id === actionMenuId);
        if (!tenant) return null;
        return (
          <div className="md:hidden fixed inset-0 z-[110] flex items-end" onClick={() => setActionMenuId(null)}>
            <div className="absolute inset-0 bg-slate-900/50" />
            <div
              className="relative w-full bg-white dark:bg-slate-800 rounded-t-3xl p-4 shadow-2xl animate-in slide-in-from-bottom duration-200"
              style={{ paddingBottom: 'max(1rem, env(safe-area-inset-bottom))' }}
              onClick={e => e.stopPropagation()}
            >
              <div className="w-10 h-1 bg-slate-300 dark:bg-slate-600 rounded-full mx-auto mb-4" />
              <p className="font-bold text-sm text-slate-900 dark:text-white mb-3 px-1">{tenant.name}</p>

              <button
                onClick={() => { setEditingTenant(tenant); setActionMenuId(null); }}
                className="w-full flex items-center gap-3 px-3 py-3 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-700/50 text-sm font-semibold text-slate-700 dark:text-slate-200"
              >
                <Package className="w-4 h-4 text-[#1877F2]" /> Editar negocio
              </button>
              <button
                onClick={() => handleSync(tenant.id)}
                disabled={syncingId === tenant.id}
                className="w-full flex items-center gap-3 px-3 py-3 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-700/50 text-sm font-semibold text-slate-700 dark:text-slate-200"
              >
                <Zap className="w-4 h-4 text-slate-500" /> Sincronizar
              </button>
              <button
                onClick={() => handleToggleStatus(tenant.id, tenant.status)}
                className="w-full flex items-center gap-3 px-3 py-3 rounded-xl hover:bg-rose-50 dark:hover:bg-rose-900/20 text-sm font-semibold text-rose-500"
              >
                <Activity className="w-4 h-4" /> {tenant.status === 'active' ? 'Suspender' : 'Activar'}
              </button>
              <button
                onClick={() => handleDelete(tenant)}
                className="w-full flex items-center gap-3 px-3 py-3 rounded-xl hover:bg-red-50 dark:hover:bg-red-900/20 text-sm font-semibold text-red-600"
              >
                <Trash2 className="w-4 h-4" /> Eliminar
              </button>

              <button onClick={() => setActionMenuId(null)} className="w-full mt-2 py-3 text-sm font-bold text-slate-400">
                Cancelar
              </button>
            </div>
          </div>
        );
      })()}

      {/* Sheet de Filtros (mobile) — mismos setters que los <select> de desktop */}
      {showMobileFilters && (
        <div className="md:hidden fixed inset-0 z-[110] flex items-end" onClick={() => setShowMobileFilters(false)}>
          <div className="absolute inset-0 bg-slate-900/50" />
          <div
            className="relative w-full max-h-[75vh] overflow-y-auto bg-white dark:bg-slate-800 rounded-t-3xl p-4 shadow-2xl animate-in slide-in-from-bottom duration-200"
            style={{ paddingBottom: 'max(1rem, env(safe-area-inset-bottom))' }}
            onClick={e => e.stopPropagation()}
          >
            <div className="w-10 h-1 bg-slate-300 dark:bg-slate-600 rounded-full mx-auto mb-4" />

            <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1.5 px-1">Plan</p>
            <div className="space-y-0.5 mb-3">
              {([
                ['all', 'Todos'], ['starter', 'Starter'], ['pro', 'Pro'], ['enterprise', 'Enterprise'],
              ] as const).map(([value, label]) => (
                <button
                  key={value}
                  onClick={() => setPlanFilter(value)}
                  className="w-full flex items-center gap-3 px-2 py-2.5 rounded-xl text-sm font-semibold text-slate-700 dark:text-slate-200"
                >
                  {planFilter === value ? <CheckCircle2 className="w-4 h-4 text-[#1877F2]" /> : <Circle className="w-4 h-4 text-slate-300" />}
                  {label}
                </button>
              ))}
            </div>

            <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1.5 px-1">Herramienta</p>
            <div className="space-y-0.5 mb-3">
              <button
                onClick={() => setToolsFilter('all')}
                className="w-full flex items-center gap-3 px-2 py-2.5 rounded-xl text-sm font-semibold text-slate-700 dark:text-slate-200"
              >
                {toolsFilter === 'all' ? <CheckCircle2 className="w-4 h-4 text-[#1877F2]" /> : <Circle className="w-4 h-4 text-slate-300" />}
                Todas
              </button>
              {Object.entries(FEATURE_ICONS).map(([key, t]) => (
                <button
                  key={key}
                  onClick={() => setToolsFilter(key)}
                  className="w-full flex items-center gap-3 px-2 py-2.5 rounded-xl text-sm font-semibold text-slate-700 dark:text-slate-200"
                >
                  {toolsFilter === key ? <CheckCircle2 className="w-4 h-4 text-[#1877F2]" /> : <Circle className="w-4 h-4 text-slate-300" />}
                  {t.label}
                </button>
              ))}
            </div>

            <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1.5 px-1">Ordenar</p>
            <div className="space-y-0.5 mb-4">
              {([['name', 'Nombre'], ['plan', 'Plan']] as const).map(([value, label]) => (
                <button
                  key={value}
                  onClick={() => setSortBy(value)}
                  className="w-full flex items-center gap-3 px-2 py-2.5 rounded-xl text-sm font-semibold text-slate-700 dark:text-slate-200"
                >
                  {sortBy === value ? <CheckCircle2 className="w-4 h-4 text-[#1877F2]" /> : <Circle className="w-4 h-4 text-slate-300" />}
                  {label}
                </button>
              ))}
            </div>

            <button
              onClick={() => setShowMobileFilters(false)}
              className="w-full py-3 bg-[#1877F2] text-white rounded-xl text-sm font-black uppercase tracking-widest"
            >
              Listo
            </button>
          </div>
        </div>
      )}

      {showModal && (
        <CreateTenantModal
          onClose={() => setShowModal(false)}
          onCreated={() => {
            setShowModal(false);
            load();
          }}
        />
      )}

      {editingTenant && (
        <EditTenantModal
          tenant={editingTenant}
          onClose={() => setEditingTenant(null)}
          onUpdated={() => {
            setEditingTenant(null);
            load();
          }}
        />
      )}

      {/* Modal: Auditoría de Seguridad */}
      {showAuditModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <div className="w-full max-w-2xl rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden flex flex-col max-h-[85vh]">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2.5">
                <ShieldAlert className="w-5 h-5 text-amber-500" />
                <div>
                  <h3 className="text-sm font-black text-slate-900 dark:text-white">Auditoría de Seguridad</h3>
                  <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Últimos 15 eventos registrados</p>
                </div>
              </div>
              <button onClick={() => setShowAuditModal(false)} className="p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-4 space-y-2">
              {isLoadingAudit ? (
                <div className="flex items-center justify-center py-12 text-slate-400 gap-2 text-xs font-bold">
                  <Loader2 className="w-4 h-4 animate-spin" /> Cargando registros...
                </div>
              ) : auditEvents.length === 0 ? (
                <p className="text-center text-xs font-bold text-slate-400 py-12">No hay eventos recientes en security_audit.</p>
              ) : (
                auditEvents.map((ev) => (
                  <div key={ev.id} className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-xs font-black text-slate-900 dark:text-white truncate">{ev.action}</p>
                      <p className="text-[11px] font-medium text-slate-500 truncate">
                        {ev.actorEmail || 'Sistema'} {ev.tenantId ? `· Tenant: ${ev.tenantId}` : ''} {ev.plan ? `· Plan: ${ev.plan}` : ''}
                      </p>
                    </div>
                    <span className="text-[10px] font-bold text-slate-400 whitespace-nowrap">
                      {ev.createdAt ? new Date(ev.createdAt).toLocaleString('es-ES') : '—'}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Drawer: Copiloto Maestro (SuperAdmin) */}
      {showCopilot && (
        <div className="fixed inset-0 z-[100] flex justify-end bg-black/40 backdrop-blur-xs" onClick={() => setShowCopilot(false)}>
          <div
            className="w-full max-w-md bg-white dark:bg-slate-900 h-full shadow-2xl border-l border-slate-200 dark:border-slate-800 flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-[#1877F2] text-white">
              <div className="flex items-center gap-2.5">
                <Sparkles className="w-5 h-5" />
                <div>
                  <h3 className="text-sm font-black">Copiloto Maestro</h3>
                  <p className="text-[10px] font-bold text-white/80">Inteligencia operativa en tiempo real</p>
                </div>
              </div>
              <button onClick={() => setShowCopilot(false)} className="p-1.5 rounded-lg hover:bg-white/15">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3 border-b border-slate-100 dark:border-slate-800 flex flex-wrap gap-1.5 bg-slate-50 dark:bg-slate-900/60">
              {[
                '¿Qué negocios no tienen WhatsApp conectado?',
                'Resumen de MRR y oportunidades de upgrade',
                '¿Hubo alertas o cambios de seguridad recientes?',
              ].map((prompt) => (
                <button
                  key={prompt}
                  onClick={() => askMasterCopilot(prompt)}
                  disabled={copilotLoading}
                  className="text-[10px] font-bold px-2.5 py-1.5 rounded-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-[#1877F2] hover:text-[#1877F2] transition-colors disabled:opacity-50"
                >
                  {prompt}
                </button>
              ))}
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              {copilotMessages.length === 0 ? (
                <div className="text-center py-12 px-4">
                  <Bot className="w-10 h-10 text-[#1877F2]/40 mx-auto mb-3" />
                  <p className="text-xs font-black text-slate-700 dark:text-slate-200">Pregúntame sobre toda tu red</p>
                  <p className="text-[11px] font-medium text-slate-400 mt-1">
                    Leo en vivo tus negocios, estados de WhatsApp, MRR estimado y alertas de seguridad.
                  </p>
                </div>
              ) : (
                copilotMessages.map((msg, idx) => (
                  <div
                    key={idx}
                    className={`p-3 rounded-2xl text-xs leading-relaxed whitespace-pre-wrap ${
                      msg.role === 'user'
                        ? 'bg-[#1877F2] text-white ml-8 font-bold'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-100 mr-4 font-medium'
                    }`}
                  >
                    {msg.content}
                  </div>
                ))
              )}
              {copilotLoading && (
                <div className="inline-flex items-center gap-2 px-3 py-2 rounded-2xl bg-slate-100 dark:bg-slate-800 text-xs font-bold text-slate-500">
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-[#1877F2]" /> Analizando tu red...
                </div>
              )}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                askMasterCopilot();
              }}
              className="p-3 border-t border-slate-100 dark:border-slate-800 flex items-center gap-2"
            >
              <input
                type="text"
                value={copilotInput}
                onChange={(e) => setCopilotInput(e.target.value)}
                placeholder="Ej: ¿Quién está pendiente de activar?"
                className="flex-1 px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-[#1877F2]/30"
              />
              <button
                type="submit"
                disabled={copilotLoading || !copilotInput.trim()}
                className="p-2.5 rounded-xl bg-[#1877F2] text-white disabled:opacity-40 hover:bg-[#166fe5] transition-colors"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
