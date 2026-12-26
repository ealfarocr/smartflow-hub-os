import { useWindowStatusFromDate } from '@/hooks/useWhatsappWindow';
import { AlertTriangle } from 'lucide-react';

interface WhatsappWindowBadgeProps {
  lastInboundDate?: string | null;
  compact?: boolean; // When true, just shows a colored dot
}

/**
 * Badge de estado de ventana WhatsApp 24h para la lista de conversaciones.
 * Usa lastInboundDate para calcular el estado sin cargar todos los mensajes.
 */
export const WhatsappWindowBadge = ({ lastInboundDate, compact = false }: WhatsappWindowBadgeProps) => {
  const { status, statusLabel, badgeColor } = useWindowStatusFromDate(lastInboundDate);

  if (compact) {
    const dotColor =
      status === 'active'   ? 'bg-emerald-500 shadow-[0_0_6px_rgba(16,185,129,0.7)]' :
      status === 'expiring' ? 'bg-amber-500 animate-pulse' :
                              'bg-slate-400/70';
    return (
      <span
        className={`inline-block w-2 h-2 rounded-full ${dotColor} shrink-0`}
        title={statusLabel}
      />
    );
  }

  const isExpiring = status === 'expiring';

  return (
    <span
      className={`
        inline-flex items-center gap-1.5 text-[9.5px] font-bold px-2 py-0.5 rounded-full
        ${badgeColor}
        ${isExpiring ? 'animate-pulse' : ''}
        whitespace-nowrap tracking-tight transition-all duration-300
      `}
    >
      {status === 'active' && (
        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shadow-[0_0_6px_rgba(16,185,129,0.7)] shrink-0" />
      )}
      {status === 'expiring' && <AlertTriangle className="w-2.5 h-2.5 shrink-0" />}
      {status === 'expired' && (
        <span className="w-1.5 h-1.5 rounded-full bg-slate-400/70 dark:bg-slate-500 shrink-0" />
      )}
      {statusLabel}
    </span>
  );
};
