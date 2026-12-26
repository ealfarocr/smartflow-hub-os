import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CheckCircle2, Sparkles, ArrowUpRight, Lightbulb, Compass } from 'lucide-react';
import { useAuthStore } from '@/stores/authStore';
import { useSettingsStore } from '@/stores/settingsStore';
import {
  computeToolOnboardingProgress,
  getToolGuideByPath,
  hasDismissedToolAutoOpen,
  loadToolChecklist,
  markToolAutoOpenDismissed,
  saveToolChecklist,
} from './toolOnboardingRegistry';
import { GuidedStepModal } from './GuidedStepModal';

interface ToolOnboardingBarProps {
  pathname: string;
}

export const ToolOnboardingBar = ({ pathname }: ToolOnboardingBarProps) => {
  const navigate = useNavigate();
  const { activeMembership } = useAuthStore();
  const settings = useSettingsStore();
  const tenantId = activeMembership?.tenantId || '';

  const guide = useMemo(() => getToolGuideByPath(pathname), [pathname]);
  const [checkedStepIds, setCheckedStepIds] = useState<string[]>([]);
  const [open, setOpen] = useState(false);
  const [stepIndex, setStepIndex] = useState(0);

  // Cargar checklist persistido al cambiar de herramienta o negocio
  useEffect(() => {
    if (!guide) {
      setOpen(false);
      return;
    }
    setCheckedStepIds(loadToolChecklist(tenantId, guide.id));
    setStepIndex(0);
    setOpen(false);
  }, [guide?.id, tenantId]);

  const progress = useMemo(() => {
    if (!guide) return null;
    return computeToolOnboardingProgress(
      guide.id,
      {
        aiAgentConfig: settings.aiAgentConfig,
        multiAgentConfig: settings.multiAgentConfig,
        company: settings.company,
        branding: settings.branding,
        paypalEmail: (settings as unknown as { paypalEmail?: string }).paypalEmail,
      },
      checkedStepIds
    );
  }, [guide, settings.aiAgentConfig, settings.multiAgentConfig, settings.company, settings.branding, checkedStepIds]);

  // Auto-apertura suave una sola vez en herramientas con <100% (excepto /ai-agent y /conversaciones)
  useEffect(() => {
    if (!guide || !progress) return;
    if (guide.id === 'ai-agent' || guide.id === 'conversaciones') return;
    if (progress.isComplete) return;
    if (hasDismissedToolAutoOpen(tenantId, guide.id)) return;
    const timer = window.setTimeout(() => {
      setOpen(true);
    }, 550);
    return () => window.clearTimeout(timer);
  }, [guide?.id, tenantId, progress?.isComplete]);

  if (!guide || !progress) return null;

  const currentStep = guide.steps[stepIndex] || guide.steps[0];
  const isCurrentDone = Boolean(progress.stepDoneMap[currentStep.id]);

  const toggleStepDone = (stepId: string, forceValue?: boolean) => {
    const exists = checkedStepIds.includes(stepId);
    const shouldCheck = forceValue !== undefined ? forceValue : !exists;
    const next = shouldCheck
      ? [...new Set([...checkedStepIds, stepId])]
      : checkedStepIds.filter((id) => id !== stepId);
    setCheckedStepIds(next);
    saveToolChecklist(tenantId, guide.id, next);
  };

  const handleTriggerClick = () => {
    if (guide.id === 'ai-agent') {
      window.dispatchEvent(new CustomEvent('sf:open-ai-agent-tab-guide'));
      return;
    }
    setStepIndex(0);
    setOpen(true);
  };

  const handleDismiss = () => {
    markToolAutoOpenDismissed(tenantId, guide.id);
    setOpen(false);
  };

  const handleStepChange = (nextIdx: number) => {
    if (nextIdx > stepIndex) {
      toggleStepDone(currentStep.id, true);
    }
    setStepIndex(nextIdx);
  };

  const handleFinish = () => {
    const allIds = guide.steps.map((s) => s.id);
    setCheckedStepIds(allIds);
    saveToolChecklist(tenantId, guide.id, allIds);
    markToolAutoOpenDismissed(tenantId, guide.id);
    setOpen(false);
  };

  return (
    <>
      <button
        type="button"
        onClick={handleTriggerClick}
        title={`Guía paso a paso: ${progress.percent}% completado`}
        className={`inline-flex items-center gap-2 px-2.5 sm:px-3 py-1.5 rounded-full border text-[11px] font-bold transition-all shrink-0 whitespace-nowrap ${
          progress.isComplete
            ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/15'
            : 'bg-white/90 dark:bg-slate-800/90 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-[#1877F2]'
        }`}
      >
        <div className="w-12 sm:w-16 h-1.5 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
          <div
            className={`h-full rounded-full transition-all duration-300 ${
              progress.isComplete ? 'bg-emerald-500' : 'bg-gradient-to-r from-[#1877F2] to-emerald-500'
            }`}
            style={{ width: `${progress.percent}%` }}
          />
        </div>
        <span className="tabular-nums font-black">{progress.percent}%</span>
        <span className="hidden lg:inline text-[10px] opacity-80">
          {progress.isComplete ? 'Lista ✓' : 'Guía paso a paso'}
        </span>
      </button>

      {guide.id !== 'ai-agent' && (
        <GuidedStepModal
          open={open}
          title={guide.title}
          subtitle={guide.subtitle}
          icon={progress.isComplete ? <CheckCircle2 className="w-5 h-5 text-emerald-600" /> : <Compass className="w-5 h-5" />}
          stepIndex={stepIndex}
          totalSteps={guide.steps.length}
          percent={progress.percent}
          stepTitle={currentStep.title}
          stepDescription={currentStep.description}
          nextLabel="Listo, siguiente"
          finishLabel="¡Herramienta lista!"
          onStepChange={handleStepChange}
          onFinish={handleFinish}
          onDismiss={handleDismiss}
        >
          <div className="space-y-3.5">
            <div className="flex items-start gap-2.5 p-3.5 rounded-2xl bg-blue-50/70 dark:bg-blue-950/30 border border-blue-100 dark:border-blue-900/40">
              <Lightbulb className="w-4 h-4 text-[#1877F2] shrink-0 mt-0.5" />
              <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                {currentStep.tip}
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <button
                type="button"
                onClick={() => toggleStepDone(currentStep.id)}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-black border transition-all ${
                  isCurrentDone
                    ? 'bg-emerald-50 dark:bg-emerald-900/25 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300'
                    : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-[#1877F2]'
                }`}
              >
                {isCurrentDone ? <CheckCircle2 className="w-4 h-4" /> : <Sparkles className="w-4 h-4 text-[#1877F2]" />}
                {isCurrentDone ? 'Paso completado' : 'Marcar paso como listo'}
              </button>

              {currentStep.ctaLabel && currentStep.ctaRoute && (
                <button
                  type="button"
                  onClick={() => {
                    toggleStepDone(currentStep.id, true);
                    setOpen(false);
                    navigate(currentStep.ctaRoute!);
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-black hover:opacity-90"
                >
                  {currentStep.ctaLabel}
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        </GuidedStepModal>
      )}
    </>
  );
};
