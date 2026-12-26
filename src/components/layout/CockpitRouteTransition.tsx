import { useEffect, useRef, useState } from 'react';
import type { ElementType } from 'react';
import { AnimatePresence, motion } from 'framer-motion';

export interface CockpitRouteTransitionProps {
  pathname: string;
  title: string;
  icon: ElementType;
}

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Transición motion-graphics al cambiar de ruta dentro del cockpit.
 * Omite el montaje inicial y se activa 520ms en cada navegación con un haz
 * energético vertical y una cápsula HUD superior "ACTIVANDO MÓDULO".
 */
export const CockpitRouteTransition = ({ pathname, title, icon: Icon }: CockpitRouteTransitionProps) => {
  const hasMountedRef = useRef(false);
  const [burstKey, setBurstKey] = useState<string | null>(null);

  useEffect(() => {
    if (!hasMountedRef.current) {
      hasMountedRef.current = true;
      return;
    }
    if (prefersReducedMotion()) return;

    const token = `${pathname}-${Date.now()}`;
    setBurstKey(token);

    const timer = window.setTimeout(() => {
      setBurstKey((current) => (current === token ? null : current));
    }, 520);

    return () => window.clearTimeout(timer);
  }, [pathname]);

  return (
    <AnimatePresence>
      {burstKey && (
        <div
          key={burstKey}
          className="pointer-events-none fixed inset-0 z-[95] overflow-hidden"
          aria-hidden="true"
        >
          {/* Haz de energía barriendo de arriba a abajo */}
          <div className="sf-warp-beam" />

          {/* Cápsula circular flotante "ACTIVANDO MÓDULO" */}
          <motion.div
            initial={{ opacity: 0, y: -18, scale: 0.92 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -12, scale: 0.95 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            className="fixed top-4 left-1/2 -translate-x-1/2 flex items-center gap-3 px-5 py-2 rounded-full bg-white/70 dark:bg-[#060D21]/65 backdrop-blur-2xl border border-white/85 dark:border-cyan-400/35 text-slate-900 dark:text-white shadow-[0_18px_46px_-12px_rgba(24,119,242,0.28)] dark:shadow-[0_18px_46px_-12px_rgba(6,182,212,0.5)] min-w-[230px]"
          >
            <div className="relative w-8 h-8 flex items-center justify-center shrink-0">
              <span className="sf-orbital-spin absolute inset-0 rounded-full border border-dashed border-[#1877F2]/50 dark:border-cyan-300/70" />
              <Icon className="w-4 h-4 text-[#1877F2] dark:text-cyan-300" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="font-mono text-[9px] font-bold tracking-[0.2em] text-[#1877F2] dark:text-cyan-300/90 uppercase leading-none">
                Activando módulo
              </p>
              <p className="font-display text-xs font-bold text-slate-900 dark:text-white truncate mt-1 leading-none">
                {title}
              </p>
              <div className="mt-1.5 h-0.5 w-full rounded-full bg-slate-900/10 dark:bg-white/10 overflow-hidden">
                <motion.div
                  initial={{ width: '0%' }}
                  animate={{ width: '100%' }}
                  transition={{ duration: 0.38, ease: 'easeOut' }}
                  className="h-full rounded-full bg-gradient-to-r from-[#1877F2] via-cyan-400 to-emerald-400"
                />
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
