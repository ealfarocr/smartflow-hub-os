import { DragDropContext, Droppable, Draggable, DropResult } from '@hello-pangea/dnd';
import { useLeadStore } from '@/stores/leadStore';
import { useAuthStore } from '@/stores/authStore';
import { useUIStore } from '@/stores/uiStore';
import {
  Plus, Phone, MapPin, DollarSign, Loader2, AlertCircle,
  MessageCircle, Calendar, Edit2, Trash2, Filter, Search,
  MessageSquare, GitMerge, X, Save, Sparkles, ArrowRight, MoreVertical, ChevronLeft, ChevronRight, Circle, CheckCircle2
} from 'lucide-react';
import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { formatDistanceToNowStrict } from 'date-fns';
import { es } from 'date-fns/locale';
import { Lead } from '@/types';
import { AgendaModal } from '../agenda/components/AgendaModal';
import { useSettingsStore } from '@/stores/settingsStore';
import { PipelineEditor } from '../settings/PipelineEditor';
import { PipelineStage } from '@/services/firebase/SettingsService';
import { toDateSafe } from '@/utils/dateUtils';
import { isAdminRole } from '@/utils/permissions';

const getSourceStyles = (source: string) => {
  switch (source?.toLowerCase()) {
    case 'whatsapp': return 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400';
    case 'facebook': return 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400';
    case 'messenger': return 'bg-cyan-100 text-cyan-700 dark:bg-cyan-900/30 dark:text-cyan-400';
    case 'instagram': return 'bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-400';
    default: return 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400';
  }
};

const getSourceIcon = (source: string) => {
  switch (source?.toLowerCase()) {
    case 'whatsapp': return <MessageCircle className="w-2.5 h-2.5" />;
    case 'facebook': return <MessageSquare className="w-2.5 h-2.5" />;
    case 'messenger': return <MessageSquare className="w-2.5 h-2.5" />;
    case 'instagram': return <MessageSquare className="w-2.5 h-2.5" />;
    default: return <Search className="w-2.5 h-2.5" />;
  }
};

