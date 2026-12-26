import { useEffect, useRef, useState } from 'react';

export interface AnimatedNumberProps {
  value: number;
  /** Cantidad de decimales permitidos durante la animación (por defecto 0). */
  decimals?: number;
  /** Formateador opcional (ej. toLocaleString, formatCompact). */
  format?: (n: number) => string;
  prefix?: string;
  suffix?: string;
  /** Duración en ms (por defecto 650ms). */
  durationMs?: number;
  className?: string;
}

export function roundAnimatedValue(value: number, decimals = 0): number {
  const safe = Number.isFinite(value) ? value : 0;
  if (decimals <= 0) return Math.round(safe);
  const factor = Math.pow(10, decimals);
  return Math.round(safe * factor) / factor;
}

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Contador numérico animado con ease-out cúbico vía requestAnimationFrame.
 * Usa `tabular-nums` para evitar saltos de ancho y respeta `prefers-reduced-motion`.
 */
export function AnimatedNumber({
  value,
  decimals = 0,
  format = (n) => String(n),
  prefix = '',
  suffix = '',
  durationMs = 650,
  className = '',
}: AnimatedNumberProps) {
  const safeTarget = Number.isFinite(value) ? value : 0;
  const [display, setDisplay] = useState<number>(() => (prefersReducedMotion() ? safeTarget : 0));
  const previousRef = useRef<number>(prefersReducedMotion() ? safeTarget : 0);

  useEffect(() => {
    if (prefersReducedMotion() || durationMs <= 0) {
      previousRef.current = safeTarget;
      setDisplay(safeTarget);
      return;
    }

    const from = previousRef.current;
    const delta = safeTarget - from;
    if (delta === 0) {
      setDisplay(safeTarget);
      return;
    }

    let rafId = 0;
    const start = performance.now();

    const step = (now: number) => {
      const elapsed = now - start;
      const t = Math.min(1, elapsed / durationMs);
      // Cubic ease-out
      const eased = 1 - Math.pow(1 - t, 3);
      const current = from + delta * eased;
      setDisplay(current);
      if (t < 1) {
        rafId = requestAnimationFrame(step);
      } else {
        previousRef.current = safeTarget;
        setDisplay(safeTarget);
      }
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [safeTarget, durationMs]);

  return (
    <span className={`tabular-nums ${className}`}>
      {prefix}
      {format(roundAnimatedValue(display, decimals))}
      {suffix}
    </span>
  );
}
