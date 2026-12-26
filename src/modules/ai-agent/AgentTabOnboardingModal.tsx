import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import {
  Brain, FileText, MoonStar, Sparkles, History, Upload,
  Globe, ShieldCheck, Check, X, Plus, Loader2, CheckCircle2,
} from 'lucide-react';
import { httpsCallable } from 'firebase/functions';
import { functions } from '@/lib/firebase';
import { useUIStore } from '@/stores/uiStore';
import {
  AIAgentConfig,
  BusinessGuardSchedule,
  HumanPlaybookEntry,
  WebsiteKnowledgeSource,
} from '@/types';
import { GuidedStepModal } from '@/components/onboarding/GuidedStepModal';
import { AGENT_TONE_PRESETS, AgentTone } from './agentPromptBuilder';
import { DEFAULT_GUARD_SCHEDULE } from './GuardSchedulePanel';
import { AgentTabKey, AgentTabProgress } from './agentTabProgress';

interface AgentTabOnboardingModalProps {
  open: boolean;
  tab: AgentTabKey;
  tabProgress: AgentTabProgress;
  tenantId: string;
  config: AIAgentConfig;
  manualKnowledge: string;
  selectedTone: AgentTone;
  isUploading: boolean;
  isSaving: boolean;
  onSelectTone: (tone: AgentTone) => void;
  onChangeManualKnowledge: (val: string) => void;
  onUpdateConfig: (updater: (prev: AIAgentConfig) => AIAgentConfig) => void;
  onUploadKnowledge: () => void;
  onUploadProduct: () => void;
  onSave: () => Promise<void>;
  onMarkTabReviewed: (tab: AgentTabKey) => void;
  onDismiss: () => void;
}

