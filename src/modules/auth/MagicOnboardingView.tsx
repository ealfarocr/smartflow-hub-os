import { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Building2, Briefcase, ArrowRight,
  Rocket, Sparkles, Loader2, MessageCircle,
  Stethoscope, Home, ShoppingBag, Coffee, Laptop, Car, LayoutGrid
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { OnboardingService } from '@/services/OnboardingService';
import { slugifyTenantId } from '@/utils/slug';
import { detectCurrencyFromTimezone } from '@/utils/industryTemplates';
import {
  AGENT_TONE_PRESETS,
  AgentTone,
  buildFriendlyAgentKnowledge,
} from '@/modules/ai-agent/agentPromptBuilder';
import { useAuthStore } from '@/stores/authStore';
import { useUIStore } from '@/stores/uiStore';

const INDUSTRIES = [
  { id: 'salud', label: 'Salud / Clínicas', icon: Stethoscope, color: 'bg-emerald-500' },
  { id: 'inmobiliaria', label: 'Bienes Raíces', icon: Home, color: 'bg-blue-500' },
  { id: 'automotriz', label: 'Autos / Taller', icon: Car, color: 'bg-amber-500' },
  { id: 'ecommerce', label: 'Tienda / Ventas', icon: ShoppingBag, color: 'bg-pink-500' },
  { id: 'gastronomia', label: 'Restaurantes', icon: Coffee, color: 'bg-orange-500' },
  { id: 'servicios', label: 'Servicios', icon: Briefcase, color: 'bg-indigo-500' },
  { id: 'tecnologia', label: 'Tecnología', icon: Laptop, color: 'bg-slate-800' },
  { id: 'general', label: 'Otro negocio', icon: LayoutGrid, color: 'bg-cyan-600' },
];

export const MagicOnboardingView = () => {
  const { user, memberships } = useAuthStore();
  const { addToast } = useUIStore();
  const navigate = useNavigate();

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [businessName, setBusinessName] = useState('');
  const [selectedIndustry, setSelectedIndustry] = useState('servicios');
  const [whatYouSell, setWhatYouSell] = useState('');
  const [pricesAndHours, setPricesAndHours] = useState('');
  const [tone, setTone] = useState<AgentTone>('amigable');
  const [isCreating, setIsCreating] = useState(false);

  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (step === 1 && inputRef.current) {
      inputRef.current.focus();
    }
  }, [step]);

  useEffect(() => {
    if (memberships.length > 0 && step !== 3) {
      navigate('/dashboard', { replace: true });
    }
  }, [memberships, navigate, step]);

  const handleGoToStep2 = () => {
    if (!businessName.trim()) {
      addToast('Escribe el nombre de tu negocio para continuar.', 'warning');
      return;
    }
    setStep(2);
  };

  const handleCreateHub = async (skipInterview = false) => {
    setStep(3);
    setIsCreating(true);
    try {
      const industryLabel = INDUSTRIES.find((i) => i.id === selectedIndustry)?.label || 'General';
      let initialAgentKnowledge = '';
      let initialPromptOverrides = '';

      if (!skipInterview && (whatYouSell.trim() || pricesAndHours.trim())) {
        const built = buildFriendlyAgentKnowledge({
          businessName: businessName.trim(),
          industry: industryLabel,
          whatYouSell,
          pricesAndHours,
          tone,
        });
        initialAgentKnowledge = built.manualKnowledge;
        initialPromptOverrides = built.promptOverrides;
      }

      await OnboardingService.registerNewBusiness({
        businessName: businessName.trim(),
        tradeName: slugifyTenantId(businessName),
        email: user?.email || '',
        phone: '',
        industry: selectedIndustry,
        currency: detectCurrencyFromTimezone(),
        selectedFeatures: ['hasCrm', 'hasTasks', 'hasPackages'],
        initialAgentKnowledge,
        initialPromptOverrides,
      });
    } catch (error) {
      console.error(error);
      addToast('Hubo un detalle al crear tu Hub. Reintenta.', 'error');
      setStep(1);
    } finally {
      setIsCreating(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-2xl bg-white dark:bg-slate-900 rounded-[2.5rem] shadow-2xl border border-slate-100 dark:border-slate-800 overflow-hidden">
        {/* Barra de progreso simple */}
        <div className="px-8 pt-6 flex items-center gap-2">
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              className={`h-1.5 flex-1 rounded-full transition-all ${
                n <= step ? 'bg-[#1877F2]' : 'bg-slate-100 dark:bg-slate-800'
              }`}
            />
          ))}
        </div>

        <AnimatePresence mode="wait">
          {/* PASO 1: Nombre + Industria */}
          {step === 1 && (
            <motion.div
              key="step1"
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -16 }}
              className="p-8 sm:p-12 space-y-8"
            >
              <div className="space-y-3">
                <div className="w-12 h-12 bg-[#1877F2] rounded-2xl flex items-center justify-center text-white shadow-lg shadow-blue-500/20">
                  <Building2 className="w-6 h-6" />
                </div>
                <h1 className="text-3xl font-black text-slate-900 dark:text-white leading-tight">
                  ¡Hola! Cuéntanos de tu <span className="text-[#1877F2]">negocio</span>
                </h1>
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  En menos de 1 minuto dejamos tu CRM y tu asistente listos para empezar.
                </p>
              </div>

              <div className="space-y-2">
                <label className="text-xs font-black text-slate-400 uppercase tracking-widest">Nombre de tu negocio</label>
                <input
                  ref={inputRef}
                  type="text"
                  value={businessName}
                  onChange={(e) => setBusinessName(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleGoToStep2()}
                  placeholder="Ej: Clínica Sonrisa, Café Central..."
                  className="w-full bg-slate-50 dark:bg-slate-950 border-2 border-slate-200 dark:border-slate-800 focus:border-[#1877F2] rounded-2xl px-5 py-4 text-lg font-bold text-slate-900 dark:text-white outline-none transition-all"
                />
              </div>

              <div className="space-y-3">
                <label className="text-xs font-black text-slate-400 uppercase tracking-widest">¿A qué te dedicas?</label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  {INDUSTRIES.map((ind) => (
                    <button
                      key={ind.id}
                      type="button"
                      onClick={() => setSelectedIndustry(ind.id)}
                      className={`p-3.5 rounded-2xl border-2 transition-all text-left flex flex-col gap-2.5 ${
                        selectedIndustry === ind.id
                          ? 'border-[#1877F2] bg-blue-50/60 dark:bg-blue-950/30'
                          : 'border-slate-100 dark:border-slate-800 hover:border-slate-300'
                      }`}
                    >
                      <div className={`w-9 h-9 rounded-xl flex items-center justify-center text-white ${ind.color}`}>
                        <ind.icon className="w-4 h-4" />
                      </div>
                      <span className="text-xs font-bold text-slate-800 dark:text-slate-100 leading-tight">
                        {ind.label}
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="button"
                onClick={handleGoToStep2}
                disabled={!businessName.trim()}
                className="w-full bg-[#1877F2] hover:bg-blue-600 disabled:opacity-40 text-white py-4 rounded-2xl font-black text-sm uppercase tracking-wider flex items-center justify-center gap-2 transition-all"
              >
                Continuar <ArrowRight className="w-4 h-4" />
              </button>
            </motion.div>
          )}

          {/* PASO 2: Entrevistador rápido del Agente IA (opcional) */}
          {step === 2 && (
            <motion.div
              key="step2"
              initial={{ opacity: 0, x: 24 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -24 }}
              className="p-8 sm:p-12 space-y-6"
            >
              <div className="space-y-2">
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="text-xs font-bold text-slate-400 hover:text-[#1877F2] flex items-center gap-1"
                >
                  <ArrowRight className="w-3.5 h-3.5 rotate-180" /> Volver
                </button>
                <div className="flex items-center gap-2.5">
                  <Sparkles className="w-6 h-6 text-[#1877F2]" />
                  <h2 className="text-2xl font-black text-slate-900 dark:text-white">
                    Entrena tu asistente en 20 segundos
                  </h2>
                </div>
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  Opcional: cuéntale con tus palabras qué haces. Podrás editarlo cuando quieras.
                </p>
              </div>

              <div className="space-y-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-600 dark:text-slate-300">¿Qué vendes o qué servicios ofreces?</label>
                  <textarea
                    value={whatYouSell}
                    onChange={(e) => setWhatYouSell(e.target.value)}
                    rows={3}
                    placeholder="Ej: Limpiezas dentales, blanqueamiento, ortodoncia y urgencias."
                    className="w-full bg-slate-50 dark:bg-slate-950 border-2 border-slate-200 dark:border-slate-800 focus:border-[#1877F2] rounded-2xl px-4 py-3 text-sm outline-none resize-none"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-600 dark:text-slate-300">¿Precios aproximados y horario?</label>
                  <textarea
                    value={pricesAndHours}
                    onChange={(e) => setPricesAndHours(e.target.value)}
                    rows={2}
                    placeholder="Ej: Limpieza $45. Lunes a sábado de 8am a 6pm."
                    className="w-full bg-slate-50 dark:bg-slate-950 border-2 border-slate-200 dark:border-slate-800 focus:border-[#1877F2] rounded-2xl px-4 py-3 text-sm outline-none resize-none"
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-xs font-bold text-slate-600 dark:text-slate-300">¿Cómo quieres que le hable a tus clientes?</label>
                  <div className="grid grid-cols-2 gap-2.5">
                    {AGENT_TONE_PRESETS.map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => setTone(preset.id)}
                        className={`p-3 rounded-2xl border-2 text-left transition-all ${
                          tone === preset.id
                            ? 'border-[#1877F2] bg-blue-50/60 dark:bg-blue-950/30'
                            : 'border-slate-100 dark:border-slate-800 hover:border-slate-300'
                        }`}
                      >
                        <div className="text-sm font-black text-slate-900 dark:text-white">
                          {preset.emoji} {preset.label}
                        </div>
                        <p className="text-[11px] text-slate-500 mt-0.5 leading-snug">{preset.desc}</p>
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => handleCreateHub(true)}
                  className="sm:flex-1 py-4 rounded-2xl border-2 border-slate-200 dark:border-slate-700 text-xs font-black uppercase tracking-wider text-slate-500 hover:text-slate-800 dark:hover:text-white transition-all"
                >
                  Saltar por ahora
                </button>
                <button
                  type="button"
                  onClick={() => handleCreateHub(false)}
                  className="sm:flex-[2] bg-[#1877F2] hover:bg-blue-600 text-white py-4 rounded-2xl font-black text-sm uppercase tracking-wider flex items-center justify-center gap-2 transition-all shadow-lg shadow-blue-500/20"
                >
                  Crear mi Hub <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </motion.div>
          )}

          {/* PASO 3: Creación real y "¡Tu Hub está listo!" */}
          {step === 3 && (
            <motion.div
              key="step3"
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              className="p-10 sm:p-14 text-center space-y-8"
            >
              {isCreating ? (
                <div className="py-10 flex flex-col items-center gap-5">
                  <Loader2 className="w-12 h-12 text-[#1877F2] animate-spin" />
                  <div className="space-y-1">
                    <h2 className="text-xl font-black text-slate-900 dark:text-white">Creando {businessName}...</h2>
                    <p className="text-sm text-slate-400">Preparando tu pipeline, moneda y configuración inicial.</p>
                  </div>
                </div>
              ) : (
                <>
                  <div className="flex flex-col items-center gap-4">
                    <div className="w-20 h-20 bg-emerald-500 rounded-3xl flex items-center justify-center text-white shadow-xl shadow-emerald-500/30">
                      <Rocket className="w-10 h-10" />
                    </div>
                    <div className="space-y-1.5">
                      <h1 className="text-3xl font-black text-slate-900 dark:text-white">
                        ¡Tu Hub está listo!
                      </h1>
                      <p className="text-sm text-slate-500 dark:text-slate-400">
                        <strong>{businessName}</strong> ya tiene su CRM configurado y listo para usar.
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-col gap-3">
                    <button
                      type="button"
                      onClick={() => { window.location.href = '/dashboard'; }}
                      className="w-full bg-[#1877F2] hover:bg-blue-600 text-white py-4 rounded-2xl font-black text-sm uppercase tracking-wider flex items-center justify-center gap-2 shadow-lg shadow-blue-500/20"
                    >
                      Entrar a mi Hub <ArrowRight className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => { window.location.href = '/integraciones'; }}
                      className="w-full bg-emerald-50 hover:bg-emerald-100 text-emerald-700 py-4 rounded-2xl font-black text-sm flex items-center justify-center gap-2 border border-emerald-200 transition-all"
                    >
                      <MessageCircle className="w-4 h-4" /> Conectar mi WhatsApp ahora
                    </button>
                  </div>
                </>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
};
