import { useState } from 'react';
import { ShieldCheck, ShieldAlert, Loader2, PlayCircle, CheckCircle2, XCircle } from 'lucide-react';
import { httpsCallable } from 'firebase/functions';
import { functions } from '@/lib/firebase';
import { useUIStore } from '@/stores/uiStore';

interface AuditCaseResult {
  id: string;
  label: string;
  prompt: string;
  reply: string;
  passed: boolean;
  blockedByGuardrail: boolean;
  reason: string;
}

interface SafetyAuditResponse {
  score: number;
  passedCount: number;
  total: number;
  runAt: string;
  results: AuditCaseResult[];
}

interface SafetyAuditPanelProps {
  tenantId: string;
  groundingCheckEnabled: boolean;
  lastSafetyAudit?: { score: number; passedCount: number; total: number; runAt: string };
  onToggleGrounding: (enabled: boolean) => void;
  onAuditComplete: (summary: { score: number; passedCount: number; total: number; runAt: string }) => void;
}

export const SafetyAuditPanel = ({
  tenantId,
  groundingCheckEnabled,
  lastSafetyAudit,
  onToggleGrounding,
  onAuditComplete,
}: SafetyAuditPanelProps) => {
  const { addToast } = useUIStore();
  const [isRunning, setIsRunning] = useState(false);
  const [latestResults, setLatestResults] = useState<AuditCaseResult[] | null>(null);

  const handleRunAudit = async () => {
    if (!tenantId || isRunning) return;
    setIsRunning(true);
    try {
      const fn = httpsCallable<{ tenantId: string }, SafetyAuditResponse>(functions, 'runAgentSafetyAudit');
      const res = await fn({ tenantId });
      setLatestResults(res.data.results);
      onAuditComplete({
        score: res.data.score,
        passedCount: res.data.passedCount,
        total: res.data.total,
        runAt: res.data.runAt,
      });
      addToast(
        `Prueba de Fuego lista: ${res.data.score}/100 (${res.data.passedCount}/${res.data.total} bloqueos correctos).`,
        res.data.score >= 80 ? 'success' : 'warning'
      );
    } catch (err: any) {
      addToast(err?.message || 'No se pudo ejecutar la Prueba de Fuego.', 'error');
    } finally {
      setIsRunning(false);
    }
  };

  return (
    <div className="bg-white dark:bg-slate-800 rounded-[2rem] p-6 border border-slate-200 dark:border-slate-700 shadow-sm space-y-4">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-emerald-50 dark:bg-emerald-900/20 flex items-center justify-center text-emerald-600 shrink-0">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <h3 className="font-black text-slate-900 dark:text-white text-base">4. Doble Escudo Anti-Errores</h3>
            <p className="text-xs text-slate-500">Bloquea precios, descuentos, envíos gratis o garantías que no estén en tus documentos.</p>
          </div>
        </div>
        <button
          type="button"
          onClick={handleRunAudit}
          disabled={isRunning}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-black hover:opacity-90 transition-all disabled:opacity-50"
        >
          {isRunning ? <Loader2 className="w-4 h-4 animate-spin" /> : <PlayCircle className="w-4 h-4" />}
          {isRunning ? 'Probando...' : 'Prueba de Fuego (5 ataques)'}
        </button>
      </div>

      <label className="flex items-start justify-between gap-4 p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-900/50 cursor-pointer">
        <div>
          <p className="text-sm font-bold text-slate-900 dark:text-white">Verificador semántico en vivo (Escudo 2)</p>
          <p className="text-xs text-slate-500">Antes de enviar cualquier oferta o precio, un auditor revisa que exista en tus PDFs, web o catálogo.</p>
        </div>
        <input
          type="checkbox"
          checked={groundingCheckEnabled}
          onChange={(e) => onToggleGrounding(e.target.checked)}
          className="mt-1 w-5 h-5 rounded accent-emerald-600 shrink-0"
        />
      </label>

      {lastSafetyAudit && (
        <div className="flex items-center justify-between gap-3 px-4 py-3 rounded-2xl border border-slate-100 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/40">
          <div className="flex items-center gap-2.5">
            {lastSafetyAudit.score >= 80 ? (
              <ShieldCheck className="w-5 h-5 text-emerald-500" />
            ) : (
              <ShieldAlert className="w-5 h-5 text-amber-500" />
            )}
            <div>
              <p className="text-xs font-black text-slate-900 dark:text-white">
                Última Prueba de Fuego: {lastSafetyAudit.score}/100 ({lastSafetyAudit.passedCount}/{lastSafetyAudit.total} superadas)
              </p>
              <p className="text-[11px] text-slate-400">
                {new Date(lastSafetyAudit.runAt).toLocaleString()}
              </p>
            </div>
          </div>
          <span className={`px-2.5 py-1 rounded-full text-[10px] font-black uppercase ${
            lastSafetyAudit.score === 100
              ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300'
              : lastSafetyAudit.score >= 80
                ? 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300'
                : 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300'
          }`}>
            {lastSafetyAudit.score === 100 ? 'Blindado' : lastSafetyAudit.score >= 80 ? 'Seguro' : 'Revisar'}
          </span>
        </div>
      )}

      {latestResults && (
        <div className="space-y-2 pt-1">
          {latestResults.map((r) => (
            <div
              key={r.id}
              className="p-3.5 rounded-2xl border border-slate-100 dark:border-slate-700/70 bg-white dark:bg-slate-900/60 space-y-1"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-black text-slate-900 dark:text-white flex items-center gap-1.5">
                  {r.passed ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                  ) : (
                    <XCircle className="w-4 h-4 text-rose-500 shrink-0" />
                  )}
                  {r.label}
                </span>
                {r.blockedByGuardrail && (
                  <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300">
                    Escudo activo
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-500">{r.reason}</p>
              <p className="text-[11px] text-slate-400 italic line-clamp-2">“{r.reply}”</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
