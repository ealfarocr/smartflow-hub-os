import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowLeft, ArrowRight, Bot, Building2, Calendar, CheckCircle2,
  CheckSquare, CreditCard, FileText, Gift, Layers, Loader2,
  MessageCircle, Package, PartyPopper, Sparkles, Users,
} from 'lucide-react';
import { useSettingsStore } from '@/stores/settingsStore';
import { useLeadStore } from '@/stores/leadStore';
import { useAuthStore } from '@/stores/authStore';
import { INDUSTRY_TEMPLATES } from '@/utils/industryTemplates';
import { AGENT_TONE_PRESETS, AgentTone, buildFriendlyAgentKnowledge } from '@/modules/ai-agent/agentPromptBuilder';
import { WhatsAppEmbeddedSignupButton } from '@/components/integrations/WhatsAppEmbeddedSignupButton';
import { PlatformSetupPlan, SetupStepId } from './platformSetupWizard';

interface PlatformSetupWizardProps {
  tenantId: string;
  plan: PlatformSetupPlan;
  hasConnectedWhatsapp?: boolean;
  teamCount: number;
  onWhatsAppConnected?: () => void;
  onDismiss?: () => void;
  onFinished?: () => void;
}

const CURRENCIES = ['USD', 'CRC', 'MXN', 'COP', 'EUR'];
const BRAND_COLORS = ['#1877F2', '#10B981', '#7C3AED', '#EA580C', '#0F172A', '#EC4899'];

const STEP_ICON: Record<SetupStepId, React.ElementType> = {
  business: Building2,
  pipeline: Layers,
  whatsapp: MessageCircle,
  ai_agent: Bot,
  payments: CreditCard,
  commercial_tools: FileText,
  first_lead: Gift,
  team: Users,
};

const STEP_ACCENT: Record<SetupStepId, string> = {
  business: 'bg-blue-500',
  pipeline: 'bg-indigo-500',
  whatsapp: 'bg-emerald-500',
  ai_agent: 'bg-violet-600',
  payments: 'bg-sky-500',
  commercial_tools: 'bg-amber-500',
  first_lead: 'bg-pink-500',
  team: 'bg-slate-900 dark:bg-white dark:text-slate-900',
};

