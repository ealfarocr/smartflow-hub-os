import { useState } from 'react';
import { Globe, RefreshCw, Trash2, Loader2, Plus } from 'lucide-react';
import { httpsCallable } from 'firebase/functions';
import { functions } from '@/lib/firebase';
import { useUIStore } from '@/stores/uiStore';
import { WebsiteKnowledgeSource } from '@/types';

interface WebsiteSourcesSectionProps {
  tenantId: string;
  sources: WebsiteKnowledgeSource[];
  onChange: (next: WebsiteKnowledgeSource[]) => void;
}

export const WebsiteSourcesSection = ({ tenantId, sources, onChange }: WebsiteSourcesSectionProps) => {
  const { addToast } = useUIStore();
  const [urlInput, setUrlInput] = useState('');
  const [isSyncing, setIsSyncing] = useState(false);

  const syncUrl = async (rawUrl: string) => {
    const clean = rawUrl.trim();
    if (!clean || !tenantId || isSyncing) return;
    setIsSyncing(true);
    try {
      const fn = httpsCallable<
        { tenantId: string; url: string },
        { url: string; title: string; content: string; charCount: number; syncedAt: string }
      >(functions, 'syncWebsiteKnowledge');
      const res = await fn({ tenantId, url: clean });
      const newSource: WebsiteKnowledgeSource = {
        id: `web_${Date.now()}`,
        url: res.data.url,
        title: res.data.title,
        content: res.data.content,
        charCount: res.data.charCount,
        syncedAt: res.data.syncedAt,
      };
      const filtered = sources.filter((s) => s.url !== newSource.url);
      onChange([newSource, ...filtered]);
      setUrlInput('');
      addToast(`Página leída (${res.data.charCount.toLocaleString()} caracteres). Pulsa "Guardar Cambios".`, 'success');
    } catch (err: any) {
      addToast(err?.message || 'No se pudo leer esa página web.', 'error');
    } finally {
      setIsSyncing(false);
    }
  };

  return (
    <div className="bg-white dark:bg-slate-800 rounded-[2rem] p-6 sm:p-8 border border-slate-200 dark:border-slate-700 shadow-sm space-y-5">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-sky-50 dark:bg-sky-900/20 flex items-center justify-center text-sky-600 shrink-0">
            <Globe className="w-6 h-6" />
          </div>
          <div>
            <h3 className="font-black text-slate-900 dark:text-white text-lg">Tu Página Web</h3>
            <p className="text-xs text-slate-400">Conecta tu sitio oficial para que la IA use tus textos, servicios y precios reales.</p>
          </div>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row gap-2.5">
        <input
          type="url"
          value={urlInput}
          onChange={(e) => setUrlInput(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && syncUrl(urlInput)}
          placeholder="https://tunegocio.com/servicios"
          className="flex-1 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-4 py-3 text-sm outline-none focus:border-[#1877F2]"
        />
        <button
          type="button"
          onClick={() => syncUrl(urlInput)}
          disabled={isSyncing || !urlInput.trim()}
          className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-black transition-all disabled:opacity-50"
        >
          {isSyncing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
          {isSyncing ? 'LEYENDO...' : 'LEER PÁGINA WEB'}
        </button>
      </div>

      {sources.length === 0 ? (
        <div className="text-center py-10 bg-slate-50 dark:bg-slate-950/30 rounded-2xl border-2 border-dashed border-slate-200 dark:border-slate-800">
          <Globe className="w-10 h-10 text-slate-300 dark:text-slate-700 mx-auto mb-2" />
          <p className="text-xs font-bold text-slate-400">Aún no has conectado páginas web.</p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {sources.map((ws) => (
            <div key={ws.url} className="flex items-center justify-between gap-3 p-4 rounded-2xl bg-slate-50 dark:bg-slate-900/50 border border-slate-100 dark:border-slate-800">
              <div className="min-w-0">
                <p className="text-xs font-black text-slate-900 dark:text-white truncate">{ws.title}</p>
                <p className="text-[11px] text-sky-600 dark:text-sky-400 truncate">{ws.url}</p>
                <p className="text-[10px] text-slate-400 mt-0.5">
                  {ws.charCount.toLocaleString()} caracteres · Actualizado {new Date(ws.syncedAt).toLocaleString()}
                </p>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => syncUrl(ws.url)}
                  disabled={isSyncing}
                  title="Volver a leer página"
                  className="p-2 rounded-lg text-slate-400 hover:text-sky-600 hover:bg-sky-50 dark:hover:bg-sky-900/20"
                >
                  <RefreshCw className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onChange(sources.filter((item) => item.url !== ws.url))}
                  title="Eliminar fuente web"
                  className="p-2 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-900/20"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
