import { AlertTriangle, XCircle, Info } from 'lucide-react';
import { UseWhatsappWindowResult } from '@/hooks/useWhatsappWindow';

interface WhatsappWindowBannerProps {
  windowInfo: UseWhatsappWindowResult;
}

/**
 * Banner en el header del chat activo que muestra el estado de la ventana 24h
 * con color semántico y countdown en tiempo real.
 */
export const WhatsappWindowBanner = ({ windowInfo }: WhatsappWindowBannerProps) => {
  const { status, countdown } = windowInfo;

  if (status === 'active') {
    return (
      <div className="flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-emerald-500/12 dark:bg-emerald-500/15 border border-emerald-500/25 shadow-[0_2px_10px_rgba(16,185,129,0.12)] animate-in fade-in duration-500">
        <span className="w-2 h-2 rounded-full bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.85)] shrink-0" />
        <span className="text-[11px] font-bold text-emerald-700 dark:text-emerald-300 whitespace-nowrap tracking-tight">
          Chat libre · <span className="font-semibold tabular-nums">{countdown}</span>
        </span>
      </div>
    );
  }

  if (status === 'expiring') {
    return (
      <div className="flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-amber-500/12 dark:bg-amber-500/15 border border-amber-400/35 animate-pulse shadow-[0_2px_10px_rgba(245,158,11,0.15)]">
        <AlertTriangle className="w-3.5 h-3.5 text-amber-600 dark:text-amber-300 shrink-0" />
        <span className="text-[11px] font-bold text-amber-700 dark:text-amber-300 whitespace-nowrap tracking-tight">
          Cierra en <span className="font-semibold tabular-nums">{countdown}</span>
        </span>
      </div>
    );
  }

  // expired
  return (
    <div className="flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-rose-500/10 dark:bg-rose-500/15 border border-rose-500/25 shadow-sm">
      <XCircle className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400 shrink-0" />
      <span className="text-[11px] font-bold text-rose-700 dark:text-rose-300 whitespace-nowrap tracking-tight">
        Ventana vencida
      </span>
    </div>
  );
};

/**
 * Helper contextual debajo del input cuando la ventana está activa.
 */
export const WhatsappWindowHint = ({ status }: { status: 'active' | 'expiring' | 'expired' }) => {
  if (status === 'expired') return null;

  return (
    <div className="flex items-center gap-1.5 mb-2 px-2">
      <Info className="w-3.5 h-3.5 text-[#1877F2] shrink-0" />
      <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
        {status === 'active'
          ? 'La ventana está abierta. Puedes enviar mensajes, imágenes y archivos sin restricciones.'
          : '¡Atención! La ventana de conversación vence pronto. Responde ahora para mantener el chat activo.'}
      </p>
    </div>
  );
};
