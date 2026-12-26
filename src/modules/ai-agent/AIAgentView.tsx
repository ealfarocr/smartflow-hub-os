import { useState, useEffect, useRef, useCallback } from 'react';
import { httpsCallable } from 'firebase/functions';
import {
  Bot, Save, Upload, FileText, Package as PackageIcon,
  Trash2, Sparkles, MessageSquare, Brain, Send,
  CheckCircle2, AlertCircle, History, RotateCcw, Wand2, MoonStar
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import { useAuthStore } from '@/stores/authStore';
import { useSettingsStore } from '@/stores/settingsStore';
import { useUIStore } from '@/stores/uiStore';
import { functions, storage } from '@/lib/firebase';
import { AIAgentConfig, AgentConfigVersion } from '@/types';
import {
  createAgentVersionSnapshot,
  applyAgentVersionRollback,
  removeLearnedGuidelineAt,
} from './agentVersioning';
import {
  AGENT_TONE_PRESETS,
  AgentTone,
  buildFriendlyAgentKnowledge,
} from './agentPromptBuilder';
import { SafetyAuditPanel } from './SafetyAuditPanel';
import { GuardSchedulePanel, DEFAULT_GUARD_SCHEDULE } from './GuardSchedulePanel';
import { WebsiteSourcesSection } from './WebsiteSourcesSection';
import { HumanPlaybookPanel } from './HumanPlaybookPanel';
import { AgentTabKey, computeAgentTabsProgress } from './agentTabProgress';
import { AgentTabOnboardingModal } from './AgentTabOnboardingModal';

const QUICK_TEST_PROMPTS = [
  'Hola, ¿qué servicios ofrecen?',
  '¿Cuáles son los precios y horarios?',
  'Quiero agendar una cita',
];

export const AIAgentView = () => {
  const { activeMembership } = useAuthStore();
  const { aiAgentConfig, company, updateSettings } = useSettingsStore();
  const { addToast } = useUIStore();

  const [isSaving, setIsSaving] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [activeTab, setActiveTab] = useState<AgentTabKey>('entrenar');
  const [tabGuideOpen, setTabGuideOpen] = useState(false);
  const [reviewedTabs, setReviewedTabs] = useState<Partial<Record<AgentTabKey, boolean>>>({});
  const knowledgeInputRef = useRef<HTMLInputElement>(null);
  const productInputRef = useRef<HTMLInputElement>(null);
  const [config, setConfig] = useState<AIAgentConfig>({
    knowledgeFiles: [],
    productFiles: [],
  });
  const [manualKnowledge, setManualKnowledge] = useState<string>('');

  // Selector de tono y asistente rápido de 3 preguntas
  const [selectedTone, setSelectedTone] = useState<AgentTone>('amigable');
  const [showQuickWizard, setShowQuickWizard] = useState(false);
  const [wizardWhatYouSell, setWizardWhatYouSell] = useState('');
  const [wizardPricesAndHours, setWizardPricesAndHours] = useState('');
  const [wizardEscalateRule, setWizardEscalateRule] = useState('');

  // Estado para el simulador en vivo
  const [chatMessages, setChatMessages] = useState<{ role: 'user' | 'assistant'; content: string }[]>([]);
  const [inputMessage, setInputMessage] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const [aiUsage, setAiUsage] = useState<{ used: number; limit: number; remaining: number } | null>(null);

  useEffect(() => {
    if (aiAgentConfig) {
      setConfig({
        knowledgeFiles: aiAgentConfig.knowledgeFiles || [],
        productFiles: aiAgentConfig.productFiles || [],
        mediaLibrary: aiAgentConfig.mediaLibrary || [],
        ...(aiAgentConfig.strictMode ? { strictMode: true } : {}),
        ...(aiAgentConfig.defaultBotEnabled ? { defaultBotEnabled: true } : {}),
        ...(aiAgentConfig.autoImproveEnabled ? { autoImproveEnabled: true } : {}),
        ...(Array.isArray(aiAgentConfig.learnedGuidelines) ? { learnedGuidelines: aiAgentConfig.learnedGuidelines } : {}),
        ...(aiAgentConfig.lastAutoImproveAt ? { lastAutoImproveAt: aiAgentConfig.lastAutoImproveAt } : {}),
        ...(aiAgentConfig.crmOnlyPrequalified ? { crmOnlyPrequalified: true } : {}),
        ...(aiAgentConfig.crmMinCreatedAt ? { crmMinCreatedAt: aiAgentConfig.crmMinCreatedAt } : {}),
        ...(aiAgentConfig.customSystemPrompt ? { customSystemPrompt: aiAgentConfig.customSystemPrompt } : {}),
        ...(aiAgentConfig.promptOverrides ? { promptOverrides: aiAgentConfig.promptOverrides } : {}),
        ...(Array.isArray(aiAgentConfig.configVersions) ? { configVersions: aiAgentConfig.configVersions } : {}),
        ...(typeof aiAgentConfig.groundingCheckEnabled === 'boolean' ? { groundingCheckEnabled: aiAgentConfig.groundingCheckEnabled } : {}),
        ...(aiAgentConfig.lastSafetyAudit ? { lastSafetyAudit: aiAgentConfig.lastSafetyAudit } : {}),
        ...(aiAgentConfig.guardSchedule ? { guardSchedule: aiAgentConfig.guardSchedule } : {}),
        ...(Array.isArray(aiAgentConfig.websiteSources) ? { websiteSources: aiAgentConfig.websiteSources } : {}),
        ...(Array.isArray(aiAgentConfig.playbookEntries) ? { playbookEntries: aiAgentConfig.playbookEntries } : {}),
        ...(Array.isArray(aiAgentConfig.unansweredQuestions) ? { unansweredQuestions: aiAgentConfig.unansweredQuestions } : {}),
      });
      setManualKnowledge(
        (aiAgentConfig.knowledgeFiles || []).find(f => f.url === 'manual')?.content || ''
      );
      const ov = (aiAgentConfig.promptOverrides || '').toLowerCase();
      if (ov.includes('breve y directo')) setSelectedTone('directo');
      else if (ov.includes('enfocado en cierre')) setSelectedTone('vendedor');
      else if (ov.includes('profesional')) setSelectedTone('profesional');
      else setSelectedTone('amigable');
    }
  }, [aiAgentConfig]);

  const handleSelectTone = (toneId: AgentTone) => {
    setSelectedTone(toneId);
    const preset = AGENT_TONE_PRESETS.find((t) => t.id === toneId) ?? AGENT_TONE_PRESETS[0];
    const extraRules = (config.promptOverrides || '')
      .split('\n')
      .filter((line) => line.trim() && !line.startsWith('TONO DE ATENCIÓN'));
    const nextOverrides = [
      `TONO DE ATENCIÓN (${preset.label}): ${preset.instruction}`,
      ...extraRules,
    ].join('\n');
    setConfig((prev) => ({ ...prev, promptOverrides: nextOverrides }));
  };

  const handleApplyQuickWizard = () => {
    if (!wizardWhatYouSell.trim() && !wizardPricesAndHours.trim()) {
      addToast('Cuéntanos al menos qué vendes o tus precios y horarios.', 'warning');
      return;
    }
    const built = buildFriendlyAgentKnowledge({
      businessName: company?.tradeName || company?.legalName || activeMembership?.tenantName || 'Nuestro negocio',
      industry: 'General',
      whatYouSell: wizardWhatYouSell,
      pricesAndHours: wizardPricesAndHours,
      tone: selectedTone,
      escalateRule: wizardEscalateRule,
    });
    setManualKnowledge(built.manualKnowledge);
    setConfig((prev) => ({ ...prev, promptOverrides: built.promptOverrides }));
    setShowQuickWizard(false);
    addToast('¡Listo! Información armada. Pulsa "Guardar Cambios" y pruébalo al lado.', 'success');
  };

  const handleSave = async () => {
    if (!activeMembership?.tenantId) return;
    setIsSaving(true);
    try {
      const knowledgeWithManual = [
        ...config.knowledgeFiles.filter(f => f.url !== 'manual'),
        ...(manualKnowledge.trim()
          ? [{ name: 'Información del proyecto', url: 'manual', type: 'text/plain', content: manualKnowledge.trim() }]
          : []),
      ];
      const nextVersions = createAgentVersionSnapshot(config, manualKnowledge, {
        createdBy: activeMembership.email || activeMembership.userId || undefined,
      });
      const finalConfig = { ...config, knowledgeFiles: knowledgeWithManual, configVersions: nextVersions };
      setConfig(finalConfig);
      await updateSettings(activeMembership.tenantId, { aiAgentConfig: finalConfig }, activeMembership.userId || undefined);
      addToast(`Configuración guardada (v${nextVersions[0].version}).`, 'success');
    } catch (error) {
      console.error(error);
      addToast('Error al guardar configuración.', 'error');
    } finally {
      setIsSaving(false);
    }
  };

  const handleRollbackVersion = async (target: AgentConfigVersion) => {
    if (!activeMembership?.tenantId) return;
    if (!window.confirm(`¿Restaurar la versión v${target.version} del Agente IA?`)) return;
    setIsSaving(true);
    try {
      const restored = applyAgentVersionRollback(config, target);
      const nextVersions = createAgentVersionSnapshot(restored.config, restored.manualKnowledge, {
        createdBy: activeMembership.email || activeMembership.userId || undefined,
        note: `Rollback a v${target.version}`,
      });
      const finalConfig = { ...restored.config, configVersions: nextVersions };
      setConfig(finalConfig);
      setManualKnowledge(restored.manualKnowledge);
      await updateSettings(activeMembership.tenantId, { aiAgentConfig: finalConfig }, activeMembership.userId || undefined);
      addToast(`Versión v${target.version} restaurada.`, 'success');
    } catch (error) {
      console.error(error);
      addToast('Error al restaurar versión.', 'error');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteGuideline = async (idx: number) => {
    if (!activeMembership?.tenantId) return;
    const nextGuidelines = removeLearnedGuidelineAt(config.learnedGuidelines, idx);
    const updated = { ...config, learnedGuidelines: nextGuidelines };
    setConfig(updated);
    try {
      await updateSettings(activeMembership.tenantId, { aiAgentConfig: updated }, activeMembership.userId || undefined);
      addToast('Aprendizaje eliminado del agente.', 'success');
    } catch (error) {
      console.error(error);
      addToast('Error al actualizar aprendizajes.', 'error');
    }
  };

  const handleFileUpload = (type: 'knowledge' | 'product') => {
    if (type === 'knowledge') knowledgeInputRef.current?.click();
    else productInputRef.current?.click();
  };

  const handleFileSelected = async (e: React.ChangeEvent<HTMLInputElement>, type: 'knowledge' | 'product') => {
    const file = e.target.files?.[0];
    if (!file || !activeMembership?.tenantId) return;

    const MAX_MB = 5;
    if (file.size > MAX_MB * 1024 * 1024) {
      addToast(`El archivo supera los ${MAX_MB}MB permitidos.`, 'error');
      return;
    }

    setIsUploading(true);
    try {
      let textContent: string | undefined;
      try {
        const { extractTextFromFile } = await import('@/utils/pdfExtract');
        const raw = await extractTextFromFile(file);
        textContent = raw.slice(0, 15000);
      } catch {
        const isTextReadable = ['application/json', 'text/plain', 'text/csv'].includes(file.type) || file.name.endsWith('.json') || file.name.endsWith('.csv');
        if (isTextReadable) textContent = await file.text();
      }

      const storageRef = ref(storage, `tenants/${activeMembership.tenantId}/ai-agent/${type}/${Date.now()}_${file.name}`);
      await uploadBytes(storageRef, file);
      const downloadUrl = await getDownloadURL(storageRef);

      const newFile = {
        name: file.name,
        url: downloadUrl,
        type: file.type || 'application/octet-stream',
        size: file.size,
        ...(textContent && { content: textContent })
      };

      const updated: AIAgentConfig = type === 'knowledge'
        ? { ...config, knowledgeFiles: [...config.knowledgeFiles, newFile] }
        : { ...config, productFiles: [...config.productFiles, newFile] };

      setConfig(updated);

      await updateSettings(activeMembership.tenantId, { aiAgentConfig: updated }, activeMembership.userId || undefined);
      addToast(`✅ "${file.name}" guardado correctamente.`, 'success');
    } catch (err: any) {
      console.error('Error uploading/saving file:', err);
      addToast(`Error: ${err?.message || 'No se pudo subir el archivo. Intenta de nuevo.'}`, 'error');
    } finally {
      setIsUploading(false);
      e.target.value = '';
    }
  };

  const handleRemoveFile = async (type: 'knowledge' | 'product', index: number) => {
    const updated: AIAgentConfig = type === 'knowledge'
      ? { ...config, knowledgeFiles: config.knowledgeFiles.filter((_, i) => i !== index) }
      : { ...config, productFiles: config.productFiles.filter((_, i) => i !== index) };

    setConfig(updated);

    if (activeMembership?.tenantId) {
      await updateSettings(activeMembership.tenantId, { aiAgentConfig: updated }, activeMembership.userId || undefined)
        .catch(() => addToast('Error al guardar cambios.', 'error'));
    }
  };

  const handleSendMessage = useCallback(async (overrideText?: string) => {
    const text = (overrideText ?? inputMessage).trim();
    if (!text || isTyping || !activeMembership?.tenantId) return;

    const userMsg = { role: 'user' as const, content: text };
    const updatedMessages = [...chatMessages, userMsg];
    setChatMessages(updatedMessages);
    if (!overrideText) setInputMessage('');
    setIsTyping(true);

    try {
      const chatFn = httpsCallable<
        { messages: { role: string; content: string }[]; tenantId: string },
        { reply: string; usage?: { used: number; limit: number; remaining: number } }
      >(functions, 'chatWithAgent');

      const result = await chatFn({
        messages: updatedMessages,
        tenantId: activeMembership.tenantId,
      });

      setChatMessages(prev => [...prev, { role: 'assistant', content: result.data.reply }]);
      if (result.data.usage) setAiUsage(result.data.usage);
    } catch (err: any) {
      console.error('chatWithAgent error:', err);
      const isLimit = err?.message?.includes('límite') || err?.code === 'functions/resource-exhausted';
      const errorDetail = err?.message ? ` (${err.code}: ${err.message})` : '';
      setChatMessages(prev => [...prev, {
        role: 'assistant',
        content: isLimit
          ? `⚠️ ${err.message}`
          : `❌ Error al conectar con el Agente IA.${errorDetail}`,
      }]);
    } finally {
      setIsTyping(false);
    }
  }, [inputMessage, isTyping, chatMessages, activeMembership?.tenantId]);

  const isReady = config.knowledgeFiles.length > 0 || config.productFiles.length > 0 || manualKnowledge.trim().length > 0;
  const tenantIdForStorage = activeMembership?.tenantId || 'global';

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(`sf_ai_reviewed_tabs_${tenantIdForStorage}`);
      if (raw) setReviewedTabs(JSON.parse(raw));
      else setReviewedTabs({});
    } catch {
      setReviewedTabs({});
    }
  }, [tenantIdForStorage]);

  const markTabReviewed = useCallback((tabKey: AgentTabKey) => {
    setReviewedTabs((prev) => {
      const next = { ...prev, [tabKey]: true };
      try {
        window.localStorage.setItem(`sf_ai_reviewed_tabs_${tenantIdForStorage}`, JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  }, [tenantIdForStorage]);

  const tabsProgress = computeAgentTabsProgress(config, manualKnowledge, reviewedTabs);
  const activeTabProgress = tabsProgress.tabs[activeTab];

  // Escuchar botón de guía del topbar para abrir el popup de la pestaña activa
  useEffect(() => {
    const handler = () => setTabGuideOpen(true);
    window.addEventListener('sf:open-ai-agent-tab-guide', handler);
    return () => window.removeEventListener('sf:open-ai-agent-tab-guide', handler);
  }, []);

  // Auto-apertura suave una sola vez si Entra por primera vez con <60% en Entrenar
  useEffect(() => {
    if (!activeMembership?.tenantId) return;
    if (tabsProgress.tabs.entrenar.percent >= 60) return;
    const dismissKey = `sf_ai_entrenar_autodismiss_${activeMembership.tenantId}`;
    try {
      if (window.localStorage.getItem(dismissKey) === '1') return;
    } catch {
      return;
    }
    const timer = window.setTimeout(() => {
      setTabGuideOpen(true);
    }, 650);
    return () => window.clearTimeout(timer);
  }, [activeMembership?.tenantId, tabsProgress.tabs.entrenar.percent]);

  const handleDismissTabGuide = () => {
    if (activeMembership?.tenantId) {
      try {
        window.localStorage.setItem(`sf_ai_entrenar_autodismiss_${activeMembership.tenantId}`, '1');
      } catch {
        // ignore
      }
    }
    setTabGuideOpen(false);
  };

  return (
    <div className="max-w-7xl mx-auto space-y-6 pb-20">
      {/* Inputs de archivo ocultos */}
      <input ref={knowledgeInputRef} type="file" accept=".pdf,.txt,.json,.csv,.docx" className="hidden" onChange={e => handleFileSelected(e, 'knowledge')} />
      <input ref={productInputRef} type="file" accept=".pdf,.txt,.json,.csv,.xlsx,.docx" className="hidden" onChange={e => handleFileSelected(e, 'product')} />

      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white dark:bg-slate-800 p-6 sm:p-7 rounded-[2rem] border border-slate-200 dark:border-slate-700 shadow-sm">
        <div className="flex items-center gap-4">
          <div className={`p-3.5 rounded-2xl shadow-xl transition-all duration-500 ${isReady ? 'bg-emerald-500 shadow-emerald-500/20' : 'bg-[#1877F2] shadow-blue-500/20'}`}>
            <Bot className="w-8 h-8 text-white" />
          </div>
          <div>
            <div className="flex items-center gap-2 mb-0.5 flex-wrap">
              <h1 className="text-2xl font-black tracking-tight text-slate-900 dark:text-white">Mi Agente IA</h1>
              {isReady ? (
                <span className="flex items-center gap-1 px-2 py-0.5 bg-emerald-100 dark:bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 text-[10px] font-black rounded-full uppercase tracking-widest">
                  <CheckCircle2 className="w-3 h-3" /> Listo
                </span>
              ) : (
                <span className="flex items-center gap-1 px-2 py-0.5 bg-amber-100 dark:bg-amber-500/20 text-amber-600 dark:text-amber-400 text-[10px] font-black rounded-full uppercase tracking-widest">
                  <AlertCircle className="w-3 h-3" /> Falta Info
                </span>
              )}
            </div>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
              Edita en lenguaje normal a la izquierda y pruébalo al instante a la derecha. El motor de IA ya está conectado en el servidor.
            </p>
            {/* Barra de progreso general */}
            <div className="mt-3 flex items-center gap-3 max-w-sm">
              <div className="flex-1 h-2 rounded-full bg-slate-100 dark:bg-slate-700 overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${
                    tabsProgress.overallPercent === 100
                      ? 'bg-emerald-500'
                      : 'bg-gradient-to-r from-[#1877F2] to-emerald-500'
                  }`}
                  style={{ width: `${tabsProgress.overallPercent}%` }}
                />
              </div>
              <span className="text-[11px] font-black tabular-nums text-slate-700 dark:text-slate-200 whitespace-nowrap">
                {tabsProgress.overallPercent}% listo
              </span>
            </div>
          </div>
        </div>
        <button
          onClick={handleSave}
          disabled={isSaving}
          className="flex items-center justify-center gap-2 bg-[#1877F2] hover:bg-[#166fe5] text-white px-6 py-3.5 rounded-2xl font-black text-xs uppercase tracking-widest shadow-lg shadow-[#1877F2]/20 transition-all disabled:opacity-50 shrink-0"
        >
          {isSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
          {isSaving ? 'Guardando...' : 'Guardar Cambios'}
        </button>
      </div>

      {/* Pestañas simples con porcentaje real por pestaña */}
      <div className="flex flex-wrap gap-1 p-1.5 bg-slate-100 dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 w-full max-w-4xl">
        <button
          onClick={() => setActiveTab('entrenar')}
          className={`flex-1 min-w-[125px] flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl text-[11px] font-black transition-all ${activeTab === 'entrenar' ? 'bg-white dark:bg-slate-800 shadow-sm text-[#1877F2]' : 'text-slate-500 hover:text-slate-700'}`}
        >
          <Brain className="w-3.5 h-3.5" /> ENTRENAR
          <span className={`px-1.5 py-0.5 rounded-full text-[9px] font-black tabular-nums ${tabsProgress.tabs.entrenar.isComplete ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300' : 'bg-slate-200/70 dark:bg-slate-700 text-slate-600 dark:text-slate-300'}`}>
            {tabsProgress.tabs.entrenar.percent}%
          </span>
        </button>
        <button
          onClick={() => setActiveTab('documentos')}
          className={`flex-1 min-w-[140px] flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl text-[11px] font-black transition-all ${activeTab === 'documentos' ? 'bg-white dark:bg-slate-800 shadow-sm text-[#1877F2]' : 'text-slate-500 hover:text-slate-700'}`}
        >
          <FileText className="w-3.5 h-3.5" /> FUENTES / WEB
          <span className={`px-1.5 py-0.5 rounded-full text-[9px] font-black tabular-nums ${tabsProgress.tabs.documentos.isComplete ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300' : 'bg-slate-200/70 dark:bg-slate-700 text-slate-600 dark:text-slate-300'}`}>
            {tabsProgress.tabs.documentos.percent}%
          </span>
        </button>
        <button
          onClick={() => setActiveTab('guardia')}
          className={`flex-1 min-w-[135px] flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl text-[11px] font-black transition-all ${activeTab === 'guardia' ? 'bg-white dark:bg-slate-800 shadow-sm text-[#1877F2]' : 'text-slate-500 hover:text-slate-700'}`}
        >
          <MoonStar className="w-3.5 h-3.5" /> GUARDIA 24/7
          <span className={`px-1.5 py-0.5 rounded-full text-[9px] font-black tabular-nums ${tabsProgress.tabs.guardia.isComplete ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300' : 'bg-slate-200/70 dark:bg-slate-700 text-slate-600 dark:text-slate-300'}`}>
            {tabsProgress.tabs.guardia.percent}%
          </span>
        </button>
        <button
          onClick={() => setActiveTab('playbook')}
          className={`flex-1 min-w-[130px] flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl text-[11px] font-black transition-all ${activeTab === 'playbook' ? 'bg-white dark:bg-slate-800 shadow-sm text-[#1877F2]' : 'text-slate-500 hover:text-slate-700'}`}
        >
          <Sparkles className="w-3.5 h-3.5" /> PLAYBOOK
          {(config.playbookEntries || []).filter((e) => e.status === 'pending').length > 0 ? (
            <span className="ml-0.5 px-1.5 py-0.5 rounded-full bg-amber-500 text-white text-[9px] font-black">
              {(config.playbookEntries || []).filter((e) => e.status === 'pending').length}
            </span>
          ) : (
            <span className={`px-1.5 py-0.5 rounded-full text-[9px] font-black tabular-nums ${tabsProgress.tabs.playbook.isComplete ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300' : 'bg-slate-200/70 dark:bg-slate-700 text-slate-600 dark:text-slate-300'}`}>
              {tabsProgress.tabs.playbook.percent}%
            </span>
          )}
        </button>
        <button
          onClick={() => setActiveTab('versiones')}
          className={`flex-1 min-w-[125px] flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl text-[11px] font-black transition-all ${activeTab === 'versiones' ? 'bg-white dark:bg-slate-800 shadow-sm text-[#1877F2]' : 'text-slate-500 hover:text-slate-700'}`}
        >
          <History className="w-3.5 h-3.5" /> VERSIONES
          <span className={`px-1.5 py-0.5 rounded-full text-[9px] font-black tabular-nums ${tabsProgress.tabs.versiones.isComplete ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300' : 'bg-slate-200/70 dark:bg-slate-700 text-slate-600 dark:text-slate-300'}`}>
            {tabsProgress.tabs.versiones.percent}%
          </span>
        </button>
      </div>

      {/* Barra de progreso de la pestaña activa + acceso al popup paso a paso */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-5 py-3.5 rounded-2xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shadow-sm">
        <div className="flex-1 min-w-0 space-y-1.5">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="font-black text-slate-900 dark:text-white truncate">
              {activeTabProgress.label}: <span className="font-medium text-slate-500 dark:text-slate-400">{activeTabProgress.missingHint}</span>
            </span>
            <span className={`tabular-nums font-black shrink-0 ${activeTabProgress.isComplete ? 'text-emerald-600 dark:text-emerald-400' : 'text-[#1877F2]'}`}>
              {activeTabProgress.percent}%
            </span>
          </div>
          <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-700 overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-300 ${
                activeTabProgress.isComplete
                  ? 'bg-emerald-500'
                  : 'bg-gradient-to-r from-[#1877F2] to-emerald-500'
              }`}
              style={{ width: `${activeTabProgress.percent}%` }}
            />
          </div>
        </div>
        <button
          type="button"
          onClick={() => setTabGuideOpen(true)}
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-black hover:opacity-90 transition-all shrink-0"
        >
          <Sparkles className="w-3.5 h-3.5" />
          Configurar paso a paso
        </button>
      </div>

      <AnimatePresence mode="wait">
        {activeTab === 'entrenar' && (
          <motion.div
            key="entrenar"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start"
          >
            {/* Columna izquierda (7 cols): configuración simple en lenguaje humano */}
            <div className="lg:col-span-7 space-y-5">
              {/* Tono / Personalidad */}
              <div className="bg-white dark:bg-slate-800 rounded-[2rem] p-6 border border-slate-200 dark:border-slate-700 shadow-sm space-y-4">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div>
                    <h2 className="font-black text-slate-900 dark:text-white text-base">1. ¿Cómo quieres que hable tu asistente?</h2>
                    <p className="text-xs text-slate-400">Elige una personalidad. No tienes que escribir prompts técnicos.</p>
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {AGENT_TONE_PRESETS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => handleSelectTone(preset.id)}
                      className={`p-3.5 rounded-2xl border-2 text-left transition-all ${
                        selectedTone === preset.id
                          ? 'border-[#1877F2] bg-blue-50/60 dark:bg-blue-950/30'
                          : 'border-slate-100 dark:border-slate-700/60 hover:border-slate-300'
                      }`}
                    >
                      <p className="text-sm font-black text-slate-900 dark:text-white">
                        {preset.emoji} {preset.label}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">{preset.desc}</p>
                    </button>
                  ))}
                </div>
              </div>

              {/* Editor principal + Asistente rápido */}
              <div className="bg-white dark:bg-slate-800 rounded-[2rem] p-6 border border-slate-200 dark:border-slate-700 shadow-sm space-y-4">
                <div className="flex items-center justify-between gap-3 flex-wrap">
                  <div>
                    <h2 className="font-black text-slate-900 dark:text-white text-base">2. Información de tu negocio</h2>
                    <p className="text-xs text-slate-400">Escribe con tus palabras qué vendes, precios, horarios y ubicación.</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowQuickWizard((v) => !v)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-violet-50 dark:bg-violet-900/20 text-violet-700 dark:text-violet-300 border border-violet-200/70 dark:border-violet-800/40 text-xs font-black hover:bg-violet-100 transition-colors"
                  >
                    <Wand2 className="w-3.5 h-3.5" /> ✨ Asistente rápido (3 preguntas)
                  </button>
                </div>

                {showQuickWizard && (
                  <div className="p-4 rounded-2xl bg-violet-50/60 dark:bg-violet-950/20 border border-violet-200/70 dark:border-violet-800/40 space-y-3">
                    <div className="space-y-1">
                      <label className="text-xs font-bold text-slate-700 dark:text-slate-200">¿Qué vendes o qué servicios ofreces?</label>
                      <textarea
                        value={wizardWhatYouSell}
                        onChange={(e) => setWizardWhatYouSell(e.target.value)}
                        rows={2}
                        placeholder="Ej: Limpiezas dentales, blanqueamiento y valoración general."
                        className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-3.5 py-2.5 text-sm outline-none"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-bold text-slate-700 dark:text-slate-200">¿Precios aproximados y horarios?</label>
                      <textarea
                        value={wizardPricesAndHours}
                        onChange={(e) => setWizardPricesAndHours(e.target.value)}
                        rows={2}
                        placeholder="Ej: Limpieza $45 USD. Lunes a sábado de 8am a 6pm."
                        className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-3.5 py-2.5 text-sm outline-none"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-bold text-slate-700 dark:text-slate-200">¿Cuándo debe pasar el chat a una persona? (opcional)</label>
                      <input
                        type="text"
                        value={wizardEscalateRule}
                        onChange={(e) => setWizardEscalateRule(e.target.value)}
                        placeholder="Ej: Cuando pida descuento especial o tenga una urgencia."
                        className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-3.5 py-2.5 text-sm outline-none"
                      />
                    </div>
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setShowQuickWizard(false)}
                        className="px-3.5 py-2 text-xs font-bold text-slate-500 hover:text-slate-700"
                      >
                        Cancelar
                      </button>
                      <button
                        type="button"
                        onClick={handleApplyQuickWizard}
                        className="px-4 py-2 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-xs font-black"
                      >
                        Generar información
                      </button>
                    </div>
                  </div>
                )}

                <textarea
                  value={manualKnowledge}
                  onChange={e => setManualKnowledge(e.target.value)}
                  placeholder="Ej: Somos Clínica Sonrisa. Ofrecemos limpieza dental ($45 USD), blanqueamiento y ortodoncia. Atendemos de lunes a sábado de 8:00 a.m. a 6:00 p.m. Aceptamos tarjeta, efectivo y transferencia..."
                  rows={8}
                  maxLength={15000}
                  className="w-full bg-slate-50 dark:bg-slate-900 border-2 border-transparent focus:border-[#1877F2]/30 rounded-2xl px-4 py-3.5 text-sm text-slate-700 dark:text-slate-200 outline-none resize-y leading-relaxed transition-all"
                />
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-slate-400">{manualKnowledge.length.toLocaleString()} / 15,000 caracteres</span>
                  <span className="text-emerald-600 font-bold">✓ Datos privados de tu negocio</span>
                </div>
              </div>

              {/* 3 interruptores claros */}
              <div className="bg-white dark:bg-slate-800 rounded-[2rem] p-6 border border-slate-200 dark:border-slate-700 shadow-sm space-y-3">
                <h2 className="font-black text-slate-900 dark:text-white text-base mb-1">3. Reglas rápidas</h2>

                <label className="flex items-start justify-between gap-4 p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-900/50 cursor-pointer">
                  <div>
                    <p className="text-sm font-bold text-slate-900 dark:text-white">Responder automáticamente chats nuevos</p>
                    <p className="text-xs text-slate-500">Cada persona que te escriba recibirá respuesta de tu IA al instante.</p>
                  </div>
                  <input
                    type="checkbox"
                    checked={Boolean(config.defaultBotEnabled)}
                    onChange={(e) => setConfig((prev) => ({ ...prev, defaultBotEnabled: e.target.checked }))}
                    className="mt-1 w-5 h-5 rounded accent-[#1877F2] shrink-0"
                  />
                </label>

                <label className="flex items-start justify-between gap-4 p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-900/50 cursor-pointer">
                  <div>
                    <p className="text-sm font-bold text-slate-900 dark:text-white">Solo responder con mi información</p>
                    <p className="text-xs text-slate-500">Evita inventar datos: si no está en tu texto o documentos, avisa a un asesor.</p>
                  </div>
                  <input
                    type="checkbox"
                    checked={Boolean(config.strictMode)}
                    onChange={(e) => setConfig((prev) => ({ ...prev, strictMode: e.target.checked }))}
                    className="mt-1 w-5 h-5 rounded accent-[#1877F2] shrink-0"
                  />
                </label>

                <label className="flex items-start justify-between gap-4 p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-900/50 cursor-pointer">
                  <div>
                    <p className="text-sm font-bold text-slate-900 dark:text-white">Aprender mejoras de tono automáticamente</p>
                    <p className="text-xs text-slate-500">Revisa chats reales cada noche para sugerir mejoras seguras (sin tocar precios).</p>
                  </div>
                  <input
                    type="checkbox"
                    checked={Boolean(config.autoImproveEnabled)}
                    onChange={(e) => setConfig((prev) => ({ ...prev, autoImproveEnabled: e.target.checked }))}
                    className="mt-1 w-5 h-5 rounded accent-[#1877F2] shrink-0"
                  />
                </label>
              </div>

              {/* Fase 1 — Doble Escudo + Prueba de Fuego */}
              <SafetyAuditPanel
                tenantId={activeMembership?.tenantId || ''}
                groundingCheckEnabled={config.groundingCheckEnabled !== false}
                lastSafetyAudit={config.lastSafetyAudit}
                onToggleGrounding={(enabled) => setConfig((prev) => ({ ...prev, groundingCheckEnabled: enabled }))}
                onAuditComplete={(summary) => setConfig((prev) => ({ ...prev, lastSafetyAudit: summary }))}
              />
            </div>

            {/* Columna derecha (5 cols): Simulador en vivo */}
            <div className="lg:col-span-5 lg:sticky lg:top-4">
              <div className="bg-white dark:bg-slate-800 rounded-[2rem] border border-slate-200 dark:border-slate-700 shadow-lg flex flex-col h-[640px] overflow-hidden">
                <div className="px-5 py-4 bg-slate-50 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="relative">
                      <div className="w-10 h-10 rounded-xl bg-[#1877F2] flex items-center justify-center text-white">
                        <Bot className="w-5 h-5" />
                      </div>
                      <div className="absolute -right-0.5 -bottom-0.5 w-3 h-3 bg-emerald-500 border-2 border-white dark:border-slate-900 rounded-full" />
                    </div>
                    <div>
                      <h3 className="font-black text-sm text-slate-900 dark:text-white">Simulador en Vivo</h3>
                      <p className="text-[10px] font-bold text-emerald-500 uppercase tracking-widest">Prueba antes de activar</p>
                    </div>
                  </div>
                  <button
                    onClick={() => setChatMessages([])}
                    className="text-[10px] font-black text-slate-400 hover:text-red-500 uppercase tracking-widest transition-colors"
                  >
                    Limpiar
                  </button>
                </div>

                <div className="flex-1 overflow-y-auto p-4 space-y-3 custom-scrollbar">
                  {chatMessages.length === 0 ? (
                    <div className="h-full flex flex-col items-center justify-center text-center space-y-3 px-4">
                      <div className="p-4 bg-slate-50 dark:bg-slate-900 rounded-2xl border-2 border-dashed border-slate-200 dark:border-slate-700">
                        <MessageSquare className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto" />
                      </div>
                      <div>
                        <h4 className="text-sm font-black text-slate-900 dark:text-white">Habla con tu Agente IA</h4>
                        <p className="text-xs text-slate-400 mt-1">
                          Toca una pregunta rápida abajo o escribe como si fueras un cliente.
                        </p>
                      </div>
                    </div>
                  ) : (
                    chatMessages.map((msg, i) => (
                      <motion.div
                        key={i}
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                      >
                        <div className={`max-w-[85%] px-4 py-3 rounded-2xl text-xs sm:text-sm leading-relaxed shadow-sm whitespace-pre-wrap ${
                          msg.role === 'user'
                            ? 'bg-[#1877F2] text-white rounded-tr-sm'
                            : 'bg-slate-100 dark:bg-slate-900 text-slate-800 dark:text-slate-200 rounded-tl-sm'
                        }`}>
                          {msg.content}
                        </div>
                      </motion.div>
                    ))
                  )}
                  {isTyping && (
                    <div className="flex justify-start">
                      <div className="bg-slate-100 dark:bg-slate-900 px-4 py-3 rounded-2xl rounded-tl-sm flex gap-1">
                        <span className="w-1.5 h-1.5 bg-slate-400 rounded-full animate-bounce [animation-delay:-0.3s]" />
                        <span className="w-1.5 h-1.5 bg-slate-400 rounded-full animate-bounce [animation-delay:-0.15s]" />
                        <span className="w-1.5 h-1.5 bg-slate-400 rounded-full animate-bounce" />
                      </div>
                    </div>
                  )}
                </div>

                {/* Preguntas rápidas */}
                <div className="px-4 py-2.5 bg-slate-50/70 dark:bg-slate-900/50 border-t border-slate-100 dark:border-slate-800 flex flex-wrap gap-1.5">
                  {QUICK_TEST_PROMPTS.map((q) => (
                    <button
                      key={q}
                      type="button"
                      disabled={isTyping}
                      onClick={() => handleSendMessage(q)}
                      className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-[#1877F2] hover:text-[#1877F2] transition-colors disabled:opacity-50"
                    >
                      {q}
                    </button>
                  ))}
                </div>

                <div className="p-4 bg-slate-50 dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800">
                  {aiUsage && (
                    <div className="flex items-center justify-between mb-2 px-1 text-[11px]">
                      <span className="text-slate-400">
                        Consultas: <strong className="text-slate-600 dark:text-slate-300">{aiUsage.used} / {aiUsage.limit}</strong>
                      </span>
                      <span className={`font-bold ${aiUsage.remaining <= 10 ? 'text-amber-500' : 'text-emerald-500'}`}>
                        {aiUsage.remaining} restantes
                      </span>
                    </div>
                  )}
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={inputMessage}
                      onChange={(e) => setInputMessage(e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && handleSendMessage()}
                      placeholder="Escribe tu prueba..."
                      className="flex-1 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 focus:border-[#1877F2] rounded-xl px-4 py-3 text-sm outline-none"
                    />
                    <button
                      onClick={() => handleSendMessage()}
                      disabled={!inputMessage.trim() || isTyping}
                      className="p-3 bg-[#1877F2] hover:bg-[#166fe5] text-white rounded-xl shadow-md active:scale-95 transition-all disabled:opacity-50"
                    >
                      <Send className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </motion.div>
        )}

        {activeTab === 'documentos' && (
          <motion.div
            key="documentos"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className="space-y-6"
          >
            {/* Base de Conocimiento */}
            <div className="bg-white dark:bg-slate-800 rounded-[2rem] p-6 sm:p-8 border border-slate-200 dark:border-slate-700 shadow-sm">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 rounded-2xl bg-indigo-50 dark:bg-indigo-900/20 flex items-center justify-center text-indigo-600">
                    <Brain className="w-6 h-6" />
                  </div>
                  <div>
                    <h3 className="font-black text-slate-900 dark:text-white text-lg">Cerebro del Negocio</h3>
                    <p className="text-xs text-slate-400">Sube folletos, políticas o preguntas frecuentes (PDF, DOCX, TXT).</p>
                  </div>
                </div>
                <button
                  onClick={() => handleFileUpload('knowledge')}
                  disabled={isUploading}
                  className="flex items-center justify-center gap-2 px-6 py-3 bg-slate-100 dark:bg-slate-900 text-slate-900 dark:text-white rounded-xl font-black text-xs uppercase tracking-wider hover:bg-[#1877F2] hover:text-white transition-all disabled:opacity-50"
                >
                  {isUploading ? <div className="w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin" /> : <Upload className="w-4 h-4" />}
                  {isUploading ? 'SUBIENDO...' : 'SUBIR DOCUMENTOS'}
                </button>
              </div>

              {config.knowledgeFiles.length === 0 ? (
                <div className="text-center py-14 bg-slate-50 dark:bg-slate-950/30 rounded-2xl border-2 border-dashed border-slate-200 dark:border-slate-800">
                  <FileText className="w-12 h-12 text-slate-300 dark:text-slate-700 mx-auto mb-3" />
                  <p className="text-sm font-bold text-slate-400">Aún no has subido documentos.</p>
                  <p className="text-xs text-slate-400 mt-1">Formatos aceptados: PDF, DOCX, TXT</p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                  {config.knowledgeFiles.map((file, idx) => (
                    <div key={idx} className="flex items-center justify-between p-4 bg-slate-50 dark:bg-slate-900/50 border border-slate-100 dark:border-slate-800 rounded-2xl">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="p-2.5 bg-white dark:bg-slate-800 rounded-xl shadow-sm shrink-0">
                          <FileText className="w-4 h-4 text-[#1877F2]" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-black text-slate-900 dark:text-white truncate">{file.name}</p>
                          <p className="text-[10px] font-bold text-slate-400">{file.url === 'manual' ? 'Texto directo' : 'Documento'}</p>
                        </div>
                      </div>
                      <button onClick={() => handleRemoveFile('knowledge', idx)} className="text-slate-300 hover:text-red-500 p-2 transition-colors shrink-0">
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Listas de precios */}
            <div className="bg-white dark:bg-slate-800 rounded-[2rem] p-6 sm:p-8 border border-slate-200 dark:border-slate-700 shadow-sm">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 rounded-2xl bg-emerald-50 dark:bg-emerald-900/20 flex items-center justify-center text-emerald-500">
                    <PackageIcon className="w-6 h-6" />
                  </div>
                  <div>
                    <h3 className="font-black text-slate-900 dark:text-white text-lg">Listas de Precios</h3>
                    <p className="text-xs text-slate-400">Sube listas de precios, tarifas o inventario (PDF, CSV, XLSX).</p>
                  </div>
                </div>
                <button
                  onClick={() => handleFileUpload('product')}
                  disabled={isUploading}
                  className="flex items-center justify-center gap-2 px-6 py-3 bg-slate-100 dark:bg-slate-900 text-slate-900 dark:text-white rounded-xl font-black text-xs uppercase tracking-wider hover:bg-emerald-500 hover:text-white transition-all disabled:opacity-50"
                >
                  {isUploading ? <div className="w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin" /> : <Upload className="w-4 h-4" />}
                  {isUploading ? 'SUBIENDO...' : 'SUBIR TABLAS / CSV'}
                </button>
              </div>

              {config.productFiles.length === 0 ? (
                <div className="text-center py-14 bg-slate-50 dark:bg-slate-950/30 rounded-2xl border-2 border-dashed border-slate-200 dark:border-slate-800">
                  <PackageIcon className="w-12 h-12 text-slate-300 dark:text-slate-700 mx-auto mb-3" />
                  <p className="text-sm font-bold text-slate-400">Sube tus listas de precios o inventario.</p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                  {config.productFiles.map((file, idx) => (
                    <div key={idx} className="flex items-center justify-between p-4 bg-slate-50 dark:bg-slate-900/50 border border-slate-100 dark:border-slate-800 rounded-2xl">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="p-2.5 bg-white dark:bg-slate-800 rounded-xl shadow-sm shrink-0">
                          <PackageIcon className="w-4 h-4 text-emerald-500" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-black text-slate-900 dark:text-white truncate">{file.name}</p>
                          <p className="text-[10px] font-bold text-slate-400">Excel / CSV / PDF</p>
                        </div>
                      </div>
                      <button onClick={() => handleRemoveFile('product', idx)} className="text-slate-300 hover:text-red-500 p-2 transition-colors shrink-0">
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Fase 3 — Página Web oficial sincronizada */}
            <WebsiteSourcesSection
              tenantId={activeMembership?.tenantId || ''}
              sources={config.websiteSources || []}
              onChange={(next) => setConfig((prev) => ({ ...prev, websiteSources: next }))}
            />
          </motion.div>
        )}

        {activeTab === 'guardia' && (
          <motion.div
            key="guardia"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
          >
            <GuardSchedulePanel
              schedule={config.guardSchedule || DEFAULT_GUARD_SCHEDULE}
              onChange={(next) => setConfig((prev) => ({ ...prev, guardSchedule: next }))}
            />
          </motion.div>
        )}

        {activeTab === 'playbook' && (
          <motion.div
            key="playbook"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
          >
            <HumanPlaybookPanel
              tenantId={activeMembership?.tenantId || ''}
              entries={config.playbookEntries || []}
              unansweredQuestions={config.unansweredQuestions || []}
              onUpdateEntries={(next) => setConfig((prev) => ({ ...prev, playbookEntries: next }))}
              onUpdateUnanswered={(next) => setConfig((prev) => ({ ...prev, unansweredQuestions: next }))}
              onInsertQuestionToKnowledge={(question) => {
                setManualKnowledge((prev) => `${prev.trim()}${prev.trim() ? '\n\n' : ''}Pregunta frecuente: ${question}\nRespuesta oficial: `);
                setActiveTab('entrenar');
                addToast('Pregunta copiada al editor. Escribe la respuesta oficial y guarda.', 'info');
              }}
            />
          </motion.div>
        )}

        {activeTab === 'versiones' && (
          <motion.div
            key="versiones"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className="grid grid-cols-1 lg:grid-cols-2 gap-6"
          >
            {/* Historial de versiones con rollback en 1 clic */}
            <div className="bg-white dark:bg-slate-800 rounded-[2rem] p-6 border border-slate-200 dark:border-slate-700 shadow-sm space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-2xl bg-indigo-50 dark:bg-indigo-900/20 flex items-center justify-center text-indigo-600">
                    <History className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="font-black text-slate-900 dark:text-white text-base">Historial de Versiones</h3>
                    <p className="text-[11px] text-slate-400">Cada guardado crea un respaldo con rollback en 1 clic.</p>
                  </div>
                </div>
                <span className="text-xs font-black px-2.5 py-1 rounded-full bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300">
                  {(config.configVersions || []).length} / 10
                </span>
              </div>

              {(config.configVersions || []).length === 0 ? (
                <div className="py-10 text-center text-xs text-slate-400">
                  Aún no hay versiones guardadas. Al pulsar "Guardar Cambios" se creará la versión v1.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {(config.configVersions || []).map((ver, idx) => (
                    <div
                      key={`${ver.version}-${ver.createdAt}`}
                      className="flex items-center justify-between gap-3 p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-900/50 border border-slate-100 dark:border-slate-700/60"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-black text-slate-900 dark:text-white">v{ver.version}</span>
                          {idx === 0 && (
                            <span className="text-[9px] font-black uppercase px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300">
                              Activa
                            </span>
                          )}
                          <span className="text-[11px] text-slate-500 truncate">{ver.note || 'Guardado'}</span>
                        </div>
                        <p className="text-[10px] text-slate-400 mt-0.5 truncate">
                          {new Date(ver.createdAt).toLocaleString()} {ver.createdBy ? `· ${ver.createdBy}` : ''}
                        </p>
                      </div>
                      {idx > 0 && (
                        <button
                          onClick={() => handleRollbackVersion(ver)}
                          disabled={isSaving}
                          className="shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-600 text-xs font-bold text-slate-700 dark:text-slate-200 hover:border-[#1877F2] hover:text-[#1877F2] transition-colors disabled:opacity-50"
                        >
                          <RotateCcw className="w-3.5 h-3.5" /> Restaurar
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Supervisión humana de aprendizajes nocturnos */}
            <div className="bg-white dark:bg-slate-800 rounded-[2rem] p-6 border border-slate-200 dark:border-slate-700 shadow-sm space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-2xl bg-emerald-50 dark:bg-emerald-900/20 flex items-center justify-center text-emerald-600">
                    <Sparkles className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="font-black text-slate-900 dark:text-white text-base">Aprendizajes Activos</h3>
                    <p className="text-[11px] text-slate-400">
                      Guías de tono/objeciones activas (puedes retirar cualquiera).
                    </p>
                  </div>
                </div>
                <span className="text-xs font-black px-2.5 py-1 rounded-full bg-emerald-50 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-300">
                  {(config.learnedGuidelines || []).length}
                </span>
              </div>

              {(config.learnedGuidelines || []).length === 0 ? (
                <div className="py-10 text-center text-xs text-slate-400">
                  No hay aprendizajes automáticos activos todavía.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {(config.learnedGuidelines || []).map((rule, idx) => (
                    <div
                      key={idx}
                      className="flex items-start justify-between gap-3 p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-900/50 border border-slate-100 dark:border-slate-700/60"
                    >
                      <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">{rule}</p>
                      <button
                        onClick={() => handleDeleteGuideline(idx)}
                        title="Retirar aprendizaje"
                        className="shrink-0 p-1.5 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-900/20 transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <AgentTabOnboardingModal
        open={tabGuideOpen}
        tab={activeTab}
        tabProgress={activeTabProgress}
        tenantId={activeMembership?.tenantId || ''}
        config={config}
        manualKnowledge={manualKnowledge}
        selectedTone={selectedTone}
        isUploading={isUploading}
        isSaving={isSaving}
        onSelectTone={handleSelectTone}
        onChangeManualKnowledge={setManualKnowledge}
        onUpdateConfig={(updater) => setConfig(updater)}
        onUploadKnowledge={() => handleFileUpload('knowledge')}
        onUploadProduct={() => handleFileUpload('product')}
        onSave={handleSave}
        onMarkTabReviewed={markTabReviewed}
        onDismiss={handleDismissTabGuide}
      />
    </div>
  );
};

const Loader2 = ({ className }: { className?: string }) => (
  <svg className={`animate-spin ${className}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M21 12a9 9 0 1 1-6.219-8.56" />
  </svg>
);