export const AgentTabOnboardingModal = ({
  open,
  tab,
  tabProgress,
  tenantId,
  config,
  manualKnowledge,
  selectedTone,
  isUploading,
  isSaving,
  onSelectTone,
  onChangeManualKnowledge,
  onUpdateConfig,
  onUploadKnowledge,
  onUploadProduct,
  onSave,
  onMarkTabReviewed,
  onDismiss,
}: AgentTabOnboardingModalProps) => {
  const { addToast } = useUIStore();
  const [stepIndex, setStepIndex] = useState(0);
  const [webUrl, setWebUrl] = useState('');
  const [isSyncingWeb, setIsSyncingWeb] = useState(false);
  const [newHoliday, setNewHoliday] = useState('');
  const [isExtractingPb, setIsExtractingPb] = useState(false);

  useEffect(() => {
    if (open) setStepIndex(0);
  }, [open, tab]);

  const schedule: BusinessGuardSchedule = config.guardSchedule || DEFAULT_GUARD_SCHEDULE;
  const pdfCount = (config.knowledgeFiles || []).filter((f) => f.url && f.url !== 'manual').length;
  const priceCount = (config.productFiles || []).length;
  const webSources = config.websiteSources || [];
  const playbookEntries = config.playbookEntries || [];
  const pendingPb = playbookEntries.filter((e) => e.status === 'pending');

  const handleSyncWeb = async () => {
    const clean = webUrl.trim();
    if (!clean || !tenantId || isSyncingWeb) return;
    setIsSyncingWeb(true);
    try {
      const fn = httpsCallable<
        { tenantId: string; url: string },
        { url: string; title: string; content: string; charCount: number; syncedAt: string }
      >(functions, 'syncWebsiteKnowledge');
      const res = await fn({ tenantId, url: clean });
      const newSource: WebsiteKnowledgeSource = {
        id: `web_${Date.now()}`,
        url: res.data.url,
        title: res.data.title,
        content: res.data.content,
        charCount: res.data.charCount,
        syncedAt: res.data.syncedAt,
      };
      onUpdateConfig((prev) => ({
        ...prev,
        websiteSources: [newSource, ...(prev.websiteSources || []).filter((s) => s.url !== newSource.url)],
      }));
      setWebUrl('');
      addToast(`Página leída (${res.data.charCount.toLocaleString()} caracteres).`, 'success');
    } catch (err: any) {
      addToast(err?.message || 'No se pudo leer la página web.', 'error');
    } finally {
      setIsSyncingWeb(false);
    }
  };

  const applySchedulePreset = (preset: 'lv_sat' | 'lv' | 'weekend_only') => {
    const base: BusinessGuardSchedule = { ...DEFAULT_GUARD_SCHEDULE, ...schedule, enabled: true };
    const days =
      preset === 'lv_sat'
        ? {
            mon: { enabled: true, open: '08:00', close: '18:00' },
            tue: { enabled: true, open: '08:00', close: '18:00' },
            wed: { enabled: true, open: '08:00', close: '18:00' },
            thu: { enabled: true, open: '08:00', close: '18:00' },
            fri: { enabled: true, open: '08:00', close: '18:00' },
            sat: { enabled: true, open: '08:00', close: '13:00' },
            sun: { enabled: false, open: '08:00', close: '12:00' },
          }
        : preset === 'lv'
          ? {
              mon: { enabled: true, open: '09:00', close: '17:00' },
              tue: { enabled: true, open: '09:00', close: '17:00' },
              wed: { enabled: true, open: '09:00', close: '17:00' },
              thu: { enabled: true, open: '09:00', close: '17:00' },
              fri: { enabled: true, open: '09:00', close: '17:00' },
              sat: { enabled: false, open: '09:00', close: '13:00' },
              sun: { enabled: false, open: '09:00', close: '12:00' },
            }
          : {
              mon: { enabled: true, open: '08:00', close: '18:00' },
              tue: { enabled: true, open: '08:00', close: '18:00' },
              wed: { enabled: true, open: '08:00', close: '18:00' },
              thu: { enabled: true, open: '08:00', close: '18:00' },
              fri: { enabled: true, open: '08:00', close: '18:00' },
              sat: { enabled: false, open: '08:00', close: '13:00' },
              sun: { enabled: false, open: '08:00', close: '12:00' },
            };
    onUpdateConfig((prev) => ({ ...prev, guardSchedule: { ...base, days } }));
  };

  const handleAddHoliday = () => {
    const clean = newHoliday.trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(clean)) return;
    if (schedule.holidays.includes(clean)) {
      setNewHoliday('');
      return;
    }
    onUpdateConfig((prev) => ({
      ...prev,
      guardSchedule: { ...schedule, holidays: [...schedule.holidays, clean].sort() },
    }));
    setNewHoliday('');
  };

  const handleExtractPlaybook = async () => {
    if (!tenantId || isExtractingPb) return;
    setIsExtractingPb(true);
    try {
      const fn = httpsCallable<
        { tenantId: string },
        { addedCount: number; playbookEntries: HumanPlaybookEntry[]; unansweredQuestions: string[]; message: string }
      >(functions, 'runHumanPlaybookExtraction');
      const res = await fn({ tenantId });
      onUpdateConfig((prev) => ({
        ...prev,
        playbookEntries: res.data.playbookEntries,
        unansweredQuestions: res.data.unansweredQuestions,
      }));
      addToast(res.data.message, res.data.addedCount > 0 ? 'success' : 'info');
    } catch (err: any) {
      addToast(err?.message || 'No se pudo analizar tus conversaciones.', 'error');
    } finally {
      setIsExtractingPb(false);
    }
  };

  const handleFinish = async () => {
    onMarkTabReviewed(tab);
    if (tab !== 'versiones') {
      await onSave();
    }
    onDismiss();
  };

  const TAB_META: Record<AgentTabKey, { title: string; subtitle: string; icon: ReactNode; finishLabel: string }> = {
    entrenar: {
      title: 'Configurar Entrenar',
      subtitle: '4 pasos simples para dejar tu Agente IA listo y seguro.',
      icon: <Brain className="w-5 h-5" />,
      finishLabel: 'Guardar y activar',
    },
    documentos: {
      title: 'Configurar Fuentes / Web',
      subtitle: 'Conecta tus PDFs, listas de precios y página web.',
      icon: <FileText className="w-5 h-5" />,
      finishLabel: 'Guardar fuentes',
    },
    guardia: {
      title: 'Configurar Guardia 24/7',
      subtitle: 'Deja a tu IA vendiendo noches, fines de semana y feriados.',
      icon: <MoonStar className="w-5 h-5" />,
      finishLabel: 'Guardar Guardia 24/7',
    },
    playbook: {
      title: 'Configurar Playbook Humano',
      subtitle: 'Enséñale cómo responden tus mejores asesores.',
      icon: <Sparkles className="w-5 h-5" />,
      finishLabel: 'Guardar Playbook',
    },
    versiones: {
      title: 'Guía de Versiones',
      subtitle: 'Cómo volver atrás en 1 clic y revisar aprendizajes.',
      icon: <History className="w-5 h-5" />,
      finishLabel: '¡Entendido!',
    },
  };

  const stepsByTab: Record<AgentTabKey, Array<{ title: string; desc: string; body: ReactNode }>> = {
    entrenar: [
      {
        title: '¿Cómo quieres que hable tu asistente?',
        desc: 'Toca la personalidad que mejor va con tus clientes.',
        body: (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {AGENT_TONE_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => onSelectTone(preset.id)}
                className={`p-3.5 rounded-2xl border-2 text-left transition-all ${
                  selectedTone === preset.id
                    ? 'border-[#1877F2] bg-blue-50/70 dark:bg-blue-950/30'
                    : 'border-slate-200 dark:border-slate-800 hover:border-slate-300'
                }`}
              >
                <p className="text-sm font-black text-slate-900 dark:text-white">
                  {preset.emoji} {preset.label}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">{preset.desc}</p>
              </button>
            ))}
          </div>
        ),
      },
      {
        title: 'Cuéntale lo básico de tu negocio',
        desc: 'Qué vendes, precios reales, horarios y cómo atienden.',
        body: (
          <div className="space-y-2">
            <textarea
              value={manualKnowledge}
              onChange={(e) => onChangeManualKnowledge(e.target.value)}
              rows={5}
              placeholder="Ej: Ofrecemos limpieza dental ($45 USD) y blanqueamiento ($120 USD). Atendemos lunes a sábado de 8am a 6pm en San José."
              className="w-full rounded-2xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 px-4 py-3 text-sm outline-none focus:border-[#1877F2] resize-none"
            />
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-slate-400">{manualKnowledge.trim().length} caracteres</span>
              <button
                type="button"
                onClick={() => {
                  if (!manualKnowledge.trim()) {
                    onChangeManualKnowledge('Servicios principales: [escribe aquí tus servicios y precios]. Horario: Lunes a viernes 8am a 6pm. Métodos de pago: transferencia, tarjeta y efectivo.');
                  }
                }}
                className="font-bold text-[#1877F2] hover:underline"
              >
                Insertar plantilla rápida
              </button>
            </div>
          </div>
        ),
      },
      {
        title: 'Activa el blindaje de seguridad',
        desc: 'Evita que el Agente IA invente precios, envíos o descuentos.',
        body: (
          <div className="space-y-2.5">
            <label className="flex items-start justify-between gap-3 p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-900 cursor-pointer">
              <div>
                <p className="text-xs font-black text-slate-900 dark:text-white">Doble Escudo Anti-Errores</p>
                <p className="text-[11px] text-slate-500">Verifica cada oferta antes de enviarla al cliente.</p>
              </div>
              <input
                type="checkbox"
                checked={config.groundingCheckEnabled !== false}
                onChange={(e) => onUpdateConfig((prev) => ({ ...prev, groundingCheckEnabled: e.target.checked }))}
                className="mt-0.5 w-5 h-5 accent-emerald-600 shrink-0"
              />
            </label>
            <label className="flex items-start justify-between gap-3 p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-900 cursor-pointer">
              <div>
                <p className="text-xs font-black text-slate-900 dark:text-white">Solo responder con mi información</p>
                <p className="text-[11px] text-slate-500">Si un dato no está escrito, pasa el chat a un asesor.</p>
              </div>
              <input
                type="checkbox"
                checked={Boolean(config.strictMode)}
                onChange={(e) => onUpdateConfig((prev) => ({ ...prev, strictMode: e.target.checked }))}
                className="mt-0.5 w-5 h-5 accent-[#1877F2] shrink-0"
              />
            </label>
            <label className="flex items-start justify-between gap-3 p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-900 cursor-pointer">
              <div>
                <p className="text-xs font-black text-slate-900 dark:text-white">Responder automáticamente chats nuevos</p>
                <p className="text-[11px] text-slate-500">Opcional: déjalo apagado si solo quieres usarlo en Modo Guardia.</p>
              </div>
              <input
                type="checkbox"
                checked={Boolean(config.defaultBotEnabled)}
                onChange={(e) => onUpdateConfig((prev) => ({ ...prev, defaultBotEnabled: e.target.checked }))}
                className="mt-0.5 w-5 h-5 accent-[#1877F2] shrink-0"
              />
            </label>
          </div>
        ),
      },
      {
        title: '¡Todo listo para guardar!',
        desc: 'Al guardar podrás probar tu asistente al instante en el Simulador en Vivo.',
        body: (
          <div className="p-4 rounded-2xl bg-emerald-50/70 dark:bg-emerald-900/20 border border-emerald-200/70 dark:border-emerald-800/40 flex items-center gap-3">
            <ShieldCheck className="w-8 h-8 text-emerald-600 shrink-0" />
            <div className="space-y-0.5">
              <p className="text-sm font-black text-emerald-900 dark:text-emerald-200">Configuración preparada</p>
              <p className="text-xs text-emerald-700/90 dark:text-emerald-300/80">
                Se creará una versión de respaldo automáticamente para volver atrás si lo necesitas.
              </p>
            </div>
          </div>
        ),
      },
    ],
    documentos: [
      {
        title: 'Sube tus PDFs o folletos',
        desc: 'El buscador inteligente lee documentos largos sin cortar información.',
        body: (
          <div className="p-5 rounded-2xl bg-slate-50 dark:bg-slate-900 border-2 border-dashed border-slate-200 dark:border-slate-700 text-center space-y-3">
            <p className="text-xs font-bold text-slate-600 dark:text-slate-300">
              {pdfCount > 0 ? `✓ Tienes ${pdfCount} documento(s) cargado(s)` : 'Aún no has subido documentos PDF/DOCX/TXT.'}
            </p>
            <button
              type="button"
              onClick={onUploadKnowledge}
              disabled={isUploading}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#1877F2] text-white text-xs font-black hover:bg-blue-600 disabled:opacity-50"
            >
              {isUploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
              {isUploading ? 'Subiendo...' : 'Subir documentos'}
            </button>
          </div>
        ),
      },
      {
        title: 'Sube tus listas de precios',
        desc: 'Acepta archivos PDF, Excel (XLSX) o CSV con tus precios oficiales.',
        body: (
          <div className="p-5 rounded-2xl bg-slate-50 dark:bg-slate-900 border-2 border-dashed border-slate-200 dark:border-slate-700 text-center space-y-3">
            <p className="text-xs font-bold text-slate-600 dark:text-slate-300">
              {priceCount > 0 ? `✓ Tienes ${priceCount} lista(s) de precios cargada(s)` : 'Aún no has subido listas de precios.'}
            </p>
            <button
              type="button"
              onClick={onUploadProduct}
              disabled={isUploading}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 text-white text-xs font-black hover:bg-emerald-700 disabled:opacity-50"
            >
              {isUploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
              {isUploading ? 'Subiendo...' : 'Subir lista de precios'}
            </button>
          </div>
        ),
      },
      {
        title: 'Conecta tu página web oficial',
        desc: 'Pega la URL de tus servicios o precios para leerla automáticamente.',
        body: (
          <div className="space-y-3">
            <div className="flex gap-2">
              <input
                type="url"
                value={webUrl}
                onChange={(e) => setWebUrl(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleSyncWeb()}
                placeholder="https://tunegocio.com/precios"
                className="flex-1 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-3.5 py-2.5 text-sm outline-none focus:border-[#1877F2]"
              />
              <button
                type="button"
                onClick={handleSyncWeb}
                disabled={isSyncingWeb || !webUrl.trim()}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-sky-600 text-white text-xs font-black hover:bg-sky-700 disabled:opacity-50"
              >
                {isSyncingWeb ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Globe className="w-3.5 h-3.5" />}
                Leer
              </button>
            </div>
            <p className="text-xs text-slate-500">
              {webSources.length > 0 ? `✓ ${webSources.length} página(s) sincronizada(s).` : 'Puedes saltar este paso si no tienes sitio web.'}
            </p>
          </div>
        ),
      },
    ],
    guardia: [
      {
        title: 'Activa tu horario de atención humana',
        desc: 'Fuera de ese horario, tu Agente IA atiende y cierra al instante.',
        body: (
          <div className="space-y-3">
            <label className="flex items-center justify-between gap-3 p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-900 cursor-pointer">
              <span className="text-xs font-black text-slate-900 dark:text-white">Activar Modo Guardia 24/7</span>
              <input
                type="checkbox"
                checked={schedule.enabled}
                onChange={(e) => onUpdateConfig((prev) => ({
                  ...prev,
                  guardSchedule: { ...schedule, enabled: e.target.checked },
                }))}
                className="w-5 h-5 accent-[#1877F2]"
              />
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <button type="button" onClick={() => applySchedulePreset('lv_sat')} className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-[11px] font-bold hover:border-[#1877F2]">
                L–V 8–6 + Sáb 8–1
              </button>
              <button type="button" onClick={() => applySchedulePreset('lv')} className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-[11px] font-bold hover:border-[#1877F2]">
                L–V 9–5
              </button>
              <button type="button" onClick={() => applySchedulePreset('weekend_only')} className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-[11px] font-bold hover:border-[#1877F2]">
                Sáb y Dom cerrado
              </button>
            </div>
          </div>
        ),
      },
      {
        title: '¿Qué debe hacer la IA fuera de horario?',
        desc: 'Define la meta cuando el equipo humano ya cerró.',
        body: (
          <div className="space-y-3">
            <select
              value={schedule.afterHoursGoal || 'close_or_schedule'}
              onChange={(e) => onUpdateConfig((prev) => ({
                ...prev,
                guardSchedule: {
                  ...schedule,
                  afterHoursGoal: e.target.value === 'schedule_only' ? 'schedule_only' : 'close_or_schedule',
                },
              }))}
              className="w-full rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 px-3.5 py-3 text-xs font-bold outline-none"
            >
              <option value="close_or_schedule">Cerrar venta (link de pago) o agendar cita</option>
              <option value="schedule_only">Solo responder dudas y agendar para el día hábil</option>
            </select>
            <label className="flex items-start justify-between gap-3 p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-900 cursor-pointer">
              <div>
                <p className="text-xs font-black text-slate-900 dark:text-white">Atender si nadie está en turno</p>
                <p className="text-[11px] text-slate-500">Si ningún asesor marcó “Trabajando”, la IA cubre ese rato.</p>
              </div>
              <input
                type="checkbox"
                checked={schedule.autoTakeoverWhenNoAdvisors !== false}
                onChange={(e) => onUpdateConfig((prev) => ({
                  ...prev,
                  guardSchedule: { ...schedule, autoTakeoverWhenNoAdvisors: e.target.checked },
                }))}
                className="mt-0.5 w-4 h-4 accent-[#1877F2]"
              />
            </label>
          </div>
        ),
      },
      {
        title: 'Agrega días feriados (opcional)',
        desc: 'En esas fechas la IA cubrirá todo el día automáticamente.',
        body: (
          <div className="space-y-3">
            <div className="flex gap-2">
              <input
                type="date"
                value={newHoliday}
                onChange={(e) => setNewHoliday(e.target.value)}
                className="flex-1 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-bold"
              />
              <button
                type="button"
                onClick={handleAddHoliday}
                className="inline-flex items-center gap-1 px-4 py-2 rounded-xl bg-[#1877F2] text-white text-xs font-black hover:bg-blue-600"
              >
                <Plus className="w-3.5 h-3.5" /> Agregar
              </button>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {schedule.holidays.length === 0 ? (
                <p className="text-xs text-slate-400">Sin feriados agregados aún.</p>
              ) : schedule.holidays.map((d) => (
                <span key={d} className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-rose-50 dark:bg-rose-900/25 text-rose-700 dark:text-rose-300 text-xs font-bold">
                  {d}
                  <button
                    type="button"
                    onClick={() => onUpdateConfig((prev) => ({
                      ...prev,
                      guardSchedule: { ...schedule, holidays: schedule.holidays.filter((h) => h !== d) },
                    }))}
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              ))}
            </div>
          </div>
        ),
      },
    ],
    playbook: [
      {
        title: 'Extrae cierres de tus asesores humanos',
        desc: 'La IA busca cómo responden tus mejores vendedores sin copiar malos hábitos.',
        body: (
          <div className="p-5 rounded-2xl bg-violet-50/70 dark:bg-violet-950/25 border border-violet-200/60 dark:border-violet-800/40 text-center space-y-3">
            <p className="text-xs text-slate-600 dark:text-slate-300">
              {pendingPb.length > 0
                ? `Tienes ${pendingPb.length} respuesta(s) lista(s) para aprobar en el siguiente paso.`
                : 'Pulsa el botón para analizar tus conversaciones recientes.'}
            </p>
            <button
              type="button"
              onClick={handleExtractPlaybook}
              disabled={isExtractingPb}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-violet-600 text-white text-xs font-black hover:bg-violet-700 disabled:opacity-50"
            >
              {isExtractingPb ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
              {isExtractingPb ? 'Analizando...' : 'Analizar chats ahora'}
            </button>
          </div>
        ),
      },
      {
        title: 'Aprueba solo lo que te convenga',
        desc: 'Ninguna respuesta humana entra a la IA sin tu permiso explícito.',
        body: pendingPb.length === 0 ? (
          <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900 text-xs text-slate-500 flex items-center gap-2.5">
            <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0" />
            <span>No tienes sugerencias pendientes en este momento. Puedes continuar.</span>
          </div>
        ) : (
          <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900 space-y-2.5">
            <p className="text-[11px] font-black text-slate-400 uppercase">Cliente dijo</p>
            <p className="text-xs font-bold text-slate-900 dark:text-white">“{pendingPb[0].objection}”</p>
            <p className="text-[11px] font-black text-violet-500 uppercase pt-1">Asesor respondió</p>
            <p className="text-xs text-slate-700 dark:text-slate-300">{pendingPb[0].winningReply}</p>
            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => onUpdateConfig((prev) => ({
                  ...prev,
                  playbookEntries: (prev.playbookEntries || []).map((e) => (e.id === pendingPb[0].id ? { ...e, status: 'approved' } : e)),
                }))}
                className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 rounded-xl bg-emerald-600 text-white text-xs font-black"
              >
                <Check className="w-3.5 h-3.5" /> Aprobar
              </button>
              <button
                type="button"
                onClick={() => onUpdateConfig((prev) => ({
                  ...prev,
                  playbookEntries: (prev.playbookEntries || []).map((e) => (e.id === pendingPb[0].id ? { ...e, status: 'rejected' } : e)),
                }))}
                className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-500"
              >
                Descartar
              </button>
            </div>
          </div>
        ),
      },
      {
        title: 'Listo para guardar tu Playbook',
        desc: 'Las respuestas aprobadas se usarán como referencia de tono y cierre.',
        body: (
          <div className="p-4 rounded-2xl bg-emerald-50/70 dark:bg-emerald-900/20 text-xs text-emerald-800 dark:text-emerald-200 space-y-1">
            <p className="font-black">✓ Aprobadas activas: {playbookEntries.filter((e) => e.status === 'approved').length}</p>
            <p>Preguntas sin respuesta detectadas: {(config.unansweredQuestions || []).length}</p>
          </div>
        ),
      },
    ],
    versiones: [
      {
        title: 'Respaldo automático en cada guardado',
        desc: 'Si algún cambio no te gusta, puedes restaurar una versión anterior en 1 clic.',
        body: (
          <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900 text-xs text-slate-600 dark:text-slate-300 space-y-1">
            <p className="font-black text-slate-900 dark:text-white">
              Versiones guardadas: {(config.configVersions || []).length} / 10
            </p>
            <p>Cada vez que pulsas “Guardar Cambios”, SmartFlow guarda una copia segura.</p>
          </div>
        ),
      },
      {
        title: 'Control total sobre aprendizajes nocturnos',
        desc: 'En la columna derecha puedes borrar cualquier guía automática que ya no quieras usar.',
        body: (
          <div className="p-4 rounded-2xl bg-emerald-50/70 dark:bg-emerald-900/20 text-xs text-emerald-800 dark:text-emerald-200">
            ✓ Los aprendizajes nocturnos nunca cambian tus precios ni condiciones oficiales.
          </div>
        ),
      },
    ],
  };

  const meta = TAB_META[tab];
  const steps = stepsByTab[tab];
  const activeStep = steps[stepIndex] || steps[0];

  return (
    <GuidedStepModal
      open={open}
      title={meta.title}
      subtitle={meta.subtitle}
      icon={meta.icon}
      stepIndex={stepIndex}
      totalSteps={steps.length}
      percent={tabProgress.percent}
      stepTitle={activeStep.title}
      stepDescription={activeStep.desc}
      finishLabel={meta.finishLabel}
      isBusy={isSaving || isUploading || isSyncingWeb || isExtractingPb}
      onStepChange={setStepIndex}
      onFinish={handleFinish}
      onDismiss={onDismiss}
    >
      {activeStep.body}
    </GuidedStepModal>
  );
};
