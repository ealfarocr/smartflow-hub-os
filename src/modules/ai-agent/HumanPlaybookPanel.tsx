import { useState } from 'react';
import { Sparkles, Check, X, HelpCircle, Trash2, Loader2 } from 'lucide-react';
import { httpsCallable } from 'firebase/functions';
import { functions } from '@/lib/firebase';
import { useUIStore } from '@/stores/uiStore';
import { HumanPlaybookEntry } from '@/types';

interface HumanPlaybookPanelProps {
  tenantId: string;
  entries: HumanPlaybookEntry[];
  unansweredQuestions: string[];
  onUpdateEntries: (next: HumanPlaybookEntry[]) => void;
  onUpdateUnanswered: (next: string[]) => void;
  onInsertQuestionToKnowledge: (question: string) => void;
}

export const HumanPlaybookPanel = ({
  tenantId,
  entries,
  unansweredQuestions,
  onUpdateEntries,
  onUpdateUnanswered,
  onInsertQuestionToKnowledge,
}: HumanPlaybookPanelProps) => {
  const { addToast } = useUIStore();
  const [isExtracting, setIsExtracting] = useState(false);

  const pending = entries.filter((e) => e.status === 'pending');
  const approved = entries.filter((e) => e.status === 'approved');

  const handleExtract = async () => {
    if (!tenantId || isExtracting) return;
    setIsExtracting(true);
    try {
      const fn = httpsCallable<
        { tenantId: string },
        { addedCount: number; playbookEntries: HumanPlaybookEntry[]; unansweredQuestions: string[]; message: string }
      >(functions, 'runHumanPlaybookExtraction');
      const res = await fn({ tenantId });
      onUpdateEntries(res.data.playbookEntries);
      onUpdateUnanswered(res.data.unansweredQuestions);
      addToast(res.data.message, res.data.addedCount > 0 ? 'success' : 'info');
    } catch (err: any) {
      addToast(err?.message || 'No se pudo analizar tus conversaciones.', 'error');
    } finally {
      setIsExtracting(false);
    }
  };

  const setStatus = (id: string, status: 'approved' | 'rejected') => {
    const next = entries.map((e) => (e.id === id ? { ...e, status } : e));
    onUpdateEntries(next);
    addToast(
      status === 'approved'
        ? 'Respuesta aprobada. Pulsa "Guardar Cambios" para activarla en el Agente IA.'
        : 'Sugerencia descartada.',
      status === 'approved' ? 'success' : 'info'
    );
  };

  return (
    <div className="space-y-6">
      <div className="bg-white dark:bg-slate-800 rounded-[2rem] p-6 border border-slate-200 dark:border-slate-700 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-violet-50 dark:bg-violet-900/20 flex items-center justify-center text-violet-600 shrink-0">
            <Sparkles className="w-5 h-5" />
          </div>
          <div>
            <h3 className="font-black text-slate-900 dark:text-white text-base">Playbook de tus Asesores Humanos</h3>
            <p className="text-xs text-slate-500">La IA analiza cómo cierran tus vendedores y te pide permiso antes de aprenderlo.</p>
          </div>
        </div>
        <button
          type="button"
          onClick={handleExtract}
          disabled={isExtracting}
          className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-xs font-black transition-all disabled:opacity-50"
        >
          {isExtracting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
          {isExtracting ? 'ANALIZANDO...' : 'APRENDER DE MIS ASESORES'}
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Por aprobar */}
        <div className="bg-white dark:bg-slate-800 rounded-[2rem] p-6 border border-slate-200 dark:border-slate-700 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <h4 className="font-black text-slate-900 dark:text-white text-sm">Por aprobar</h4>
            <span className="px-2.5 py-0.5 rounded-full text-xs font-black bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300">
              {pending.length}
            </span>
          </div>
          {pending.length === 0 ? (
            <p className="text-xs text-slate-400 py-6 text-center">No hay sugerencias pendientes. Pulsa “Aprender de mis asesores”.</p>
          ) : (
            <div className="space-y-3">
              {pending.map((item) => (
                <div key={item.id} className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900/50 border border-slate-100 dark:border-slate-700/70 space-y-2.5">
                  <div>
                    <p className="text-[10px] font-black uppercase text-slate-400">Cuando el cliente dice</p>
                    <p className="text-xs font-bold text-slate-800 dark:text-slate-200">“{item.objection}”</p>
                  </div>
                  <div>
                    <p className="text-[10px] font-black uppercase text-violet-500">Tu asesor respondió</p>
                    <p className="text-xs text-slate-700 dark:text-slate-300">{item.winningReply}</p>
                  </div>
                  <div className="flex gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setStatus(item.id, 'approved')}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black"
                    >
                      <Check className="w-3.5 h-3.5" /> Aprobar para la IA
                    </button>
                    <button
                      type="button"
                      onClick={() => setStatus(item.id, 'rejected')}
                      className="px-3.5 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-500 hover:text-rose-500"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Aprobadas */}
        <div className="bg-white dark:bg-slate-800 rounded-[2rem] p-6 border border-slate-200 dark:border-slate-700 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <h4 className="font-black text-slate-900 dark:text-white text-sm">Aprobadas (activas en tu Agente IA)</h4>
            <span className="px-2.5 py-0.5 rounded-full text-xs font-black bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300">
              {approved.length}
            </span>
          </div>
          {approved.length === 0 ? (
            <p className="text-xs text-slate-400 py-6 text-center">Todavía no has aprobado respuestas humanas.</p>
          ) : (
            <div className="space-y-3">
              {approved.map((item) => (
                <div key={item.id} className="p-4 rounded-2xl bg-emerald-50/50 dark:bg-emerald-900/10 border border-emerald-100 dark:border-emerald-800/30 flex items-start justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <p className="text-xs font-black text-slate-900 dark:text-white">“{item.objection}”</p>
                    <p className="text-xs text-slate-600 dark:text-slate-300">{item.winningReply}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onUpdateEntries(entries.filter((e) => e.id !== item.id))}
                    className="p-1.5 text-slate-400 hover:text-rose-500 shrink-0"
                    title="Quitar"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Preguntas que faltan en los documentos */}
      <div className="bg-white dark:bg-slate-800 rounded-[2rem] p-6 border border-slate-200 dark:border-slate-700 shadow-sm space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <HelpCircle className="w-5 h-5 text-amber-500" />
            <div>
              <h4 className="font-black text-slate-900 dark:text-white text-sm">Preguntas de clientes que NO están en tus documentos</h4>
              <p className="text-[11px] text-slate-400">Respóndelas una sola vez en tu información para que el Agente IA no vuelva a dudar.</p>
            </div>
          </div>
          <span className="px-2.5 py-0.5 rounded-full text-xs font-black bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300">
            {unansweredQuestions.length}
          </span>
        </div>

        {unansweredQuestions.length === 0 ? (
          <p className="text-xs text-slate-400">¡Todo cubierto! No hay preguntas pendientes.</p>
        ) : (
          <div className="space-y-2">
            {unansweredQuestions.map((q, idx) => (
              <div key={idx} className="flex items-center justify-between gap-3 p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-900/50">
                <p className="text-xs font-bold text-slate-700 dark:text-slate-200">{q}</p>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => onInsertQuestionToKnowledge(q)}
                    className="px-3 py-1.5 rounded-lg bg-[#1877F2] text-white text-[11px] font-black hover:bg-blue-600"
                  >
                    Responder
                  </button>
                  <button
                    type="button"
                    onClick={() => onUpdateUnanswered(unansweredQuestions.filter((_, i) => i !== idx))}
                    className="p-1.5 text-slate-400 hover:text-rose-500"
                    title="Descartar"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