export const CRMPageView = () => {
  const { leads, moveLead, subscribe, isLoading, error, createLead, seedLeads } = useLeadStore();
  const { activeMembership, user } = useAuthStore();
  const { addToast } = useUIStore();
  const navigate = useNavigate();
  const isAdmin = isAdminRole(activeMembership?.role);
  const advisorIdScope = isAdmin ? null : (activeMembership?.userId || user?.id || null);
  const [isSeeding, setIsSeeding] = useState(false);
  const [agentFilter, setAgentFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [agents, setAgents] = useState<{id: string, name: string, status?: string}[]>([]);
  const [agendaModalLead, setAgendaModalLead] = useState<Lead | null>(null);
  const [initialAgendaData, setInitialAgendaData] = useState({});
  const [isPipelineModalOpen, setIsPipelineModalOpen] = useState(false);
  const [tempPipeline, setTempPipeline] = useState<PipelineStage[]>([]);
  // Vista compacta mobile: una sola etapa visible a la vez (ver handleChangeLeadStage / getStageLeads)
  const [mobileStage, setMobileStage] = useState<string | null>(null);
  const [actionSheetLead, setActionSheetLead] = useState<Lead | null>(null);
  const [sheetMode, setSheetMode] = useState<'menu' | 'move'>('menu');
  const closeActionSheet = () => { setActionSheetLead(null); setSheetMode('menu'); };

  const { commercial, pipeline, aiAgentConfig, subscribe: subscribeSettings, updateSettings } = useSettingsStore();
  const currency = commercial?.currency || 'MX';
  const crmOnlyPrequalified = aiAgentConfig?.crmOnlyPrequalified === true;
  const crmMinCreatedAtMs = aiAgentConfig?.crmMinCreatedAt ? (toDateSafe(aiAgentConfig.crmMinCreatedAt)?.getTime() ?? null) : null;

  // Etapas dinámicas desde los settings del tenant, ordenadas por orden
  const stages = (pipeline?.stages ?? []).slice().sort((a, b) => a.order - b.order);

  // Drag táctil mobile: agarrar una tarjeta y arrastrarla lateralmente hacia el selector
  // de etapas. Gesto local con Pointer Events (mismo mecanismo que ya usa el mic de
  // ConversationsPageView), sin librería nueva — @hello-pangea/dnd (el DnD del Kanban
  // desktop) exige que todos los Droppable estén montados y visibles a la vez para su
  // detección de colisión; acá solo una etapa está montada por vez (por diseño, para no
  // volver al Kanban), así que no aplica sin forzar montar columnas ocultas. Al soltar,
  // llama exactamente a handleChangeLeadStage — cero lógica de pipeline nueva.
  const [dragLead, setDragLead] = useState<Lead | null>(null);
  const [dragPos, setDragPos] = useState({ x: 0, y: 0 });
  const [dragTargetStageId, setDragTargetStageId] = useState<string | null>(null);
  const dragLeadRef = useRef<Lead | null>(null);
  const dragStartXRef = useRef(0);
  const pointerDownPosRef = useRef<{ x: number; y: number } | null>(null);
  const longPressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const chipRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  // Referencia exacta de los listeners realmente adjuntos en window — para poder limpiarlos
  // por identidad (no por closure de render) tanto al soltar normalmente como si el
  // componente se desmonta a mitad de un drag.
  const activeDragListenersRef = useRef<{ move: (e: PointerEvent) => void; end: (e: PointerEvent) => void } | null>(null);
  const LONG_PRESS_MS = 220;      // hold quieto antes de "agarrar" la tarjeta
  const MOVE_CANCEL_PX = 10;      // si se mueve más que esto antes de armar, es scroll — se cancela el long-press
  const MIN_COMMIT_PX = 20;       // si al soltar el desplazamiento horizontal total es menor, se considera "soltar fuera" y cancela

  const clearLongPressTimer = () => {
    if (longPressTimerRef.current) { clearTimeout(longPressTimerRef.current); longPressTimerRef.current = null; }
  };

  const getNearestStage = (clientX: number) => {
    let nearest: PipelineStage | null = null;
    let nearestDist = Infinity;
    for (const s of stages) {
      const el = chipRefs.current[s.id];
      if (!el) continue;
      const rect = el.getBoundingClientRect();
      const dist = Math.abs((rect.left + rect.width / 2) - clientX);
      if (dist < nearestDist) { nearestDist = dist; nearest = s; }
    }
    return nearest;
  };

  const onCardDragMove = (e: PointerEvent) => {
    if (!dragLeadRef.current) return;
    e.preventDefault();
    setDragPos({ x: e.clientX, y: e.clientY });
    setDragTargetStageId(getNearestStage(e.clientX)?.id ?? null);
  };

  const onCardDragEnd = (e: PointerEvent) => {
    const lead = dragLeadRef.current;
    window.removeEventListener('pointermove', onCardDragMove);
    window.removeEventListener('pointerup', onCardDragEnd);
    window.removeEventListener('pointercancel', onCardDragEnd);
    activeDragListenersRef.current = null;
    dragLeadRef.current = null;
    setDragLead(null);
    const target = getNearestStage(e.clientX);
    const movedEnough = Math.abs(e.clientX - dragStartXRef.current) >= MIN_COMMIT_PX;
    setDragTargetStageId(null);
    if (lead && target && movedEnough && target.label !== lead.stage) {
      handleChangeLeadStage(lead, target.label);
    }
  };

  const armDrag = (lead: Lead, startX: number, startY: number) => {
    dragLeadRef.current = lead;
    dragStartXRef.current = startX;
    setDragLead(lead);
    setDragPos({ x: startX, y: startY });
    setDragTargetStageId(stages.find(s => s.label === lead.stage)?.id ?? null);
    activeDragListenersRef.current = { move: onCardDragMove, end: onCardDragEnd };
    window.addEventListener('pointermove', onCardDragMove, { passive: false });
    window.addEventListener('pointerup', onCardDragEnd);
    window.addEventListener('pointercancel', onCardDragEnd);
  };

  const onCardPointerDown = (e: React.PointerEvent, lead: Lead) => {
    if ((e.target as HTMLElement).closest('[data-no-drag]')) return; // no interferir con "Mover →" ni otros botones puntuales
    pointerDownPosRef.current = { x: e.clientX, y: e.clientY };
    clearLongPressTimer();
    longPressTimerRef.current = setTimeout(() => {
      longPressTimerRef.current = null;
      if (pointerDownPosRef.current) armDrag(lead, pointerDownPosRef.current.x, pointerDownPosRef.current.y);
    }, LONG_PRESS_MS);
  };

  const onCardPointerMove = (e: React.PointerEvent) => {
    if (!longPressTimerRef.current || !pointerDownPosRef.current) return; // ya armado (lo maneja el listener global) o no hay long-press pendiente
    const dx = Math.abs(e.clientX - pointerDownPosRef.current.x);
    const dy = Math.abs(e.clientY - pointerDownPosRef.current.y);
    if (dx > MOVE_CANCEL_PX || dy > MOVE_CANCEL_PX) clearLongPressTimer(); // el usuario está haciendo scroll, no un hold quieto
  };

  const onCardPointerUp = () => { clearLongPressTimer(); pointerDownPosRef.current = null; };
  const onCardPointerCancel = () => { clearLongPressTimer(); pointerDownPosRef.current = null; };

  // Liberar listeners globales si el componente se desmonta a mitad de un drag — usa la
  // referencia guardada en activeDragListenersRef (no el closure de este render), así
  // siempre limpia exactamente lo que quedó adjunto, sin importar cuántos renders pasaron
  // desde que se armó el drag.
  useEffect(() => () => {
    clearLongPressTimer();
    const active = activeDragListenersRef.current;
    if (active) {
      window.removeEventListener('pointermove', active.move);
      window.removeEventListener('pointerup', active.end);
      window.removeEventListener('pointercancel', active.end);
    }
  }, []);

  // Solución para compatibilidad de hydration con hello-pangea/dnd si se usa StrictMode
  const [enabled, setEnabled] = useState(false);
  useEffect(() => {
    const animation = requestAnimationFrame(() => setEnabled(true));
    return () => {
      cancelAnimationFrame(animation);
      setEnabled(false);
    };
  }, []);

  useEffect(() => {
    if (activeMembership?.tenantId) {
      const unsubscribeLeads = subscribe(activeMembership.tenantId, advisorIdScope);
      const unsubscribeSettings = subscribeSettings(activeMembership.tenantId);
      
      // Cargar Agentes solo para Owner/Admin
      const loadAgents = async () => {
        if (!isAdmin) return;
        try {
          const { collection, query, where, getDocs } = await import('firebase/firestore');
          const { db } = await import('@/lib/firebase');
          const q = query(collection(db, 'memberships'), where('tenantId', '==', activeMembership.tenantId));
          const snap = await getDocs(q);
          const agentList = snap.docs.map(doc => {
            const data = doc.data();
            return {
              id: data.userId || doc.id,
              name: data.name || data.email || 'Sin nombre',
              status: data.status,
            };
          });
          setAgents(agentList);
        } catch (e) {
          console.error("Error loading agents:", e);
        }
      };

      if (isAdmin) {
        loadAgents();
      }

      return () => {
        unsubscribeLeads();
        unsubscribeSettings();
      };
    }
  }, [activeMembership?.tenantId, advisorIdScope, isAdmin, subscribe, subscribeSettings]);

  const onDragEnd = async (result: DropResult) => {
    const { destination, source, draggableId } = result;

    if (!destination || !activeMembership?.tenantId) return;
    if (destination.droppableId === source.droppableId && destination.index === source.index) return;

    try {
      await moveLead(
        activeMembership.tenantId, 
        draggableId, 
        source.droppableId,
        destination.droppableId,
        destination.index,
        advisorIdScope
      );
    } catch (error) {
      addToast('Error al mover lead. Reintenta.', 'error');
    }
  };

  const handleEditLead = async (lead: Lead) => {
    const newName = window.prompt('Nombre del cliente:', lead.name);
    if (!newName) return;
    const newPhone = window.prompt('Teléfono:', lead.phone);
    if (!newPhone) return;
    
    try {
      const { updateLead } = useLeadStore.getState();
      await updateLead(lead.id, { name: newName, phone: newPhone });
      addToast('Lead actualizado', 'success');
    } catch (e) {
      addToast('Error al actualizar', 'error');
    }
  };

  const handleDeleteLead = async (lead: Lead) => {
    const confirm1 = window.confirm(`¿Seguro que deseas ELIMINAR a ${lead.name}?\nEsta acción no se puede deshacer.`);
    if (!confirm1) return;
    
    const confirm2 = window.prompt(`Para confirmar, escribe el nombre del cliente: ${lead.name}`);
    if (confirm2 !== lead.name) {
      addToast('El nombre no coincide. Eliminación cancelada.', 'info');
      return;
    }

    try {
      const { deleteLead } = useLeadStore.getState();
      await deleteLead(lead.id);
      addToast('Lead eliminado permanentemente', 'success');
    } catch (e) {
      addToast('Error al eliminar lead', 'error');
    }
  };

  const handleNewLead = async () => {
    if (!activeMembership?.tenantId) return;
    const name = window.prompt('Nombre del nuevo lead:');
    if (!name) return;
    const phone = window.prompt('WhatsApp / Celular:', '52');
    if (!phone) return;
    const city = window.prompt('Ciudad:', 'México');
    if (!city) return;
    
    try {
      await createLead(activeMembership.tenantId, {
        name,
        phone,
        city,
        keyData: `$0 ${currency}`,
        stage: stages.find(s => s.isDefault)?.label ?? stages[0]?.label ?? 'Nuevo',
        advisorId: activeMembership.userId || 'unassigned',
        source: 'WhatsApp',
        ...(crmOnlyPrequalified ? { prequalified: true, prequalifiedAt: new Date().toISOString() } : {})
      });
      addToast('Lead creado!', 'success');
    } catch (e) {
      addToast('Error al crear lead', 'error');
    }
  };

  const handleOpenAgenda = (lead: Lead) => {
    setAgendaModalLead(lead);
    
    // Calcular fecha predictiva
    const now = new Date();
    if (now.getHours() >= 18) {
      // Mañana a las 9am
      now.setDate(now.getDate() + 1);
      now.setHours(9, 0, 0, 0);
    } else {
      // Hoy + 1 hora, redondeado al próximo múltiplo de 30 mins
      now.setHours(now.getHours() + 1);
      const minutes = now.getMinutes();
      const roundedMinutes = minutes < 30 ? 30 : 60;
      if (roundedMinutes === 60) {
        now.setHours(now.getHours() + 1);
        now.setMinutes(0);
      } else {
        now.setMinutes(30);
      }
    }
    const tzOffset = now.getTimezoneOffset() * 60000;
    const localIso = new Date(now.getTime() - tzOffset).toISOString().slice(0, 16);
    
    setInitialAgendaData({
      title: `Visita Técnica: ${lead.name}`,
      date: localIso,
      type: 'visita técnica',
      leadId: lead.id
    });
  };

  const handleSeed = async () => {
    if (!activeMembership?.tenantId) return;
    setIsSeeding(true);
    try {
      await seedLeads(activeMembership.tenantId);
      addToast('Leads semilla inyectados', 'success');
    } finally {
      setIsSeeding(false);
    }
  };

  const handleOpenPipeline = () => {
    setTempPipeline(pipeline?.stages || []);
    setIsPipelineModalOpen(true);
  };

  const handleSavePipeline = async () => {
    if (!activeMembership?.tenantId) return;
    try {
      await updateSettings(activeMembership.tenantId, {
        pipeline: { stages: tempPipeline }
      });
      setIsPipelineModalOpen(false);
      addToast('Pipeline actualizado correctamente', 'success');
    } catch (error) {
      addToast('Error al guardar el pipeline', 'error');
    }
  };

  const handleChangeLeadStage = async (lead: Lead, newStage: string) => {
    if (!activeMembership?.tenantId || lead.stage === newStage) return;
    try {
      // Mover al final de la nueva etapa
      const stageLeads = leads.filter(l => l.stage === newStage);
      await moveLead(activeMembership.tenantId, lead.id, lead.stage, newStage, stageLeads.length, advisorIdScope);
      addToast(`Lead movido a ${newStage}`, 'success');
    } catch (error) {
      addToast('Error al cambiar etapa', 'error');
    }
  };

  // Mismo filtro (agente + búsqueda) y orden que ya usaba cada columna del Kanban desktop —
  // extraído para reutilizarlo también en el selector de etapas y la lista compacta de mobile.
  // Para asesores, leads ya viene acotado server-side a su propio advisorId.
  const getStageLeads = (stageLabel: string) => leads
    .filter(l => l.stage === stageLabel)
    .filter(l => {
      if (crmOnlyPrequalified && l.prequalified !== true) return false;
      if (crmMinCreatedAtMs !== null) {
        const refDate = toDateSafe(l.prequalifiedAt || l.createdAt);
        if (!refDate || refDate.getTime() < crmMinCreatedAtMs) return false;
      }
      return true;
    })
    .filter(l => {
      if (!isAdmin) return true;
      if (agentFilter === 'all') return true;
      if (agentFilter === 'unassigned') return !l.advisorId || l.advisorId === 'unassigned';
      return l.advisorId === agentFilter;
    })
    .filter(l => {
      if (!searchQuery) return true;
      const search = searchQuery.toLowerCase();
      return l.name.toLowerCase().includes(search) || l.phone.includes(search);
    })
    .sort((a, b) => a.orderIndex - b.orderIndex);

  const formatLeadActivity = (value: string) => {
    const d = toDateSafe(value);
    if (!d) return 'Sin actividad';
    return formatDistanceToNowStrict(d, { addSuffix: true, locale: es });
  };

  // Sufijo de estado para el selector de agentes — mostrar el nombre real
  // ≠ ser elegible para recibir leads (eso lo sigue decidiendo el backend).
  // Un <option> nativo no soporta badges, así que se muestra como sufijo.
  const AGENT_STATUS_SUFFIX: Record<string, string> = {
    prepared: ' (Preparado)',
    draft: ' (Borrador)',
    pending: ' (Invitado)',
  };
  const agentStatusSuffix = (status?: string) => status ? (AGENT_STATUS_SUFFIX[status] || '') : '';

  const activeMobileStage = mobileStage && stages.some(s => s.label === mobileStage)
    ? mobileStage
    : (stages[0]?.label ?? '');
  const mobileStageLeads = activeMobileStage ? getStageLeads(activeMobileStage) : [];

  if (!enabled) return null;

  return (
    <div className="flex flex-col md:h-[calc(100vh-8rem)]">
      {/* ═══ Header DESKTOP / TABLET (md+) — markup original, sin cambios ═══ */}
      <div className="hidden md:flex items-center justify-between mb-6">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight">CRM / Pipeline</h1>
            {crmOnlyPrequalified && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/50">
                <CheckCircle2 className="w-3 h-3" />
                Solo precalificados WhatsApp
              </span>
            )}
          </div>
          {!isAdmin && (
            <p className="text-xs text-slate-400 font-medium">Mis Leads Asignados</p>
          )}
        </div>
        <div className="flex flex-col md:flex-row md:items-center gap-4">
          {isAdmin && (
            <div className="relative group">
              <Filter className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 group-focus-within:text-[#1877F2] transition-colors" />
              <select
                value={agentFilter}
                onChange={(e) => setAgentFilter(e.target.value)}
                className="pl-10 pr-4 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm font-bold text-slate-700 dark:text-slate-200 focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500 outline-none transition-all appearance-none min-w-[180px] shadow-sm"
              >
                 <option value="all">👥 Todos los Agentes</option>
                 <option value="unassigned">👤 Sin Asignar</option>
                 {agents.map(agent => (
                   <option key={agent.id} value={agent.id}>👤 {agent.name}{agentStatusSuffix(agent.status)}</option>
                 ))}
              </select>
            </div>
          )}

          <div className="relative group">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 group-focus-within:text-[#1877F2] transition-colors" />
            <input
              type="text"
              placeholder="Buscar por nombre o celular..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-10 pr-4 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm font-bold text-slate-700 dark:text-slate-200 focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500 outline-none transition-all min-w-[240px] shadow-sm"
            />
          </div>

          <div className="flex space-x-2">
            <button
              onClick={handleNewLead}
              className="bg-[#1877F2] hover:bg-blue-700 text-white px-6 py-2 rounded-xl text-sm font-black transition-all flex items-center shadow-lg shadow-blue-600/20 uppercase tracking-widest"
            >
              <Plus className="h-4 w-4 mr-2" />
              Nuevo Lead
            </button>
            <button
              onClick={handleOpenPipeline}
              className="p-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-600 dark:text-slate-300 hover:text-[#1877F2] transition-all shadow-sm"
              title="Configurar Pipeline"
            >
              <GitMerge className="h-5 w-5" />
            </button>
          </div>
        </div>
      </div>

      {/* ═══ Header MOBILE (< md) — compacto, prioriza espacio para los leads ═══ */}
      <div className="md:hidden mb-3">
        <h1 className="text-lg font-bold text-slate-900 dark:text-white tracking-tight mb-2">CRM / Pipeline</h1>
        <div className="relative mb-2">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <input
            type="text"
            placeholder="Buscar lead..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-9 pr-3 py-2 w-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm font-medium text-slate-700 dark:text-slate-200 outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500"
          />
        </div>
        <div className="flex gap-2">
          <select
            value={agentFilter}
            onChange={(e) => setAgentFilter(e.target.value)}
            className="flex-1 min-w-0 px-3 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold text-slate-700 dark:text-slate-200 outline-none appearance-none"
          >
             <option value="all">👥 Todos los agentes</option>
             <option value="unassigned">👤 Sin asignar</option>
             {agents.map(agent => (
               <option key={agent.id} value={agent.id}>👤 {agent.name}{agentStatusSuffix(agent.status)}</option>
             ))}
          </select>
          <button
            onClick={handleNewLead}
            className="shrink-0 bg-[#1877F2] hover:bg-blue-700 text-white px-3.5 py-2 rounded-xl text-xs font-black flex items-center gap-1 shadow-sm shadow-blue-600/20"
          >
            <Plus className="h-3.5 w-3.5" /> Lead
          </button>
          <button
            onClick={handleOpenPipeline}
            className="shrink-0 p-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-500 dark:text-slate-300"
            title="Configurar Pipeline"
          >
            <GitMerge className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* ═══ DESKTOP / TABLET (md+) — Kanban sin cambios de comportamiento ═══ */}
      <div className="hidden md:block flex-1 overflow-x-auto pb-6 relative custom-scrollbar">
        {isLoading && (
          <div className="absolute inset-0 bg-white/50 dark:bg-slate-900/50 backdrop-blur-[1px] z-20 flex flex-col items-center justify-center">
             <Loader2 className="w-12 h-12 text-[#1877F2] animate-spin mb-4" />
             <p className="text-slate-500 font-medium animate-pulse text-lg">Sincronizando pipeline...</p>
          </div>
        )}
        
        {error && (
          <div className="absolute inset-0 bg-white dark:bg-slate-900 z-30 flex flex-col items-center justify-center p-6 text-center">
            <div className="bg-red-50 dark:bg-red-900/20 p-4 rounded-full mb-4">
              <AlertCircle className="w-10 h-10 text-red-500" />
            </div>
            <h3 className="text-lg font-bold text-slate-900 dark:text-white mb-2">Error en Pipeline</h3>
            <p className="text-sm text-slate-500 dark:text-slate-400 max-w-sm mb-6">
              {error.includes('index') 
                ? 'Falta un índice para organizar los leads. Por favor reintenta en un momento.' 
                : error}
            </p>
            <button 
              onClick={() => window.location.reload()}
              className="bg-slate-900 dark:bg-white dark:text-slate-900 text-white px-6 py-2 rounded-lg font-medium hover:opacity-90 transition-opacity"
            >
              Reintentar
            </button>
          </div>
        )}
        <DragDropContext onDragEnd={onDragEnd}>
          <div className="flex space-x-4 h-full items-start">
            {stages.map((stageObj) => {
              const stage = stageObj.label;
              const stageLeads = getStageLeads(stage);

              return (
                <div key={stageObj.id} className="w-80 shrink-0 flex flex-col h-full bg-slate-100/50 dark:bg-slate-800/30 rounded-xl">
                  <div className="p-3 flex items-center justify-between border-b border-slate-200 dark:border-slate-700/50">
                    <div className="flex items-center gap-2">
                      <div className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: stageObj.color }} />
                      <h3 className="font-semibold text-sm text-slate-700 dark:text-slate-300">{stage}</h3>
                    </div>
                    <span className="bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300 text-xs font-bold px-2 py-0.5 rounded-full">
                      {stageLeads.length}
                    </span>
                  </div>

                  <Droppable droppableId={stage}>
                    {(provided, snapshot) => (
                      <div
                        ref={provided.innerRef}
                        {...provided.droppableProps}
                        className={`flex-1 overflow-y-auto p-3 space-y-3 transition-colors ${
                          snapshot.isDraggingOver ? 'bg-slate-200/50 dark:bg-slate-800/80' : ''
                        }`}
                      >
                        {stageLeads.map((lead, index) => (
                          <Draggable key={lead.id} draggableId={lead.id} index={index}>
                            {(provided, snapshot) => (
                              <div
                                ref={provided.innerRef}
                                {...provided.draggableProps}
                                {...provided.dragHandleProps}
                                className={`bg-white dark:bg-slate-800 p-4 rounded-lg shadow-sm border border-slate-200 dark:border-slate-700 group ${
                                  snapshot.isDragging ? 'shadow-lg ring-2 ring-primary-500/50' : 'hover:shadow-md'
                                }`}
                                style={{ ...provided.draggableProps.style }}
                              >
                                <div className="flex items-center flex-wrap gap-1 mb-2">
                                  <div className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] font-black uppercase tracking-tighter ${getSourceStyles(lead.source)}`}>
                                    {getSourceIcon(lead.source)}
                                    {lead.source}
                                  </div>
                                  {(lead.adAttribution?.headline || lead.adAttribution?.sourceId) && (
                                    <span
                                      title={`Anuncio Meta ID: ${lead.adAttribution?.sourceId || 'N/A'}${lead.adAttribution?.headline ? ` · ${lead.adAttribution.headline}` : ''}`}
                                      className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] font-bold bg-blue-50 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300 max-w-[140px] truncate"
                                    >
                                      📣 {lead.adAttribution?.headline || `Ad #${String(lead.adAttribution?.sourceId).slice(-6)}`}
                                    </span>
                                  )}
                                  {lead.capiLeadSentAt && (
                                    <span
                                      title={`Evento LeadSubmitted enviado a Meta CAPI (${lead.capiLeadSentAt})`}
                                      className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[9px] font-black bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300"
                                    >
                                      Meta CAPI ✓
                                    </span>
                                  )}
                                  {lead.capiPurchaseSentAt && (
                                    <span
                                      title={`Evento Purchase enviado a Meta CAPI (${lead.capiPurchaseSentAt})`}
                                      className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[9px] font-black bg-indigo-100 text-indigo-700 dark:bg-indigo-900/40 dark:text-indigo-300"
                                    >
                                      Venta → Meta ✓
                                    </span>
                                  )}
                                </div>
                                <div className="flex justify-between items-start mb-1">
                                  <div className="flex items-center gap-2 pr-2 overflow-hidden">
                                    <div className="font-medium text-slate-900 dark:text-slate-100 truncate">{lead.name}</div>
                                     {(lead.aiScore !== undefined || lead.aiPropensity !== undefined) && (
                                       <div 
                                         className={`px-1.5 py-0.5 rounded text-[10px] font-black flex items-center gap-1 shrink-0 cursor-help ${
                                           (lead.aiPropensity || lead.aiScore || 0) >= 80 ? 'bg-emerald-100 text-emerald-600 dark:bg-emerald-900/30 dark:text-emerald-400' : 
                                           (lead.aiPropensity || lead.aiScore || 0) >= 50 ? 'bg-amber-100 text-amber-600 dark:bg-amber-900/30 dark:text-amber-400' : 
                                           'bg-blue-100 text-blue-600 dark:bg-blue-900/30 dark:text-blue-400'
                                         }`}
                                         title={lead.aiScoreReason || 'SmartFlow Brain Propensity'}
                                       >
                                         {lead.aiSentiment === 'positive' ? '😍' : 
                                          lead.aiSentiment === 'critical' ? '😡' : 
                                          (lead.aiPropensity || lead.aiScore || 0) >= 80 ? '🔥' : '❄️'} 
                                         {lead.aiPropensity || lead.aiScore}%
                                       </div>
                                     )}
                                   </div>
                                  <div className="flex space-x-1 opacity-100 md:opacity-0 group-hover:opacity-100 transition-opacity">
                                    <button 
                                      onClick={() => navigate(`/conversaciones?leadId=${lead.id}`)}
                                      className="p-1.5 bg-green-50 text-green-600 hover:bg-green-100 rounded-md transition-colors"
                                      title="Abrir WhatsApp"
                                    >
                                      <MessageCircle className="w-3.5 h-3.5" />
                                    </button>
                                    <button 
                                      onClick={() => handleOpenAgenda(lead)}
                                      className="p-1.5 bg-blue-50 text-blue-600 hover:bg-blue-100 rounded-md transition-colors"
                                      title="Agendar Cita"
                                    >
                                      <Calendar className="w-3.5 h-3.5" />
                                    </button>
                                    <button 
                                      onClick={() => handleEditLead(lead)}
                                      className="p-1.5 bg-slate-50 text-slate-600 hover:bg-slate-100 rounded-md transition-colors"
                                      title="Editar Lead"
                                    >
                                      <Edit2 className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                </div>

                                {lead.aiNextStep && (
                                  <div className="mb-3 px-3 py-2 bg-primary-50 dark:bg-primary-900/20 border border-primary-100 dark:border-primary-800 rounded-xl flex items-center gap-2 group/step cursor-pointer hover:bg-primary-100 transition-all">
                                    <Sparkles className="w-3 h-3 text-[#1877F2] animate-pulse" />
                                    <span className="text-[10px] font-black text-primary-700 dark:text-primary-300 uppercase tracking-tighter">
                                      IA: {lead.aiNextStep}
                                    </span>
                                    <ArrowRight className="w-3 h-3 text-primary-400 ml-auto group-hover/step:translate-x-1 transition-transform" />
                                  </div>
                                )}

                                <div className="mb-4">
                                  <select
                                    value={lead.stage}
                                    onChange={(e) => handleChangeLeadStage(lead, e.target.value)}
                                    className="w-full text-[11px] font-bold bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1.5 text-slate-600 dark:text-slate-400 outline-none focus:ring-1 focus:ring-[#1877F2]/30 transition-all appearance-none cursor-pointer hover:border-[#1877F2]/50"
                                  >
                                    {stages.map(s => (
                                      <option key={s.id} value={s.label}>{s.label}</option>
                                    ))}
                                  </select>
                                </div>
                                <div className="text-xs text-slate-500 dark:text-slate-400 space-y-1">
                                  <div className="flex items-center"><Phone className="w-3 h-3 justify-center mr-1.5" />{lead.phone}</div>
                                  <div className="flex items-center"><MapPin className="w-3 h-3 justify-center mr-1.5" />{lead.city}</div>
                                  <div className="flex items-center text-[#1877F2] dark:text-primary-400 font-medium mt-2 pt-2 border-t border-slate-100 dark:border-slate-700 relative">
                                    <DollarSign className="w-3 h-3 justify-center mr-1" />
                                    {lead.keyData === 'Pendiente de calificar' ? 'Pendiente de cotizar' : lead.keyData}
                                    
                                    <button 
                                      onClick={() => handleDeleteLead(lead)}
                                      className="absolute right-0 bottom-0 p-1.5 text-slate-300 hover:text-red-500 transition-colors opacity-0 group-hover:opacity-100"
                                      title="Eliminar Lead"
                                    >
                                      <Trash2 className="w-3 h-3" />
                                    </button>
                                  </div>
                                </div>
                              </div>
                            )}
                          </Draggable>
                        ))}
                        {provided.placeholder}
                      </div>
                    )}
                  </Droppable>
                </div>
              );
            })}
          </div>
        </DragDropContext>
      </div>

      {/* ═══ MOBILE (< md) — una sola etapa a la vez, sin drag & drop ═══ */}
      {/* overflow-x-hidden: el selector de etapas usa -mx-4 px-4 (bleed a los bordes) + su propio
          overflow-x-auto interno; sin este límite en el contenedor, ese bleed se filtraba 16px
          más allá del viewport y volvía scrollable la página entera. El scroll horizontal del
          selector en sí es independiente (su propio overflow-x-auto) y sigue funcionando igual. */}
      <div className="md:hidden flex-1 flex flex-col min-h-0 overflow-x-hidden">
        {isLoading && (
          <div className="flex flex-col items-center justify-center py-16">
            <Loader2 className="w-8 h-8 text-[#1877F2] animate-spin mb-3" />
            <p className="text-slate-500 text-sm">Sincronizando pipeline...</p>
          </div>
        )}

        {error && !isLoading && (
          <div className="flex flex-col items-center justify-center py-16 px-4 text-center">
            <AlertCircle className="w-8 h-8 text-red-500 mb-3" />
            <p className="text-sm text-slate-500 dark:text-slate-400 mb-4">
              {error.includes('index') ? 'Falta un índice para organizar los leads. Reintentá en un momento.' : error}
            </p>
            <button
              onClick={() => window.location.reload()}
              className="bg-slate-900 dark:bg-white dark:text-slate-900 text-white px-5 py-2 rounded-lg text-sm font-medium"
            >
              Reintentar
            </button>
          </div>
        )}

        {!isLoading && !error && (
          <>
            {/* Selector compacto de etapas — único que puede tener scroll horizontal */}
            <div className="flex gap-2 overflow-x-auto snap-x snap-mandatory pb-2 mb-3 -mx-4 px-4">
              {stages.map(stageObj => {
                const count = getStageLeads(stageObj.label).length;
                const isActive = activeMobileStage === stageObj.label;
                const isDropTarget = dragLead !== null && dragTargetStageId === stageObj.id;
                return (
                  <button
                    key={stageObj.id}
                    ref={el => { chipRefs.current[stageObj.id] = el; }}
                    onClick={() => setMobileStage(stageObj.label)}
                    className={`shrink-0 snap-start px-3.5 py-2 rounded-full text-xs font-bold border transition-all ${
                      isDropTarget ? 'scale-110 text-white border-transparent shadow-lg' :
                      isActive
                        ? 'text-white border-transparent shadow-sm'
                        : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                    }`}
                    style={(isActive || isDropTarget) ? { backgroundColor: stageObj.color } : undefined}
                  >
                    {stageObj.label} <span className="opacity-80">· {count}</span>
                  </button>
                );
              })}
            </div>

            {/* Lista vertical compacta de la etapa seleccionada — ~70-95px por tarjeta */}
            <div className="flex-1 overflow-y-auto space-y-1.5 pb-4">
              {mobileStageLeads.length === 0 ? (
                <div className="min-h-[120px] max-h-[180px] flex items-center justify-center">
                  <p className="text-sm text-slate-400">Sin leads en {activeMobileStage}</p>
                </div>
              ) : (
                mobileStageLeads.map(lead => {
                  const hasAmount = lead.keyData && lead.keyData !== 'Pendiente de calificar';
                  return (
                    <div
                      key={lead.id}
                      role="button"
                      tabIndex={0}
                      onClick={() => setActionSheetLead(lead)}
                      onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') setActionSheetLead(lead); }}
                      onPointerDown={e => onCardPointerDown(e, lead)}
                      onPointerMove={onCardPointerMove}
                      onPointerUp={onCardPointerUp}
                      onPointerCancel={onCardPointerCancel}
                      style={{ touchAction: dragLead?.id === lead.id ? 'none' : 'pan-y' }}
                      className={`w-full text-left bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 active:bg-slate-50 dark:active:bg-slate-700/40 transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1877F2]/40 ${
                        dragLead?.id === lead.id ? 'opacity-30' : ''
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="shrink-0">{getSourceIcon(lead.source)}</span>
                          <p className="font-semibold text-sm text-slate-900 dark:text-white truncate">{lead.name}</p>
                        </div>
                        <MoreVertical className="w-4 h-4 text-slate-300 shrink-0" />
                      </div>
                      <div className="flex items-center justify-between gap-2 mt-1 text-xs text-slate-500 dark:text-slate-400">
                        <span className="flex items-center gap-1 min-w-0 truncate"><Phone className="w-3 h-3 shrink-0" />{lead.phone}</span>
                        {hasAmount && (
                          <span className="flex items-center gap-0.5 shrink-0 font-bold text-[#1877F2] dark:text-primary-400">
                            <DollarSign className="w-3 h-3" />{lead.keyData}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center justify-between gap-2 mt-0.5 text-[11px] text-slate-400 dark:text-slate-500">
                        <span className="truncate">{agents.find(a => a.id === lead.advisorId)?.name || 'Sin asesor'}</span>
                        <span className="shrink-0">{formatLeadActivity(lead.lastActivity)}</span>
                      </div>
                      {/* Shortcut de descubrimiento: mismo sheet/estado de "Mover a...", solo salta directo al modo move.
                          data-no-drag: el pointerdown del drag táctil lo ignora, para no pelear con este botón. */}
                      <button
                        data-no-drag
                        onClick={e => { e.stopPropagation(); setActionSheetLead(lead); setSheetMode('move'); }}
                        className="mt-1 flex items-center gap-1 text-[11px] font-bold text-[#1877F2] dark:text-primary-400"
                      >
                        Mover <ArrowRight className="w-3 h-3" />
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </>
        )}
      </div>

      {/* Ghost del drag táctil — sigue al dedo; la tarjeta original solo se atenúa (opacity-30),
          nunca se mueve del listado, así que "soltar fuera" no necesita animación de revertir. */}
      {dragLead && (() => {
        const targetStage = stages.find(s => s.id === dragTargetStageId);
        return (
          <div
            className="md:hidden fixed z-[120] pointer-events-none flex flex-col items-center gap-1"
            style={{ left: dragPos.x, top: dragPos.y, transform: 'translate(-50%, -120%)', width: 180 }}
          >
            {targetStage && (
              <span
                className="text-[10px] font-black text-white px-2.5 py-1 rounded-full shadow-lg whitespace-nowrap"
                style={{ backgroundColor: targetStage.color }}
              >
                Mover a {targetStage.label}
              </span>
            )}
            <div className="w-full bg-white dark:bg-slate-800 border-2 border-[#1877F2] rounded-lg px-3 py-2 shadow-2xl scale-105 opacity-95">
              <p className="font-semibold text-sm text-slate-900 dark:text-white truncate">{dragLead.name}</p>
            </div>
          </div>
        );
      })()}

      {/* Action sheet mobile — reutiliza los mismos handlers del desktop (handleChangeLeadStage, handleOpenAgenda, handleEditLead, handleDeleteLead) */}
      {actionSheetLead && (
        <div
          className="md:hidden fixed inset-0 z-[110] flex items-end"
          onClick={closeActionSheet}
        >
          <div className="absolute inset-0 bg-slate-900/50" />
          <div
            className="relative w-full bg-white dark:bg-slate-800 rounded-t-3xl p-4 shadow-2xl animate-in slide-in-from-bottom duration-200"
            style={{ paddingBottom: 'max(1rem, env(safe-area-inset-bottom))' }}
            onClick={e => e.stopPropagation()}
          >
            <div className="w-10 h-1 bg-slate-300 dark:bg-slate-600 rounded-full mx-auto mb-4" />

            {sheetMode === 'menu' ? (
              <>
                <div className="mb-3 px-1">
                  <p className="font-bold text-sm text-slate-900 dark:text-white">{actionSheetLead.name}</p>
                  <p className="text-xs text-slate-400">{actionSheetLead.phone}</p>
                </div>

                <button
                  onClick={() => { navigate(`/conversaciones?leadId=${actionSheetLead.id}`); closeActionSheet(); }}
                  className="w-full flex items-center gap-3 px-3 py-3 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-700/50 text-sm font-semibold text-slate-700 dark:text-slate-200"
                >
                  <MessageCircle className="w-4 h-4 text-green-600" /> Abrir conversación
                </button>
                <button
                  onClick={() => { handleOpenAgenda(actionSheetLead); closeActionSheet(); }}
                  className="w-full flex items-center gap-3 px-3 py-3 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-700/50 text-sm font-semibold text-slate-700 dark:text-slate-200"
                >
                  <Calendar className="w-4 h-4 text-blue-600" /> Agendar cita
                </button>
                <button
                  onClick={() => { handleEditLead(actionSheetLead); closeActionSheet(); }}
                  className="w-full flex items-center gap-3 px-3 py-3 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-700/50 text-sm font-semibold text-slate-700 dark:text-slate-200"
                >
                  <Edit2 className="w-4 h-4 text-slate-500" /> Editar
                </button>
                <button
                  onClick={() => setSheetMode('move')}
                  className="w-full flex items-center gap-3 px-3 py-3 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-700/50 text-sm font-semibold text-slate-700 dark:text-slate-200"
                >
                  <ArrowRight className="w-4 h-4 text-[#1877F2]" /> Mover a...
                  <ChevronRight className="w-4 h-4 text-slate-300 ml-auto" />
                </button>
                <button
                  onClick={() => { handleDeleteLead(actionSheetLead); closeActionSheet(); }}
                  className="w-full flex items-center gap-3 px-3 py-3 rounded-xl hover:bg-red-50 dark:hover:bg-red-900/20 text-sm font-semibold text-red-600"
                >
                  <Trash2 className="w-4 h-4" /> Eliminar
                </button>

                <button
                  onClick={closeActionSheet}
                  className="w-full mt-2 py-3 text-sm font-bold text-slate-400"
                >
                  Cancelar
                </button>
              </>
            ) : (
              <>
                <div className="flex items-center gap-2 mb-3 px-1">
                  <button onClick={() => setSheetMode('menu')} className="p-1 -ml-1 text-slate-400 hover:text-slate-600">
                    <ChevronLeft className="w-5 h-5" />
                  </button>
                  <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Mover a</p>
                </div>
                <div className="space-y-0.5 max-h-[50vh] overflow-y-auto">
                  {stages.map(s => {
                    const isCurrent = s.label === actionSheetLead.stage;
                    return (
                      <button
                        key={s.id}
                        onClick={() => { handleChangeLeadStage(actionSheetLead, s.label); closeActionSheet(); }}
                        disabled={isCurrent}
                        className={`w-full flex items-center gap-3 px-3 py-3 rounded-xl text-sm font-semibold transition-colors ${
                          isCurrent
                            ? 'text-slate-400 dark:text-slate-500'
                            : 'text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700/50'
                        }`}
                      >
                        {isCurrent ? (
                          <CheckCircle2 className="w-4 h-4" style={{ color: s.color }} />
                        ) : (
                          <Circle className="w-4 h-4 text-slate-300" />
                        )}
                        {s.label}
                        {isCurrent && <span className="ml-auto text-[10px] uppercase tracking-widest">Actual</span>}
                      </button>
                    );
                  })}
                </div>
                <button
                  onClick={closeActionSheet}
                  className="w-full mt-2 py-3 text-sm font-bold text-slate-400"
                >
                  Cancelar
                </button>
              </>
            )}
          </div>
        </div>
      )}

      <AgendaModal
        isOpen={!!agendaModalLead}
        onClose={() => setAgendaModalLead(null)}
        initialData={initialAgendaData}
        forcedLead={agendaModalLead!}
      />

      {/* Modal de Configuración de Pipeline */}
      {isPipelineModalOpen && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[100] flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-800 w-full max-w-2xl rounded-[2rem] shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200">
            <div className="bg-[#1877F2] p-6 text-white flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-white/20 rounded-xl">
                  <GitMerge className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-xl font-bold">Configurar Pipeline</h3>
                  <p className="text-blue-100 text-[10px] font-bold uppercase tracking-widest">Personaliza tus etapas de venta</p>
                </div>
              </div>
              <button onClick={() => setIsPipelineModalOpen(false)} className="p-2 hover:bg-white/10 rounded-full transition-colors">
                <X className="w-6 h-6" />
              </button>
            </div>
            
            <div className="p-8 max-h-[70vh] overflow-y-auto scrollbar-hide">
              <div className="bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 rounded-2xl p-4 text-xs text-amber-800 dark:text-amber-200 flex items-start gap-3 mb-6">
                <span className="text-lg">⚡</span>
                <span className="font-bold uppercase tracking-tight">Cambiar el orden o los nombres de las etapas reorganizará tus leads automáticamente.</span>
              </div>

              <PipelineEditor 
                stages={tempPipeline}
                onChange={setTempPipeline}
              />
            </div>

            <div className="p-6 bg-slate-50 dark:bg-slate-900/50 border-t border-slate-100 dark:border-slate-700 flex gap-3">
              <button
                onClick={() => setIsPipelineModalOpen(false)}
                className="flex-1 py-3.5 rounded-xl text-sm font-bold text-slate-500 hover:bg-slate-100 transition-all uppercase tracking-widest"
              >
                Cancelar
              </button>
              <button
                onClick={handleSavePipeline}
                className="flex-[2] py-3.5 bg-[#1877F2] hover:bg-blue-700 text-white rounded-xl text-sm font-black transition-all shadow-xl shadow-blue-600/20 flex items-center justify-center gap-2 uppercase tracking-widest"
              >
                <Save className="w-4 h-4" />
                Guardar Cambios
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
