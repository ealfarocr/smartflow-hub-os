import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { X, CheckCircle2, Loader2, Building2, Mail, Briefcase, Copy, Check, MessageCircle, ArrowRight } from 'lucide-react';
import { httpsCallable } from 'firebase/functions';
import { functions } from '@/lib/firebase';
import { TenantFeatures, TenantPlan } from '@/types';
import { SuperAdminService, CreateTenantInput } from '@/services/firebase/SuperAdminService';
import { useAuthStore } from '@/stores/authStore';
import { INDUSTRY_TEMPLATES } from '@/utils/industryTemplates';
import { PACK_CONFIG } from '@/modules/auth/checkoutPricing';

interface CreateTenantModalProps {
  onClose: () => void;
  onCreated: () => void;
}

type PackPresetId = 'gratis' | 'esencial' | 'equipo' | 'completo';

const PACK_PRESETS: Array<{
  id: PackPresetId;
  label: string;
  priceLabel: string;
  plan: TenantPlan;
  desc: string;
}> = [
  {
    id: 'gratis',
    label: 'Base Gratis',
    priceLabel: '$0/mes',
    plan: 'starter',
    desc: 'CRM + Tareas base',
  },
  {
    id: 'esencial',
    label: PACK_CONFIG.esencial.label,
    priceLabel: `$${PACK_CONFIG.esencial.price}/mes`,
    plan: 'pro',
    desc: 'WhatsApp + Agente IA',
  },
  {
    id: 'equipo',
    label: PACK_CONFIG.equipo.label,
    priceLabel: `$${PACK_CONFIG.equipo.price}/mes`,
    plan: 'pro',
    desc: 'Esencial + Multi-Agente + PDF',
  },
  {
    id: 'completo',
    label: PACK_CONFIG.completo.label,
    priceLabel: `$${PACK_CONFIG.completo.price}/mes`,
    plan: 'enterprise',
    desc: 'Todas las herramientas activas',
  },
];

function buildFeaturesFromPack(presetId: PackPresetId): TenantFeatures {
  const base: TenantFeatures = {
    hasCrm: true,
    hasQuotes: false,
    hasPackages: false,
    hasAgenda: false,
    hasIntegrations: false,
    hasAiAgent: false,
    hasMultiAgent: false,
    hasMultiAgentPanel: false,
    hasQualityAuditor: false,
    hasPaymentLinks: false,
    hasCatalog: false,
    hasTasks: true,
  };

  if (presetId === 'gratis') return base;

  const packTools = PACK_CONFIG[presetId]?.tools || [];
  const next: Record<string, boolean> = { ...base };
  for (const key of packTools) {
    next[key] = true;
  }
  if (next.hasMultiAgent) {
    next.hasIntegrations = true;
    next.hasMultiAgentPanel = true;
  }
  return next as unknown as TenantFeatures;
}

const INDUSTRY_LIST = Object.values(INDUSTRY_TEMPLATES);