export const PlatformSetupWizard = ({
  tenantId,
  plan,
  hasConnectedWhatsapp,
  teamCount,
  onWhatsAppConnected,
  onDismiss,
  onFinished,
}: PlatformSetupWizardProps) => {
  const navigate = useNavigate();
  const { user } = useAuthStore();
  const settings = useSettingsStore();
  const { createLead } = useLeadStore();

  const [activeIdx, setActiveIdx] = useState(plan.nextStepIndex);
  const [direction, setDirection] = useState<1 | -1>(1);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [showWelcomeFinish, setShowWelcomeFinish] = useState(false);

  // Mantener índice válido si cambia el número de pasos
  useEffect(() => {
    if (activeIdx >= plan.steps.length) {
      setActiveIdx(Math.max(0, plan.steps.length - 1));
    }
  }, [plan.steps.length, activeIdx]);

  // Al mostrar la pantalla de bienvenida final, entrar automáticamente a la plataforma
  useEffect(() => {
    if (!showWelcomeFinish) return;
    const timer = window.setTimeout(() => {
      onFinished?.();
    }, 2200);
    return () => window.clearTimeout(timer);
  }, [showWelcomeFinish, onFinished]);

const sanitizeBizName = (v?: string) => (v && v.trim() !== 'SmartFlow Hub OS' ? v.trim() : '');

  // Estado local: Negocio
  const [tradeName, setTradeName] = useState(
    sanitizeBizName(settings.company?.tradeName) || sanitizeBizName(settings.company?.legalName)
  );
  const [phone, setPhone] = useState(settings.company?.phone || '');
  const [currency, setCurrency] = useState(settings.commercial?.currency || 'USD');
  const [primaryColor, setPrimaryColor] = useState(settings.branding?.primaryColor || '#1877F2');

  // Estado local: Pipeline
  const [selectedIndustry, setSelectedIndustry] = useState('servicios');

  // Estado local: Agente IA
  const [aiWhatYouSell, setAiWhatYouSell] = useState('');
  const [aiPricesHours, setAiPricesHours] = useState('');
  const [aiTone, setAiTone] = useState<AgentTone>('amigable');
  const [aiAutoReply, setAiAutoReply] = useState(Boolean(settings.aiAgentConfig?.defaultBotEnabled ?? true));

  // Estado local: Cobros
  const [sinpePhone, setSinpePhone] = useState(settings.sinpePhone || '');
  const [sinpeOwner, setSinpeOwner] = useState(settings.sinpeOwner || '');
  const [paypalEmail, setPaypalEmail] = useState(settings.paypalEmail || '');

  // Estado local: Herramientas comerciales
  const [taxRate, setTaxRate] = useState(String(settings.commercial?.taxRatePercent ?? 13));
  const [quoteValidity, setQuoteValidity] = useState(String(settings.commercial?.quoteValidityDays ?? 15));

  // Estado local: Primer cliente
  const [leadName, setLeadName] = useState('');
  const [leadPhone, setLeadPhone] = useState('');
  const [leadInterest, setLeadInterest] = useState('');

  useEffect(() => {
    const incomingName = sanitizeBizName(settings.company?.tradeName) || sanitizeBizName(settings.company?.legalName);
    if (incomingName && (!tradeName || tradeName === 'SmartFlow Hub OS')) setTradeName(incomingName);
    if (settings.company?.phone && !phone) setPhone(settings.company.phone);
    if (settings.commercial?.currency) setCurrency(settings.commercial.currency);
    if (settings.branding?.primaryColor) setPrimaryColor(settings.branding.primaryColor);
    if (settings.sinpePhone && !sinpePhone) setSinpePhone(settings.sinpePhone);
    if (settings.sinpeOwner && !sinpeOwner) setSinpeOwner(settings.sinpeOwner);
    if (settings.paypalEmail && !paypalEmail) setPaypalEmail(settings.paypalEmail);
  }, [
    settings.company?.tradeName,
    settings.company?.legalName,
    settings.company?.phone,
    settings.commercial?.currency,
    settings.branding?.primaryColor,
    settings.sinpePhone,
    settings.sinpeOwner,
    settings.paypalEmail,
  ]);

  const activeStep = plan.steps[activeIdx] || plan.steps[0];
  const f = settings.features || {};
  const businessDisplayName = (tradeName || settings.company?.tradeName || settings.company?.legalName || 'tu negocio').trim();
  const stepProgressPct = Math.round(((activeIdx + 1) / Math.max(1, plan.totalCount)) * 100);
  const ActiveIcon = STEP_ICON[activeStep.id];

  const buildOnboardingPatch = (idsToAdd: SetupStepId[], markCompletedAt?: string, dismissed = false) => {
    const existing = settings.onboarding?.completedSetupSteps || [];
    const merged = Array.from(new Set([...existing, ...idsToAdd]));
    return {
      dismissedNotificationIds: settings.onboarding?.dismissedNotificationIds || [],
      ...(settings.onboarding?.registeredAt ? { registeredAt: settings.onboarding.registeredAt } : {}),
      ...(settings.onboarding?.lastNotificationDate ? { lastNotificationDate: settings.onboarding.lastNotificationDate } : {}),
      ...(markCompletedAt
        ? { setupWizardCompletedAt: markCompletedAt }
        : settings.onboarding?.setupWizardCompletedAt
          ? { setupWizardCompletedAt: settings.onboarding.setupWizardCompletedAt }
          : {}),
      setupWizardDismissed: dismissed,
      completedSetupSteps: merged,
    };
  };

  const goTo = (nextIdx: number) => {
    setErrorMsg(null);
    setDirection(nextIdx >= activeIdx ? 1 : -1);
    setActiveIdx(nextIdx);
  };

  const advanceOrFinish = () => {
    if (activeIdx < plan.steps.length - 1) {
      goTo(activeIdx + 1);
    } else {
      setShowWelcomeFinish(true);
    }
  };

  const handleSaveBusiness = async () => {
    if (!tradeName.trim()) {
      setErrorMsg('Escribe el nombre de tu negocio para continuar.');
      return;
    }
    setSaving(true);
    setErrorMsg(null);
    try {
      await settings.updateSettings(
        tenantId,
        {
          company: {
            ...settings.company,
            tradeName: tradeName.trim(),
            legalName: settings.company?.legalName || tradeName.trim(),
            phone: phone.trim(),
          },
          commercial: { ...settings.commercial, currency },
          branding: { ...settings.branding, primaryColor },
          onboarding: buildOnboardingPatch(['business']),
        },
        user?.id,
      );
      advanceOrFinish();
    } catch (e) {
      console.error(e);
      setErrorMsg('No se pudo guardar. Intenta nuevamente.');
    } finally {
      setSaving(false);
    }
  };

  const handleApplyPipeline = async () => {
    setSaving(true);
    setErrorMsg(null);
    try {
      const tpl = INDUSTRY_TEMPLATES[selectedIndustry] || INDUSTRY_TEMPLATES.servicios;
      const stages = tpl.stages.map((s, idx) => ({
        id: s.id,
        label: s.label,
        order: idx,
        color: s.color,
        isDefault: idx === 0,
        isClosed: s.id === 'venta' || s.id === 'perdido',
      }));
      await settings.updateSettings(
        tenantId,
        {
          pipeline: { stages },
          onboarding: buildOnboardingPatch(['pipeline']),
        },
        user?.id,
      );
      advanceOrFinish();
    } catch (e) {
      console.error(e);
      setErrorMsg('No se pudieron guardar las etapas del CRM.');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveAiAgent = async () => {
    setSaving(true);
    setErrorMsg(null);
    try {
      const built = buildFriendlyAgentKnowledge({
        businessName: businessDisplayName,
        industry: INDUSTRY_TEMPLATES[selectedIndustry]?.label || 'General',
        whatYouSell: aiWhatYouSell.trim() || 'Atención y ventas de nuestros productos y servicios.',
        pricesAndHours: aiPricesHours.trim() || 'Consultar disponibilidad y precios actualizados con el equipo.',
        tone: aiTone,
      });
      const existingFiles = settings.aiAgentConfig?.knowledgeFiles || [];
      const nonWizardFiles = existingFiles.filter((fl) => fl.name !== 'Guía inicial del negocio');
      await settings.updateSettings(
        tenantId,
        {
          aiAgentConfig: {
            ...settings.aiAgentConfig,
            knowledgeFiles: [
              ...nonWizardFiles,
              {
                name: 'Guía inicial del negocio',
                url: 'manual',
                type: 'text/plain',
                content: built.manualKnowledge,
              },
            ],
            productFiles: settings.aiAgentConfig?.productFiles || [],
            promptOverrides: built.promptOverrides,
            defaultBotEnabled: aiAutoReply,
          },
          onboarding: buildOnboardingPatch(['ai_agent']),
        },
        user?.id,
      );
      advanceOrFinish();
    } catch (e) {
      console.error(e);
      setErrorMsg('No se pudo guardar el entrenamiento de IA.');
    } finally {
      setSaving(false);
    }
  };

  const handleSavePayments = async () => {
    setSaving(true);
    setErrorMsg(null);
    try {
      await settings.updateSettings(
        tenantId,
        {
          sinpePhone: sinpePhone.trim(),
          sinpeOwner: sinpeOwner.trim(),
          paypalEmail: paypalEmail.trim(),
          onboarding: buildOnboardingPatch(['payments']),
        },
        user?.id,
      );
      advanceOrFinish();
    } catch (e) {
      console.error(e);
      setErrorMsg('No se pudieron guardar los cobros.');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveCommercialTools = async () => {
    setSaving(true);
    setErrorMsg(null);
    try {
      await settings.updateSettings(
        tenantId,
        {
          commercial: {
            ...settings.commercial,
            taxRatePercent: Math.max(0, Number(taxRate) || 0),
            quoteValidityDays: Math.max(1, Number(quoteValidity) || 15),
          },
          onboarding: buildOnboardingPatch(['commercial_tools']),
        },
        user?.id,
      );
      advanceOrFinish();
    } catch (e) {
      console.error(e);
      setErrorMsg('No se pudieron guardar los parámetros.');
    } finally {
      setSaving(false);
    }
  };

  const handleCreateFirstLead = async (isSample = false) => {
    const finalName = isSample ? 'María Fernández (Demo)' : leadName.trim();
    if (!finalName) {
      setErrorMsg('Escribe el nombre del cliente o usa el cliente de prueba.');
      return;
    }
    setSaving(true);
    setErrorMsg(null);
    try {
      const firstStage = settings.pipeline?.stages?.[0]?.label || 'Nuevo';
      await createLead(tenantId, {
        name: finalName,
        phone: isSample ? '50660000000' : leadPhone.trim() || 'Sin teléfono',
        city: '',
        clientType: 'Residencial',
        keyData: isSample ? 'Consulta de ejemplo para probar el CRM' : leadInterest.trim() || 'Primer contacto',
        advisorId: user?.id || '',
        source: 'Organico',
        stage: firstStage,
        lastActivity: new Date().toISOString(),
      });
      await settings.updateSettings(
        tenantId,
        { onboarding: buildOnboardingPatch(['first_lead']) },
        user?.id,
      );
      advanceOrFinish();
    } catch (e) {
      console.error(e);
      setErrorMsg('No se pudo crear el cliente.');
    } finally {
      setSaving(false);
    }
  };

  // Finalizar onboarding (ej. "Trabajo solo por ahora") -> marca como completado,
  // muestra pantalla de bienvenida y entra automáticamente a la plataforma.
  const handleFinishSolo = async () => {
    setSaving(true);
    setErrorMsg(null);
    try {
      await settings.updateSettings(
        tenantId,
        { onboarding: buildOnboardingPatch(['team'], new Date().toISOString(), false) },
        user?.id,
      );
    } catch (e) {
      console.error(e);
    } finally {
      setSaving(false);
      setShowWelcomeFinish(true);
    }
  };

  const handleGoInviteTeam = async () => {
    setSaving(true);
    try {
      await settings.updateSettings(
        tenantId,
        { onboarding: buildOnboardingPatch(['team'], new Date().toISOString(), false) },
        user?.id,
      );
    } catch (e) {
      console.error(e);
    } finally {
      setSaving(false);
      onFinished?.();
      navigate('/usuarios');
    }
  };

  const handleSkipAll = async () => {
    try {
      await settings.updateSettings(
        tenantId,
        { onboarding: buildOnboardingPatch([], undefined, true) },
        user?.id,
      );
    } catch (e) {
      console.error(e);
    }
    onDismiss?.();
  };

  // ── Pantalla final de bienvenida y entrada automática ──
  if (showWelcomeFinish) {
    const welcomeNode = (
      <div className="fixed inset-0 z-[90] bg-gradient-to-br from-[#0B1222] via-[#0F1E3D] to-[#064E3B] text-white flex items-center justify-center p-6">
        <motion.div
          initial={{ opacity: 0, scale: 0.92, y: 20 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
          className="w-full max-w-lg text-center space-y-6"
        >
          <div className="w-20 h-20 mx-auto rounded-3xl bg-emerald-500 flex items-center justify-center shadow-2xl shadow-emerald-500/40">
            <PartyPopper className="w-10 h-10 text-white" />
          </div>
          <div className="space-y-2">
            <p className="text-[11px] font-black uppercase tracking-[0.22em] text-emerald-300">
              {plan.planLabel} · Configurado
            </p>
            <h1 className="text-3xl sm:text-4xl font-black tracking-tight">
              ¡Bienvenido a SmartFlow Hub!
            </h1>
            <p className="text-base text-slate-200 max-w-md mx-auto">
              Todo en <span className="font-black text-white">{businessDisplayName}</span> ya está configurado y listo para empezar a vender.
            </p>
          </div>

          <div className="max-w-xs mx-auto space-y-2 pt-2">
            <div className="h-1.5 rounded-full bg-white/15 overflow-hidden">
              <motion.div
                initial={{ width: '0%' }}
                animate={{ width: '100%' }}
                transition={{ duration: 2.1, ease: 'easeInOut' }}
                className="h-full bg-gradient-to-r from-[#38BDF8] to-emerald-400 rounded-full"
              />
            </div>
            <p className="text-xs font-semibold text-slate-300">Entrando a tu plataforma…</p>
          </div>

          <button
            type="button"
            onClick={() => onFinished?.()}
            className="inline-flex items-center gap-2 px-7 py-3.5 rounded-full bg-white text-slate-900 font-black text-sm shadow-xl hover:bg-slate-100 transition-all"
          >
            Entrar ahora <ArrowRight className="w-4 h-4" />
          </button>
        </motion.div>
      </div>
    );
    return typeof document !== 'undefined' ? createPortal(welcomeNode, document.body) : welcomeNode;
  }

  const wizardNode = (
    <div className="fixed inset-0 z-[90] bg-[#F8FAFC] dark:bg-[#050914] flex flex-col">
      {/* Barra superior fina de progreso */}
      <div className="h-1.5 w-full bg-slate-200/80 dark:bg-slate-800 shrink-0">
        <motion.div
          className="h-full bg-gradient-to-r from-[#1877F2] to-emerald-500"
          animate={{ width: `${stepProgressPct}%` }}
          transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
        />
      </div>

      {/* Header mínimo */}
      <header className="px-5 sm:px-8 py-4 flex items-center justify-between gap-4 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-wider bg-blue-50 text-[#1877F2] dark:bg-blue-900/30 dark:text-blue-300 truncate">
            <Sparkles className="w-3 h-3 shrink-0" />
            {plan.planLabel}
          </span>
          <span className="text-xs font-bold text-slate-400 whitespace-nowrap">
            Página {activeIdx + 1} de {plan.totalCount}
          </span>
        </div>
        <button
          type="button"
          onClick={handleSkipAll}
          className="text-xs font-bold text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 whitespace-nowrap transition-colors"
        >
          Ir al tablero
        </button>
      </header>

      {/* Página central — 1 paso a la vez */}
      <main className="flex-1 overflow-y-auto flex items-center justify-center p-4 sm:p-8">
        <div className="w-full max-w-xl">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={activeStep.id}
              initial={{ opacity: 0, x: direction * 44 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: direction * -44 }}
              transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
              className="bg-white dark:bg-slate-900 rounded-[2rem] shadow-xl shadow-slate-200/60 dark:shadow-black/40 border border-slate-100 dark:border-slate-800 p-7 sm:p-10 space-y-6"
            >
              {/* Encabezado del paso */}
              <div className="space-y-3">
                <div className={`w-12 h-12 rounded-2xl text-white flex items-center justify-center shadow-lg ${STEP_ACCENT[activeStep.id]}`}>
                  <ActiveIcon className="w-6 h-6" />
                </div>
                <div>
                  <h2 className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white tracking-tight leading-tight">
                    {activeStep.title}
                  </h2>
                  <p className="text-sm text-slate-500 dark:text-slate-400 mt-1.5 leading-relaxed">
                    {activeStep.description}
                  </p>
                </div>
              </div>

              {errorMsg && (
                <div className="px-4 py-3 rounded-2xl bg-red-50 dark:bg-red-900/20 text-red-600 dark:text-red-300 text-xs font-bold border border-red-100 dark:border-red-900/40">
                  {errorMsg}
                </div>
              )}

              {/* PASO 1: NEGOCIO */}
              {activeStep.id === 'business' && (
                <div className="space-y-4">
                  <div className="space-y-3">
                    <div>
                      <label className="block text-[10px] font-black uppercase tracking-wider text-slate-400 mb-1.5">Nombre de tu negocio</label>
                      <input
                        type="text"
                        value={tradeName}
                        onChange={(e) => setTradeName(e.target.value)}
                        placeholder="Ej: Clínica Dental Sonrisa"
                        className="w-full px-4 py-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800 border-2 border-transparent focus:border-[#1877F2] text-sm font-bold text-slate-900 dark:text-white outline-none transition-all"
                      />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[10px] font-black uppercase tracking-wider text-slate-400 mb-1.5">WhatsApp de contacto</label>
                        <input
                          type="tel"
                          value={phone}
                          onChange={(e) => setPhone(e.target.value)}
                          placeholder="+506 6113 9919"
                          className="w-full px-4 py-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800 border-2 border-transparent focus:border-[#1877F2] text-sm font-bold text-slate-900 dark:text-white outline-none transition-all"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-black uppercase tracking-wider text-slate-400 mb-1.5">Moneda principal</label>
                        <select
                          value={currency}
                          onChange={(e) => setCurrency(e.target.value)}
                          className="w-full px-4 py-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800 border-2 border-transparent focus:border-[#1877F2] text-sm font-bold text-slate-900 dark:text-white outline-none transition-all"
                        >
                          {CURRENCIES.map((c) => <option key={c} value={c}>{c}</option>)}
                        </select>
                      </div>
                    </div>
                    <div>
                      <label className="block text-[10px] font-black uppercase tracking-wider text-slate-400 mb-2">Color de tu marca</label>
                      <div className="flex flex-wrap items-center gap-3">
                        {BRAND_COLORS.map((c) => (
                          <button
                            key={c}
                            type="button"
                            onClick={() => setPrimaryColor(c)}
                            className={`w-9 h-9 rounded-full transition-transform ${primaryColor === c ? 'ring-2 ring-offset-2 ring-slate-900 dark:ring-white scale-110' : 'opacity-80 hover:opacity-100'}`}
                            style={{ backgroundColor: c }}
                            aria-label={`Color ${c}`}
                          />
                        ))}
                        <input
                          type="color"
                          value={primaryColor}
                          onChange={(e) => setPrimaryColor(e.target.value)}
                          className="w-9 h-9 rounded-xl cursor-pointer border-0 bg-transparent"
                        />
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleSaveBusiness}
                    disabled={saving || !tradeName.trim()}
                    className="w-full py-4 rounded-2xl bg-[#1877F2] hover:bg-blue-600 text-white text-sm font-black shadow-lg shadow-blue-500/20 disabled:opacity-40 inline-flex items-center justify-center gap-2 transition-all"
                  >
                    {saving && <Loader2 className="w-4 h-4 animate-spin" />}
                    Guardar y continuar <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              )}

              {/* PASO 2: PIPELINE CRM */}
              {activeStep.id === 'pipeline' && (
                <div className="space-y-4">
                  <div className="flex flex-wrap gap-2">
                    {Object.values(INDUSTRY_TEMPLATES).map((tpl) => (
                      <button
                        key={tpl.id}
                        type="button"
                        onClick={() => setSelectedIndustry(tpl.id)}
                        className={`px-3.5 py-2.5 rounded-xl text-xs font-bold border-2 transition-all ${
                          selectedIndustry === tpl.id
                            ? 'bg-[#1877F2] text-white border-[#1877F2]'
                            : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-transparent hover:border-[#1877F2]/40'
                        }`}
                      >
                        {tpl.label}
                      </button>
                    ))}
                  </div>
                  <div className="flex flex-wrap items-center gap-2 p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/70">
                    {(INDUSTRY_TEMPLATES[selectedIndustry] || INDUSTRY_TEMPLATES.servicios).stages.map((s, i, arr) => (
                      <span key={s.id} className="inline-flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-200">
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white dark:bg-slate-900 shadow-sm">
                          <span className="w-2 h-2 rounded-full" style={{ backgroundColor: s.color }} />
                          {s.label}
                        </span>
                        {i < arr.length - 1 && <span className="text-slate-300">→</span>}
                      </span>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={handleApplyPipeline}
                    disabled={saving}
                    className="w-full py-4 rounded-2xl bg-[#1877F2] hover:bg-blue-600 text-white text-sm font-black shadow-lg shadow-blue-500/20 disabled:opacity-40 inline-flex items-center justify-center gap-2 transition-all"
                  >
                    {saving && <Loader2 className="w-4 h-4 animate-spin" />}
                    Aplicar etapas y continuar <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              )}

              {/* PASO 3: WHATSAPP */}
              {activeStep.id === 'whatsapp' && (
                <div className="space-y-4">
                  <div className="p-5 rounded-2xl bg-emerald-50 dark:bg-emerald-900/15 border border-emerald-200/80 dark:border-emerald-800/50 space-y-4">
                    <p className="text-sm font-bold text-emerald-900 dark:text-emerald-200">
                      {hasConnectedWhatsapp
                        ? '¡Tu número oficial de WhatsApp ya está conectado!'
                        : 'Conecta tu mismo número con la API oficial Coexistente de Meta. No pierdes tu app ni tus chats.'}
                    </p>
                    <WhatsAppEmbeddedSignupButton
                      tenantId={tenantId}
                      connectionType="coexistent"
                      label={hasConnectedWhatsapp ? 'Reconectar WhatsApp' : 'Conectar mi WhatsApp en 1 clic'}
                      onConnected={() => {
                        onWhatsAppConnected?.();
                        advanceOrFinish();
                      }}
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => advanceOrFinish()}
                    className="w-full py-3.5 rounded-2xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-black transition-all"
                  >
                    Configurar WhatsApp después y seguir →
                  </button>
                </div>
              )}

              {/* PASO 4: AGENTE IA */}
              {activeStep.id === 'ai_agent' && (
                <div className="space-y-4">
                  <div>
                    <label className="block text-[10px] font-black uppercase tracking-wider text-slate-400 mb-1.5">¿Qué vendes u ofreces?</label>
                    <textarea
                      rows={3}
                      value={aiWhatYouSell}
                      onChange={(e) => setAiWhatYouSell(e.target.value)}
                      placeholder="Ej: Limpieza dental ($45), blanqueamiento ($120) y valoración inicial."
                      className="w-full px-4 py-3 rounded-2xl bg-slate-50 dark:bg-slate-800 border-2 border-transparent focus:border-[#1877F2] text-sm font-medium outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-black uppercase tracking-wider text-slate-400 mb-1.5">Horarios, ubicación y reglas</label>
                    <textarea
                      rows={2}
                      value={aiPricesHours}
                      onChange={(e) => setAiPricesHours(e.target.value)}
                      placeholder="Ej: Lunes a sábado 9am–6pm. Aceptamos tarjeta, PayPal y transferencia."
                      className="w-full px-4 py-3 rounded-2xl bg-slate-50 dark:bg-slate-800 border-2 border-transparent focus:border-[#1877F2] text-sm font-medium outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-black uppercase tracking-wider text-slate-400 mb-2">Personalidad de tu IA</label>
                    <div className="grid grid-cols-2 gap-2">
                      {AGENT_TONE_PRESETS.map((t) => (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => setAiTone(t.id)}
                          className={`p-3 rounded-2xl border-2 text-left transition-all ${
                            aiTone === t.id
                              ? 'border-[#1877F2] bg-blue-50/60 dark:bg-blue-900/20'
                              : 'border-transparent bg-slate-50 dark:bg-slate-800'
                          }`}
                        >
                          <p className="text-xs font-black text-slate-900 dark:text-white">{t.emoji} {t.label}</p>
                        </button>
                      ))}
                    </div>
                  </div>
                  <label className="flex items-center gap-2.5 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={aiAutoReply}
                      onChange={(e) => setAiAutoReply(e.target.checked)}
                      className="w-4 h-4 rounded border-slate-300 text-[#1877F2]"
                    />
                    Encender respuestas automáticas 24/7 para chats nuevos
                  </label>
                  <button
                    type="button"
                    onClick={handleSaveAiAgent}
                    disabled={saving}
                    className="w-full py-4 rounded-2xl bg-[#1877F2] hover:bg-blue-600 text-white text-sm font-black shadow-lg shadow-blue-500/20 disabled:opacity-40 inline-flex items-center justify-center gap-2"
                  >
                    {saving && <Loader2 className="w-4 h-4 animate-spin" />}
                    Entrenar IA y continuar <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              )}

              {/* PASO 5: COBROS */}
              {activeStep.id === 'payments' && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[10px] font-black uppercase tracking-wider text-slate-400 mb-1.5">SINPE Móvil (opcional)</label>
                      <input
                        type="text"
                        value={sinpePhone}
                        onChange={(e) => setSinpePhone(e.target.value)}
                        placeholder="8888-9999"
                        className="w-full px-4 py-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800 border-2 border-transparent focus:border-[#1877F2] text-sm font-bold outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-black uppercase tracking-wider text-slate-400 mb-1.5">Titular SINPE</label>
                      <input
                        type="text"
                        value={sinpeOwner}
                        onChange={(e) => setSinpeOwner(e.target.value)}
                        placeholder="Nombre del titular"
                        className="w-full px-4 py-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800 border-2 border-transparent focus:border-[#1877F2] text-sm font-bold outline-none"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-[10px] font-black uppercase tracking-wider text-slate-400 mb-1.5">Correo PayPal (opcional)</label>
                    <input
                      type="email"
                      value={paypalEmail}
                      onChange={(e) => setPaypalEmail(e.target.value)}
                      placeholder="cobros@tunegocio.com"
                      className="w-full px-4 py-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800 border-2 border-transparent focus:border-[#1877F2] text-sm font-bold outline-none"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={handleSavePayments}
                    disabled={saving}
                    className="w-full py-4 rounded-2xl bg-[#1877F2] hover:bg-blue-600 text-white text-sm font-black shadow-lg shadow-blue-500/20 disabled:opacity-40 inline-flex items-center justify-center gap-2"
                  >
                    {saving && <Loader2 className="w-4 h-4 animate-spin" />}
                    Guardar cobros y continuar <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              )}

              {/* PASO 6: HERRAMIENTAS COMERCIALES */}
              {activeStep.id === 'commercial_tools' && (
                <div className="space-y-4">
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[10px] font-black uppercase tracking-wider text-slate-400 mb-1.5">Impuesto / IVA (%)</label>
                      <input
                        type="number"
                        min={0}
                        max={50}
                        value={taxRate}
                        onChange={(e) => setTaxRate(e.target.value)}
                        className="w-full px-4 py-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800 border-2 border-transparent focus:border-[#1877F2] text-sm font-bold outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-black uppercase tracking-wider text-slate-400 mb-1.5">Vigencia cotización (días)</label>
                      <input
                        type="number"
                        min={1}
                        max={180}
                        value={quoteValidity}
                        onChange={(e) => setQuoteValidity(e.target.value)}
                        className="w-full px-4 py-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800 border-2 border-transparent focus:border-[#1877F2] text-sm font-bold outline-none"
                      />
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {f.hasCatalog && (
                      <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-pink-50 dark:bg-pink-900/20 text-pink-700 dark:text-pink-300 text-xs font-bold">
                        <Package className="w-3.5 h-3.5" /> Catálogo activo
                      </span>
                    )}
                    {f.hasQuotes && (
                      <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-sky-50 dark:bg-sky-900/20 text-sky-700 dark:text-sky-300 text-xs font-bold">
                        <FileText className="w-3.5 h-3.5" /> Cotizaciones PDF activas
                      </span>
                    )}
                    {f.hasAgenda && (
                      <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-emerald-50 dark:bg-emerald-900/20 text-emerald-700 dark:text-emerald-300 text-xs font-bold">
                        <Calendar className="w-3.5 h-3.5" /> Agenda activa
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={handleSaveCommercialTools}
                    disabled={saving}
                    className="w-full py-4 rounded-2xl bg-[#1877F2] hover:bg-blue-600 text-white text-sm font-black shadow-lg shadow-blue-500/20 disabled:opacity-40 inline-flex items-center justify-center gap-2"
                  >
                    {saving && <Loader2 className="w-4 h-4 animate-spin" />}
                    Confirmar y continuar <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              )}

              {/* PASO 7: PRIMER CLIENTE Y REGALOS */}
              {activeStep.id === 'first_lead' && (
                <div className="space-y-4">
                  <div className="space-y-3">
                    <input
                      type="text"
                      value={leadName}
                      onChange={(e) => setLeadName(e.target.value)}
                      placeholder="Nombre de tu primer cliente"
                      className="w-full px-4 py-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800 border-2 border-transparent focus:border-[#1877F2] text-sm font-bold outline-none"
                    />
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <input
                        type="tel"
                        value={leadPhone}
                        onChange={(e) => setLeadPhone(e.target.value)}
                        placeholder="Teléfono / WhatsApp"
                        className="w-full px-4 py-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800 border-2 border-transparent focus:border-[#1877F2] text-sm font-bold outline-none"
                      />
                      <input
                        type="text"
                        value={leadInterest}
                        onChange={(e) => setLeadInterest(e.target.value)}
                        placeholder="¿Qué le interesa?"
                        className="w-full px-4 py-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800 border-2 border-transparent focus:border-[#1877F2] text-sm font-bold outline-none"
                      />
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCreateFirstLead(false)}
                    disabled={saving || !leadName.trim()}
                    className="w-full py-4 rounded-2xl bg-[#1877F2] hover:bg-blue-600 text-white text-sm font-black shadow-lg shadow-blue-500/20 disabled:opacity-40 inline-flex items-center justify-center gap-2"
                  >
                    {saving && <Loader2 className="w-4 h-4 animate-spin" />}
                    Agregar cliente y continuar <ArrowRight className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleCreateFirstLead(true)}
                    disabled={saving}
                    className="w-full py-3 rounded-2xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-black transition-all"
                  >
                    Usar cliente de prueba en 1 clic
                  </button>
                  <div className="flex flex-wrap items-center justify-center gap-3 pt-1 text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
                    <span className="inline-flex items-center gap-1"><CheckSquare className="w-3.5 h-3.5" /> Mis Tareas incluidas</span>
                    <span className="inline-flex items-center gap-1"><Package className="w-3.5 h-3.5" /> Paquetes incluidos</span>
                  </div>
                </div>
              )}

              {/* PASO 8: EQUIPO (ÚLTIMO PASO -> BIENVENIDA + ENTRADA AUTOMÁTICA) */}
              {activeStep.id === 'team' && (
                <div className="space-y-4">
                  <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/70 flex items-center gap-3">
                    <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0" />
                    <p className="text-sm font-bold text-slate-800 dark:text-slate-100">
                      Actualmente hay {teamCount} {teamCount === 1 ? 'persona' : 'personas'} en tu equipo.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleFinishSolo}
                    disabled={saving}
                    className="w-full py-4 rounded-2xl bg-emerald-500 hover:bg-emerald-600 text-white text-sm font-black shadow-lg shadow-emerald-500/25 inline-flex items-center justify-center gap-2 transition-all disabled:opacity-50"
                  >
                    {saving && <Loader2 className="w-4 h-4 animate-spin" />}
                    Trabajo solo por ahora — Finalizar y entrar <ArrowRight className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={handleGoInviteTeam}
                    disabled={saving}
                    className="w-full py-3.5 rounded-2xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-black hover:opacity-90 transition-all disabled:opacity-50"
                  >
                    Finalizar e invitar a mis asesores →
                  </button>
                </div>
              )}

              {/* Navegación minimalista entre páginas */}
              <div className="flex items-center justify-between pt-4 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => goTo(Math.max(0, activeIdx - 1))}
                  disabled={activeIdx === 0 || saving}
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 disabled:opacity-0 disabled:pointer-events-none transition-colors"
                >
                  <ArrowLeft className="w-3.5 h-3.5" /> Anterior
                </button>
                <div className="flex items-center gap-1.5" aria-hidden="true">
                  {plan.steps.map((s, i) => (
                    <span
                      key={s.id}
                      className={`h-1.5 rounded-full transition-all ${
                        i === activeIdx
                          ? 'w-6 bg-[#1877F2]'
                          : s.isComplete
                            ? 'w-1.5 bg-emerald-400'
                            : 'w-1.5 bg-slate-200 dark:bg-slate-700'
                      }`}
                    />
                  ))}
                </div>
                {activeIdx < plan.steps.length - 1 ? (
                  <button
                    type="button"
                    onClick={() => goTo(activeIdx + 1)}
                    disabled={saving}
                    className="text-xs font-bold text-slate-400 hover:text-[#1877F2] transition-colors"
                  >
                    Omitir →
                  </button>
                ) : (
                  <span className="w-14" />
                )}
              </div>
            </motion.div>
          </AnimatePresence>
        </div>
      </main>
    </div>
  );
  return typeof document !== 'undefined' ? createPortal(wizardNode, document.body) : wizardNode;
};
