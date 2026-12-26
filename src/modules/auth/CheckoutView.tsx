import { useState, useEffect } from 'react';
import {
  Check, ChevronLeft, ShieldCheck, Rocket, ArrowRight,
  Lock, Zap, Building2, Briefcase, AlertCircle, CheckCircle2, ChevronDown, ChevronUp
} from 'lucide-react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { getFunctions, httpsCallable } from 'firebase/functions';
import { auth } from '@/lib/firebase';
import { AuthService } from '@/services/AuthService';
import { OnboardingService } from '../../services/OnboardingService';
import { slugifyTenantId } from '@/utils/slug';
import { detectCurrencyFromTimezone, INDUSTRY_TEMPLATES } from '@/utils/industryTemplates';
import { PayPalScriptProvider, PayPalButtons } from "@paypal/react-paypal-js";
import {
  CHECKOUT_TOOLS,
  PACK_CONFIG,
  PRICE_CAP_USD,
  calculateCheckoutTotal,
  parseToolsParam,
} from './checkoutPricing';

export const CheckoutView = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const packParam = searchParams.get('pack') ?? '';
  const codeParam = searchParams.get('code') ?? '';
  const toolsParam = searchParams.get('tools');
  const packConfig = PACK_CONFIG[packParam] ?? null;
  const [ignorePackMode, setIgnorePackMode] = useState(false);
  const isPackMode = !!packConfig && !ignorePackMode;

  const CHECKOUT_STORAGE_KEY = 'sf_checkout_selected_tools';
  const [currentStep, setCurrentStep] = useState(0);
  const [selectedTools, setSelectedTools] = useState<string[]>(() => {
    if (packConfig) return packConfig.tools;
    const fromUrl = parseToolsParam(toolsParam);
    if (fromUrl.length > 0) return fromUrl;
    try {
      const saved = sessionStorage.getItem(CHECKOUT_STORAGE_KEY);
      if (saved) return parseToolsParam(saved);
    } catch {
      // ignorar si sessionStorage no está disponible
    }
    return [];
  });

  useEffect(() => {
    if (packConfig) {
      setSelectedTools(packConfig.tools);
    }
  }, [packConfig]);

  useEffect(() => {
    try {
      if (selectedTools.length > 0) {
        sessionStorage.setItem(CHECKOUT_STORAGE_KEY, selectedTools.join(','));
      } else {
        sessionStorage.removeItem(CHECKOUT_STORAGE_KEY);
      }
    } catch {
      // ignorar si sessionStorage no está disponible
    }
  }, [selectedTools]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [paymentSuccess, setPaymentSuccess] = useState(false);
  const [error, setError] = useState('');
  const [legalAccepted, setLegalAccepted] = useState(false);
  const [googleUser, setGoogleUser] = useState<{ uid: string; email: string } | null>(() => {
    const u = auth.currentUser;
    return u?.email ? { uid: u.uid, email: u.email } : null;
  });
  const [isGoogleLoading, setIsGoogleLoading] = useState(false);
  const [showOptionalDetails, setShowOptionalDetails] = useState(false);
  const [promoInput, setPromoInput] = useState(codeParam);

  const [formData, setFormData] = useState({
    businessName: '',
    tradeName: '',
    industry: 'servicios',
    whatsapp: '',
    adminEmail: auth.currentUser?.email || '',
    password: '',
    currency: detectCurrencyFromTimezone()
  });

  const steps = [{ title: 'Tu Negocio' }, { title: 'Herramientas' }, { title: 'Confirmar' }];

  const toggleTool = (key: string) =>
    setSelectedTools(prev => prev.includes(key) ? prev.filter(k => k !== key) : [...prev, key]);

  const visibleSelectedCount = selectedTools.filter((k) => CHECKOUT_TOOLS.some((t) => t.key === k)).length;

  const pricing = calculateCheckoutTotal({
    selectedTools,
    packKey: packParam || null,
    promoCode: promoInput || codeParam || null,
    ignorePackMode,
  });
  const totalRaw = pricing.rawTotal;
  const total = pricing.cappedTotal;
  const isCapped = pricing.isCapped;
  const effectiveTotal = pricing.finalTotal;
  const appliedPromoCode = pricing.appliedPromoCode;

  const slugify = slugifyTenantId;

  const handleBusinessNameChange = (value: string) => {
    const auto = slugify(value);
    setFormData(prev => ({
      ...prev,
      businessName: value,
      tradeName: prev.tradeName === '' || prev.tradeName === slugify(prev.businessName) ? auto : prev.tradeName
    }));
  };

  const handleGoogleSignup = async () => {
    setError('');
    setIsGoogleLoading(true);
    try {
      const user = await AuthService.loginWithGoogle();
      if (user?.email) {
        setGoogleUser({ uid: user.uid, email: user.email });
        setFormData(prev => ({ ...prev, adminEmail: user.email || '', password: '' }));
      }
    } catch (err: any) {
      if (err?.code === 'auth/popup-closed-by-user') return;
      setError('No se pudo conectar con Google. Puedes continuar con tu correo.');
    } finally {
      setIsGoogleLoading(false);
    }
  };

  const handleSwitchGoogleAccount = async () => {
    await AuthService.logout().catch(() => {});
    setGoogleUser(null);
    setFormData(prev => ({ ...prev, adminEmail: '', password: '' }));
  };

  const handleNext = async () => {
    setError('');
    if (currentStep === 0) {
      if (!formData.businessName.trim()) {
        setError('Escribe el nombre de tu negocio para continuar.');
        return;
      }
      if (!googleUser) {
        if (!formData.adminEmail.trim() || !formData.password) {
          setError('Usa Google en 1 clic o ingresa tu correo y contraseña.');
          return;
        }
        if (formData.password.length < 6) {
          setError('La contraseña debe tener al menos 6 caracteres.');
          return;
        }
      }
      const autoTradeName = formData.tradeName || slugify(formData.businessName);
      setFormData(prev => ({ ...prev, tradeName: autoTradeName }));
    }
    if (currentStep < steps.length - 1) {
      const nextStep = (currentStep === 0 && isPackMode) ? 2 : currentStep + 1;
      if (currentStep === 0) (window as any).fbq?.('track', 'Lead');
      setCurrentStep(nextStep);
      window.scrollTo(0, 0);
    } else if (effectiveTotal === 0 || paymentSuccess) {
      handleFinalize();
    }
  };

  const handleFinalize = async () => {
    try {
      setIsSubmitting(true);
      setError('');
      const tradeName = formData.tradeName || slugify(formData.businessName);
      const activeUser = auth.currentUser;
      const useActiveGoogleSession = Boolean(googleUser && activeUser);

      await OnboardingService.registerNewBusiness({
        businessName: formData.businessName.trim(),
        tradeName,
        email: useActiveGoogleSession ? (activeUser?.email || formData.adminEmail) : formData.adminEmail.trim(),
        ...(useActiveGoogleSession ? {} : { password: formData.password }),
        phone: formData.whatsapp.trim(),
        industry: formData.industry,
        currency: formData.currency,
        selectedFeatures: selectedTools,
        billingSummary: {
          finalTotal: effectiveTotal,
          packKey: isPackMode ? packParam : null,
          promoCode: appliedPromoCode,
        },
      });
      (window as any).fbq?.('track', 'CompleteRegistration');
      try {
        sessionStorage.removeItem(CHECKOUT_STORAGE_KEY);
      } catch {
        // ignorar
      }
      setTimeout(() => { window.location.href = '/dashboard'; }, 1200);
    } catch (err: any) {
      setError(err.message || 'Hubo un error al crear tu cuenta.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const inp = "w-full bg-[#F0F5FF] border-2 border-transparent focus:border-[#1877F2] rounded-2xl outline-none transition-all text-sm font-semibold text-slate-900 py-4 px-6";
  const inpIcon = "w-full pl-12 pr-4 bg-[#F0F5FF] border-2 border-transparent focus:border-[#1877F2] rounded-2xl outline-none transition-all text-sm font-semibold text-slate-900 py-4";
  const lbl = "text-[10px] font-black text-slate-400 uppercase tracking-widest";

  return (
    <PayPalScriptProvider options={{ clientId: import.meta.env.VITE_PAYPAL_CLIENT_ID || '' }}>
      <div className="min-h-screen bg-[#EEF4FF] flex flex-col">

        {/* Nav */}
        <nav className="h-16 bg-white border-b border-blue-50 px-6 flex items-center justify-between sticky top-0 z-50 shadow-sm">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 bg-[#1877F2] rounded-lg flex items-center justify-center shadow-md shadow-[#1877F2]/30">
              <Zap className="w-5 h-5 text-white fill-current" />
            </div>
            <span className="font-black text-xl tracking-tight text-slate-900">
              SmartFlow <span className="text-[#1877F2]">Hub OS</span>
            </span>
          </div>
          <div className="hidden md:flex items-center gap-1 bg-[#F0F5FF] p-1 rounded-full">
            {steps.map((s, idx) => {
              const isDone = idx < currentStep || (isPackMode && idx === 1 && currentStep === 2);
              return (
              <div key={idx} className={`px-4 py-1.5 rounded-full text-[10px] font-black uppercase transition-all flex items-center gap-2 ${
                idx === currentStep ? 'bg-white text-[#1877F2] shadow-sm'
                  : isDone ? 'text-emerald-500' : 'text-slate-400'
              }`}>
                {isDone ? <Check className="w-3 h-3" /> : <span>{idx + 1}</span>}
                {s.title}
              </div>
              );
            })}
          </div>
          <div className="md:hidden px-3 py-1 rounded-full bg-[#F0F5FF] text-[10px] font-black text-[#1877F2] uppercase tracking-wider">
            Paso {currentStep + 1} de {steps.length} · {steps[currentStep].title}
          </div>
          <a
            href="mailto:soporte@mail.smartflow-suite.com?subject=Ayuda%20Registro%20SmartFlow%20Hub"
            className="text-xs font-bold text-slate-400 hover:text-[#1877F2] transition-colors"
          >
            AYUDA
          </a>
        </nav>

        <main className="flex-1 flex items-center justify-center p-4 md:p-8">
          <div className="w-full max-w-5xl bg-white rounded-[2rem] shadow-2xl shadow-blue-100/50 border border-blue-50 flex overflow-hidden" style={{ minHeight: 560 }}>

            {/* Sidebar azul */}
            <div className="w-64 bg-[#1877F2] p-8 hidden lg:flex flex-col justify-between flex-shrink-0">
              <div>
                <p className="text-[10px] font-black text-white/50 uppercase tracking-widest mb-8">Beneficios Hub</p>
                <div className="space-y-7">
                  {[
                    { title: 'CRM Vitalicio', desc: 'Sin límites desde el inicio.', icon: ShieldCheck },
                    { title: 'Escalabilidad', desc: 'Activa lo que necesitas.', icon: Rocket },
                    { title: 'Soporte', desc: 'Expertos a tu lado.', icon: Briefcase }
                  ].map((b, i) => (
                    <div key={i} className="flex gap-3">
                      <div className="w-9 h-9 rounded-xl bg-white/15 flex items-center justify-center text-white flex-shrink-0">
                        <b.icon className="w-4 h-4" />
                      </div>
                      <div>
                        <p className="text-sm font-bold text-white leading-tight">{b.title}</p>
                        <p className="text-xs text-white/55 mt-0.5">{b.desc}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
              <div className="space-y-4">
                <div className="bg-white/10 border border-white/20 p-4 rounded-2xl space-y-2.5">
                  <div className="flex items-center justify-between text-white">
                    <span className="text-[9px] font-black uppercase tracking-wider text-white/75">Tu plan en curso</span>
                    <span className="text-xs font-black">
                      {effectiveTotal === 0 ? 'GRATIS' : `$${effectiveTotal}/mes`}
                    </span>
                  </div>
                  <div className="space-y-1 text-[11px] text-white/85">
                    <div className="flex items-center justify-between">
                      <span>✓ CRM Base</span>
                      <span className="text-emerald-300 font-bold">$0</span>
                    </div>
                    {selectedTools.map((key) => {
                      const t = CHECKOUT_TOOLS.find((item) => item.key === key);
                      return t ? (
                        <div key={key} className="flex items-center justify-between gap-2">
                          <span className="truncate">{t.emoji} {t.label}</span>
                          <span className="font-bold text-white/75">${t.price}</span>
                        </div>
                      ) : null;
                    })}
                  </div>
                  {isCapped && (
                    <p className="text-[10px] font-black text-emerald-300 pt-1 border-t border-white/15">
                      Tope máximo ${PRICE_CAP_USD}/mes aplicado
                    </p>
                  )}
                </div>
                <div className="bg-white/10 border border-white/20 p-4 rounded-2xl">
                  <div className="flex items-center gap-2 text-white/80 mb-1">
                    <ShieldCheck className="w-3.5 h-3.5" />
                    <span className="text-[9px] font-black uppercase tracking-wider">Pago Seguro</span>
                  </div>
                  <p className="text-[10px] text-white/50 leading-relaxed">Encriptación AES-256 de grado bancario.</p>
                </div>
              </div>
            </div>

            {/* Contenido */}
            <div className="flex-1 flex flex-col min-w-0">
              <div className="flex-1 overflow-y-auto p-8 md:p-12">

                {error && (
                  <div className="mb-6 p-4 bg-red-50 border border-red-100 rounded-2xl flex items-center gap-3 text-red-600 text-sm">
                    <AlertCircle className="w-5 h-5 flex-shrink-0" />
                    <p className="font-semibold">{error}</p>
                  </div>
                )}


                {/* STEP 0: Datos del negocio (simplificado) */}
                {currentStep === 0 && (
                  <div className="space-y-6">
                    <div>
                      <h2 className="text-3xl font-black text-slate-900 mb-2">
                        {effectiveTotal > 0 ? 'Crea tu cuenta para activar tu plan' : 'Crea tu Hub en 1 minuto'}
                      </h2>
                      <p className="text-slate-400 text-sm">
                        {effectiveTotal > 0
                          ? 'Guardamos tu selección de herramientas. En el siguiente paso podrás sumar más, pagar y pasar directo a la instalación.'
                          : 'Sin configuraciones técnicas. Solo dinos cómo se llama tu negocio.'}
                      </p>
                    </div>

                    {selectedTools.length > 0 && (
                      <div className="flex flex-wrap items-center justify-between gap-3 bg-[#EEF4FF] border border-[#1877F2]/20 rounded-2xl px-5 py-3.5">
                        <div className="min-w-0">
                          <p className="text-[10px] font-black text-[#1877F2] uppercase tracking-wider">
                            Recordamos tu selección desde la web · ${effectiveTotal}/mes
                          </p>
                          <p className="text-xs font-bold text-slate-700 truncate mt-0.5">
                            CRM Base + {selectedTools
                              .map((key) => CHECKOUT_TOOLS.find((t) => t.key === key)?.label)
                              .filter(Boolean)
                              .join(' · ')}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => { setIgnorePackMode(true); setCurrentStep(1); window.scrollTo(0, 0); }}
                          className="text-xs font-black text-[#1877F2] hover:underline whitespace-nowrap shrink-0"
                        >
                          Editar o sumar más →
                        </button>
                      </div>
                    )}

                    {/* Google 1-click */}
                    {googleUser ? (
                      <div className="flex items-center justify-between gap-3 bg-emerald-50 border border-emerald-200 rounded-2xl px-5 py-4">
                        <div className="flex items-center gap-3 min-w-0">
                          <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                          <div className="min-w-0">
                            <p className="text-xs font-black text-emerald-800 uppercase tracking-wider">Cuenta conectada</p>
                            <p className="text-sm font-bold text-slate-800 truncate">{googleUser.email}</p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={handleSwitchGoogleAccount}
                          className="text-xs font-bold text-emerald-700 hover:underline shrink-0"
                        >
                          Cambiar cuenta
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={handleGoogleSignup}
                        disabled={isGoogleLoading}
                        className="w-full flex items-center justify-center gap-3 px-6 py-4 bg-white border-2 border-slate-200 hover:border-[#1877F2] rounded-2xl shadow-sm hover:shadow-md transition-all disabled:opacity-60"
                      >
                        <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                          <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4"/>
                          <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
                          <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z" fill="#FBBC05"/>
                          <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/>
                        </svg>
                        <span className="text-sm font-black text-slate-800">
                          {isGoogleLoading ? 'Conectando con Google...' : 'Continuar con Google en 1 clic'}
                        </span>
                      </button>
                    )}

                    {/* Campos esenciales */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                      <div className="space-y-1.5">
                        <label className={lbl}>Nombre de tu Negocio *</label>
                        <div className="relative">
                          <Building2 className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-300" />
                          <input type="text" placeholder="Ej: Clínica Sonrisa, Café Central..." className={inpIcon}
                            value={formData.businessName} onChange={(e) => handleBusinessNameChange(e.target.value)} />
                        </div>
                      </div>
                      <div className="space-y-1.5">
                        <label className={lbl}>¿A qué te dedicas?</label>
                        <select
                          className={inp}
                          value={formData.industry}
                          onChange={(e) => setFormData({ ...formData, industry: e.target.value })}
                        >
                          {Object.values(INDUSTRY_TEMPLATES).map((tpl) => (
                            <option key={tpl.id} value={tpl.id}>{tpl.label}</option>
                          ))}
                        </select>
                      </div>
                    </div>

                    {/* Correo / contraseña solo si no conectó con Google */}
                    {!googleUser && (
                      <>
                        <div className="relative">
                          <div className="absolute inset-0 flex items-center">
                            <div className="w-full border-t border-slate-100" />
                          </div>
                          <div className="relative flex justify-center text-[10px] font-black uppercase tracking-widest">
                            <span className="px-3 bg-white text-slate-400">o crea tu cuenta con correo</span>
                          </div>
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                          <div className="space-y-1.5">
                            <label className={lbl}>Tu Correo *</label>
                            <input type="email" placeholder="tu@negocio.com" className={inp}
                              value={formData.adminEmail} onChange={(e) => setFormData({ ...formData, adminEmail: e.target.value })} />
                          </div>
                          <div className="space-y-1.5">
                            <label className={lbl}>Contraseña *</label>
                            <div className="relative">
                              <Lock className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-300" />
                              <input type="password" placeholder="Mínimo 6 caracteres" className={inpIcon}
                                value={formData.password} onChange={(e) => setFormData({ ...formData, password: e.target.value })} />
                            </div>
                          </div>
                        </div>
                      </>
                    )}

                    {/* Opciones secundarias colapsadas */}
                    <div className="pt-1">
                      <button
                        type="button"
                        onClick={() => setShowOptionalDetails(v => !v)}
                        className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-400 hover:text-[#1877F2] transition-colors"
                      >
                        {showOptionalDetails ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                        Cambiar moneda ({formData.currency}) / Teléfono opcional
                      </button>
                      {showOptionalDetails && (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-5 mt-4 p-4 rounded-2xl bg-slate-50 border border-slate-100">
                          <div className="space-y-1.5">
                            <label className={lbl}>Moneda Principal</label>
                            <select
                              className={inp}
                              value={formData.currency || 'USD'}
                              onChange={(e) => setFormData({ ...formData, currency: e.target.value })}
                            >
                              <option value="USD">🇺🇸 USD - Dólar Estadounidense</option>
                              <option value="CRC">🇨🇷 CRC - Colón Costarricense</option>
                              <option value="MXN">🇲🇽 MXN - Peso Mexicano</option>
                              <option value="COP">🇨🇴 COP - Peso Colombiano</option>
                              <option value="PEN">🇵🇪 PEN - Sol Peruano</option>
                              <option value="CLP">🇨🇱 CLP - Peso Chileno</option>
                              <option value="ARS">🇦🇷 ARS - Peso Argentino</option>
                              <option value="GTQ">🇬🇹 GTQ - Quetzal Guatemalteco</option>
                              <option value="HNL">🇭🇳 HNL - Lempira Hondureña</option>
                              <option value="NIO">🇳🇮 NIO - Córdoba Nicaragüense</option>
                              <option value="DOP">🇩🇴 DOP - Peso Dominicano</option>
                              <option value="EUR">🇪🇺 EUR - Euro</option>
                            </select>
                          </div>
                          <div className="space-y-1.5">
                            <label className={lbl}>WhatsApp del negocio (opcional)</label>
                            <input type="tel" placeholder="+506 8888 8888" className={inp}
                              value={formData.whatsapp} onChange={(e) => setFormData({ ...formData, whatsapp: e.target.value })} />
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* STEP 1: Herramientas */}
                {currentStep === 1 && (
                  <div className="space-y-6">
                    <div className="flex items-start justify-between gap-4">
                      <div>
                        <h2 className="text-3xl font-black text-slate-900 mb-1">Revisa o suma más herramientas</h2>
                        <p className="text-slate-400 text-sm">
                          CRM Base incluido gratis · {visibleSelectedCount} de {CHECKOUT_TOOLS.length} módulos activos.
                        </p>
                      </div>
                      {total > 0 && (
                        <div className="text-right flex-shrink-0 bg-[#EEF4FF] px-4 py-3 rounded-2xl border border-[#1877F2]/15">
                          <p className="text-[9px] font-black text-[#1877F2] uppercase tracking-widest">Total mensual</p>
                          <p className="text-2xl font-black text-slate-900">
                            ${total.toLocaleString()}
                            <span className="text-xs text-slate-400 ml-1">USD</span>
                          </p>
                          {formData.currency === 'CRC' && (
                            <p className="text-[10px] font-bold text-slate-400">
                              ~₡{(total * 520).toLocaleString()} CRC ref.
                            </p>
                          )}
                        </div>
                      )}
                    </div>

                    {selectedTools.length < CHECKOUT_TOOLS.length && (
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-2xl bg-gradient-to-r from-[#1877F2]/10 via-sky-50 to-emerald-50 border border-[#1877F2]/20">
                        <div>
                          <p className="text-xs font-black text-slate-900">
                            🚀 Activar Plan Buffet Completo — Tope máximo ${PRICE_CAP_USD}/mes
                          </p>
                          <p className="text-[11px] font-semibold text-slate-600 mt-0.5">
                            Lleva las {CHECKOUT_TOOLS.length} herramientas por solo +${Math.max(0, PRICE_CAP_USD - total)}/mes más sobre tu selección actual.
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setIgnorePackMode(true);
                            setSelectedTools(CHECKOUT_TOOLS.map((t) => t.key));
                          }}
                          className="px-4 py-2.5 rounded-xl bg-[#1877F2] hover:bg-[#1565D8] text-white text-xs font-black whitespace-nowrap shadow-sm transition-all"
                        >
                          Agregar todo (${PRICE_CAP_USD}/m)
                        </button>
                      </div>
                    )}

                    <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                      {/* SLOT 1: CRM Base (Siempre Incluido) */}
                      <div className="relative group p-4 rounded-3xl border-2 border-emerald-100 bg-emerald-50/30 flex flex-col items-center text-center transition-all h-full min-h-[140px]">
                        <div className="w-10 h-10 bg-emerald-500 rounded-xl flex items-center justify-center text-white shadow-lg mb-3">
                          <Rocket className="w-5 h-5" />
                        </div>
                        <p className="text-[10px] font-black text-emerald-800 uppercase tracking-tight">CRM Base</p>
                        <p className="text-[8px] text-emerald-600 font-bold mt-1 leading-tight px-1">Núcleo Central</p>
                        <div className="mt-auto pt-2">
                          <span className="text-[9px] font-black text-emerald-500 uppercase tracking-widest">Incluido</span>
                        </div>
                      </div>

                      {/* SLOTS 2-8: Herramientas Seleccionables */}
                      {CHECKOUT_TOOLS.map((tool) => {
                        const active = selectedTools.includes(tool.key);
                        return (
                          <button
                            key={tool.id}
                            onClick={() => toggleTool(tool.key)}
                            className={`relative group p-4 rounded-3xl border-2 transition-all flex flex-col items-center text-center min-h-[140px] ${
                              active
                                ? 'border-[#1877F2] bg-[#EEF4FF]/50 ring-4 ring-[#1877F2]/5'
                                : 'bg-white border-slate-100 hover:border-[#1877F2]/40 opacity-70 grayscale hover:grayscale-0'
                            }`}
                          >
                            <div className="text-2xl mb-2 transition-transform duration-300 group-hover:scale-110">
                              {tool.emoji}
                            </div>
                            <p className={`text-[10px] font-black uppercase tracking-tight leading-none ${active ? 'text-[#1877F2]' : 'text-slate-900'}`}>
                              {tool.label}
                            </p>
                              <div className="mt-auto pt-2 flex flex-col items-center">
                                <span className={`text-[9px] font-black uppercase tracking-widest ${active ? 'text-[#1877F2]' : 'text-slate-500'}`}>
                                  {active ? '✓ Seleccionado' : `$${tool.price}/m`}
                                </span>
                                {active && (
                                  <span className="text-[9px] font-bold text-slate-400 mt-0.5">${tool.price}/m</span>
                                )}
                                {active && (
                                  <div className="absolute top-2 right-2 w-4 h-4 bg-[#1877F2] rounded-full flex items-center justify-center shadow-lg">
                                    <Check className="w-2.5 h-2.5 text-white" />
                                  </div>
                                )}
                              </div>
                          </button>
                        );
                      })}
                    </div>

                    <div className="text-center pt-3 border-t border-slate-50">
                      <button
                        onClick={() => { setSelectedTools([]); setCurrentStep(2); window.scrollTo(0, 0); }}
                        className="text-sm text-slate-400 hover:text-[#1877F2] transition-colors font-semibold"
                      >
                        No, gracias — Comenzar solo con el CRM Gratis →
                      </button>
                    </div>
                  </div>
                )}

                {/* STEP 2: Confirmar / Checkout */}
                {currentStep === 2 && (
                  <div className="space-y-6">
                    {!isPackMode && (
                      <div>
                        <h2 className="text-3xl font-black text-slate-900 mb-2">
                          {effectiveTotal === 0 ? '¡Listo para empezar!' : '¡Un paso más!'}
                        </h2>
                        <p className="text-slate-400 text-sm">
                          {effectiveTotal === 0
                            ? 'Tu CRM está listo. Gratis, sin tarjeta, para siempre.'
                            : 'Revisa tu selección y completa el pago.'}
                        </p>
                      </div>
                    )}

                    {isPackMode && packConfig && (
                      <div className="bg-gradient-to-br from-[#1877F2] via-[#1565D8] to-[#0D47A1] rounded-3xl p-7 text-white shadow-2xl shadow-[#1877F2]/40 relative overflow-hidden">
                        {/* fondo decorativo */}
                        <div className="absolute -top-8 -right-8 w-40 h-40 bg-white/5 rounded-full" />
                        <div className="absolute -bottom-10 -left-10 w-52 h-52 bg-white/5 rounded-full" />

                        <div className="relative z-10">
                          <div className="flex items-center gap-3 mb-4 flex-wrap">
                            <span className="bg-yellow-400 text-yellow-900 text-[11px] font-black px-3 py-1 rounded-full uppercase tracking-wider">🔥 Oferta exclusiva</span>
                            <span className="text-white/70 text-[11px] font-bold">Solo en esta página · Solo una vez</span>
                          </div>

                          <div className="flex items-end justify-between gap-4">
                            <div>
                              <p className="text-white/80 text-base font-bold mb-1">{packConfig.label}</p>
                              <p className="text-white/50 text-2xl font-black line-through leading-none">${packConfig.originalPrice}<span className="text-base">/mes</span></p>
                              <div className="flex items-end gap-2 mt-1">
                                <p className="text-6xl font-black leading-none">${packConfig.price}</p>
                                <p className="text-xl font-bold text-white/80 mb-1">/mes</p>
                              </div>
                            </div>
                            <div className="flex-shrink-0 text-right">
                              <div className="bg-yellow-400 text-yellow-900 font-black text-3xl px-5 py-3 rounded-2xl shadow-lg">
                                15% OFF
                              </div>
                              <p className="text-white/60 text-xs mt-2">Ahorras ${packConfig.originalPrice - packConfig.price}/mes</p>
                            </div>
                          </div>

                          <p className="text-white/50 text-xs mt-5 pt-4 border-t border-white/10">
                            ⚡ Si sales y vuelves al checkout normal esta oferta ya no estará disponible
                          </p>
                        </div>
                      </div>
                    )}

                    {effectiveTotal === 0 ? (
                      /* ── PATH GRATIS ── */
                      <div className="max-w-md mx-auto text-center space-y-5">
                        <div className="bg-gradient-to-br from-[#EEF4FF] to-[#F0F9FF] rounded-3xl p-10 border-2 border-[#1877F2]/15">
                          <div className="text-5xl mb-4">🚀</div>
                          <h3 className="text-xl font-black text-slate-900 mb-1">CRM Completo Incluido</h3>
                          <div className="text-5xl font-black text-[#1877F2] my-3 tracking-tight">GRATIS</div>
                          <p className="text-xs text-slate-400 mb-6">Para siempre. Sin tarjeta de crédito requerida.</p>
                          <ul className="text-left space-y-2.5 mb-8">
                            {['CRM Kanban ilimitado', 'Usuarios ilimitados', 'Dashboard en tiempo real', 'Historial de conversaciones'].map(f => (
                              <li key={f} className="flex items-center gap-3 text-sm text-slate-600">
                                <span className="w-5 h-5 rounded-full bg-emerald-100 flex items-center justify-center flex-shrink-0">
                                  <Check className="w-3 h-3 text-emerald-600" />
                                </span>
                                {f}
                              </li>
                            ))}
                          </ul>
                          <div className="flex items-start gap-3 text-left mb-6 bg-white/50 p-3 rounded-xl border border-[#1877F2]/10">
                            <input 
                              type="checkbox" 
                              id="legalConfirmFree"
                              checked={legalAccepted}
                              onChange={(e) => setLegalAccepted(e.target.checked)}
                              className="mt-1 w-4 h-4 rounded border-slate-300 text-[#1877F2] focus:ring-[#1877F2]"
                            />
                            <label htmlFor="legalConfirmFree" className="text-[10px] text-slate-500 leading-tight">
                              He leído y acepto los <a href="https://hubos.smartflow-suite.com/terminos.html" target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()} className="text-[#1877F2] font-bold underline hover:text-blue-700">Términos de Servicio</a> y la <a href="https://hubos.smartflow-suite.com/privacidad.html" target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()} className="text-[#1877F2] font-bold underline hover:text-blue-700">Política de Privacidad</a>*.
                            </label>
                          </div>
                          <div className="mb-4 px-3 py-2.5 rounded-xl bg-blue-50/70 text-[11px] font-semibold text-slate-600 text-left">
                            Siguiente paso: entrarás directo a tu <strong>Guía de Instalación paso a paso</strong> para dejar tu CRM listo en producción.
                          </div>
                          <button
                            onClick={() => handleFinalize()}
                            disabled={isSubmitting || !legalAccepted}
                            className="w-full bg-[#1877F2] text-white py-4 rounded-2xl font-black text-sm shadow-xl shadow-[#1877F2]/20 hover:bg-[#1565D8] transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                          >
                            {isSubmitting ? 'CREANDO TU HUB...' : (
                              <><span>CREAR MI HUB GRATIS</span><ArrowRight className="w-4 h-4" /></>
                            )}
                          </button>
                        </div>
                        <button onClick={() => setCurrentStep(1)} className="text-xs text-slate-400 hover:text-[#1877F2] transition-colors font-semibold">
                          ← Volver y agregar herramientas
                        </button>
                      </div>
                    ) : (
                      /* ── PATH PAGO ── */
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                        {/* Resumen */}
                        <div className="space-y-4">
                          <h4 className="text-xs font-black text-slate-400 uppercase tracking-widest">Tu Selección</h4>
                          <div className="bg-[#F8FAFF] rounded-3xl border border-blue-50 p-5 space-y-2.5">
                            <div className="flex justify-between items-center pb-2.5 border-b border-blue-50">
                              <span className="text-sm font-bold text-slate-700 flex items-center gap-2">
                                📊 CRM Core Hub
                              </span>
                              <span className="text-[10px] font-black text-emerald-500 bg-emerald-50 px-2 py-0.5 rounded-full">GRATIS</span>
                            </div>
                            {selectedTools.map(key => {
                              const tool = CHECKOUT_TOOLS.find(t => t.key === key);
                              return tool ? (
                                <div key={key} className="flex justify-between items-center">
                                  <span className="text-sm text-slate-600 flex items-center gap-2">
                                    {tool.emoji} {tool.label}
                                  </span>
                                  <span className="text-sm font-bold text-slate-900">${tool.price}/mes</span>
                                </div>
                              ) : null;
                            })}
                            {isCapped && (
                              <div className="bg-gradient-to-r from-[#1877F2]/10 to-[#10B981]/10 border border-[#1877F2]/20 p-3.5 rounded-2xl flex items-center justify-between text-[#1877F2] text-xs font-bold animate-pulse">
                                <span className="flex items-center gap-1.5">🚀 Tope Stack Completo</span>
                                <span className="bg-[#10B981] text-white text-[9px] font-black px-2 py-0.5 rounded-full uppercase">Capped ${PRICE_CAP_USD}/mes</span>
                              </div>
                            )}
                            {appliedPromoCode && (
                              <div className="bg-emerald-50 border border-emerald-200 p-3 rounded-2xl flex items-center justify-between text-emerald-700 text-xs font-bold">
                                <span>Cupón {appliedPromoCode} ({pricing.discountPercent}% OFF)</span>
                                <span>-${pricing.discountAmount}/mes</span>
                              </div>
                            )}
                            {!isPackMode && total > 0 && (
                              <div className="pt-2 border-t border-blue-100/70 space-y-1.5">
                                <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest">
                                  Código promocional (opcional)
                                </label>
                                <div className="flex items-center gap-2">
                                  <input
                                    type="text"
                                    value={promoInput}
                                    onChange={(e) => setPromoInput(e.target.value.toUpperCase())}
                                    placeholder="Ej. SMARTFLOW15"
                                    className="flex-1 bg-white border border-blue-100 focus:border-[#1877F2] rounded-xl px-3 py-2 text-xs font-bold text-slate-800 outline-none uppercase"
                                  />
                                  {appliedPromoCode && (
                                    <span className="text-[10px] font-black text-emerald-600 bg-emerald-50 border border-emerald-200 px-2.5 py-1.5 rounded-xl">
                                      -{pricing.discountPercent}%
                                    </span>
                                  )}
                                </div>
                              </div>
                            )}
                            <div className="pt-2.5 border-t border-blue-100 flex justify-between items-center">
                              <span className="text-sm font-black text-slate-900">Total mensual</span>
                              <div className="text-right">
                                {(isPackMode && packConfig) && (
                                  <p className="text-xs text-slate-400 line-through">${packConfig.originalPrice} USD/mes</p>
                                )}
                                {(!isPackMode && appliedPromoCode) && (
                                  <p className="text-xs text-slate-400 line-through">
                                    ${total.toLocaleString()} USD
                                  </p>
                                )}
                                <span className="text-xl font-black text-[#1877F2]">
                                  ${effectiveTotal.toLocaleString()} USD
                                </span>
                                {formData.currency === 'CRC' && (
                                  <p className="text-[10px] font-bold text-slate-400">
                                    ~₡{(effectiveTotal * 520).toLocaleString()} CRC ref. (cobro en USD)
                                  </p>
                                )}
                              </div>
                            </div>
                          </div>

                          {/* Legal Disclaimer for WhatsApp */}
                          {selectedTools.includes('hasMultiAgent') && (
                            <div className="mt-4 p-4 bg-amber-50 rounded-2xl border border-amber-100 flex gap-3">
                              <AlertCircle className="w-5 h-5 text-amber-500 flex-shrink-0" />
                              <div className="text-[10px] text-amber-800 leading-relaxed font-semibold">
                                <strong>Nota Legal:</strong> La activación de WhatsApp API requiere aprobación de Meta (24-72h). 
                                Tu suscripción se activará técnicamente una vez verificada la línea. Los costos oficiales de mensajería de WhatsApp/Meta pueden aplicar según consumo y tipo de mensaje.
                              </div>
                            </div>
                          )}
                          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                            <button
                              type="button"
                              onClick={() => { setIgnorePackMode(true); setCurrentStep(1); window.scrollTo(0, 0); }}
                              className="text-xs text-[#1877F2] hover:underline transition-colors font-black"
                            >
                              ← Agregar o cambiar herramientas
                            </button>
                            <button
                              type="button"
                              onClick={() => { setSelectedTools([]); setIgnorePackMode(true); }}
                              className="text-xs text-slate-400 hover:text-[#1877F2] transition-colors font-semibold"
                            >
                              Prefiero solo CRM Gratis
                            </button>
                          </div>
                          <div className="p-3.5 rounded-2xl bg-emerald-50/70 border border-emerald-100 text-[11px] font-semibold text-emerald-900 leading-relaxed">
                            ✅ <strong>Después del pago:</strong> pasarás directo al <strong>Onboarding de Instalación y Producción</strong> paso a paso para conectar WhatsApp, IA, cobros y equipo hasta dejar todo operando.
                          </div>
                        </div>

                        {/* PayPal */}
                        <div className="space-y-4">
                          {paymentSuccess ? (
                            <div className="bg-emerald-50 p-8 rounded-3xl border-2 border-emerald-200 text-center space-y-4">
                              <div className="w-14 h-14 bg-emerald-500 text-white rounded-full flex items-center justify-center mx-auto shadow-lg shadow-emerald-200">
                                <Check className="w-7 h-7" />
                              </div>
                              <p className="text-base font-black text-emerald-600">¡Pago Confirmado!</p>
                              <p className="text-xs text-slate-500">
                                {error ? 'No pudimos terminar de crear tu Hub automáticamente. Tu pago ya está confirmado.' : 'Creando tu Hub...'}
                              </p>
                              {error && (
                                <button
                                  type="button"
                                  onClick={() => handleFinalize()}
                                  disabled={isSubmitting}
                                  className="w-full bg-[#1877F2] hover:bg-[#1565D8] text-white py-3.5 rounded-2xl font-black text-xs uppercase tracking-wider disabled:opacity-50"
                                >
                                  {isSubmitting ? 'Reintentando...' : 'Reintentar creación de mi Hub'}
                                </button>
                              )}
                            </div>
                          ) : (
                            <>
                              <h4 className="text-xs font-black text-slate-400 uppercase tracking-widest">Pago con PayPal</h4>
                              <div className="bg-[#F8FAFF] p-6 rounded-3xl border border-blue-50">
                                <div className="mb-4 flex items-start gap-3 text-left bg-blue-50/50 p-4 rounded-2xl border border-blue-100">
                                  <input 
                                    type="checkbox" 
                                    id="legalConfirmPaid"
                                    checked={legalAccepted}
                                    onChange={(e) => setLegalAccepted(e.target.checked)}
                                    className="mt-1 w-4 h-4 rounded border-slate-300 text-[#1877F2] focus:ring-[#1877F2]"
                                  />
                                    <label htmlFor="legalConfirmPaid" className="text-[10px] text-slate-500 leading-tight font-medium">
                                      Confirmo que soy mayor de edad y acepto los <a href="https://hubos.smartflow-suite.com/terminos.html" target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()} className="text-[#1877F2] font-bold underline hover:text-blue-700">Términos de Servicio</a> y la <a href="https://hubos.smartflow-suite.com/privacidad.html" target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()} className="text-[#1877F2] font-bold underline hover:text-blue-700">Política de Privacidad</a>.
                                    </label>
                                </div>

                                <div className={!legalAccepted ? 'opacity-40 pointer-events-none grayscale' : ''}>
                                  <PayPalButtons
                                    forceReRender={[effectiveTotal, legalAccepted, selectedTools.join(','), promoInput, codeParam || '', packParam || '', ignorePackMode]}
                                    style={{ layout: "vertical", shape: "pill", color: "blue" }}
                                    disabled={!legalAccepted}
                                    createOrder={(_data, actions) => actions.order.create({
                                      intent: "CAPTURE",
                                      purchase_units: [{
                                        amount: { currency_code: 'USD', value: effectiveTotal.toString() },
                                        description: 'SmartFlow Hub OS'
                                      }]
                                    })}
                                    onApprove={async (data, _actions) => {
                                      try {
                                        setIsSubmitting(true);
                                        const fns = getFunctions();
                                        const verify = httpsCallable(fns, 'verifyPaypalOrder');
                                        const result = await verify({
                                          orderId: data.orderID,
                                          selectedFeatures: selectedTools,
                                          packKey: packParam || null,
                                          promoCode: promoInput || codeParam || null,
                                          ignorePackMode,
                                        });
                                        if ((result.data as any).success) {
                                          (window as any).fbq?.('track', 'Purchase', { value: effectiveTotal, currency: 'USD' });
                                          setPaymentSuccess(true);
                                          setTimeout(() => handleFinalize(), 1500);
                                        } else {
                                          setError('El pago no pudo verificarse. Contacta soporte.');
                                        }
                                      } catch (err: any) {
                                        setError(err.message || 'Error al verificar el pago con PayPal.');
                                      } finally {
                                        setIsSubmitting(false);
                                      }
                                    }}
                                  />
                                </div>
                              </div>
                            </>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                )}

              </div>

              {/* Footer */}
              <div className="px-8 md:px-12 py-5 bg-white border-t border-blue-50 flex items-center justify-between flex-shrink-0">
                <button
                  onClick={() => {
                    if (currentStep === 0 || isSubmitting) return;
                    // En pack mode, desde step 2 volver a step 0 (el 1 fue saltado)
                    const prevStep = (isPackMode && currentStep === 2) ? 0 : currentStep - 1;
                    setCurrentStep(prevStep);
                  }}
                  disabled={currentStep === 0 || isSubmitting}
                  className={`flex items-center gap-2 text-xs font-black uppercase tracking-widest transition-colors ${
                    currentStep === 0 || isSubmitting ? 'opacity-0 pointer-events-none' : 'text-slate-400 hover:text-slate-700'
                  }`}
                >
                  <ChevronLeft className="w-4 h-4" /> Volver
                </button>

                {currentStep < 2 && (
                  <button
                    onClick={handleNext}
                    disabled={
                      isSubmitting ||
                      (currentStep === 0 && (
                        !formData.businessName.trim() ||
                        (!googleUser && (!formData.adminEmail.trim() || !formData.password))
                      ))
                    }
                    className={`h-11 px-8 rounded-full font-black text-xs uppercase tracking-widest transition-all flex items-center gap-2 ${
                      isSubmitting ||
                      (currentStep === 0 && (
                        !formData.businessName.trim() ||
                        (!googleUser && (!formData.adminEmail.trim() || !formData.password))
                      ))
                        ? 'bg-slate-100 text-slate-400 cursor-not-allowed'
                        : 'bg-[#1877F2] text-white hover:bg-[#1565D8] shadow-lg shadow-[#1877F2]/20 hover:scale-105 active:scale-95'
                    }`}
                  >
                    {isSubmitting
                      ? 'PROCESANDO...'
                      : currentStep === 1
                        ? (effectiveTotal > 0 ? `CONTINUAR AL PAGO ($${effectiveTotal}/mes)` : 'CONTINUAR GRATIS')
                        : 'CONTINUAR'}
                    {!isSubmitting && <ArrowRight className="w-3.5 h-3.5" />}
                  </button>
                )}
              </div>
            </div>
          </div>
        </main>
      </div>
    </PayPalScriptProvider>
  );
};