export const CreateTenantModal = ({ onClose, onCreated }: CreateTenantModalProps) => {
  const { user, setActiveTenant } = useAuthStore();
  const navigate = useNavigate();
  const [isSaving, setIsSaving] = useState(false);
  const [createdTenantId, setCreatedTenantId] = useState<string | null>(null);
  const [copiedInvite, setCopiedInvite] = useState(false);

  // Form state
  const [name, setName] = useState('');
  const [ownerEmail, setOwnerEmail] = useState('');
  const [industry, setIndustry] = useState('servicios');
  const [packPreset, setPackPreset] = useState<PackPresetId>('gratis');

  const selectedPack = PACK_PRESETS.find((p) => p.id === packPreset) || PACK_PRESETS[0];
  const loginUrl = 'https://hub.smartflow-suite.com/login';

  const inviteMessage = `¡Hola! Tu espacio de ${name.trim() || 'tu negocio'} en SmartFlow Hub OS ya está listo.\n\nIngresa aquí con tu correo (${ownerEmail.trim()}):\n${loginUrl}\n\nID de negocio: ${createdTenantId || ''}`;

  const handleCreate = async () => {
    if (!user?.id) return;
    setIsSaving(true);
    try {
      const features = buildFeaturesFromPack(packPreset);
      const input: CreateTenantInput = {
        name: name.trim(),
        ownerEmail: ownerEmail.trim().toLowerCase(),
        plan: selectedPack.plan,
        industry,
        features,
        createdBy: user.id,
      };
      const newTenantId = await SuperAdminService.createTenant(input);

      // Sembrar tenant_entitlements y auditoría server-side (best-effort)
      try {
        const updateFn = httpsCallable(functions, 'updateTenantPlanAndFeatures');
        await updateFn({
          tenantId: newTenantId,
          plan: selectedPack.plan,
          features,
        });
      } catch (syncErr) {
        console.warn('No se pudo sembrar tenant_entitlements de inmediato:', syncErr);
      }

      setCreatedTenantId(newTenantId);
      setIsSaving(false);
    } catch (err: any) {
      console.error(err);
      alert(`Error al crear el negocio: ${err?.message || 'Revisa la consola.'}`);
      setIsSaving(false);
    }
  };

  const handleCopyInvite = async () => {
    try {
      await navigator.clipboard.writeText(inviteMessage);
      setCopiedInvite(true);
      setTimeout(() => setCopiedInvite(false), 2000);
    } catch {
      alert('No se pudo copiar automáticamente. Selecciona el texto manualmente.');
    }
  };

  const handleEnterTenantNow = async () => {
    if (!createdTenantId) return;
    await setActiveTenant(createdTenantId);
    useAuthStore.setState({ impersonatedName: name.trim() || createdTenantId });
    onCreated();
    navigate('/dashboard');
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-md animate-in fade-in duration-300">
      <div className="w-full max-w-xl rounded-[2.5rem] bg-white dark:bg-slate-800 shadow-2xl border border-slate-200 dark:border-slate-700 overflow-hidden animate-in zoom-in-95 duration-300">
        {/* Header */}
        <div className="bg-[#1877F2] px-8 py-7 text-white relative">
          <button
            onClick={createdTenantId ? onCreated : onClose}
            className="absolute right-6 top-6 p-2 hover:bg-white/10 rounded-xl transition-colors text-white/70 hover:text-white"
          >
            <X className="w-5 h-5" />
          </button>
          <div className="flex items-center gap-4">
            <div className="p-3 bg-white/20 rounded-2xl">
              <Building2 className="w-6 h-6 text-white" />
            </div>
            <div>
              <h2 className="text-2xl font-black tracking-tight leading-none">
                {createdTenantId ? '¡Negocio creado!' : 'Configurar Negocio'}
              </h2>
              <p className="text-white/70 text-[10px] font-black uppercase tracking-[0.2em] mt-2">
                {createdTenantId ? 'Comparte el acceso en 1 clic' : 'Provisionamiento rápido de Tenant'}
              </p>
            </div>
          </div>
        </div>

        {/* Body */}
        <div className="px-8 py-7 overflow-y-auto max-h-[70vh] custom-scrollbar">
          {createdTenantId ? (
            <div className="space-y-6 animate-in zoom-in-95 duration-300">
              <div className="flex flex-col items-center text-center">
                <div className="w-16 h-16 rounded-2xl bg-emerald-50 dark:bg-emerald-900/20 text-emerald-500 flex items-center justify-center mb-3 shadow-inner">
                  <CheckCircle2 className="w-9 h-9" />
                </div>
                <h3 className="text-xl font-black text-slate-900 dark:text-white">{name}</h3>
                <p className="text-xs font-bold text-slate-500 mt-1">
                  ID: <span className="font-mono text-[#1877F2]">{createdTenantId}</span> · {selectedPack.label}
                </p>
              </div>

              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 space-y-2">
                <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">Invitación de acceso lista</p>
                <p className="text-xs font-medium text-slate-700 dark:text-slate-200 whitespace-pre-wrap leading-relaxed">
                  {inviteMessage}
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  onClick={handleCopyInvite}
                  className="flex items-center justify-center gap-2 py-3.5 px-4 rounded-2xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-black uppercase tracking-wider hover:opacity-90 transition-all"
                >
                  {copiedInvite ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
                  {copiedInvite ? '¡Copiado!' : 'Copiar invitación'}
                </button>
                <a
                  href={`https://wa.me/?text=${encodeURIComponent(inviteMessage)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-center gap-2 py-3.5 px-4 rounded-2xl bg-[#25D366] hover:bg-[#20bd5a] text-white text-xs font-black uppercase tracking-wider transition-all"
                >
                  <MessageCircle className="w-4 h-4" />
                  Enviar por WhatsApp
                </a>
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-700">
                <button
                  onClick={onCreated}
                  className="text-xs font-black text-slate-400 hover:text-slate-600 uppercase tracking-wider px-4 py-2"
                >
                  Cerrar
                </button>
                <button
                  onClick={handleEnterTenantNow}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#1877F2] hover:bg-[#166fe5] text-white text-xs font-black uppercase tracking-wider transition-all"
                >
                  Entrar al Negocio ahora
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-6 animate-in slide-in-from-bottom-4 duration-300">
              {/* Información Básica */}
              <div className="space-y-3">
                <h4 className="text-[10px] font-black text-[#1877F2] uppercase tracking-[0.2em] ml-1">Información del Negocio</h4>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest ml-1">Nombre Comercial</label>
                    <div className="relative">
                      <Briefcase className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                      <input
                        required
                        type="text"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        className="w-full pl-11 pr-4 py-3.5 bg-slate-50 dark:bg-slate-900 border-2 border-transparent focus:border-[#1877F2]/20 focus:bg-white rounded-2xl text-sm font-black text-slate-900 dark:text-white transition-all outline-none"
                        placeholder="Ej: Clínica Dental Sonrisa"
                      />
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest ml-1">Email Principal</label>
                    <div className="relative">
                      <Mail className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                      <input
                        required
                        type="email"
                        value={ownerEmail}
                        onChange={(e) => setOwnerEmail(e.target.value)}
                        className="w-full pl-11 pr-4 py-3.5 bg-slate-50 dark:bg-slate-900 border-2 border-transparent focus:border-[#1877F2]/20 focus:bg-white rounded-2xl text-sm font-black text-slate-900 dark:text-white transition-all outline-none"
                        placeholder="owner@empresa.com"
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* Industria */}
              <div className="space-y-3">
                <h4 className="text-[10px] font-black text-[#1877F2] uppercase tracking-[0.2em] ml-1">Industria</h4>
                <div className="flex flex-wrap gap-2">
                  {INDUSTRY_LIST.map((tpl) => (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() => setIndustry(tpl.id)}
                      className={`px-3.5 py-2 rounded-xl text-[11px] font-black transition-all border-2 ${
                        industry === tpl.id
                          ? 'bg-[#1877F2] text-white border-[#1877F2] shadow-md shadow-[#1877F2]/20'
                          : 'bg-white dark:bg-slate-900 text-slate-500 border-slate-100 dark:border-slate-700 hover:border-[#1877F2]/30'
                      }`}
                    >
                      {tpl.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Pack Inicial */}
              <div className="space-y-3">
                <h4 className="text-[10px] font-black text-[#1877F2] uppercase tracking-[0.2em] ml-1">Pack Inicial</h4>
                <div className="grid grid-cols-2 gap-2.5">
                  {PACK_PRESETS.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setPackPreset(p.id)}
                      className={`p-3.5 rounded-2xl border-2 text-left transition-all ${
                        packPreset === p.id
                          ? 'border-[#1877F2] bg-blue-50/40 dark:bg-blue-900/20 ring-2 ring-[#1877F2]/10'
                          : 'border-slate-100 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-900/40 hover:border-[#1877F2]/30'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <p className={`text-xs font-black ${packPreset === p.id ? 'text-[#1877F2]' : 'text-slate-900 dark:text-white'}`}>
                          {p.label}
                        </p>
                        <span className="text-[10px] font-black text-emerald-600 dark:text-emerald-400">{p.priceLabel}</span>
                      </div>
                      <p className="text-[10px] font-bold text-slate-400 mt-1">{p.desc}</p>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        {!createdTenantId && (
          <div className="px-8 py-5 bg-slate-50 dark:bg-slate-900/50 border-t border-slate-100 dark:border-slate-700 flex items-center justify-between gap-4">
            <button
              onClick={onClose}
              className="text-slate-400 font-black text-[10px] uppercase tracking-[0.2em] px-5 py-3 rounded-2xl hover:bg-slate-100 dark:hover:bg-slate-800 transition-all"
            >
              Cancelar
            </button>
            <button
              onClick={handleCreate}
              disabled={isSaving || !name.trim() || !ownerEmail.trim()}
              className="flex-1 max-w-[210px] flex items-center justify-center gap-2.5 bg-[#1877F2] hover:bg-[#166fe5] text-white disabled:opacity-30 disabled:cursor-not-allowed py-3.5 rounded-2xl text-[11px] font-black uppercase tracking-[0.15em] transition-all shadow-lg shadow-[#1877F2]/20"
            >
              {isSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Building2 className="w-4 h-4" />}
              {isSaving ? 'Creando...' : 'Crear Negocio'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
