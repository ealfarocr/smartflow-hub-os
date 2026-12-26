import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useLeadStore } from '@/stores/leadStore';
import { useQuoteStore } from '@/stores/quoteStore';
import { useAgendaStore } from '@/stores/agendaStore';
import { useConversationStore } from '@/stores/conversationStore';
import { useAuthStore } from '@/stores/authStore';
import { useSettingsStore } from '@/stores/settingsStore';
import { useUserStore } from '@/stores/userStore';
import { useDashboardMetrics, formatCompact, pctChange, PeriodKey } from './useDashboardMetrics';
import {
  Users, FileText, TrendingUp, BarChart3,
  ArrowUpRight, ArrowDownRight, Sparkles, ArrowUp,
  CheckCircle2, Clock, ChevronRight, Loader2,
  AlertCircle, ArrowRight, Target, CalendarCheck,
  MapPin, Share2, MessageCircle, Bot, ChevronDown, ChevronUp,
} from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import { AnimatedNumber } from '@/components/ui/AnimatedNumber';
import { playHoverTickSound, playMenuSelectSound, playModuleLaunchSound } from '@/utils/uiSounds';
import { SmartFlowScoreService, ScoreBreakdown } from '@/services/SmartFlowScoreService';
import { IntegrationService } from '@/services/firebase/IntegrationService';
import { isAdminRole } from '@/utils/permissions';
import { buildPlatformSetupPlan } from '@/modules/onboarding/platformSetupWizard';
import { PlatformSetupWizard } from '@/modules/onboarding/PlatformSetupWizardView';

const PERIODS: { key: PeriodKey; label: string }[] = [
  { key: 'today',      label: 'Hoy' },
  { key: '7d',         label: '7 días' },
  { key: '30d',        label: '30 días' },
  { key: 'this_month', label: 'Este mes' },
  { key: 'last_month', label: 'Mes anterior' },
];

