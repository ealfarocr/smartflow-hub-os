import { DragDropContext, Droppable, Draggable, DropResult } from '@hello-pangea/dnd';
import { useLeadStore } from '@/stores/leadStore';
import { useAuthStore } from '@/stores/authStore';
import { useUIStore } from '@/stores/uiStore';
import {
  Plus, Phone, MapPin, DollarSign, Loader2, AlertCircle,
  MessageCircle, Calendar, Edit2, Trash2, Filter, Search,
  MessageSquare, GitMerge, X, Save, Sparkles, ArrowRight, MoreVertical, ChevronLeft, ChevronRight, Circle, CheckCircle2,
  Download, LayoutGrid, List, Flame, Clock,
} from 'lucide-react';
import { useState, useEffect, useMemo, useRef } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { formatDistanceToNowStrict } from 'date-fns';
import { es } from 'date-fns/locale';
import { Lead } from '@/types';
import { AgendaModal } from '../agenda/components/AgendaModal';
import { useSettingsStore } from '@/stores/settingsStore';
import { PipelineEditor } from '../settings/PipelineEditor';
import { PipelineStage } from '@/services/firebase/SettingsService';
import { toDateSafe } from '@/utils/dateUtils';
import { isAdminRole } from '@/utils/permissions';
import { AnimatedNumber } from '@/components/ui/AnimatedNumber';
import { playHoverTickSound, playMenuSelectSound, playModuleLaunchSound, playPanelOpenSound, playSuccessPulseSound } from '@/utils/uiSounds';
import { buildLeadsCsv, computeCrmSummary, isLeadCooling, isLeadHot, parseLeadValue } from './crmHelpers';
import { LeadDetailDrawer } from './LeadDetailDrawer';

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
  const [searchParams] = useSearchParams();
  const searchParam = searchParams.get('search') || '';
  const leadIdParam = searchParams.get('leadId') || '';
  const appliedLeadDeepLinkRef = useRef(false);
  const isAdmin = isAdminRole(activeMembership?.role);
  const advisorIdScope = isAdmin ? null : (activeMembership?.userId || user?.id || null);
  const [isSeeding, setIsSeeding] = useState(false);
  const [agentFilter, setAgentFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState(() => searchParam);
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

  // CRM 2.0: Vista doble (Embudo / Lista), filtros rápidos y Drawer de ficha/nuevo lead
  const [viewMode, setViewMode] = useState<'funnel' | 'list'>(() => {
    try {
      return localStorage.getItem('sf_crm_view_mode') === 'list' ? 'list' : 'funnel';
    } catch {
      return 'funnel';
    }
  });
  const [quickFilter, setQuickFilter] = useState<'all' | 'hot' | 'cooling' | 'unassigned'>('all');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerMode, setDrawerMode] = useState<'create' | 'edit'>('create');
  const [drawerLead, setDrawerLead] = useState<Lead | null>(null);

  const changeViewMode = (mode: 'funnel' | 'list') => {
    playMenuSelectSound();
    setViewMode(mode);
    try {
      localStorage.setItem('sf_crm_view_mode', mode);
    } catch {
      // ignorar
    }
  };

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

  // Deep-link desde WhatsApp (?leadId=...&search=...)
  useEffect(() => {
    if (searchParam) {
      setSearchQuery(searchParam);
    }
    appliedLeadDeepLinkRef.current = false;
  }, [searchParam, leadIdParam]);

  useEffect(() => {
    if (!leadIdParam || appliedLeadDeepLinkRef.current || leads.length === 0) return;
    const matched = leads.find((l) => l.id === leadIdParam);
    if (matched) {
      appliedLeadDeepLinkRef.current = true;
      if (!searchParam && matched.name) {
        setSearchQuery(matched.name);
      }
      if (matched.stage) {
        setMobileStage(matched.stage);
      }
    }
  }, [leadIdParam, searchParam, leads]);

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
      if (destination.droppableId !== source.droppableId) {
        playSuccessPulseSound();
      }
    } catch (error) {
      addToast('Error al mover lead. Reintenta.', 'error');
    }
  };

  const handleEditLead = (lead: Lead) => {
    playPanelOpenSound();
    setDrawerMode('edit');
    setDrawerLead(lead);
    setDrawerOpen(true);
  };

  const handleNewLead = () => {
    playPanelOpenSound();
    setDrawerMode('create');
    setDrawerLead(null);
    setDrawerOpen(true);
  };

  const handleCreateLeadSubmit = async (data: Partial<Lead>) => {
    if (!activeMembership?.tenantId) return;
    await createLead(activeMembership.tenantId, {
      ...data,
      stage: data.stage || stages.find(s => s.isDefault)?.label || stages[0]?.label || 'Nuevo',
      advisorId: data.advisorId || activeMembership.userId || 'unassigned',
      source: data.source || 'WhatsApp',
      lastActivity: new Date().toISOString(),
      ...(crmOnlyPrequalified ? { prequalified: true, prequalifiedAt: new Date().toISOString() } : {}),
    });
    addToast('Lead creado correctamente', 'success');
  };

  const handleUpdateLeadSubmit = async (leadId: string, data: Partial<Lead>) => {
    const { updateLead } = useLeadStore.getState();
    await updateLead(leadId, data);
    addToast('Ficha actualizada', 'success');
  };

  const handleDeleteLead = async (lead: Lead) => {
    const { deleteLead } = useLeadStore.getState();
    await deleteLead(lead.id);
    addToast('Lead eliminado permanentemente', 'success');
  };

  const handleOpenWhatsAppLead = (lead: Lead, draft?: string) => {
    playModuleLaunchSound();
    const url = draft
      ? `/conversaciones?leadId=${encodeURIComponent(lead.id)}&draftMessage=${encodeURIComponent(draft)}`
      : `/conversaciones?leadId=${encodeURIComponent(lead.id)}`;
    navigate(url);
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

  const scopedLeads = useMemo(() => leads.filter(l => {
    if (crmOnlyPrequalified && l.prequalified !== true) return false;
    if (crmMinCreatedAtMs !== null) {
      const refDate = toDateSafe(l.prequalifiedAt || l.createdAt);
      if (!refDate || refDate.getTime() < crmMinCreatedAtMs) return false;
    }
    return true;
  }), [leads, crmOnlyPrequalified, crmMinCreatedAtMs]);

  const crmSummary = useMemo(() => computeCrmSummary(scopedLeads), [scopedLeads]);

  const agentNameMap = useMemo(() => {
    const map: Record<string, string> = {};
    agents.forEach((a) => { map[a.id] = a.name; });
    return map;
  }, [agents]);

  const matchesActiveFilters = (l: Lead) => {
    if (isAdmin && agentFilter !== 'all') {
      if (agentFilter === 'unassigned') {
        if (l.advisorId && l.advisorId !== 'unassigned') return false;
      } else if (l.advisorId !== agentFilter) {
        return false;
      }
    }
    if (quickFilter === 'hot' && !isLeadHot(l)) return false;
    if (quickFilter === 'cooling' && !isLeadCooling(l)) return false;
    if (quickFilter === 'unassigned' && l.advisorId && l.advisorId !== 'unassigned') return false;
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      const hit =
        l.name.toLowerCase().includes(q) ||
        l.phone.toLowerCase().includes(q) ||
        (l.city || '').toLowerCase().includes(q) ||
        (l.keyData || '').toLowerCase().includes(q);
      if (!hit) return false;
    }
    return true;
  };

  const filteredAllLeads = scopedLeads
    .filter(matchesActiveFilters)
    .slice()
    .sort((a, b) => Date.parse(b.lastActivity || b.createdAt || '0') - Date.parse(a.lastActivity || a.createdAt || '0'));

  // Mismo filtro (agente + búsqueda + quickFilter) y orden para Kanban y móvil.
  const getStageLeads = (stageLabel: string) => scopedLeads
    .filter(l => l.stage === stageLabel)
    .filter(matchesActiveFilters)
    .sort((a, b) => a.orderIndex - b.orderIndex);

  const handleExportCsv = () => {
    if (filteredAllLeads.length === 0) {
      addToast('No hay leads para exportar con los filtros actuales.', 'info');
      return;
    }
    const csv = buildLeadsCsv(filteredAllLeads, agentNameMap);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `smartflow-crm-${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    playSuccessPulseSound();
    addToast(`${filteredAllLeads.length} lead${filteredAllLeads.length !== 1 ? 's' : ''} exportados a CSV`, 'success');
  };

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
    <div className="flex flex-col space-y-6 md:min-h-[calc(100vh-8rem)]">
      {/* ═══ Header Editorial Abierto + KPI Strip sin cajas ═══ */}
      <div className="space-y-5">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2.5 mb-1.5">
              <span className="inline-flex items-center gap-1.5 text-[10px] font-mono font-bold uppercase tracking-[0.2em] text-emerald-600 dark:text-emerald-400">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                En vivo
              </span>
              {crmOnlyPrequalified && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/12 text-emerald-700 dark:text-emerald-300">
                  <CheckCircle2 className="w-3 h-3" />
                  Solo precalificados WhatsApp
                </span>
              )}
              {!isAdmin && (
                <span className="text-[10px] font-mono uppercase tracking-[0.16em] text-slate-400">
                  Mis leads asignados
                </span>
              )}
            </div>
            <h1 className="font-display text-3xl sm:text-4xl font-extrabold text-slate-900 dark:text-white tracking-tight leading-none">
              CRM ·{' '}
              <span className="bg-gradient-to-r from-[#1877F2] via-cyan-500 to-emerald-500 bg-clip-text text-transparent">
                Pipeline
              </span>
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                playModuleLaunchSound();
                navigate('/conversaciones');
              }}
              className="sf-pill-btn inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-500/12 hover:bg-emerald-500/18"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              WhatsApp
            </button>
            <button
              type="button"
              onClick={handleExportCsv}
              className="sf-pill-btn inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-900/[0.045] dark:bg-white/[0.06] hover:bg-slate-900/[0.08] dark:hover:bg-white/[0.11]"
              title="Exportar leads filtrados a Excel (CSV)"
            >
              <Download className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Exportar CSV</span>
            </button>
            <button
              type="button"
              onClick={handleNewLead}
              className="sf-pill-btn inline-flex items-center gap-1.5 px-5 py-2 bg-[#1877F2] hover:bg-blue-600 text-white text-xs font-bold shadow-sm"
            >
              <Plus className="h-3.5 w-3.5" />
              Nuevo lead
            </button>
            <button
              type="button"
              onClick={handleOpenPipeline}
              className="sf-orb-btn w-9 h-9 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:text-[#1877F2]"
              title="Configurar etapas del Pipeline"
              aria-label="Configurar Pipeline"
            >
              <GitMerge className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Franja KPI escultórica sin rectángulos — solo hairlines */}
        <div className="grid grid-cols-2 lg:grid-cols-4 border-y sf-hairline divide-y sm:divide-y-0 lg:divide-x sf-hairline">
          <div className="py-4 sm:pr-5">
            <p className="text-[10px] font-mono uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">
              Leads activos
            </p>
            <p className="mt-1 font-display text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tabular-nums">
              <AnimatedNumber value={crmSummary.total} />
            </p>
          </div>
          <div className="py-4 lg:px-6">
            <p className="text-[10px] font-mono uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">
              Valor en embudo
            </p>
            <p className="mt-1 font-display text-2xl sm:text-3xl font-extrabold text-[#1877F2] dark:text-cyan-400 tabular-nums">
              <AnimatedNumber
                value={crmSummary.totalValue}
                prefix="$"
                format={(n) => Math.round(n).toLocaleString('en-US')}
              />
              <span className="ml-1 text-[11px] font-mono font-semibold text-slate-400">{currency}</span>
            </p>
          </div>
          <div className="py-4 sm:pr-5 lg:px-6">
            <p className="text-[10px] font-mono uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400 inline-flex items-center gap-1">
              <Flame className="w-3 h-3 text-emerald-500" />
              Calientes IA
            </p>
            <p className="mt-1 font-display text-2xl sm:text-3xl font-extrabold text-emerald-600 dark:text-emerald-400 tabular-nums">
              <AnimatedNumber value={crmSummary.hotCount} />
            </p>
          </div>
          <div className="py-4 lg:pl-6">
            <p className="text-[10px] font-mono uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400 inline-flex items-center gap-1">
              <Clock className="w-3 h-3 text-amber-500" />
              Enfriándose +24h
            </p>
            <p className="mt-1 font-display text-2xl sm:text-3xl font-extrabold text-amber-600 dark:text-amber-400 tabular-nums">
              <AnimatedNumber value={crmSummary.coolingCount} />
            </p>
          </div>
        </div>

        {/* Barra de búsqueda en línea + píldoras rápidas + switch Embudo/Lista */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="relative flex-1 max-w-sm group">
            <Search className="w-4 h-4 text-slate-400 group-focus-within:text-[#1877F2] transition-colors absolute left-0 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Buscar por nombre, celular, ciudad…"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-7 pr-6 py-2 bg-transparent border-0 border-b border-slate-900/15 dark:border-white/15 focus:border-[#1877F2] dark:focus:border-cyan-400 text-sm font-medium text-slate-900 dark:text-white placeholder:text-slate-400 outline-none transition-colors"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-0 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-white"
                aria-label="Limpiar búsqueda"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {([
              { id: 'all' as const, label: 'Todos' },
              { id: 'hot' as const, label: `Calientes (${crmSummary.hotCount})` },
              { id: 'cooling' as const, label: `Enfriándose (${crmSummary.coolingCount})` },
              ...(isAdmin ? [{ id: 'unassigned' as const, label: `Sin asignar (${crmSummary.unassignedCount})` }] : []),
            ]).map((pill) => (
              <button
                key={pill.id}
                type="button"
                onClick={() => {
                  playMenuSelectSound();
                  setQuickFilter(pill.id);
                }}
                className={`sf-pill-btn px-3 py-1.5 text-xs font-semibold ${
                  quickFilter === pill.id
                    ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 shadow-sm'
                    : 'text-slate-600 dark:text-slate-300 bg-slate-900/[0.04] dark:bg-white/[0.06] hover:bg-slate-900/[0.08] dark:hover:bg-white/[0.11]'
                }`}
              >
                {pill.label}
              </button>
            ))}

            {isAdmin && (
              <div className="relative flex items-center">
                <Filter className="absolute left-3 w-3 h-3 text-slate-400 pointer-events-none" />
                <select
                  value={agentFilter}
                  onChange={(e) => setAgentFilter(e.target.value)}
                  className="sf-pill-btn pl-8 pr-3 py-1.5 bg-slate-900/[0.04] dark:bg-white/[0.06] text-xs font-semibold text-slate-700 dark:text-slate-200 outline-none cursor-pointer"
                >
                  <option value="all" className="bg-white dark:bg-slate-900">Todos los agentes</option>
                  <option value="unassigned" className="bg-white dark:bg-slate-900">Sin asignar</option>
                  {agents.map(agent => (
                    <option key={agent.id} value={agent.id} className="bg-white dark:bg-slate-900">
                      {agent.name}{agentStatusSuffix(agent.status)}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="inline-flex items-center p-0.5 rounded-full bg-slate-900/[0.05] dark:bg-white/[0.07] ml-auto">
              <button
                type="button"
                onClick={() => changeViewMode('funnel')}
                className={`sf-pill-btn inline-flex items-center gap-1 px-3 py-1 text-xs font-semibold ${
                  viewMode === 'funnel'
                    ? 'bg-white dark:bg-[#0E1525] text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5" />
                Embudo
              </button>
              <button
                type="button"
                onClick={() => changeViewMode('list')}
                className={`sf-pill-btn inline-flex items-center gap-1 px-3 py-1 text-xs font-semibold ${
                  viewMode === 'list'
                    ? 'bg-white dark:bg-[#0E1525] text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                <List className="w-3.5 h-3.5" />
                Lista
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* ═══ VISTA LISTA EDITORIAL (Desktop & Mobile cuando viewMode === 'list') ═══ */}
      {viewMode === 'list' && (
        <div className="overflow-x-auto pb-8">
          {isLoading ? (
            <div className="flex items-center justify-center py-24">
              <Loader2 className="w-8 h-8 text-[#1877F2] animate-spin" />
            </div>
          ) : filteredAllLeads.length === 0 ? (
            <div className="text-center py-20 border-y sf-hairline">
              <p className="text-sm text-slate-500 dark:text-slate-400">No hay leads que coincidan con estos filtros.</p>
            </div>
          ) : (
            <div className="divide-y sf-hairline border-y sf-hairline min-w-[680px]">
              {filteredAllLeads.map((lead) => {
                const cooling = isLeadCooling(lead);
                const hot = isLeadHot(lead);
                const val = parseLeadValue(lead.keyData);
                return (
                  <div
                    key={lead.id}
                    onClick={() => handleEditLead(lead)}
                    onMouseEnter={() => playHoverTickSound()}
                    className="flex items-center gap-4 py-4 px-2 -mx-2 rounded-2xl hover:bg-slate-900/[0.025] dark:hover:bg-white/[0.03] transition-colors cursor-pointer group"
                  >
                    <div className="w-9 h-9 rounded-full bg-[#1877F2]/10 dark:bg-cyan-400/12 flex items-center justify-center text-[#1877F2] dark:text-cyan-300 font-display font-extrabold text-sm shrink-0">
                      {lead.name?.charAt(0).toUpperCase() || '?'}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <p className="font-display text-sm font-bold text-slate-900 dark:text-white truncate">{lead.name}</p>
                        {hot && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/14 text-emerald-700 dark:text-emerald-300">
                            🔥 {lead.aiPropensity ?? lead.aiScore}%
                          </span>
                        )}
                        {cooling && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-300">
                            ⏰ +24h
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {lead.source} · {lead.phone}{lead.city ? ` · ${lead.city}` : ''}
                      </p>
                    </div>
                    <div className="w-36 shrink-0" onClick={(e) => e.stopPropagation()}>
                      <select
                        value={lead.stage}
                        onChange={(e) => handleChangeLeadStage(lead, e.target.value)}
                        className="sf-pill-btn w-full text-[11px] font-bold bg-slate-900/[0.045] dark:bg-white/[0.07] px-3 py-1.5 text-slate-700 dark:text-slate-200 outline-none cursor-pointer"
                      >
                        {stages.map(s => (
                          <option key={s.id} value={s.label} className="bg-white dark:bg-slate-900">{s.label}</option>
                        ))}
                      </select>
                    </div>
                    <div className="w-28 text-right shrink-0">
                      <p className="text-xs font-bold text-[#1877F2] dark:text-cyan-400 tabular-nums">
                        {val > 0 ? `$${val.toLocaleString('en-US')}` : lead.keyData === 'Pendiente de calificar' ? 'Pendiente' : (lead.keyData || '—')}
                      </p>
                      <p className="text-[10px] text-slate-400 truncate">{formatLeadActivity(lead.lastActivity)}</p>
                    </div>
                    <div className="w-28 flex items-center justify-end gap-1.5 shrink-0" onClick={(e) => e.stopPropagation()}>
                      <button
                        type="button"
                        onClick={() => handleOpenWhatsAppLead(lead)}
                        className="sf-orb-btn w-8 h-8 flex items-center justify-center text-emerald-600 dark:text-emerald-400"
                        title="Abrir WhatsApp"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleOpenAgenda(lead)}
                        className="sf-orb-btn w-8 h-8 flex items-center justify-center text-[#1877F2] dark:text-sky-300"
                        title="Agendar cita"
                      >
                        <Calendar className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleEditLead(lead)}
                        className="sf-orb-btn w-8 h-8 flex items-center justify-center text-slate-500 dark:text-slate-300"
                        title="Abrir ficha"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ═══ DESKTOP / TABLET (md+) — Embudo Fluido (Kanban) ═══ */}
      <div className={`${viewMode === 'funnel' ? 'hidden md:block' : 'hidden'} flex-1 overflow-x-auto pb-6 relative custom-scrollbar md:min-h-[60vh]`}>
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
              const stageTotal = stageLeads.reduce((acc, l) => acc + parseLeadValue(l.keyData), 0);

              return (
                <div key={stageObj.id} className="w-80 shrink-0 flex flex-col h-full bg-slate-900/[0.025] dark:bg-white/[0.03] rounded-3xl px-1">
                  <div className="px-3 py-3 flex items-center justify-between border-b sf-hairline">
                    <div className="flex items-center gap-2 min-w-0">
                      <div className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: stageObj.color }} />
                      <h3 className="font-display font-bold text-xs text-slate-800 dark:text-slate-100 tracking-tight truncate">{stage}</h3>
                      {stageTotal > 0 && (
                        <span className="text-[10px] font-mono font-semibold text-slate-400 tabular-nums shrink-0">
                          ${Math.round(stageTotal).toLocaleString('en-US')}
                        </span>
                      )}
                    </div>
                    <span className="tabular-nums text-slate-500 dark:text-slate-400 text-[11px] font-bold px-2 py-0.5 rounded-full bg-slate-900/[0.05] dark:bg-white/[0.07]">
                      {stageLeads.length}
                    </span>
                  </div>

                  <Droppable droppableId={stage}>
                    {(provided, snapshot) => (
                      <div
                        ref={provided.innerRef}
                        {...provided.droppableProps}
                        className={`flex-1 overflow-y-auto p-2.5 space-y-2.5 transition-colors rounded-b-3xl ${
                          snapshot.isDraggingOver ? 'bg-[#1877F2]/[0.06] dark:bg-cyan-400/[0.08]' : ''
                        }`}
                      >
                        {stageLeads.map((lead, index) => (
                          <Draggable key={lead.id} draggableId={lead.id} index={index}>
                            {(provided, snapshot) => (
                              <div
                                ref={provided.innerRef}
                                {...provided.draggableProps}
                                {...provided.dragHandleProps}
                                onClick={() => handleEditLead(lead)}
                                className={`bg-white/85 dark:bg-[#0E1525]/85 backdrop-blur-md p-4 rounded-2xl border sf-hairline group cursor-pointer transition-all ${
                                  snapshot.isDragging ? 'shadow-2xl ring-2 ring-[#1877F2]/40' : 'hover:border-[#1877F2]/35 dark:hover:border-cyan-400/35 hover:shadow-md'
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
                                  <div className="flex space-x-1 opacity-100 md:opacity-0 group-hover:opacity-100 transition-opacity" onClick={(e) => e.stopPropagation()}>
                                    <button 
                                      onClick={() => handleOpenWhatsAppLead(lead)}
                                      className="p-1.5 bg-emerald-500/12 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/20 rounded-full transition-colors"
                                      title="Abrir WhatsApp"
                                    >
                                      <MessageCircle className="w-3.5 h-3.5" />
                                    </button>
                                    <button 
                                      onClick={() => handleOpenAgenda(lead)}
                                      className="p-1.5 bg-[#1877F2]/12 text-[#1877F2] dark:text-sky-300 hover:bg-[#1877F2]/20 rounded-full transition-colors"
                                      title="Agendar Cita"
                                    >
                                      <Calendar className="w-3.5 h-3.5" />
                                    </button>
                                    <button 
                                      onClick={() => handleEditLead(lead)}
                                      className="p-1.5 bg-slate-900/[0.06] dark:bg-white/[0.08] text-slate-600 dark:text-slate-300 hover:text-slate-900 rounded-full transition-colors"
                                      title="Abrir ficha del cliente"
                                    >
                                      <Edit2 className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                </div>

                                {isLeadCooling(lead) && (
                                  <span className="inline-flex items-center gap-1 mb-2 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/14 text-amber-700 dark:text-amber-300">
                                    ⏰ +24h sin movimiento
                                  </span>
                                )}

                                {lead.aiNextStep && (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleOpenWhatsAppLead(lead, lead.aiNextStep);
                                    }}
                                    className="w-full mb-3 px-3 py-2 bg-[#1877F2]/[0.08] dark:bg-cyan-400/[0.1] border border-[#1877F2]/20 dark:border-cyan-400/25 rounded-full flex items-center gap-2 group/step cursor-pointer hover:bg-[#1877F2]/15 transition-all text-left"
                                    title="Abrir WhatsApp con esta sugerencia"
                                  >
                                    <Sparkles className="w-3 h-3 text-[#1877F2] dark:text-cyan-400 shrink-0" />
                                    <span className="text-[10px] font-bold text-[#1877F2] dark:text-cyan-200 truncate">
                                      IA: {lead.aiNextStep}
                                    </span>
                                    <ArrowRight className="w-3 h-3 text-[#1877F2] dark:text-cyan-300 ml-auto shrink-0 group-hover/step:translate-x-0.5 transition-transform" />
                                  </button>
                                )}

                                <div className="mb-3" onClick={(e) => e.stopPropagation()}>
                                  <select
                                    value={lead.stage}
                                    onChange={(e) => handleChangeLeadStage(lead, e.target.value)}
                                    className="w-full text-[11px] font-bold bg-slate-900/[0.04] dark:bg-white/[0.06] border sf-hairline rounded-full px-3 py-1.5 text-slate-700 dark:text-slate-300 outline-none focus:ring-1 focus:ring-[#1877F2]/30 transition-all appearance-none cursor-pointer hover:border-[#1877F2]/40"
                                  >
                                    {stages.map(s => (
                                      <option key={s.id} value={s.label} className="bg-white dark:bg-slate-900">{s.label}</option>
                                    ))}
                                  </select>
                                </div>
                                <div className="text-xs text-slate-500 dark:text-slate-400 space-y-1">
                                  <div className="flex items-center"><Phone className="w-3 h-3 justify-center mr-1.5" />{lead.phone}</div>
                                  {lead.city && <div className="flex items-center"><MapPin className="w-3 h-3 justify-center mr-1.5" />{lead.city}</div>}
                                  <div className="flex items-center text-[#1877F2] dark:text-cyan-400 font-semibold mt-2 pt-2 border-t sf-hairline relative">
                                    <DollarSign className="w-3 h-3 justify-center mr-1" />
                                    {lead.keyData === 'Pendiente de calificar' ? 'Pendiente de cotizar' : lead.keyData}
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
      <div className={`${viewMode === 'funnel' ? 'md:hidden' : 'hidden'} flex-1 flex flex-col min-h-0 overflow-x-hidden`}>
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

      <LeadDetailDrawer
        open={drawerOpen}
        mode={drawerMode}
        lead={drawerLead}
        stages={stages}
        agents={agents}
        isAdmin={isAdmin}
        currency={currency}
        onClose={() => setDrawerOpen(false)}
        onCreate={handleCreateLeadSubmit}
        onUpdate={handleUpdateLeadSubmit}
        onDelete={handleDeleteLead}
        onOpenWhatsApp={(lead, draft) => {
          setDrawerOpen(false);
          handleOpenWhatsAppLead(lead, draft);
        }}
        onOpenAgenda={(lead) => {
          setDrawerOpen(false);
          handleOpenAgenda(lead);
        }}
        onOpenQuotes={(lead) => {
          setDrawerOpen(false);
          playModuleLaunchSound();
          navigate(`/cotizaciones?leadId=${encodeURIComponent(lead.id)}`);
        }}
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
