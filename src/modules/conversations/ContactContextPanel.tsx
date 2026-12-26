import {
  Bot,
  Camera,
  Copy,
  CreditCard,
  FileText,
  Globe,
  LayoutTemplate,
  Loader2,
  MapPin,
  Mail,
  MessageSquare,
  Package,
  Phone,
  Sparkles,
  UserCheck,
  Users,
  X,
  Zap,
} from 'lucide-react';
import type { Conversation, Lead } from '@/types';
import type { UseWhatsappWindowResult } from '@/hooks/useWhatsappWindow';
import { getAvatarGradient, getContactInitials } from './inboxUiHelpers';

interface ContactContextPanelProps {
  conversation: Conversation;
  lead?: Lead;
  advisorName?: string;
  windowInfo: UseWhatsappWindowResult;
  copilotSummary?: { summary: string; intent: string; nextStep: string; sentiment: string } | null;
  copilotLoading?: 'suggest' | 'summarize' | null;
  onClose: () => void;
  onOpenCrm: () => void;
  onCall: () => void;
  onToggleBot: () => void;
  onOpenPayment: () => void;
  onOpenCatalog: () => void;
  onOpenTemplates: () => void;
  onSummarize: () => void;
  onCopyPhone: () => void;
}

export const ContactContextPanel = ({
  conversation,
  lead,
  advisorName,
  windowInfo,
  copilotSummary,
  copilotLoading,
  onClose,
  onOpenCrm,
  onCall,
  onToggleBot,
  onOpenPayment,
  onOpenCatalog,
  onOpenTemplates,
  onSummarize,
  onCopyPhone,
}: ContactContextPanelProps) => {
  const phone = conversation.phoneE164 || conversation.phoneRaw || '';
  const score = Math.max(0, Math.min(100, conversation.aiScore ?? lead?.aiScore ?? 0));
  const botEnabled = Boolean((conversation as unknown as { botEnabled?: boolean }).botEnabled);
  const isQualified =
    conversation.qualificationStatus === 'qualified' ||
    lead?.prequalified === true ||
    lead?.qualificationStatus === 'qualified';
  const isDisqualified =
    conversation.qualificationStatus === 'disqualified' ||
    lead?.qualificationStatus === 'disqualified' ||
    lead?.stage === 'Perdido';

  const scoreBarClass =
    score > 70
      ? 'from-emerald-400 to-teal-500'
      : score > 30
        ? 'from-amber-400 to-orange-500'
        : 'from-rose-400 to-pink-500';

  const scoreTextClass =
    score > 70
      ? 'text-emerald-600 dark:text-emerald-400'
      : score > 30
        ? 'text-amber-600 dark:text-amber-400'
        : 'text-rose-600 dark:text-rose-400';

  const channelMeta =
    conversation.source === 'instagram'
      ? { label: 'Instagram DM', icon: Camera, className: 'bg-pink-500/10 text-pink-600 dark:text-pink-400 border-pink-500/20' }
      : conversation.source === 'facebook'
        ? { label: 'Messenger', icon: Globe, className: 'bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/20' }
        : { label: 'WhatsApp', icon: MessageSquare, className: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/20' };

  const ChannelIcon = channelMeta.icon;

  return (
    <aside className="hidden xl:flex w-72 2xl:w-80 shrink-0 flex-col border-l border-slate-200/70 dark:border-white/[0.07] bg-white/95 dark:bg-[#0E1525] overflow-y-auto scrollbar-hide">
      {/* Header */}
      <div className="h-[68px] px-4 border-b border-slate-100 dark:border-white/[0.06] flex items-center justify-between shrink-0">
        <div>
          <h3 className="font-display text-xs font-bold text-slate-900 dark:text-white">
            Ficha del cliente
          </h3>
          <p className="text-[10px] text-slate-400">Contexto comercial en vivo</p>
        </div>
        <button
          type="button"
          onClick={onClose}
          title="Ocultar ficha"
          aria-label="Ocultar ficha del cliente"
          className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.06] transition-colors"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="p-4 space-y-3.5">
        {/* Hero Card */}
        <div className="rounded-2xl p-4 bg-gradient-to-br from-sky-50/90 via-white to-indigo-50/60 dark:from-[#141F36] dark:via-[#111A2E] dark:to-[#131C31] border border-slate-200/70 dark:border-white/[0.08] shadow-sm text-center">
          <div className="relative w-14 h-14 mx-auto mb-2.5">
            <div
              className={`w-14 h-14 rounded-2xl bg-gradient-to-br ${getAvatarGradient(
                conversation.contactName || phone || conversation.id
              )} flex items-center justify-center font-display text-lg font-bold shadow-md`}
            >
              {getContactInitials(conversation.contactName)}
            </div>
            <span
              className={`absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 rounded-full border-2 border-white dark:border-[#111A2E] ${
                windowInfo.status === 'active'
                  ? 'bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.8)]'
                  : windowInfo.status === 'expiring'
                    ? 'bg-amber-400'
                    : 'bg-slate-300 dark:bg-slate-600'
              }`}
            />
          </div>

          <h4 className="font-display text-sm font-bold text-slate-900 dark:text-white leading-snug break-words">
            {conversation.contactName || 'Contacto'}
          </h4>

          {phone && (
            <button
              type="button"
              onClick={onCopyPhone}
              title="Copiar número"
              className="mt-1.5 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/90 dark:bg-white/[0.06] border border-slate-200/80 dark:border-white/10 text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:border-[#1877F2]/40 hover:text-[#1877F2] transition-colors"
            >
              <span>{phone}</span>
              <Copy className="w-3 h-3 opacity-70" />
            </button>
          )}

          <div className="mt-3 flex items-center justify-center gap-1.5 flex-wrap">
            <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10px] font-bold ${channelMeta.className}`}>
              <ChannelIcon className="w-3 h-3" />
              {channelMeta.label}
            </span>
            {isQualified && (
              <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-emerald-600 text-white text-[10px] font-bold">
                ✓ Calificado
              </span>
            )}
            {isDisqualified && (
              <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-slate-200 text-slate-600 dark:bg-slate-700 dark:text-slate-300 text-[10px] font-bold">
                No califica
              </span>
            )}
          </div>
        </div>

        {/* CRM Snapshot */}
        <div className="rounded-2xl p-3.5 bg-slate-50/80 dark:bg-white/[0.03] border border-slate-200/70 dark:border-white/[0.07] space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              CRM y Scoring
            </span>
            <span className="px-2 py-0.5 rounded-full bg-white dark:bg-white/[0.08] border border-slate-200/80 dark:border-white/10 text-[10px] font-bold text-slate-700 dark:text-slate-200">
              {lead?.stage || 'Sin etapa'}
            </span>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                <Zap className="w-3.5 h-3.5 text-amber-500" />
                Puntaje IA
              </span>
              <span className={`text-xs font-black tabular-nums ${scoreTextClass}`}>
                {score}/100
              </span>
            </div>
            <div className="h-2 rounded-full bg-slate-200/80 dark:bg-white/[0.08] overflow-hidden">
              <div
                className={`h-full rounded-full bg-gradient-to-r ${scoreBarClass} transition-all duration-500`}
                style={{ width: `${Math.max(4, score)}%` }}
              />
            </div>
          </div>

          <div className="space-y-1.5 text-[11px] text-slate-600 dark:text-slate-300">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-slate-400">
                <UserCheck className="w-3.5 h-3.5" />
                Asesor
              </span>
              <span className="font-semibold text-slate-800 dark:text-slate-100 truncate">
                {advisorName || 'Sin asignar'}
              </span>
            </div>
            {lead?.city && (
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-slate-400">
                  <MapPin className="w-3.5 h-3.5" />
                  Ciudad
                </span>
                <span className="font-medium truncate">{lead.city}</span>
              </div>
            )}
            {lead?.email && (
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-slate-400">
                  <Mail className="w-3.5 h-3.5" />
                  Correo
                </span>
                <span className="font-medium truncate max-w-[145px]">{lead.email}</span>
              </div>
            )}
            {typeof lead?.aiPropensity === 'number' && lead.aiPropensity > 0 && (
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-400">Prob. cierre</span>
                <span className="font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                  {lead.aiPropensity}%
                </span>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={onOpenCrm}
            className="w-full py-2 rounded-xl bg-white dark:bg-white/[0.06] hover:bg-[#1877F2]/8 border border-slate-200/80 dark:border-white/10 hover:border-[#1877F2]/30 text-[11px] font-bold text-[#1877F2] dark:text-sky-300 inline-flex items-center justify-center gap-1.5 transition-colors"
          >
            <Users className="w-3.5 h-3.5" />
            Ver ficha en CRM
          </button>
        </div>

        {/* Canal y Bot IA */}
        <div className="rounded-2xl p-3.5 bg-slate-50/80 dark:bg-white/[0.03] border border-slate-200/70 dark:border-white/[0.07] space-y-2.5">
          <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-400">
            Canal y Bot IA
          </span>

          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
              Ventana 24h
            </span>
            <span
              className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                windowInfo.status === 'active'
                  ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                  : windowInfo.status === 'expiring'
                    ? 'bg-amber-500/12 text-amber-700 dark:text-amber-300'
                    : 'bg-rose-500/10 text-rose-600 dark:text-rose-400'
              }`}
            >
              {windowInfo.status === 'active'
                ? windowInfo.countdown || 'Activa'
                : windowInfo.status === 'expiring'
                  ? `Cierra ${windowInfo.countdown}`
                  : 'Vencida'}
            </span>
          </div>

          {windowInfo.status === 'expired' && (
            <button
              type="button"
              onClick={onOpenTemplates}
              className="w-full py-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-[11px] font-bold inline-flex items-center justify-center gap-1.5 shadow-sm transition-colors"
            >
              <LayoutTemplate className="w-3.5 h-3.5" />
              Enviar plantilla
            </button>
          )}

          <button
            type="button"
            onClick={onToggleBot}
            className={`w-full px-3 py-2 rounded-xl border flex items-center justify-between transition-all ${
              botEnabled
                ? 'bg-emerald-50/90 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800/60 text-emerald-700 dark:text-emerald-300'
                : 'bg-white dark:bg-white/[0.04] border-slate-200/80 dark:border-white/10 text-slate-600 dark:text-slate-300 hover:border-slate-300'
            }`}
          >
            <span className="inline-flex items-center gap-2 text-[11px] font-bold">
              <Bot className="w-4 h-4" />
              Agente IA
            </span>
            <span className="inline-flex items-center gap-1.5 text-[10px] font-black uppercase">
              <span
                className={`w-2 h-2 rounded-full ${
                  botEnabled
                    ? 'bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.8)]'
                    : 'bg-slate-300 dark:bg-slate-600'
                }`}
              />
              {botEnabled ? 'Activo' : 'Pausado'}
            </span>
          </button>
        </div>

        {/* Acciones rápidas 2x2 */}
        <div className="space-y-2">
          <span className="block px-0.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
            Acciones rápidas
          </span>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={onOpenPayment}
              className="p-2.5 rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 hover:from-emerald-600 hover:to-teal-700 text-white shadow-sm flex flex-col items-center gap-1 transition-all"
            >
              <CreditCard className="w-4 h-4" />
              <span className="text-[11px] font-bold">Cobrar</span>
            </button>
            <button
              type="button"
              onClick={onOpenCatalog}
              className="p-2.5 rounded-xl bg-white dark:bg-white/[0.05] hover:bg-sky-50 dark:hover:bg-white/[0.08] border border-slate-200/80 dark:border-white/10 text-slate-700 dark:text-slate-200 flex flex-col items-center gap-1 transition-all"
            >
              <Package className="w-4 h-4 text-[#1877F2]" />
              <span className="text-[11px] font-bold">Catálogo</span>
            </button>
            <button
              type="button"
              onClick={onSummarize}
              disabled={copilotLoading !== null}
              className="p-2.5 rounded-xl bg-white dark:bg-white/[0.05] hover:bg-indigo-50 dark:hover:bg-white/[0.08] border border-slate-200/80 dark:border-white/10 text-slate-700 dark:text-slate-200 flex flex-col items-center gap-1 transition-all disabled:opacity-50"
            >
              {copilotLoading === 'summarize' ? (
                <Loader2 className="w-4 h-4 text-indigo-500 animate-spin" />
              ) : (
                <Sparkles className="w-4 h-4 text-indigo-500" />
              )}
              <span className="text-[11px] font-bold">Resumir IA</span>
            </button>
            <button
              type="button"
              onClick={onCall}
              className="p-2.5 rounded-xl bg-white dark:bg-white/[0.05] hover:bg-blue-50 dark:hover:bg-white/[0.08] border border-slate-200/80 dark:border-white/10 text-slate-700 dark:text-slate-200 flex flex-col items-center gap-1 transition-all"
            >
              <Phone className="w-4 h-4 text-sky-600" />
              <span className="text-[11px] font-bold">Llamar</span>
            </button>
          </div>
        </div>

        {/* Resumen IA */}
        {copilotSummary && (
          <div className="rounded-2xl p-3.5 bg-gradient-to-br from-indigo-50/90 to-violet-50/60 dark:from-indigo-950/40 dark:to-violet-950/30 border border-indigo-200/70 dark:border-indigo-800/50 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-bold uppercase tracking-wider text-indigo-700 dark:text-indigo-300">
                Resumen IA
              </span>
              <span className="px-2 py-0.5 rounded-full bg-white/90 dark:bg-slate-800 text-[9px] font-bold text-slate-600 dark:text-slate-300">
                {copilotSummary.intent}
              </span>
            </div>
            <p className="text-[11px] text-slate-700 dark:text-slate-200 leading-relaxed">
              {copilotSummary.summary}
            </p>
            {copilotSummary.nextStep && (
              <p className="text-[11px] font-semibold text-indigo-700 dark:text-indigo-300 pt-1">
                Siguiente paso: {copilotSummary.nextStep}
              </p>
            )}
          </div>
        )}

        {/* Notas */}
        {lead?.notes && (
          <div className="rounded-2xl p-3.5 bg-amber-50/60 dark:bg-amber-950/20 border border-amber-200/60 dark:border-amber-800/40 space-y-1">
            <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-300">
              <FileText className="w-3 h-3" />
              Notas del CRM
            </span>
            <p className="text-[11px] text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-wrap">
              {lead.notes}
            </p>
          </div>
        )}
      </div>
    </aside>
  );
};
