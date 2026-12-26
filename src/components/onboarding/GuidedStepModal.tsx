import { useEffect } from 'react';
import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowLeft, ArrowRight, Check, X, Loader2 } from 'lucide-react';
import {
  playMenuCloseSound,
  playMenuSelectSound,
  playPanelOpenSound,
  playSuccessPulseSound,
} from '@/utils/uiSounds';

export interface GuidedStepModalProps {
  open: boolean;
  title: string;
  subtitle?: string;
  icon?: ReactNode;
  stepIndex: number;
  totalSteps: number;
  percent: number;
  stepTitle: string;
  stepDescription?: string;
  children: ReactNode;
  nextLabel?: string;
  finishLabel?: string;
  canProceed?: boolean;
  isBusy?: boolean;
  onStepChange: (nextIndex: number) => void;
  onFinish: () => void;
  onDismiss: () => void;
}

export const GuidedStepModal = ({
  open,
  title,
  subtitle,
  icon,
  stepIndex,
  totalSteps,
  percent,
  stepTitle,
  stepDescription,
  children,
  nextLabel = 'Siguiente',
  finishLabel = 'Finalizar',
  canProceed = true,
  isBusy = false,
  onStepChange,
  onFinish,
  onDismiss,
}: GuidedStepModalProps) => {
  const safeTotal = Math.max(1, totalSteps);
  const clampedStep = Math.max(0, Math.min(safeTotal - 1, stepIndex));
  const clampedPercent = Math.max(0, Math.min(100, Math.round(percent)));
  const isLastStep = clampedStep >= safeTotal - 1;

  useEffect(() => {
    if (!open) return;
    playPanelOpenSound();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        playMenuCloseSound();
        onDismiss();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onDismiss]);

  if (typeof document === 'undefined') return null;

  const handleClose = () => {
    playMenuCloseSound();
    onDismiss();
  };

  const handlePrev = () => {
    if (clampedStep <= 0 || isBusy) return;
    playMenuSelectSound();
    onStepChange(clampedStep - 1);
  };

  const handleNextOrFinish = () => {
    if (!canProceed || isBusy) return;
    if (isLastStep) {
      playSuccessPulseSound();
      onFinish();
    } else {
      playMenuSelectSound();
      onStepChange(clampedStep + 1);
    }
  };

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-slate-950/65 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label={title}
        >
          <motion.div
            initial={{ opacity: 0, y: 18, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.97 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            className="w-full max-w-xl max-h-[90vh] flex flex-col rounded-3xl bg-white dark:bg-[#0B1220] border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden"
          >
            {/* Cabecera con barra de porcentaje */}
            <div className="px-6 pt-5 pb-4 border-b border-slate-100 dark:border-slate-800/80 space-y-3.5 shrink-0">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  {icon && (
                    <div className="w-10 h-10 rounded-2xl bg-[#1877F2]/10 text-[#1877F2] flex items-center justify-center shrink-0">
                      {icon}
                    </div>
                  )}
                  <div className="min-w-0">
                    <h2 className="text-base sm:text-lg font-black text-slate-900 dark:text-white truncate">
                      {title}
                    </h2>
                    {subtitle && (
                      <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                        {subtitle}
                      </p>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleClose}
                  aria-label="Cerrar guía"
                  className="p-2 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Barra visual + porcentaje tabular */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-[11px] font-bold">
                  <span className="text-slate-500 dark:text-slate-400">
                    Paso {clampedStep + 1} de {safeTotal}
                  </span>
                  <span
                    className={`tabular-nums font-black ${
                      clampedPercent === 100
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-[#1877F2]'
                    }`}
                  >
                    {clampedPercent}% completado
                  </span>
                </div>
                <div className="h-2.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <motion.div
                    initial={false}
                    animate={{ width: `${clampedPercent}%` }}
                    transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
                    className={`h-full rounded-full ${
                      clampedPercent === 100
                        ? 'bg-emerald-500'
                        : 'bg-gradient-to-r from-[#1877F2] to-emerald-500'
                    }`}
                  />
                </div>
                <div className="flex items-center justify-center gap-1.5 pt-0.5">
                  {Array.from({ length: safeTotal }).map((_, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => {
                        if (isBusy) return;
                        playMenuSelectSound();
                        onStepChange(idx);
                      }}
                      aria-label={`Ir al paso ${idx + 1}`}
                      className={`h-1.5 rounded-full transition-all ${
                        idx === clampedStep
                          ? 'w-7 bg-[#1877F2]'
                          : idx < clampedStep
                            ? 'w-3 bg-emerald-500/80'
                            : 'w-2 bg-slate-200 dark:bg-slate-700 hover:bg-slate-300 dark:hover:bg-slate-600'
                      }`}
                    />
                  ))}
                </div>
              </div>
            </div>

            {/* Contenido del paso — 1 pantalla, enfocado */}
            <div className="flex-1 overflow-y-auto px-6 py-5 space-y-4">
              <AnimatePresence mode="wait">
                <motion.div
                  key={clampedStep}
                  initial={{ opacity: 0, x: 12 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -12 }}
                  transition={{ duration: 0.18 }}
                  className="space-y-4"
                >
                  <div className="space-y-1">
                    <h3 className="text-lg font-black text-slate-900 dark:text-white leading-snug">
                      {stepTitle}
                    </h3>
                    {stepDescription && (
                      <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 leading-relaxed">
                        {stepDescription}
                      </p>
                    )}
                  </div>
                  <div>{children}</div>
                </motion.div>
              </AnimatePresence>
            </div>

            {/* Pie con navegación clara */}
            <div className="px-6 py-4 border-t border-slate-100 dark:border-slate-800/80 bg-slate-50/70 dark:bg-slate-900/50 flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2">
                {clampedStep > 0 && (
                  <button
                    type="button"
                    onClick={handlePrev}
                    disabled={isBusy}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors disabled:opacity-50"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" /> Anterior
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleClose}
                  disabled={isBusy}
                  className="px-3 py-2.5 rounded-xl text-xs font-bold text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors disabled:opacity-50"
                >
                  Hacerlo luego
                </button>
              </div>

              <button
                type="button"
                onClick={handleNextOrFinish}
                disabled={!canProceed || isBusy}
                className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-black text-white shadow-sm transition-all disabled:opacity-50 ${
                  isLastStep
                    ? 'bg-emerald-600 hover:bg-emerald-700'
                    : 'bg-[#1877F2] hover:bg-blue-600'
                }`}
              >
                {isBusy ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : isLastStep ? (
                  <Check className="w-3.5 h-3.5" />
                ) : null}
                <span>{isLastStep ? finishLabel : nextLabel}</span>
                {!isLastStep && !isBusy && <ArrowRight className="w-3.5 h-3.5" />}
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
};
