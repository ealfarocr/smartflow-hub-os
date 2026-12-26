import { X, Sparkles, ArrowRight } from 'lucide-react';
import { useOnboarding } from '@/hooks/useOnboarding';
import { useNavigate } from 'react-router-dom';

export const OnboardingBanner = () => {
  const { currentStep, dismissStep } = useOnboarding();
  const navigate = useNavigate();

  if (!currentStep) return null;

  const handleAction = () => {
    navigate(currentStep.route);
  };

  const handleClose = (e: React.MouseEvent) => {
    e.stopPropagation();
    dismissStep(currentStep.id);
  };

  return (
    <div className="mb-4 mx-3 mt-3 md:mx-0 md:mt-0 bg-gradient-to-r from-blue-50 to-indigo-50 dark:from-slate-800 dark:to-slate-800/90 border border-blue-200/70 dark:border-slate-700 rounded-2xl px-4 py-3 flex items-center justify-between gap-3 shadow-sm">
      <div
        onClick={handleAction}
        className="flex items-center gap-3 min-w-0 flex-1 cursor-pointer group"
      >
        <div className="w-9 h-9 shrink-0 bg-[#1877F2]/10 rounded-xl flex items-center justify-center">
          <Sparkles className="w-4 h-4 text-[#1877F2]" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
            <h4 className="text-xs font-black text-slate-900 dark:text-white uppercase tracking-wider">
              {currentStep.title}
            </h4>
            <p className="text-xs text-slate-600 dark:text-slate-300 truncate">
              {currentStep.message}
            </p>
          </div>
        </div>
        <span className="hidden sm:inline-flex items-center gap-1.5 shrink-0 px-3 py-1.5 rounded-xl bg-[#1877F2] text-white text-[11px] font-black group-hover:bg-blue-600 transition-colors">
          {currentStep.buttonLabel}
          <ArrowRight className="w-3.5 h-3.5" />
        </span>
      </div>
      <button
        type="button"
        onClick={handleClose}
        aria-label="Cerrar aviso"
        className="p-1.5 rounded-lg hover:bg-white/70 dark:hover:bg-slate-700 text-slate-400 hover:text-slate-600 transition-colors shrink-0"
      >
        <X className="w-4 h-4" />
      </button>
    </div>
  );
};