export const DashboardPageView = () => {
  const navigate = useNavigate();
  const { activeMembership } = useAuthStore();
  const tenantId = activeMembership?.tenantId;

  const { leads, subscribe: subLeads, isLoading: leadsLoading } = useLeadStore();
  const { quotes, subscribe: subQuotes, isLoading: quotesLoading } = useQuoteStore();
  const { items: agendaItems, subscribe: subAgenda } = useAgendaStore();
  const { conversations, subscribeInbox } = useConversationStore();
  const {
    features,
    company,
    aiAgentConfig,
    paypalEmail,
    sinpePhone,
    bankAccounts,
    onboarding,
    multiAgentConfig,
    subscribe: subSettings,
  } = useSettingsStore();
  const { teamMembers, subscribe: subUsers } = useUserStore();

  const [period, setPeriod] = useState<PeriodKey>('30d');
  const [hasConnectedWhatsapp, setHasConnectedWhatsapp] = useState<boolean | undefined>(undefined);
  const [showFullMetrics, setShowFullMetrics] = useState(false);
  const [forceShowWizard, setForceShowWizard] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const [showScrollDock, setShowScrollDock] = useState(false);

  useEffect(() => {
    const scrollEl = rootRef.current?.closest('main');
    if (!scrollEl) return;
    const onScroll = () => setShowScrollDock(scrollEl.scrollTop > 260);
    scrollEl.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    return () => scrollEl.removeEventListener('scroll', onScroll);
  }, []);

  const scrollToTop = () => {
    playMenuSelectSound();
    rootRef.current?.closest('main')?.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const isAdmin = isAdminRole(activeMembership?.role);
  const currentAdvisorId = activeMembership?.userId || null;
  const isAutoDistributionEnabled = multiAgentConfig?.isAutoDistributionEnabled;

  useEffect(() => {
    if (!tenantId) return;
    const unsubs = [
      subLeads(tenantId),
      subQuotes(tenantId),
      subAgenda(tenantId),
      subscribeInbox(tenantId, {
        isAdmin,
        advisorId: isAdmin ? null : currentAdvisorId,
        isAutoDistributionEnabled,
      }),
      subSettings(tenantId),
      subUsers(tenantId),
    ];
    return () => unsubs.forEach(u => u());
  }, [tenantId, isAdmin, currentAdvisorId, isAutoDistributionEnabled]);

  useEffect(() => {
    if (!tenantId) {
      setHasConnectedWhatsapp(undefined);
      return;
    }
    let cancelled = false;
    IntegrationService.getWhatsAppConfig(tenantId)
      .then((wa) => {
        if (!cancelled) {
          setHasConnectedWhatsapp(Boolean(wa?.isActive && wa?.phoneNumberId));
        }
      })
      .catch(() => {
        if (!cancelled) setHasConnectedWhatsapp(false);
      });
    return () => { cancelled = true; };
  }, [tenantId]);

  const m = useDashboardMetrics(leads, quotes, agendaItems, conversations, period, features || {}, teamMembers.length || 1);
  const setupPlan = buildPlatformSetupPlan({
    company,
    features,
    aiAgentConfig,
    paypalEmail,
    sinpePhone,
    bankAccounts,
    onboarding,
    teamCount: teamMembers.length,
    leadsCount: leads.length,
    conversationsCount: conversations.length,
    quotesCount: quotes.length,
    hasConnectedWhatsapp,
  });
  const wizardCompletedGlobally = Boolean(onboarding?.setupWizardCompletedAt);
  const wizardDismissed = Boolean(onboarding?.setupWizardDismissed);
  const shouldShowWizard = forceShowWizard || (!wizardCompletedGlobally && !wizardDismissed);
  const isFreshAccount = leads.length === 0 && conversations.length === 0 && quotes.length === 0;
  const shouldShowMetrics = !isFreshAccount || showFullMetrics;

  const [score, setScore] = useState<ScoreBreakdown>(() => SmartFlowScoreService.calculateScore([], []));
  useEffect(() => {
    setScore(SmartFlowScoreService.calculateScore(leads, conversations));
  }, [leads, conversations]);

  const isLoading = leadsLoading || quotesLoading;
  const hasScoreData = score.hasData;
  const scoreVal   = hasScoreData ? score.total : 0;
  const scoreColor = !hasScoreData ? '#94A3B8' : scoreVal >= 80 ? '#10B981' : scoreVal >= 50 ? '#F59E0B' : '#1877F2';
  const scoreLabel = !hasScoreData ? 'SIN DATOS' : scoreVal >= 80 ? '¡En llamas!' : scoreVal >= 50 ? 'Hay oportunidad' : 'Necesita impulso';
  const maxLeadStage   = Math.max(...m.leadsByStage.map(s => s.count), 1);
  const maxDayActivity = Math.max(...m.activityByDay.map(d => d.leads + d.quotes), 1);
  const currentHour = new Date().getHours();
  const greeting = currentHour < 12 ? 'Buenos días' : currentHour < 19 ? 'Buenas tardes' : 'Buenas noches';

  if (isLoading && leads.length === 0) {
    return (
      <div className="h-full flex flex-col items-center justify-center gap-3">
        <Loader2 className="w-6 h-6 text-[#1877F2] animate-spin" />
        <p className="text-sm text-slate-400">Cargando métricas...</p>
      </div>
    );
  }

  return (
    <div ref={rootRef} className="max-w-6xl mx-auto pb-20 space-y-14">

      {/* ═══ ACTO 1 — Hero Editorial Abierto (Cero Cajas) ═══ */}
      <motion.section
        initial={{ opacity: 0, y: 18 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
        className="space-y-8 pt-2 sm:pt-4"
      >
        <div className="space-y-5">
          {/* Eyebrow con estado en vivo */}
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-mono font-bold uppercase tracking-[0.2em] text-emerald-600 dark:text-emerald-400">
              <span className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500" />
              </span>
              En vivo
            </span>
            <span className="h-3.5 w-px bg-slate-900/15 dark:bg-white/15" />
            <span className="text-[11px] font-mono uppercase tracking-[0.16em] text-slate-500 dark:text-slate-400">
              {setupPlan.planLabel}
            </span>
            {features?.hasMultiAgent || features?.hasIntegrations ? (
              <button
                type="button"
                onClick={() => {
                  playModuleLaunchSound();
                  navigate('/integraciones');
                }}
                className={`sf-pill-btn inline-flex items-center gap-1.5 px-3 py-0.5 text-[11px] font-bold ${
                  hasConnectedWhatsapp
                    ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                    : 'bg-amber-500/14 text-amber-700 dark:text-amber-300'
                }`}
              >
                <span className={`w-1.5 h-1.5 rounded-full ${hasConnectedWhatsapp ? 'bg-emerald-500' : 'bg-amber-500'}`} />
                WhatsApp: {hasConnectedWhatsapp ? 'Conectado' : 'Sin conectar'}
              </button>
            ) : (
              <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                · CRM, Tareas y Paquetes activos
              </span>
            )}
            {features?.hasAiAgent && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-violet-500/12 text-violet-700 dark:text-violet-300">
                Agente IA activo
              </span>
            )}
          </div>

          {/* Saludo escultórico */}
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
            <h1 className="font-display text-4xl sm:text-5xl font-extrabold text-slate-900 dark:text-white tracking-tight leading-[1.06]">
              {greeting},{' '}
              <span className="bg-gradient-to-r from-[#1877F2] via-cyan-500 to-emerald-500 bg-clip-text text-transparent">
                {company?.tradeName || 'tu oficina'}.
              </span>
            </h1>

            {/* Selector de periodo en píldoras sin caja */}
            <div className="flex items-center gap-1 overflow-x-auto scrollbar-hide pb-0.5">
              {PERIODS.map(p => (
                <button
                  key={p.key}
                  onClick={() => {
                    playMenuSelectSound();
                    setPeriod(p.key);
                  }}
                  className={`sf-pill-btn px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap ${
                    period === p.key
                      ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 shadow-sm'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-900/[0.05] dark:hover:bg-white/[0.07]'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          {/* Accesos rápidos orgánicos en píldoras */}
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => {
                playModuleLaunchSound();
                navigate('/crm');
              }}
              onMouseEnter={() => playHoverTickSound()}
              className="sf-pill-btn px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white/65 dark:bg-white/[0.06] border sf-hairline inline-flex items-center gap-1.5"
            >
              <Users className="w-3.5 h-3.5 text-[#1877F2]" />
              CRM / Leads
            </button>
            {features?.hasMultiAgent && (
              <button
                type="button"
                onClick={() => {
                  playModuleLaunchSound();
                  navigate('/conversaciones');
                }}
                onMouseEnter={() => playHoverTickSound()}
                className="sf-pill-btn px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white/65 dark:bg-white/[0.06] border sf-hairline inline-flex items-center gap-1.5"
              >
                <MessageCircle className="w-3.5 h-3.5 text-emerald-500" />
                Conversaciones
              </button>
            )}
            {features?.hasAiAgent && (
              <button
                type="button"
                onClick={() => {
                  playModuleLaunchSound();
                  navigate('/ai-agent');
                }}
                onMouseEnter={() => playHoverTickSound()}
                className="sf-pill-btn px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white/65 dark:bg-white/[0.06] border sf-hairline inline-flex items-center gap-1.5"
              >
                <Bot className="w-3.5 h-3.5 text-violet-500" />
                Agente IA
              </button>
            )}
            {features?.hasQuotes && (
              <button
                type="button"
                onClick={() => {
                  playModuleLaunchSound();
                  navigate('/cotizaciones');
                }}
                onMouseEnter={() => playHoverTickSound()}
                className="sf-pill-btn px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white/65 dark:bg-white/[0.06] border sf-hairline inline-flex items-center gap-1.5"
              >
                <FileText className="w-3.5 h-3.5 text-sky-500" />
                Cotizaciones
              </button>
            )}
            {features?.hasAgenda && (
              <button
                type="button"
                onClick={() => {
                  playModuleLaunchSound();
                  navigate('/agenda');
                }}
                onMouseEnter={() => playHoverTickSound()}
                className="sf-pill-btn px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white/65 dark:bg-white/[0.06] border sf-hairline inline-flex items-center gap-1.5"
              >
                <CalendarCheck className="w-3.5 h-3.5 text-amber-500" />
                Agenda
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                playModuleLaunchSound();
                navigate('/tareas');
              }}
              onMouseEnter={() => playHoverTickSound()}
              className="sf-pill-btn px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white/65 dark:bg-white/[0.06] border sf-hairline inline-flex items-center gap-1.5"
            >
              <CheckCircle2 className="w-3.5 h-3.5 text-slate-400" />
              Mis Tareas
            </button>
            {!shouldShowWizard && !wizardCompletedGlobally && !setupPlan.isComplete && (
              <button
                type="button"
                onClick={() => {
                  playMenuSelectSound();
                  setForceShowWizard(true);
                }}
                className="sf-pill-btn ml-auto inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold bg-gradient-to-r from-[#1877F2] to-cyan-500 text-white shadow-sm"
              >
                <Sparkles className="w-3.5 h-3.5" />
                Configurar ({setupPlan.percent}%)
              </button>
            )}
          </div>
        </div>

        {/* Asistente Guiado Adaptativo (Página a Página, Pantalla Completa) */}
        {tenantId && shouldShowWizard && (
          <PlatformSetupWizard
            tenantId={tenantId}
            plan={setupPlan}
            hasConnectedWhatsapp={hasConnectedWhatsapp}
            teamCount={teamMembers.length}
            onWhatsAppConnected={() => setHasConnectedWhatsapp(true)}
            onDismiss={() => setForceShowWizard(false)}
            onFinished={() => {
              setForceShowWizard(false);
              setShowFullMetrics(true);
            }}
          />
        )}

        {/* Toggle abierto para cuentas nuevas */}
        {isFreshAccount && (
          <div className="py-4 border-y sf-hairline flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Cuando registres o recibas tus primeros clientes, las gráficas se llenarán solas aquí.
            </p>
            <button
              type="button"
              onClick={() => setShowFullMetrics((v) => !v)}
              className="sf-pill-btn inline-flex items-center gap-1.5 text-xs font-bold text-[#1877F2] hover:underline shrink-0"
            >
              {showFullMetrics ? (
                <>Ocultar tablero de métricas <ChevronUp className="w-4 h-4" /></>
              ) : (
                <>Ver tablero completo de métricas <ChevronDown className="w-4 h-4" /></>
              )}
            </button>
          </div>
        )}

        {/* 4 KPIs escultóricos sin cajas — solo hairlines */}
        {shouldShowMetrics && (
          <div className="grid grid-cols-2 lg:grid-cols-4 border-y sf-hairline divide-y sm:divide-y-0 lg:divide-x sf-hairline">
            {([
              { label: 'Leads nuevos',    value: m.newLeads,        prev: m.newLeadsPrev,        fmt: (v: number) => String(v), color: '#1877F2' },
              { label: 'Cotizaciones',    value: m.quotesSent,      prev: m.quotesSentPrev,      fmt: (v: number) => String(v), color: '#8B5CF6' },
              { label: 'Cierres',         value: m.closedDeals,     prev: m.closedDealsPrev,     fmt: (v: number) => String(v), color: '#10B981' },
              { label: 'Monto potencial', value: m.potentialAmount, prev: m.potentialAmountPrev, fmt: formatCompact,            color: '#F59E0B' },
            ] as const).map((card, idx) => {
              const change = pctChange(card.value, card.prev);
              const up = change >= 0;
              return (
                <div
                  key={card.label}
                  className={`py-7 ${idx === 0 ? 'sm:pr-6' : idx === 3 ? 'lg:pl-7' : 'sm:pr-6 lg:px-7'}`}
                >
                  <p className="text-[11px] font-mono uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">
                    {card.label}
                  </p>
                  <p
                    className="mt-2 font-display tabular-nums text-4xl sm:text-5xl font-extrabold leading-none text-slate-900 dark:text-white"
                  >
                    <AnimatedNumber value={card.value} format={(n) => card.fmt(n)} />
                  </p>
                  <span className={`mt-3 inline-flex items-center gap-0.5 text-xs font-bold ${
                    up ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-500 dark:text-rose-400'
                  }`}>
                    {up ? <ArrowUpRight className="w-3.5 h-3.5" /> : <ArrowDownRight className="w-3.5 h-3.5" />}
                    {Math.abs(change)}% vs periodo anterior
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </motion.section>

      {shouldShowMetrics && (<>
      {/* ═══ ACTO 2 — SmartFlow Score + Pasos Numerados (Scroll Reveal) ═══ */}
      <motion.section
        initial={{ opacity: 0, y: 30 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.14 }}
        transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
        className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center"
      >
        <div className="lg:col-span-5 flex items-center gap-6">
          <div className="relative shrink-0">
            <svg className="w-32 h-32 -rotate-90">
              <circle cx="64" cy="64" r="54" fill="none" stroke="currentColor" strokeWidth="8" className="text-slate-900/[0.08] dark:text-white/[0.1]" />
              <motion.circle
                cx="64" cy="64" r="54"
                fill="none" stroke={scoreColor} strokeWidth="8"
                strokeDasharray={339}
                initial={{ strokeDashoffset: 339 }}
                whileInView={{ strokeDashoffset: 339 - (339 * scoreVal) / 100 }}
                viewport={{ once: true }}
                transition={{ duration: 1.2, ease: 'easeOut' }}
                strokeLinecap="round"
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="font-display text-3xl font-extrabold text-slate-900 dark:text-white tabular-nums">
                {hasScoreData ? scoreVal : '—'}
              </span>
              <span className="text-[9px] font-mono font-bold text-slate-400 uppercase tracking-widest">
                {hasScoreData ? 'Score' : 'Sin datos'}
              </span>
            </div>
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-[11px] font-mono font-bold text-slate-400 uppercase tracking-[0.2em] mb-1">
              SmartFlow Score
            </p>
            <p className="font-display text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white leading-tight">
              {scoreLabel}
            </p>
            <button
              onClick={() => {
                playModuleLaunchSound();
                navigate('/conversaciones');
              }}
              className="mt-3 inline-flex items-center gap-1.5 text-xs font-bold text-[#1877F2] dark:text-cyan-400 hover:underline"
            >
              Mejorar score <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="lg:col-span-7 space-y-3">
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-mono font-bold uppercase tracking-[0.2em] text-slate-500 dark:text-slate-400 inline-flex items-center gap-2">
              <Sparkles className="w-3.5 h-3.5 text-[#1877F2]" />
              Siguientes pasos recomendados
            </p>
            <button
              onClick={() => {
                playModuleLaunchSound();
                navigate('/conversaciones');
              }}
              className="inline-flex items-center gap-1 text-xs font-bold text-[#1877F2] dark:text-cyan-400 hover:underline"
            >
              <Share2 className="w-3.5 h-3.5" /> Compartir
            </button>
          </div>

          <div className="divide-y sf-hairline border-y sf-hairline">
            {(score?.suggestions ?? ['Cargando...', 'Cargando...', 'Cargando...']).slice(0, 3).map((s, i) => (
              <div key={i} className="py-4 flex items-start gap-4">
                <span className="font-mono text-xs font-bold text-[#1877F2] dark:text-cyan-400 tabular-nums shrink-0 mt-0.5">
                  0{i + 1}
                </span>
                <p className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed flex-1">
                  {s}
                </p>
                <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
              </div>
            ))}
          </div>
        </div>
      </motion.section>

      {/* Oportunidades sin capturar — tira abierta con hairline */}
      {m.uncapturedValues && m.uncapturedValues.length > 0 && (
        <motion.section
          initial={{ opacity: 0, y: 24 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.15 }}
          transition={{ duration: 0.45 }}
          className="space-y-2"
        >
          <p className="flex items-center gap-1.5 text-[11px] font-mono font-bold uppercase tracking-[0.2em] text-amber-600 dark:text-amber-400">
            <AlertCircle className="w-3.5 h-3.5" /> Oportunidades sin capturar
          </p>
          <div className="divide-y sf-hairline border-y sf-hairline">
            {m.uncapturedValues.map(v => (
              <div key={v.key} className="py-5 flex flex-col sm:flex-row sm:items-center gap-4">
                <span className="font-display text-3xl font-extrabold text-amber-500 tabular-nums shrink-0">
                  +{v.value}
                </span>
                <div className="flex-1 min-w-0">
                  <p className="text-base font-bold text-slate-900 dark:text-white">{v.label}</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{v.description}</p>
                </div>
                <button
                  onClick={() => {
                    playModuleLaunchSound();
                    navigate(v.solutionRoute);
                  }}
                  className="sf-pill-btn shrink-0 inline-flex items-center gap-1.5 px-5 py-2.5 bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold"
                >
                  Capturar <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </motion.section>
      )}

      {/* ═══ ACTO 3 — Pipeline, Cotizaciones, Actividad y Rendimiento (Scroll Reveal) ═══ */}
      <motion.section
        initial={{ opacity: 0, y: 30 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.1 }}
        transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
        className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12"
      >
        <div className="lg:col-span-7 space-y-5">
          <div className="flex items-center justify-between border-b sf-hairline pb-3">
            <p className="text-[11px] font-mono font-bold uppercase tracking-[0.2em] text-slate-500 dark:text-slate-400">
              Pipeline por etapa
            </p>
            <span className="text-xs font-bold tabular-nums text-slate-500 dark:text-slate-400">
              {m.totalLeads} leads
            </span>
          </div>
          <div className="space-y-4">
            {m.leadsByStage.map(s => (
              <div key={s.stage} className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="inline-flex items-center gap-2 font-semibold text-slate-700 dark:text-slate-200">
                    <span className="w-2 h-2 rounded-full" style={{ backgroundColor: s.color }} />
                    {s.stage}
                  </span>
                  <span className="font-mono font-bold tabular-nums text-slate-900 dark:text-white">{s.count}</span>
                </div>
                <div className="h-2 w-full rounded-full bg-slate-900/[0.06] dark:bg-white/[0.07] overflow-hidden">
                  <motion.div
                    className="h-full rounded-full"
                    style={{ backgroundColor: s.color }}
                    initial={{ width: 0 }}
                    whileInView={{ width: `${Math.max((s.count / maxLeadStage) * 100, s.count > 0 ? 5 : 0)}%` }}
                    viewport={{ once: true }}
                    transition={{ duration: 0.75, ease: 'easeOut' }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-5 space-y-5">
          <div className="flex items-center justify-between border-b sf-hairline pb-3">
            <p className="text-[11px] font-mono font-bold uppercase tracking-[0.2em] text-slate-500 dark:text-slate-400">
              Cotizaciones
            </p>
            <span className="text-xs font-bold tabular-nums text-[#1877F2] dark:text-cyan-400">
              {quotes.length} total
            </span>
          </div>
          {m.quotesByStatus.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-10 text-slate-400">
              <FileText className="w-7 h-7 mb-2 opacity-60" />
              <p className="text-xs">Sin cotizaciones todavía</p>
            </div>
          ) : (
            <div className="divide-y sf-hairline">
              {m.quotesByStatus.map(s => (
                <div key={s.status} className="flex items-center justify-between py-3">
                  <div className="flex items-center gap-2.5">
                    <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: s.color }} />
                    <span className="text-sm font-medium text-slate-700 dark:text-slate-200">{s.status}</span>
                  </div>
                  <span className="font-display text-2xl font-extrabold text-slate-900 dark:text-white tabular-nums">{s.count}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </motion.section>

      {/* Actividad 7 días + Rendimiento abierto */}
      <motion.section
        initial={{ opacity: 0, y: 30 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.12 }}
        transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
        className="space-y-12"
      >
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b sf-hairline pb-3">
            <p className="text-[11px] font-mono font-bold uppercase tracking-[0.2em] text-slate-500 dark:text-slate-400">
              Actividad — Últimos 7 días
            </p>
            <div className="flex items-center gap-4 text-xs font-medium text-slate-500 dark:text-slate-400">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-[#1877F2]" /> Leads
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-violet-400" /> Cotizaciones
              </span>
            </div>
          </div>

          <div className="flex items-end gap-3 h-32">
            {m.activityByDay.map(d => {
              const total = d.leads + d.quotes;
              const height = maxDayActivity > 0 ? (total / maxDayActivity) * 100 : 0;
              const leadH = total > 0 ? (d.leads / total) * height : 0;
              const quoteH = total > 0 ? (d.quotes / total) * height : 0;
              return (
                <div key={d.date} className="flex-1 flex flex-col items-center gap-2 group">
                  <span className="text-[10px] font-mono font-bold text-slate-500 opacity-0 group-hover:opacity-100 transition-opacity tabular-nums">
                    {total || ''}
                  </span>
                  <div className="w-full max-w-[44px] flex flex-col justify-end rounded-full overflow-hidden" style={{ height: 92 }}>
                    {quoteH > 0 && <div className="w-full bg-violet-400" style={{ height: `${quoteH}%`, minHeight: 4 }} />}
                    {leadH > 0 && <div className="w-full bg-[#1877F2]" style={{ height: `${leadH}%`, minHeight: 4 }} />}
                    {total === 0 && <div className="w-full bg-slate-900/[0.06] dark:bg-white/[0.08] rounded-full" style={{ height: 4 }} />}
                  </div>
                  <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">{d.label}</span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Rendimiento comercial — franja de 4 números con hairlines */}
        <div className="grid grid-cols-2 lg:grid-cols-4 border-y sf-hairline divide-y sm:divide-y-0 lg:divide-x sf-hairline">
          {[
            { icon: Target,        color: '#1877F2', value: `${m.conversionRate}%`,                                     label: 'Conversión'   },
            { icon: BarChart3,     color: '#10B981', value: m.averageTicket > 0 ? formatCompact(m.averageTicket) : '—', label: 'Ticket prom.' },
            { icon: CalendarCheck, color: '#F59E0B', value: String(m.pendingActivities),                                label: 'Pendientes'   },
            { icon: MapPin,        color: '#8B5CF6', value: String(m.upcomingVisits),                                   label: 'Visitas téc.' },
          ].map(({ icon: Icon, color, value, label }, idx) => (
            <div key={label} className={`py-6 ${idx === 0 ? 'sm:pr-6' : idx === 3 ? 'lg:pl-7' : 'sm:pr-6 lg:px-7'}`}>
              <div className="flex items-center gap-2 text-slate-500 dark:text-slate-400 text-[11px] font-mono uppercase tracking-[0.16em]">
                <Icon className="w-3.5 h-3.5" style={{ color }} />
                {label}
              </div>
              <p className="mt-2 font-display text-3xl sm:text-4xl font-extrabold text-slate-900 dark:text-white tabular-nums">
                {value}
              </p>
            </div>
          ))}
        </div>
      </motion.section>

      {/* Actividad Reciente — timeline abierto con hairlines */}
      <motion.section
        initial={{ opacity: 0, y: 26 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.12 }}
        transition={{ duration: 0.45 }}
        className="space-y-4"
      >
        <p className="text-[11px] font-mono font-bold uppercase tracking-[0.2em] text-slate-500 dark:text-slate-400 border-b sf-hairline pb-3">
          Actividad reciente
        </p>
        {m.recentActivity.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-12 text-slate-400">
            <Clock className="w-7 h-7 mb-2 opacity-60" />
            <p className="text-sm">Sin actividad reciente</p>
          </div>
        ) : (
          <div className="divide-y sf-hairline">
            {m.recentActivity.map(a => (
              <div key={a.id} className="flex items-center gap-4 py-4 group">
                <span className="text-lg w-7 text-center shrink-0">{a.icon}</span>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-bold text-slate-900 dark:text-white truncate">{a.title}</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 truncate">{a.subtitle}</p>
                </div>
                <div className="flex items-center gap-2.5 shrink-0">
                  <span className="text-xs text-slate-400 tabular-nums">{formatTimeAgo(a.date)}</span>
                  {a.link && (
                    <a href={a.link} className="opacity-0 group-hover:opacity-100 transition-opacity text-[#1877F2] dark:text-cyan-400">
                      <ChevronRight className="w-4 h-4" />
                    </a>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </motion.section>
      </>)}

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
                playModuleLaunchSound();
                navigate('/crm');
              }}
              className="sf-pill-btn inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-white bg-[#1877F2]"
            >
              <Users className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">CRM</span>
            </button>
            {features?.hasMultiAgent && (
              <button
                type="button"
                onClick={() => {
                  playModuleLaunchSound();
                  navigate('/conversaciones');
                }}
                className="sf-pill-btn inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-900/[0.06] dark:hover:bg-white/[0.08]"
              >
                <MessageCircle className="w-3.5 h-3.5 text-emerald-500" />
                <span className="hidden sm:inline">WhatsApp</span>
              </button>
            )}
            {features?.hasAiAgent && (
              <button
                type="button"
                onClick={() => {
                  playModuleLaunchSound();
                  navigate('/ai-agent');
                }}
                className="sf-pill-btn inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-900/[0.06] dark:hover:bg-white/[0.08]"
              >
                <Bot className="w-3.5 h-3.5 text-violet-500" />
                <span className="hidden sm:inline">Agente IA</span>
              </button>
            )}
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

    </div>
  );
};

function formatTimeAgo(date: Date): string {
  const now     = new Date();
  const diffMs  = now.getTime() - date.getTime();
  const diffMin = Math.floor(diffMs / 60000);
  const diffH   = Math.floor(diffMs / 3600000);

  if (diffMin < 1)  return 'Ahora';
  if (diffMin < 60) return `Hace ${diffMin} min`;
  if (diffH   < 24) return `Hace ${diffH}h`;

  const isToday = date.toDateString() === now.toDateString();
  if (isToday) return `Hoy ${date.toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' })}`;

  const yesterday = new Date(now);
  yesterday.setDate(yesterday.getDate() - 1);
  if (date.toDateString() === yesterday.toDateString())
    return `Ayer ${date.toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' })}`;

  return date.toLocaleDateString('es-MX', { day: 'numeric', month: 'short' });
}
