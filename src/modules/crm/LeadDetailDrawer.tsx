import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowRight,
  Calendar,
  FileText,
  Loader2,
  MessageCircle,
  Save,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type { Lead } from '@/types';
import type { PipelineStage } from '@/services/firebase/SettingsService';
import { playMenuCloseSound, playSuccessPulseSound } from '@/utils/uiSounds';

const SOURCES: Lead['source'][] = [
  'WhatsApp',
  'Facebook',
  'Instagram',
  'Messenger',
  'Organico',
  'Referido',
];

export interface LeadDetailDrawerProps {
  open: boolean;
  mode: 'create' | 'edit';
  lead: Lead | null;
  stages: PipelineStage[];
  agents: Array<{ id: string; name: string; status?: string }>;
  isAdmin: boolean;
  currency: string;
  onClose: () => void;
  onCreate: (data: Partial<Lead>) => Promise<void>;
  onUpdate: (leadId: string, data: Partial<Lead>) => Promise<void>;
  onDelete: (lead: Lead) => Promise<void>;
  onOpenWhatsApp: (lead: Lead, draft?: string) => void;
  onOpenAgenda: (lead: Lead) => void;
  onOpenQuotes: (lead: Lead) => void;
}

export const LeadDetailDrawer = ({
  open,
  mode,
  lead,
  stages,
  agents,
  isAdmin,
  currency,
  onClose,
  onCreate,
  onUpdate,
  onDelete,
  onOpenWhatsApp,
  onOpenAgenda,
  onOpenQuotes,
}: LeadDetailDrawerProps) => {
  const defaultStage = stages.find((s) => s.isDefault)?.label ?? stages[0]?.label ?? 'Nuevo';

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [city, setCity] = useState('');
  const [keyData, setKeyData] = useState('');
  const [source, setSource] = useState<Lead['source']>('WhatsApp');
  const [stage, setStage] = useState(defaultStage);
  const [advisorId, setAdvisorId] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setErrorMsg(null);
    setConfirmDelete(false);
    if (mode === 'edit' && lead) {
      setName(lead.name || '');
      setPhone(lead.phone || '');
      setEmail(lead.email || '');
      setCity(lead.city || '');
      setKeyData(lead.keyData || '');
      setSource(lead.source || 'WhatsApp');
      setStage(lead.stage || defaultStage);
      setAdvisorId(lead.advisorId || '');
      setNotes(lead.notes || '');
    } else {
      setName('');
      setPhone('');
      setEmail('');
      setCity('');
      setKeyData('');
      setSource('WhatsApp');
      setStage(defaultStage);
      setAdvisorId('');
      setNotes('');
    }
  }, [open, mode, lead, defaultStage]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        playMenuCloseSound();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const handleClose = () => {
    playMenuCloseSound();
    onClose();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setErrorMsg('Escribe el nombre del cliente.');
      return;
    }
    if (!phone.trim()) {
      setErrorMsg('Escribe el teléfono o WhatsApp.');
      return;
    }
    setSaving(true);
    setErrorMsg(null);
    try {
      const payload: Partial<Lead> = {
        name: name.trim(),
        phone: phone.trim(),
        email: email.trim() || undefined,
        city: city.trim(),
        keyData: keyData.trim() || `$0 ${currency}`,
        source,
        stage,
        notes: notes.trim() || undefined,
        ...(isAdmin ? { advisorId: advisorId || 'unassigned' } : {}),
      };
      if (mode === 'edit' && lead) {
        await onUpdate(lead.id, payload);
      } else {
        await onCreate(payload);
      }
      playSuccessPulseSound();
      onClose();
    } catch {
      setErrorMsg('No se pudieron guardar los cambios. Intenta de nuevo.');
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!lead) return;
    setSaving(true);
    try {
      await onDelete(lead);
      playMenuCloseSound();
      onClose();
    } catch {
      setErrorMsg('No se pudo eliminar el lead.');
    } finally {
      setSaving(false);
    }
  };

  const aiScoreValue = lead ? lead.aiPropensity ?? lead.aiScore : undefined;

  const content = (
    <AnimatePresence>
      {open && (
        <motion.div
          key="lead-drawer-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          onClick={handleClose}
          className="fixed inset-0 z-[110] flex justify-end bg-slate-950/35 dark:bg-black/55 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label={mode === 'edit' ? 'Ficha del cliente' : 'Nuevo lead'}
        >
          <motion.div
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', stiffness: 400, damping: 36 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md h-full bg-[#F8FAFC]/96 dark:bg-[#080F1E]/96 backdrop-blur-2xl border-l sf-hairline shadow-2xl flex flex-col overflow-hidden"
          >
            {/* Header */}
            <div className="px-6 py-5 border-b sf-hairline flex items-start justify-between gap-3 shrink-0">
              <div className="min-w-0">
                <p className="text-[10px] font-mono font-bold uppercase tracking-[0.2em] text-[#1877F2] dark:text-cyan-400">
                  {mode === 'edit' ? 'Ficha del cliente' : 'Nuevo prospecto'}
                </p>
                <h2 className="font-display text-2xl font-extrabold text-slate-900 dark:text-white truncate mt-0.5">
                  {mode === 'edit' && lead ? lead.name : 'Agregar lead'}
                </h2>
              </div>
              <button
                type="button"
                onClick={handleClose}
                aria-label="Cerrar ficha"
                className="sf-orb-btn w-9 h-9 flex items-center justify-center text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Acciones rápidas en edición */}
            {mode === 'edit' && lead && (
              <div className="px-6 py-3 border-b sf-hairline flex items-center gap-2 overflow-x-auto scrollbar-hide shrink-0">
                <button
                  type="button"
                  onClick={() => onOpenWhatsApp(lead)}
                  className="sf-pill-btn shrink-0 inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-emerald-500/14 text-emerald-700 dark:text-emerald-300 text-xs font-bold"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  WhatsApp
                </button>
                <button
                  type="button"
                  onClick={() => onOpenAgenda(lead)}
                  className="sf-pill-btn shrink-0 inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-[#1877F2]/12 text-[#1877F2] dark:text-sky-300 text-xs font-bold"
                >
                  <Calendar className="w-3.5 h-3.5" />
                  Agendar
                </button>
                <button
                  type="button"
                  onClick={() => onOpenQuotes(lead)}
                  className="sf-pill-btn shrink-0 inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-violet-500/12 text-violet-700 dark:text-violet-300 text-xs font-bold"
                >
                  <FileText className="w-3.5 h-3.5" />
                  Cotizar
                </button>
              </div>
            )}

            {/* Formulario */}
            <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto px-6 py-5 space-y-5 custom-scrollbar">
              {/* Tarjeta IA accionable */}
              {mode === 'edit' && lead && (aiScoreValue !== undefined || lead.aiNextStep) && (
                <div className="pb-4 border-b sf-hairline space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-mono font-bold uppercase tracking-[0.16em] text-[#1877F2] dark:text-cyan-400">
                      <Sparkles className="w-3.5 h-3.5" />
                      Inteligencia IA
                    </span>
                    {aiScoreValue !== undefined && (
                      <span className="font-display text-lg font-extrabold text-slate-900 dark:text-white tabular-nums">
                        {aiScoreValue}%
                      </span>
                    )}
                  </div>
                  {lead.aiScoreReason && (
                    <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                      {lead.aiScoreReason}
                    </p>
                  )}
                  {lead.aiNextStep && (
                    <button
                      type="button"
                      onClick={() => onOpenWhatsApp(lead, lead.aiNextStep)}
                      className="sf-pill-btn inline-flex items-center gap-2 px-4 py-2 text-xs font-bold text-white bg-gradient-to-r from-[#1877F2] to-cyan-500"
                    >
                      Usar sugerencia en WhatsApp
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              )}

              {errorMsg && (
                <p className="px-4 py-2.5 rounded-2xl bg-rose-500/10 text-rose-600 dark:text-rose-300 text-xs font-bold">
                  {errorMsg}
                </p>
              )}

              <div className="space-y-4">
                <label className="block">
                  <span className="text-[11px] font-mono uppercase tracking-[0.16em] text-slate-500 dark:text-slate-400">
                    Nombre *
                  </span>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Ej. Carlos Rodríguez"
                    className="mt-1 w-full bg-transparent border-0 border-b border-slate-900/15 dark:border-white/15 focus:border-[#1877F2] dark:focus:border-cyan-400 py-2 text-sm font-semibold text-slate-900 dark:text-white outline-none transition-colors"
                  />
                </label>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <label className="block">
                    <span className="text-[11px] font-mono uppercase tracking-[0.16em] text-slate-500 dark:text-slate-400">
                      Teléfono / WhatsApp *
                    </span>
                    <input
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="Ej. +506 8888 7777"
                      className="mt-1 w-full bg-transparent border-0 border-b border-slate-900/15 dark:border-white/15 focus:border-[#1877F2] dark:focus:border-cyan-400 py-2 text-sm font-semibold text-slate-900 dark:text-white outline-none transition-colors"
                    />
                  </label>

                  <label className="block">
                    <span className="text-[11px] font-mono uppercase tracking-[0.16em] text-slate-500 dark:text-slate-400">
                      Ciudad
                    </span>
                    <input
                      type="text"
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      placeholder="Ej. San José"
                      className="mt-1 w-full bg-transparent border-0 border-b border-slate-900/15 dark:border-white/15 focus:border-[#1877F2] dark:focus:border-cyan-400 py-2 text-sm font-semibold text-slate-900 dark:text-white outline-none transition-colors"
                    />
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <label className="block">
                    <span className="text-[11px] font-mono uppercase tracking-[0.16em] text-slate-500 dark:text-slate-400">
                      Correo
                    </span>
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="cliente@correo.com"
                      className="mt-1 w-full bg-transparent border-0 border-b border-slate-900/15 dark:border-white/15 focus:border-[#1877F2] dark:focus:border-cyan-400 py-2 text-sm font-semibold text-slate-900 dark:text-white outline-none transition-colors"
                    />
                  </label>

                  <label className="block">
                    <span className="text-[11px] font-mono uppercase tracking-[0.16em] text-slate-500 dark:text-slate-400">
                      Monto / Dato clave
                    </span>
                    <input
                      type="text"
                      value={keyData}
                      onChange={(e) => setKeyData(e.target.value)}
                      placeholder={`Ej. $1,200 ${currency}`}
                      className="mt-1 w-full bg-transparent border-0 border-b border-slate-900/15 dark:border-white/15 focus:border-[#1877F2] dark:focus:border-cyan-400 py-2 text-sm font-semibold text-slate-900 dark:text-white outline-none transition-colors"
                    />
                  </label>
                </div>

                {/* Etapa en píldoras */}
                <div className="space-y-2">
                  <span className="text-[11px] font-mono uppercase tracking-[0.16em] text-slate-500 dark:text-slate-400">
                    Etapa
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {stages.map((s) => {
                      const active = stage === s.label;
                      return (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() => setStage(s.label)}
                          className={`sf-pill-btn px-3 py-1 text-xs font-bold border transition-all ${
                            active
                              ? 'text-white border-transparent shadow-sm'
                              : 'text-slate-600 dark:text-slate-300 border-slate-900/10 dark:border-white/15 bg-transparent hover:bg-slate-900/[0.04] dark:hover:bg-white/[0.06]'
                          }`}
                          style={active ? { backgroundColor: s.color } : undefined}
                        >
                          {s.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Canal y Asesor */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <label className="block">
                    <span className="text-[11px] font-mono uppercase tracking-[0.16em] text-slate-500 dark:text-slate-400">
                      Canal
                    </span>
                    <select
                      value={source}
                      onChange={(e) => setSource(e.target.value as Lead['source'])}
                      className="mt-1 w-full bg-transparent border-0 border-b border-slate-900/15 dark:border-white/15 focus:border-[#1877F2] py-2 text-sm font-semibold text-slate-900 dark:text-white outline-none cursor-pointer"
                    >
                      {SOURCES.map((src) => (
                        <option key={src} value={src} className="bg-white dark:bg-slate-900">
                          {src}
                        </option>
                      ))}
                    </select>
                  </label>

                  {isAdmin && (
                    <label className="block">
                      <span className="text-[11px] font-mono uppercase tracking-[0.16em] text-slate-500 dark:text-slate-400">
                        Asesor asignado
                      </span>
                      <select
                        value={advisorId}
                        onChange={(e) => setAdvisorId(e.target.value)}
                        className="mt-1 w-full bg-transparent border-0 border-b border-slate-900/15 dark:border-white/15 focus:border-[#1877F2] py-2 text-sm font-semibold text-slate-900 dark:text-white outline-none cursor-pointer"
                      >
                        <option value="unassigned" className="bg-white dark:bg-slate-900">
                          Sin asignar
                        </option>
                        {agents.map((a) => (
                          <option key={a.id} value={a.id} className="bg-white dark:bg-slate-900">
                            {a.name}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                </div>

                {/* Notas */}
                <label className="block">
                  <span className="text-[11px] font-mono uppercase tracking-[0.16em] text-slate-500 dark:text-slate-400">
                    Notas del seguimiento
                  </span>
                  <textarea
                    rows={3}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Acuerdos, objeciones, fecha de llamada…"
                    className="mt-1.5 w-full rounded-2xl bg-slate-900/[0.035] dark:bg-white/[0.05] border sf-hairline focus:border-[#1877F2] dark:focus:border-cyan-400 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 outline-none resize-none transition-colors"
                  />
                </label>
              </div>

              {/* Zona segura de eliminación (2 toques inline, sin window.confirm) */}
              {mode === 'edit' && lead && (
                <div className="pt-4 border-t sf-hairline">
                  {confirmDelete ? (
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-rose-600 dark:text-rose-400">
                        ¿Eliminar permanentemente?
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setConfirmDelete(false)}
                          className="sf-pill-btn px-3 py-1.5 text-xs font-semibold text-slate-500 hover:text-slate-900 dark:hover:text-white"
                        >
                          Cancelar
                        </button>
                        <button
                          type="button"
                          disabled={saving}
                          onClick={handleConfirmDelete}
                          className="sf-pill-btn px-3.5 py-1.5 bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold disabled:opacity-50"
                        >
                          Confirmar
                        </button>
                      </div>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(true)}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-400 hover:text-rose-500 transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Eliminar este lead
                    </button>
                  )}
                </div>
              )}

              {/* Footer sticky dentro del form */}
              <div className="pt-4 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={handleClose}
                  className="sf-pill-btn px-5 py-2.5 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-900/[0.05] dark:hover:bg-white/[0.06]"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="sf-pill-btn inline-flex items-center gap-2 px-6 py-2.5 bg-[#1877F2] hover:bg-blue-600 text-white text-xs font-bold shadow-sm disabled:opacity-50"
                >
                  {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                  {mode === 'edit' ? 'Guardar cambios' : 'Crear lead'}
                </button>
              </div>
            </form>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );

  return typeof document !== 'undefined' ? createPortal(content, document.body) : content;
};
