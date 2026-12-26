import { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
import { isToday, format } from 'date-fns';
import { es } from 'date-fns/locale';
import { useConversationStore } from '@/stores/conversationStore';
import { httpsCallable } from 'firebase/functions';
import { functions } from '@/lib/firebase';
import { useAuthStore } from '@/stores/authStore';
import { useSettingsStore } from '@/stores/settingsStore';
import { useLeadStore } from '@/stores/leadStore';
import { MessageSquare } from 'lucide-react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { useWhatsappWindow } from '@/hooks/useWhatsappWindow';
import {
  Search, Send, Phone, MoreVertical,
  MessageSquareText, Loader2, CheckCheck, Check, AlertCircle,
  LayoutTemplate, ArrowLeft, Zap, CreditCard,
  Camera, Globe, Sparkles, UserPlus, Package, Users, ArrowRight,
  FileText, Download, X, Bot, Settings2, Paperclip, Mic, Play, Trash2, RotateCcw,
  PanelRight, Copy,
} from 'lucide-react';
import { playModuleLaunchSound } from '@/utils/uiSounds';
import { VoiceRecorder } from '@/utils/audioRecorder';
import { canShowTakeButton } from '@/utils/takeConversation';
import { toDateSafe } from '@/utils/dateUtils';
import { detectLiveVideoSupportInBrowser } from '@/modules/chat-live-video/chatLiveVideo';
import type { LiveVideoResult } from '@/modules/chat-live-video/ChatLiveVideoRecorder';
import { useTeam } from '@/hooks/useTeam';
import { CreatePaymentLinkModal } from '@/modules/payments/CreatePaymentLinkModal';
import { WhatsappWindowBadge } from './WhatsappWindowBadge';
import { WhatsappWindowBanner, WhatsappWindowHint } from './WhatsappWindowBanner';
import { TemplateSelector, TemplateComponent } from './TemplateSelector';
import { WhatsappUsageStats } from './WhatsappUsageStats';
import { TemplateCreditsModal } from './TemplateCreditsModal';
import { WhatsappTemplate, TenantRecord, WhatsappQuota, CatalogItem, Message } from '@/types';
import { useUIStore } from '@/stores/uiStore';
import { TenantService } from '@/services/firebase/TenantService';
import { WhatsappConnectionModal } from './WhatsappConnectionModal';
import { CatalogService } from '@/services/firebase/CatalogService';
import {
  sellerErrorMessage, isSessionSuspectError, confirmSessionDead, shouldNotify,
  errorCodeOf, outboundRejectionMessage, SESSION_DEAD_MESSAGE, type SellerErrorLayer,
} from '@/utils/sellerErrors';
import { isAdminRole } from '@/utils/permissions';
import { consumePickerReload, describeEnvironment, recordMediaDiag } from '@/utils/mediaDiag';
import { extensionOf, mimeFor, prepareImage, safeFileName, type ImagePrepResult } from '@/utils/mediaPrep';
import { chromeIntentUrl, isOutsideBrowserTab } from '@/utils/openInChrome';
import { MediaDiagPanel } from './MediaDiagPanel';
import { FileTapTarget } from './FileTapTarget';
import {
  MEDIA_SIZE_LIMITS, oversizeNotice, type PendingMediaAction, type PendingMediaItem, type RejectionNotice,
  buildChatAttachmentPath, describeUploadFailure, fileKeyOf, isMediaBusy, pendingMediaReducer,
  progressPercent, readyToSend, statusLine, validateMediaFile,
} from './mediaUpload';
import { AudioMessagePlayer } from './components/AudioMessagePlayer';
import { ContactContextPanel } from './ContactContextPanel';
import {
  formatDayDividerLabel,
  formatFriendlySendError,
  getAvatarGradient,
  getContactInitials,
  isSameCalendarDay,
} from './inboxUiHelpers';

// Hoy: solo hora (como antes). Otro día: día + mes + hora, para no confundir
// mensajes de distintos días cuando solo se mostraba la hora.
function formatChatTimestamp(iso: string): string {
  const d = new Date(iso);
  return isToday(d) ? format(d, 'HH:mm') : format(d, "d MMM, HH:mm", { locale: es });
}

// Selector "Asignar agente" — mostrar el nombre real de todo el equipo
// (incluye prepared/draft/pending, útil para ver quién falta activar) pero
// bloquear la asignación manual a cualquiera que no sea 'active': asignar
// una conversación viva a alguien que todavía no puede loguearse no tiene
// sentido operativo. Mostrar su nombre/estado sí sirve para que el
// Admin/Owner vea de un vistazo quién está preparado.
const TEAM_STATUS_LABEL: Record<string, string> = {
  prepared: 'Preparado',
  draft: 'Borrador',
  pending: 'Invitado',
  suspended: 'Suspendido',
};

// Grabador Live Video (carga diferida: solo se baja cuando alguien toca "Grabar video").
const ChatLiveVideoRecorder = lazy(() => import('@/modules/chat-live-video/ChatLiveVideoRecorder'));

export const ConversationsPageView = () => {
  const {
    conversations, activeConversation, activeMessages,
    setActiveConversation, subscribeInbox, subscribeMessages,
    sendMessage, markAsRead, assignAgent, claimConversation, toggleBot, isLoadingInbox
  } = useConversationStore();
  const { activeMembership } = useAuthStore();
  const { whatsappTemplates, templates: quickTemplates, company, multiAgentConfig, aiAgentConfig } = useSettingsStore();
  const { leads } = useLeadStore();
  const [showQuickTemplates, setShowQuickTemplates] = useState(false);
  const [showQuotaPanel, setShowQuotaPanel] = useState(false);
  const [showContactPanel, setShowContactPanel] = useState(true);
  const [onlyUnread, setOnlyUnread] = useState(false);
  const [showCameraChoice, setShowCameraChoice] = useState(false);
  // Live Video: grabar dentro de SmartFlow (MP4 H.264/AAC) en vez de la cámara nativa.
  // Si el navegador no lo soporta, o la cámara/grabador falla una vez, se usa la cámara nativa de siempre.
  const liveVideoSupport = useMemo(() => detectLiveVideoSupportInBrowser(), []);
  const [liveVideoOpen, setLiveVideoOpen] = useState(false);
  const [liveVideoDisabled, setLiveVideoDisabled] = useState(false);
  const { addToast } = useUIStore();

  const [inputText, setInputText]   = useState('');
  const [isSending, setIsSending]   = useState(false);
  const [retryingMsgId, setRetryingMsgId] = useState<string | null>(null);
  const [isClaiming, setIsClaiming] = useState(false);
  const messagesEndRef               = useRef<HTMLDivElement>(null);
  const messagesScrollRef            = useRef<HTMLDivElement>(null);
  const [searchParams]               = useSearchParams();
  const navigate                     = useNavigate();
  const leadIdQuery                  = searchParams.get('leadId');
  const draftMessageQuery            = searchParams.get('draftMessage');
  const mediaUrlQuery                = searchParams.get('mediaUrl');
  const mediaFilenameQuery           = searchParams.get('mediaFilename');
  const hasLoadedDraft               = useRef(false);
  const [mediaUrl, setMediaUrl]             = useState<string | null>(null);
  const [mediaFilename, setMediaFilename]   = useState<string | null>(null);
  const [showTemplateSelector, setShowTemplateSelector] = useState(false);
  const [showConnectionModal, setShowConnectionModal]   = useState(false);
  const [tenantData, setTenantData]                     = useState<TenantRecord | null>(null);
  const [search, setSearch]                             = useState('');
  const [qualFilter, setQualFilter]                     = useState<'all' | 'qualified' | 'disqualified'>('all');
  const [copilotLoading, setCopilotLoading]             = useState<'suggest' | 'summarize' | null>(null);
  const [copilotSuggestion, setCopilotSuggestion]       = useState<{ suggestion: string; reasoning: string } | null>(null);
  const [copilotSummary, setCopilotSummary]             = useState<{ summary: string; intent: string; nextStep: string; sentiment: string } | null>(null);

  useEffect(() => {
    setCopilotSuggestion(null);
    setCopilotSummary(null);
  }, [activeConversation]);

  const handleInboxCopilot = async (action: 'suggest_reply' | 'summarize') => {
    if (!activeMembership?.tenantId || !activeConversation || copilotLoading) return;
    setCopilotLoading(action === 'suggest_reply' ? 'suggest' : 'summarize');
    try {
      const fn = httpsCallable<
        { tenantId: string; conversationId: string; action: 'suggest_reply' | 'summarize' },
        any
      >(functions, 'inboxCopilot');
      const res = await fn({
        tenantId: activeMembership.tenantId,
        conversationId: activeConversation,
        action,
      });
      if (action === 'suggest_reply') {
        setCopilotSuggestion({ suggestion: res.data.suggestion || '', reasoning: res.data.reasoning || '' });
      } else {
        setCopilotSummary({
          summary: res.data.summary || '',
          intent: res.data.intent || '',
          nextStep: res.data.nextStep || '',
          sentiment: res.data.sentiment || 'neutral',
        });
      }
    } catch (err: any) {
      addToast(err?.message || 'No se pudo consultar al copiloto IA.', 'error');
    } finally {
      setCopilotLoading(null);
    }
  };

  const defaultQuota: WhatsappQuota = {
    dailyTemplatesTotal: 10, dailyTemplatesUsed: 0,
    monthlyTemplatesTotal: 300, monthlyTemplatesUsed: 0,
    maxTemplateSlots: 10, currentTemplateSlots: 0,
  };
  const activeQuota = tenantData?.whatsappQuota || defaultQuota;

  const { team }     = useTeam(activeMembership?.tenantId);
  const windowInfo   = useWhatsappWindow(activeMessages);
  const isWindowExpired = windowInfo.status === 'expired';

  const [showCreditsModal, setShowCreditsModal]   = useState(false);
  const [showPaymentModal, setShowPaymentModal]   = useState(false);
  const [showCatalogDrawer, setShowCatalogDrawer] = useState(false);
  const [catalogItems, setCatalogItems]           = useState<CatalogItem[]>([]);
  const [catalogSearch, setCatalogSearch]         = useState('');
  const [selectedCatalogItemForPayment, setSelectedCatalogItemForPayment] = useState<CatalogItem | null>(null);
  const [isUploading, setIsUploading]             = useState(false);
  // Adjuntos múltiples del composer (Adjuntar/Galería/Foto/Video): preview local instantánea
  // (URL.createObjectURL, antes de que termine de subir) + estado por ítem, para que la UI
  // responda al toque de inmediato en vez de esperar la subida completa. No reemplaza el
  // mediaUrl/mediaFilename "legacy" (nota de voz, catálogo, borrador por query param), que
  // sigue funcionando exactamente igual.
  const [pendingMedia, setPendingMedia] = useState<PendingMediaItem[]>([]);
  const dispatchPending = (a: PendingMediaAction) => setPendingMedia(prev => pendingMediaReducer(prev, a));
  // Avisos PERSISTENTES de archivos rechazados (p. ej. video > 16 MB): se quedan hasta que
  // la persona los cierra — el toast global dura 3 s y justo al volver de la cámara se pierde.
  const [mediaNotices, setMediaNotices] = useState<(RejectionNotice & { id: string })[]>([]);
  // Candado SÍNCRONO contra doble toque en Enviar: el estado isSending se actualiza recién en
  // el próximo render, y dos toques seguidos entran los dos al handler antes de eso.
  const sendLockRef = useRef(false);
  const pendingMediaRef = useRef<PendingMediaItem[]>([]);
  useEffect(() => { pendingMediaRef.current = pendingMedia; }, [pendingMedia]);

  // Grabación de notas de voz por TAP (no mantener presionado, estilo WhatsApp
  // actual): un toque inicia, el mismo botón cambia de Mic a Enviar mientras
  // graba — un segundo tap detiene Y envía directo, sin paso de preview
  // intermedio (el flujo ya es estable, no hace falta ese paso extra).
  const [isRecording, setIsRecording]   = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const recorderRef                     = useRef<VoiceRecorder | null>(null);
  const recordTimerRef                  = useRef<ReturnType<typeof setInterval> | null>(null);
  // Evita que un segundo tap (querer "detener") dispare start() otra vez si el
  // primer tap todavía está esperando el permiso de micrófono (diálogo nativo).
  const isStartingRecorderRef           = useRef(false);
  const cancelPendingStartRef           = useRef(false);

  // Android cerró la página mientras la cámara o la galería estaban abiertas
  // (pasa en teléfonos con poca memoria): ese archivo ya no va a llegar. Se le
  // dice al vendedor qué pasó en vez de dejarlo esperando una foto que no vuelve.
  useEffect(() => {
    const r = consumePickerReload();
    if (r) addToast('El teléfono cerró la página mientras usabas la cámara o la galería. Probá de nuevo; si se repite, cerrá otras apps.', 'info');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!activeMembership?.tenantId) return;
    const u1 = CatalogService.subscribeToCatalog(activeMembership.tenantId, setCatalogItems);
    const u2 = TenantService.subscribeToTenant(activeMembership.tenantId, setTenantData);
    return () => { u1(); u2(); };
  }, [activeMembership?.tenantId]);

  useEffect(() => {
    if (leadIdQuery && conversations.length > 0 && !isLoadingInbox) {
      const conv = conversations.find(c => c.leadId === leadIdQuery);
      if (conv && conv.id !== activeConversation) setActiveConversation(conv.id);
    }
  }, [leadIdQuery, conversations, activeConversation, setActiveConversation, isLoadingInbox]);

  const activeChat = conversations.find(c => c.id === activeConversation);

  useEffect(() => {
    if (draftMessageQuery && activeChat && !hasLoadedDraft.current) {
      setInputText(draftMessageQuery);
      if (mediaUrlQuery)    setMediaUrl(mediaUrlQuery);
      if (mediaFilenameQuery) setMediaFilename(mediaFilenameQuery);
      hasLoadedDraft.current = true;
    }
  }, [draftMessageQuery, mediaUrlQuery, mediaFilenameQuery, activeChat]);

  const isAdmin = isAdminRole(activeMembership?.role);
  const isAutoDistributionEnabled = multiAgentConfig?.isAutoDistributionEnabled;
  const currentAdvisorId = activeMembership?.userId || null;

  useEffect(() => {
    if (activeMembership?.tenantId) {
      const u = subscribeInbox(activeMembership.tenantId, {
        advisorId: isAdmin ? null : currentAdvisorId,
        isAdmin,
        isAutoDistributionEnabled,
      });
      return () => u();
    }
  }, [activeMembership?.tenantId, currentAdvisorId, isAdmin, isAutoDistributionEnabled, subscribeInbox]);

  useEffect(() => {
    if (!activeConversation) return;
    const u = subscribeMessages(activeConversation);
    return () => u();
  }, [activeConversation, subscribeMessages]);

  const activeUnreadCount = activeChat?.unreadCount ?? 0;
  useEffect(() => {
    if (!activeConversation || activeUnreadCount <= 0) return;
    markAsRead(activeConversation);
  }, [activeConversation, activeUnreadCount, markAsRead]);

  useEffect(() => {
    // Se desplaza SOLO la lista de mensajes. scrollIntoView movía también cada
    // ancestro — incluidos los overflow-hidden y la página — y en el teléfono la
    // cabecera del chat (volver, Tomar) quedaba corrida debajo de otros botones.
    const list = messagesScrollRef.current;
    if (list) list.scrollTo({ top: list.scrollHeight, behavior: 'smooth' });
  }, [activeMessages]);

  // Modo Libre — reclamo atómico de una conversación sin asesor. La decisión
  // real (quién gana si dos hacen clic casi al mismo tiempo) la resuelve el
  // backend con una transacción (claimConversation); acá solo mostramos el
  // resultado. 'already-exists' = alguien más la tomó primero.
  // Asignación manual (dropdown "Asignar agente") — guardia extra además del
  // `disabled` nativo del <option>: si target es '' (Sin asignar) siempre se
  // permite; si no, el miembro elegido debe estar 'active'. El <option>
  // disabled ya bloquea esto en el uso normal del navegador, esta es una
  // segunda capa defensiva por si el value llega por otro camino.
  const handleAssignAgent = (conversationId: string, targetId: string) => {
    if (targetId === '') { assignAgent(conversationId, targetId); return; }
    const target = team.find(m => (m.userId || m.id) === targetId);
    if (target && target.status !== 'active') {
      addToast('Solo se puede asignar a miembros con acceso activo.', 'warning');
      return;
    }
    assignAgent(conversationId, targetId);
  };

  const handleClaim = async (conversationId: string) => {
    if (isClaiming) return;
    setIsClaiming(true);
    try {
      await claimConversation(conversationId);
      addToast('¡Conversación tomada! Ya es tuya.', 'success');
    } catch (error) {
      const code = (error as { code?: string; message?: string } | null)?.code;
      const message = (error as { code?: string; message?: string } | null)?.message;
      if (code === 'functions/already-exists') {
        addToast('Esta conversación ya fue tomada por otro asesor.', 'warning');
      } else if (code === 'functions/permission-denied') {
        addToast(message || 'No estás habilitado para tomar conversaciones.', 'error');
      } else if (code === 'functions/failed-precondition') {
        addToast(message || 'Tenés que estar en estado "Trabajando" para tomar una conversación.', 'warning');
      } else {
        addToast('Error al tomar la conversación.', 'error');
      }
    } finally {
      setIsClaiming(false);
    }
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeConversation || !activeMembership?.tenantId || isSending || sendLockRef.current) return;
    const cleanText = inputText.replace(/[​-‍﻿]/g, '').replace(/\r\n/g, '\n').trim();
    const hasPending = pendingMedia.length > 0;
    if (!cleanText && !mediaUrl && !hasPending) return;
    if (hasPending && isMediaBusy(pendingMedia)) return; // el botón ya queda disabled en este caso
    const readyItems = hasPending ? readyToSend(pendingMedia) : [];
    if (hasPending && readyItems.length === 0 && !cleanText) {
      addToast('Todos los adjuntos tienen error. Quitalos o reintentá.', 'error');
      return;
    }
    sendLockRef.current = true;
    setIsSending(true);
    if (readyItems.length) dispatchPending({ type: 'sending', ids: readyItems.map(i => i.id) });
    try {
      if (hasPending) {
        // Cada imagen/video pendiente se envía como su propio mensaje (mismo sendMessage de
        // siempre, uno por adjunto) — el texto escrito queda como caption del primero.
        let caption = cleanText;
        for (const item of readyItems) {
          const isVideoItem = item.kind === 'video';
          if (isVideoItem) {
            debugAttach('VIDEO_SEND_REQUEST', {
              conversationId: activeConversation, tenantId: activeMembership.tenantId,
              mediaUrl: item.remoteUrl, mediaFilename: item.filename, caption,
            });
          }
          // sendWhatsappMessage (Cloud Function) NO tira excepción cuando Meta
          // rechaza el mensaje — atrapa el error de Meta internamente, guarda el
          // mensaje en Firestore con status:'failed', y devuelve { success:false,
          // status, errorMessage } con HTTP 200. Sin leer este valor de retorno
          // (antes se descartaba, ver conversationStore.ts) un rechazo de Meta es
          // indistinguible de un envío exitoso — exactamente el bug reportado de
          // "video no envía" sin ningún error visible.
          const result = await sendMessage(activeConversation, caption, 'advisor', activeMembership.tenantId, item.remoteUrl, item.filename);
          if (isVideoItem) debugAttach('VIDEO_SEND_RESPONSE', result);
          reportOutboundResult(result);
          dispatchPending({ type: 'sent', id: item.id });
          caption = '';
        }
        pendingMedia.forEach(m => URL.revokeObjectURL(m.localPreviewUrl));
        dispatchPending({ type: 'clear' });
        if (!readyItems.length && cleanText) {
          // No había adjuntos listos (todos con error) pero sí texto: igual se envía el texto solo.
          reportOutboundResult(await sendMessage(activeConversation, cleanText, 'advisor', activeMembership.tenantId, null, null));
        }
      } else {
        reportOutboundResult(await sendMessage(activeConversation, cleanText, 'advisor', activeMembership.tenantId, mediaUrl, mediaFilename));
      }
      setInputText(''); setMediaUrl(null); setMediaFilename(null);
    } catch (err) { handleSellerError('send', err); }
    finally {
      // Lo que no salió vuelve a 'ready' (se puede reintentar); lo que ya salió queda 'sent'.
      dispatchPending({ type: 'unlock-sending' });
      sendLockRef.current = false;
      setIsSending(false);
    }
  };

  // LOOP nocturno USADITOS, Fase 5: reintento manual y explícito de un
  // mensaje con status:'failed' — nunca automático (un error de Meta no debe
  // reintentar solo). Crea un mensaje NUEVO con el mismo texto/adjunto; el
  // bubble fallido original queda tal cual, como registro de que ese intento
  // específico no llegó — no se sobreescribe ni se duplica el historial.
  const handleRetryFailedMessage = async (msg: Message) => {
    if (!activeConversation || !activeMembership?.tenantId || retryingMsgId) return;
    setRetryingMsgId(msg.id);
    try {
      const originalText = (msg.text || '')
        .replace(/^\[Imagen Enviada\]\n/, '')
        .replace(/^\[Video Enviado\]\n/, '')
        .replace(/^\[Audio Enviado\]\n/, '')
        .replace(/^\[Documento Enviado:.*?\]\n/, '')
        .replace(/^\[Error al enviar.*?\]\n/, '');
      await sendMessage(activeConversation, originalText, 'advisor', activeMembership.tenantId, msg.mediaUrl || null, null);
    } catch {
      addToast('Error al reintentar el mensaje', 'error');
    } finally {
      setRetryingMsgId(null);
    }
  };

  const handleSendTemplate = async (template: WhatsappTemplate, components: TemplateComponent[]) => {
    if (!activeConversation || !activeMembership?.tenantId) return;
    await sendMessage(activeConversation, `[Plantilla: ${template.name}]`, 'advisor',
      activeMembership.tenantId, null, null, template.metaTemplateName, template.languageCode, components);
  };

  // Meta puede rechazar un envio devolviendo HTTP 200 con success:false — no
  // lanza excepcion, asi que el catch de arriba no lo ve. Antes solo se avisaba
  // en el caso de VIDEO, y con el texto crudo de Meta: el vendedor leia
  // "An unknown error has occurred" y no podia hacer nada con eso. Ahora se
  // revisa SIEMPRE y se traduce; cuando el problema es la cuenta de WhatsApp del
  // negocio (metodo de pago, verificacion, WABA inactiva) el mensaje apunta al
  // administrador, que es quien puede resolverlo.
  const reportOutboundResult = (result: { success?: boolean; errorMessage?: string | null } | undefined) => {
    if (!result || result.success !== false) return;
    console.error('[OUTBOUND_REJECTED]', result);
    if (shouldNotify(`outbound:${result.errorMessage || 'sin-detalle'}`)) {
      addToast(outboundRejectionMessage(result.errorMessage), 'error');
    }
  };
  // Live Video: el grabador deja el video LISTO y el vendedor pulsa Enviar. Se envía por el
  // MISMO pipeline de siempre (sendMessage → sendWhatsappMessage); no hay un segundo camino a Meta.
  // true = el mensaje quedó registrado (si Meta lo rechazó, queda en el chat con "Reintentar"); false = no
  // se pudo ni intentar, y el grabador conserva el video para reintentar.
  const handleLiveVideoSend = async (r: LiveVideoResult): Promise<boolean> => {
    if (!activeConversation || !activeMembership?.tenantId || sendLockRef.current) return false;
    sendLockRef.current = true;
    setIsSending(true);
    try {
      debugAttach('LIVE_VIDEO_SEND_REQUEST', { conversationId: activeConversation, mediaFilename: r.filename, sizeMB: +(r.sizeBytes / 1048576).toFixed(2) });
      const result = await sendMessage(activeConversation, '', 'advisor', activeMembership.tenantId, r.url, r.filename);
      debugAttach('LIVE_VIDEO_SEND_RESPONSE', result);
      reportOutboundResult(result);
      return true;
    } catch (err) {
      handleSellerError('send', err);
      return false;
    } finally {
      sendLockRef.current = false;
      setIsSending(false);
    }
  };

  // Owner/Admin abren el modulo de Cotizaciones; el asesor trabaja desde el chat.
  const canOpenQuotesModule = isAdminRole(activeMembership?.role);

  // Un solo lugar donde se traduce un error tecnico a algo accionable para quien
  // esta atendiendo a un cliente. El detalle completo sigue yendo a consola para
  // Admin/Auditor; lo que cambia es lo que ve el vendedor.
  //
  // Caso importante: si un Owner/Admin regenera el codigo de acceso de esta
  // persona, se revocan sus refresh tokens y el telefono queda "abierto" pero sin
  // poder renovar el token — a partir de ahi fallan a la vez el texto, los
  // adjuntos y las notas de voz, cada uno con su propio mensaje generico. Cuando
  // se detecta ese caso se cierra la sesion y se la manda a entrar de nuevo con
  // una sola frase clara, en vez de dejarla peleando con tres errores distintos.
  const handleSellerError = async (layer: SellerErrorLayer, err: unknown) => {
    console.error(`[SELLER_ERROR:${layer}]`, err);

    // Un fallo de adjunto, camara o microfono NO saca a nadie de la sesion. Un
    // 'storage/unauthorized' puede ser una Rule, una ruta o un limite; expulsar
    // por eso le hace perder la conversacion que estaba atendiendo. Solo se
    // reautentica si Firebase CONFIRMA que el token ya no se puede renovar.
    if (isSessionSuspectError(err)) {
      const { auth } = await import('@/lib/firebase');
      const muerta = await confirmSessionDead(() => auth.currentUser);
      if (muerta) {
        // Una causa, un solo aviso y una sola redireccion: sin esto, los tres
        // pipelines (texto, adjunto, nota de voz) mostraban el mismo mensaje
        // tres veces y disparaban tres navegaciones.
        if (!shouldNotify('session-dead')) return;
        addToast(SESSION_DEAD_MESSAGE, 'error');
        setTimeout(async () => {
          try { const { signOut } = await import('firebase/auth'); await signOut(auth); } catch { /* igual navegamos */ }
          navigate('/acceso', { replace: true });
        }, 2500);
        return;
      }
      // La sesion esta sana: era otra cosa. Se informa por capa y se sigue.
      console.warn(`[SELLER_ERROR:${layer}] sesion viva; el fallo NO es de acceso`);
    }

    if (shouldNotify(`${layer}:${errorCodeOf(err) || 'sin-codigo'}`)) {
      addToast(sellerErrorMessage(layer, err), 'error');
    }
  };
  // Subida con cada etapa marcada en el panel QA (<diag>_AUTH_OK, _TOKEN_REFRESH_OK,
  // _UPLOAD_START, _UPLOAD_OK, _DOWNLOAD_URL_OK). Si falla, <diag>_FAILED_AT dice
  // en QUÉ etapa y con qué código — para no volver a adivinar si fue la sesión,
  // la Rule de Storage o la red. getIdToken() sin forzar renueva el token solo si
  // venció: después de horas con la app abierta, la subida sale con uno vigente.
  // Subida REANUDABLE (uploadBytesResumable): en datos móviles un video de 10 MB
  // en un solo request se cortaba sin reintento; así sube por partes, reintenta
  // solo y reporta el avance (<diag>_UPLOAD_PROGRESS cada 25 %).
  const uploadToStorage = async (file: File, diag: string, safeName: string, onProgress?: (pct: number) => void): Promise<string> => {
    let etapa = 'AUTH';
    try {
      const { ref, uploadBytes, uploadBytesResumable, getDownloadURL } = await import('firebase/storage');
      const { storage, auth } = await import('@/lib/firebase');
      const user = auth.currentUser;
      if (!user) throw Object.assign(new Error('Sin sesión activa'), { code: 'auth/no-current-user' });
      // La Storage Rule de chat-attachments busca memberships/{uid}_{tenantId}:
      // se anota si la membresía activa tiene justamente ese ID, más rol y estado.
      recordMediaDiag(`${diag}_AUTH_OK`, {
        usuario: 'presente',
        rol: activeMembership?.role,
        estado: activeMembership?.status,
        membresiaEsperada: activeMembership?.id === `${user.uid}_${activeMembership?.tenantId}` ? 'coincide' : 'NO coincide',
      });
      etapa = 'TOKEN_REFRESH';
      await user.getIdToken();
      recordMediaDiag(`${diag}_TOKEN_REFRESH_OK`);
      etapa = 'UPLOAD';
      const path = buildChatAttachmentPath(activeMembership!.tenantId, safeName);
      const storageRef = ref(storage, path);
      const contentType = mimeFor(file);
      const isSmallImage = (contentType.startsWith('image/') || diag === 'PHOTO') && file.size <= 5 * 1024 * 1024;
      recordMediaDiag(`${diag}_UPLOAD_START`, {
        kb: Math.round(file.size / 1024), tipo: contentType,
        proyecto: storage.app.options.projectId, bucket: storageRef.bucket, ruta: storageRef.fullPath,
        operacion: isSmallImage ? 'uploadBytes' : 'uploadBytesResumable',
      });
      if (isSmallImage) {
        onProgress?.(50);
        await uploadBytes(storageRef, file, { contentType });
        onProgress?.(100);
      } else {
        await new Promise<void>((resolve, reject) => {
          let lastBucket = 0;
          uploadBytesResumable(storageRef, file, { contentType }).on('state_changed', (snap) => {
            const pct = progressPercent(snap.bytesTransferred, snap.totalBytes);
            onProgress?.(pct);
            const bucket = Math.floor(pct / 25) * 25;
            if (bucket > lastBucket && bucket < 100) {
              lastBucket = bucket;
              recordMediaDiag(`${diag}_UPLOAD_PROGRESS`, { pct: bucket });
            }
          }, reject, () => resolve());
        });
      }
      recordMediaDiag(`${diag}_UPLOAD_OK`);
      etapa = 'DOWNLOAD_URL';
      const url = await getDownloadURL(storageRef);
      recordMediaDiag(`${diag}_DOWNLOAD_URL_OK`);
      return url;
    } catch (err) {
      const codigo = errorCodeOf(err) || 'sin-codigo';
      recordMediaDiag(`${diag}_FAILED_AT`, {
        etapa, codigo,
        // storage/unauthorized con sesión viva = la Storage Rule negó la escritura.
        // No es la sesión (AUTH_OK y TOKEN_REFRESH_OK ya pasaron).
        ...(codigo === 'storage/unauthorized' && etapa === 'UPLOAD' ? { lectura: 'la regla de Storage negó la escritura con la sesión viva' } : {}),
      });
      throw err;
    }
  };

  // Instrumentación temporal: el reporte en producción es que el chooser nativo de
  // Android/iOS abre bien, pero el archivo capturado/elegido no siempre vuelve al chat.
  // Estos logs marcan cada paso (click → input disparado → change → archivo recibido →
  // attachment creado) para poder ver en remote debugging (chrome://inspect) exactamente
  // dónde se corta el flujo en un teléfono real. Quitar una vez confirmado en producción.
  const mediaUi = (step: string, data?: Record<string, unknown>) => {
    console.log(`[MEDIA_UI] ${step}`, data ?? '');
    recordMediaDiag(step, data);
  };
  const voiceLog = (step: string, data?: Record<string, unknown>) => {
    console.log(`[VOICE] ${step}`, data ?? '');
    recordMediaDiag(step, data);
  };
  const debugAttach = (tag: string, data?: unknown) => {
    console.log(`[ATTACH] ${tag}`, data ?? '');
  };

  // Clasifica el archivo por tipo real (MIME primero, extensión como respaldo) y aplica el
  // límite de WhatsApp Cloud API que corresponde a ESE tipo — no un único límite de 16MB
  // para todo. Antes, una imagen pesada (muy común en fotos de celular modernas) no
  // disparaba ninguna advertencia porque 16MB es el límite de video/audio, no el de imagen
  // (5MB) — y el mensaje de "para video" nunca debía aparecer fuera de un video, cosa que
  // ya no puede pasar: el texto ahora se arma con el tipo real detectado, no con un ternario
  // aparte. Límites verificados contra la documentación de Meta al momento de este cambio —
  // revisar si Meta los actualiza.
  // Agrega un archivo al composer con preview local instantánea (URL.createObjectURL, se ve
  // de inmediato) y sube en segundo plano — la UI nunca espera a que termine la subida para
  // reaccionar al toque del usuario. Cada ítem trackea su propio estado (uploading/ready/error).
  const addPendingMedia = (file: File, source: 'PHOTO' | 'VIDEO' | 'GALLERY' | 'ATTACH') => {
    debugAttach(`${source}_FILE_RECEIVED`, { name: file.name, size: file.size, type: file.type });
    const diag = source === 'GALLERY' ? 'CLIP' : source;
    const validation = validateMediaFile(file);
    const kind = validation.kind;
    // Solo metadatos: nunca el contenido ni el nombre original completo.
    const safeName = safeFileName(file.name, mimeFor(file));
    recordMediaDiag(`${diag}_FILE_SELECTED`, {
      nombre: safeName === file.name ? 'seguro' : 'ajustado', ext: extensionOf(safeName),
      tipo: file.type || `(vacío → ${mimeFor(file)})`, kb: Math.round(file.size / 1024),
    });
    if (!activeMembership?.tenantId) {
      debugAttach(`${source}_ABORTED_NO_TENANT`);
      return;
    }
    // Instrumentación TEMPORAL solo-video: el reporte es que un video corto (10-20s) sigue
    // disparando el mensaje de límite. classifyFile() ya cubre video/mp4|quicktime|3gpp|webm
    // (vía startsWith('video/'), cualquier subtipo cae ahí) y usa extensión como respaldo, así
    // que si esto dispara con kind !== 'video' para un archivo que el usuario grabó como video,
    // el bug está en la clasificación (MIME vacío/genérico + nombre sin extensión reconocida).
    // Si kind === 'video' pero size > limit, el archivo real excede el límite (confirmar con
    // sizeMB de acá) — no asumir, mirar el dato real que reporta el dispositivo.
    if (kind === 'video' || source === 'VIDEO') {
      const extMatch = file.name.match(/\.[^./\\]+$/);
      debugAttach('VIDEO_FILE_META', {
        name: file.name,
        type: file.type || '(vacío)',
        size: file.size,
        sizeMB: +(file.size / 1048576).toFixed(2),
        extension: extMatch ? extMatch[0].toLowerCase() : '(sin extensión)',
        classifyFileResult: kind,
        selectedLimitMB: 16,
        source,
        origin: source === 'VIDEO' ? 'camera' : source === 'GALLERY' ? 'gallery' : source,
      });
    }
    const rejectTooLarge = (size: number) => {
      debugAttach(`${source}_REJECTED_TOO_LARGE`, { size, kind });
      recordMediaDiag(`${diag}_REJECTED_TOO_LARGE`, { mb: +(size / 1048576).toFixed(1), tipo: kind });
      const notice = oversizeNotice(kind, size);
      // Aviso persistente (se cierra a mano) + el toast de siempre.
      setMediaNotices(prev => [...prev.slice(-2), { ...notice, id: `notice-${Date.now()}-${Math.random().toString(36).slice(2, 6)}` }]);
      addToast(notice.detail, 'error');
    };
    // Las imágenes se miden DESPUÉS de comprimir (ver prepareImage): una foto de
    // cámara de 6 MB queda en menos de 1 MB. Video y audio no se recomprimen.
    if (!validation.ok) { rejectTooLarge(file.size); return; }

    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const localPreviewUrl = URL.createObjectURL(file);
    dispatchPending({ type: 'add', item: { id, localPreviewUrl, filename: safeName, kind, status: 'uploading', remoteUrl: null, progress: 0, fileKey: fileKeyOf(file) } });
    if (kind === 'video') debugAttach('VIDEO_PENDING_ADDED', { id, name: file.name, sizeMB: +(file.size / 1048576).toFixed(2) });

    // Se devuelve la promesa (no se usa acá) para que el <input> pueda esperar a que el
    // archivo termine de leerse antes de resetear su value — limpiarlo antes puede invalidar
    // el File en algunos navegadores móviles (mismo cuidado que ya se aplicaba acá).
    if (kind === 'video') debugAttach('VIDEO_UPLOAD_START', { id, name: file.name });
    const t0 = Date.now();
    let prepResult: ImagePrepResult | null = null;
    const prepared = kind === 'image'
      ? prepareImage(file).then((r) => {
          prepResult = r;
          if (r.compressed) {
            recordMediaDiag(`${diag}_IMAGE_COMPRESSED`, {
              antesKb: r.beforeKb,
              despuesKb: r.afterKb,
              origW: r.originalWidth,
              origH: r.originalHeight,
              finalW: r.finalWidth,
              finalH: r.finalHeight,
              procMs: r.processingMs,
            });
          } else if (r.reason !== 'liviana') {
            recordMediaDiag(`${diag}_IMAGE_AS_IS`, { motivo: r.reason });
          }
          return r.file;
        })
      : Promise.resolve(file);
    return prepared
      .then(async (toUpload) => {
        if (toUpload.size > MEDIA_SIZE_LIMITS[kind]) {
          rejectTooLarge(toUpload.size);
          dispatchPending({ type: 'fail', id, message: oversizeNotice(kind, toUpload.size).detail });
          return;
        }
        const uploadName = toUpload === file ? safeName : safeFileName(toUpload.name, mimeFor(toUpload));
        const tUploadStart = Date.now();
        const url = await uploadToStorage(toUpload, diag, uploadName, pct => dispatchPending({ type: 'progress', id, pct }));
        const tUploadEnd = Date.now();
        const uploadMs = tUploadEnd - tUploadStart;
        const readyMs = tUploadEnd - t0;

        if (kind === 'image' || source === 'PHOTO') {
          const origW = prepResult?.originalWidth ?? null;
          const origH = prepResult?.originalHeight ?? null;
          const finalW = prepResult?.finalWidth ?? origW;
          const finalH = prepResult?.finalHeight ?? origH;
          const procMs = prepResult?.processingMs ?? (tUploadStart - t0);
          recordMediaDiag(`${diag}_METRICS`, {
            PHOTO_ORIGINAL_WIDTH: origW,
            PHOTO_ORIGINAL_HEIGHT: origH,
            PHOTO_ORIGINAL_BYTES: file.size,
            PHOTO_FINAL_WIDTH: finalW,
            PHOTO_FINAL_HEIGHT: finalH,
            PHOTO_FINAL_BYTES: toUpload.size,
            PHOTO_PROCESSING_MS: procMs,
            PHOTO_UPLOAD_MS: uploadMs,
            PHOTO_READY_MS: readyMs,
          });
        }

        debugAttach(`${source}_ATTACHMENT_CREATED`, { url, name: uploadName });
        recordMediaDiag(`${diag}_ATTACHMENT_READY`, { tipo: kind, kb: Math.round(toUpload.size / 1024) });
        if (kind === 'video') debugAttach('VIDEO_UPLOAD_SUCCESS', { id, mediaUrl: url });
        dispatchPending({ type: 'ready', id, url, filename: uploadName });
      })
      .catch(err => {
        debugAttach(`${source}_UPLOAD_ERROR`, err);
        if (kind === 'video') debugAttach('VIDEO_UPLOAD_ERROR', { id, code: err?.code, message: err?.message });
        dispatchPending({ type: 'fail', id, message: describeUploadFailure(err) });
        handleSellerError('upload', err);
      });
  };

  // El selector se cerró casi al instante sin mostrarse (ver FAST_CANCEL_MS).
  // - Fuera de una pestaña de Chrome (ícono de inicio / standalone): causa
  //   confirmada por la prueba física A/B — ahí Android no presenta el selector y
  //   en Chrome normal sí. Se muestra el aviso con el botón ABRIR EN CHROME.
  // - En una pestaña normal: lo que queda son los permisos de Chrome en Android.
  // No toca los controles multimedia: solo decide qué aviso ver.
  const [openInChromeHint, setOpenInChromeHint] = useState(false);
  const warnPickerBlocked = () => {
    if (isOutsideBrowserTab(describeEnvironment().container)) {
      setOpenInChromeHint(true);
      return;
    }
    if (!shouldNotify('picker-blocked')) return;
    addToast('¿No se abrió la cámara o la galería? Revisá que Chrome tenga permiso de Cámara y de Fotos y videos: Ajustes → Aplicaciones → Chrome → Permisos → "Permitir".', 'info');
  };
  const copySmartflowLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.origin + window.location.pathname);
      addToast('Enlace copiado. Pegalo en Google Chrome.', 'success');
    } catch {
      addToast(`Abrí Google Chrome y escribí ${window.location.host}`, 'info');
    }
  };

  const handleFilesSelected = (fileList: FileList, source: 'PHOTO' | 'VIDEO' | 'GALLERY' | 'ATTACH') => {
    return Promise.all(Array.from(fileList).map(file => addPendingMedia(file, source)));
  };

  const removePendingMedia = (id: string) => {
    setPendingMedia(prev => {
      const item = prev.find(m => m.id === id);
      if (item) URL.revokeObjectURL(item.localPreviewUrl);
      return prev.filter(m => m.id !== id);
    });
  };

  // Liberar los blob: URL de preview local al desmontar (cambio de conversación con
  // adjuntos pendientes sin enviar) — usa el ref, no el closure de este render, para no
  // liberar siempre el array vacío del primer render.
  useEffect(() => () => {
    pendingMediaRef.current.forEach(m => URL.revokeObjectURL(m.localPreviewUrl));
  }, []);

  // ── Grabación de notas de voz por TAP ──────────────────────────────
  const clearRecordTimer = () => {
    if (recordTimerRef.current) { clearInterval(recordTimerRef.current); recordTimerRef.current = null; }
  };

  const startRecording = async () => {
    if (isRecording || isStartingRecorderRef.current) return;
    isStartingRecorderRef.current = true;
    cancelPendingStartRef.current = false;
    try {
      const recorder = new VoiceRecorder();
      voiceLog('MIC_PERMISSION', { pedido: true, mediaDevices: !!navigator.mediaDevices });
      await recorder.start();
      voiceLog('MIC_PERMISSION_OK');
      voiceLog('RECORDER_START');
      // El permiso de micrófono puede tardar en resolverse (diálogo nativo del
      // navegador, sobre todo la primera vez) — si el usuario ya tocó "detener"
      // mientras tanto, no arrancar la grabación "fantasma".
      if (cancelPendingStartRef.current) {
        recorder.cancel();
        return;
      }
      recorderRef.current = recorder;
      setRecordSeconds(0);
      setIsRecording(true);
      // Tope de 3 min: ScriptProcessorNode acumula todo el audio crudo en memoria
      // (no hay streaming), así que una grabación muy larga puede volverse pesada
      // y sentirse "colgada" en celulares de gama baja — se corta sola y se envía.
      const MAX_RECORD_SECONDS = 180;
      recordTimerRef.current = setInterval(() => {
        setRecordSeconds(s => {
          if (s + 1 >= MAX_RECORD_SECONDS) {
            stopAndSendRecording();
            return s;
          }
          return s + 1;
        });
      }, 1000);
    } catch (err) {
      const name = (err as { name?: string })?.name || 'desconocido';
      voiceLog('MIC_PERMISSION_ERROR', { nombre: name });
      addToast(sellerErrorMessage('mic', { code: name }), 'error');
    } finally {
      isStartingRecorderRef.current = false;
    }
  };

  const cancelRecording = () => {
    clearRecordTimer();
    recorderRef.current?.cancel();
    recorderRef.current = null;
    setIsRecording(false);
    setRecordSeconds(0);
  };

  // Segundo tap (el mismo botón, ya mostrando el ícono de Enviar): detiene el
  // MediaRecorder, espera a que termine de construir el archivo, y lo sube y
  // envía directo — sin paso de preview intermedio, el flujo ya es estable.
  const stopAndSendRecording = async () => {
    if (!recorderRef.current) { cancelRecording(); return; }
    clearRecordTimer();
    const recorder = recorderRef.current;
    recorderRef.current = null;
    setIsRecording(false);
    if (!activeConversation || !activeMembership?.tenantId) { setRecordSeconds(0); return; }
    setIsUploading(true);
    voiceLog('RECORDER_STOP');
    // Cada etapa con su propia capa de error: antes TODO caía como 'upload', y
    // una nota que subió bien pero que Meta no dejó salir decía "No se pudo subir
    // el archivo" — el vendedor reintentaba algo que no estaba roto.
    let etapa: SellerErrorLayer = 'mic';
    try {
      // La codificación a MP3 corre en el hilo principal y en un teléfono puede
      // tardar segundos: se cede un frame para que el spinner llegue a pintarse y
      // la interfaz no parezca congelada.
      await new Promise((r) => setTimeout(r, 0));
      const file = await recorder.stop();
      voiceLog('VOICE_BLOB_CREATED', { kb: Math.round(file.size / 1024), tipo: file.type });
      if (file.size < 1200) { addToast('La nota de voz quedó muy corta.', 'info'); return; }
      etapa = 'upload';
      const url = await uploadToStorage(file, 'VOICE', safeFileName(file.name, mimeFor(file))); // VOICE_UPLOAD_START … VOICE_DOWNLOAD_URL_OK
      // El audio ya está listo en SmartFlow ANTES de intentar Meta: si WhatsApp
      // rechaza después, es el bloqueo externo, no la nota de voz.
      voiceLog('VOICE_ATTACHMENT_READY', { kb: Math.round(file.size / 1024) });
      etapa = 'send';
      voiceLog('VOICE_SEND');
      reportOutboundResult(await sendMessage(activeConversation, '', 'advisor', activeMembership.tenantId, url, file.name));
    } catch (err) {
      handleSellerError(etapa, err);
    } finally {
      setIsUploading(false);
      setRecordSeconds(0);
    }
  };

  // Tap único en el botón mic/enviar: inicia si está en reposo, detiene Y
  // envía si ya está grabando. Si el tap de "enviar" llega mientras el
  // permiso del micrófono todavía está pendiente, se marca para cancelar
  // apenas resuelva (evita una grabación "fantasma").
  const handleMicTap = () => {
    voiceLog('VOICE_TAP', { grabando: isRecording, subiendo: isUploading });
    if (isUploading) return;
    if (isRecording) { stopAndSendRecording(); return; }
    if (isStartingRecorderRef.current) { cancelPendingStartRef.current = true; return; }
    startRecording();
  };

  // Liberar el micrófono si el componente se desmonta mientras graba
  useEffect(() => () => {
    if (recordTimerRef.current) clearInterval(recordTimerRef.current);
    recorderRef.current?.cancel();
  }, []);

  const getSourceIcon = (source: string) => {
    if (source === 'instagram') return <Camera className="w-3.5 h-3.5 text-pink-500" />;
    if (source === 'facebook')  return <Globe className="w-3.5 h-3.5 text-blue-600" />;
    return (
      <div className="flex items-center gap-1">
        <Phone className="w-3.5 h-3.5 text-emerald-500" />
        <span className="text-[9px] font-black bg-emerald-500/10 text-emerald-600 px-1 rounded uppercase tracking-tighter">WA</span>
      </div>
    );
  };

  const scoreColor = (s: number) => s > 70 ? 'text-emerald-700 bg-emerald-500/12 border-emerald-500/25 dark:text-emerald-300'
    : s > 30 ? 'text-amber-700 bg-amber-500/12 border-amber-500/25 dark:text-amber-300'
    : 'text-rose-700 bg-rose-500/10 border-rose-500/20 dark:text-rose-300';

  const getConvQualification = (c: typeof conversations[number]): 'qualified' | 'disqualified' | 'pending' => {
    const lead = leads.find(l => l.id === c.leadId);
    if (c.qualificationStatus === 'qualified' || lead?.prequalified === true || lead?.qualificationStatus === 'qualified') {
      return 'qualified';
    }
    if (c.qualificationStatus === 'disqualified' || lead?.qualificationStatus === 'disqualified' || lead?.stage === 'Perdido') {
      return 'disqualified';
    }
    return 'pending';
  };

  const minConvDateMs = aiAgentConfig?.crmMinCreatedAt
    ? (toDateSafe(aiAgentConfig.crmMinCreatedAt)?.getTime() ?? null)
    : null;

  const scopedConversations = minConvDateMs !== null
    ? conversations.filter(c => {
        const d = toDateSafe(c.lastInboundDate || c.lastMessageDate);
        return d ? d.getTime() >= minConvDateMs : false;
      })
    : conversations;

  const qualifiedCount = scopedConversations.filter(c => getConvQualification(c) === 'qualified').length;
  const disqualifiedCount = scopedConversations.filter(c => getConvQualification(c) === 'disqualified').length;
  const unreadChatsCount = scopedConversations.filter(c => (c.unreadCount || 0) > 0).length;
  const todayChatsCount = (() => {
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);
    const startMs = startOfToday.getTime();
    return scopedConversations.filter(c => {
      const d = toDateSafe(c.lastInboundDate || c.lastMessageDate);
      return d ? d.getTime() >= startMs : false;
    }).length;
  })();

  const filteredConvs = scopedConversations
    .filter(c =>
      c.contactName?.toLowerCase().includes(search.toLowerCase()) ||
      c.lastMessage?.toLowerCase().includes(search.toLowerCase())
    )
    .filter(c => {
      if (onlyUnread && (c.unreadCount || 0) <= 0) return false;
      if (qualFilter === 'all') return true;
      return getConvQualification(c) === qualFilter;
    })
    .slice()
    .sort((a, b) => {
      // Los chats "No califica" bajan al final para no estorbar a los calificados y activos
      const aDisq = getConvQualification(a) === 'disqualified' ? 1 : 0;
      const bDisq = getConvQualification(b) === 'disqualified' ? 1 : 0;
      return aDisq - bDisq;
    });

  return (
    <div className="h-full flex overflow-hidden bg-white dark:bg-slate-800">

      {/* La prueba nativa del panel QA entrega sus archivos al mismo pipeline de
          subida del chat: si abre, el adjunto aparece en el composer igual. */}
      <MediaDiagPanel
        onNativeFiles={activeChat ? (files, kind) => handleFilesSelected(files, kind === 'gallery' ? 'GALLERY' : kind === 'photo' ? 'PHOTO' : 'VIDEO') : undefined}
        chat={{ conversacionAbierta: !!activeChat, ventana: activeChat ? windowInfo.status : null, grabando: isRecording }}
      />

      {liveVideoOpen && activeConversation && activeMembership?.tenantId && (
        <Suspense fallback={null}>
          <ChatLiveVideoRecorder
            tenantId={activeMembership.tenantId}
            conversationId={activeConversation}
            support={liveVideoSupport}
            onClose={() => setLiveVideoOpen(false)}
            onDiag={mediaUi}
            onFallback={(reason) => {
              mediaUi('LIVE_VIDEO_FALLBACK', { reason });
              setLiveVideoOpen(false);
              setLiveVideoDisabled(true);
              setShowCameraChoice(true);
              addToast('No se pudo abrir la cámara dentro de SmartFlow. Tocá "Grabar video" otra vez para usar la cámara del teléfono.', 'info');
            }}
            onSend={handleLiveVideoSend}
          />
        </Suspense>
      )}

      {/* ── Sidebar ── */}
      <div className={`${activeChat ? 'hidden md:flex' : 'flex'} w-full md:w-80 xl:w-[336px] shrink-0 flex-col border-r border-slate-200/70 dark:border-white/[0.07] bg-white/95 dark:bg-[#0E1525]`}>

        {/* Sidebar header */}
        <div className="px-3.5 pt-3.5 pb-3 space-y-2.5 border-b border-slate-100/90 dark:border-white/[0.06]">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span className="relative flex h-2.5 w-2.5 shrink-0">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-60" />
                <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.75)]" />
              </span>
              <span className="font-display text-sm font-bold text-slate-900 dark:text-white truncate">Conversaciones</span>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => {
                  playModuleLaunchSound();
                  navigate('/crm');
                }}
                className="sf-pill-btn inline-flex items-center gap-1 px-2.5 py-1 bg-[#1877F2]/10 hover:bg-[#1877F2]/18 text-[#1877F2] dark:bg-[#1877F2]/20 dark:text-sky-300 text-[10px] font-bold"
                title="Abrir CRM"
              >
                <Users className="w-3 h-3" />
                CRM
              </button>
              <button onClick={() => setShowConnectionModal(true)}
                className="p-1.5 hover:bg-slate-100 dark:hover:bg-white/[0.06] rounded-lg transition-colors" title="Configurar">
                <Settings2 className="w-3.5 h-3.5 text-slate-400" />
              </button>
            </div>
          </div>
          <div className="flex items-center justify-between gap-1 px-2 py-1.5 rounded-2xl bg-gradient-to-r from-sky-50/80 via-slate-50 to-emerald-50/60 dark:from-white/[0.04] dark:via-white/[0.03] dark:to-white/[0.04] border border-slate-200/70 dark:border-white/[0.06] text-[11px] tabular-nums">
            <div className="flex items-center gap-1 px-1.5">
              <span className="text-slate-400 font-medium">Hoy</span>
              <span className="font-bold text-emerald-600 dark:text-emerald-400">{todayChatsCount}</span>
            </div>
            <div className="h-3.5 w-px bg-slate-200/80 dark:bg-white/[0.08]" />
            <button
              type="button"
              onClick={() => setOnlyUnread(v => !v)}
              title="Filtrar conversaciones sin leer"
              className={`flex items-center gap-1 px-2 py-0.5 rounded-full transition-all ${
                onlyUnread
                  ? 'bg-[#1877F2] text-white shadow-[0_2px_8px_rgba(24,119,242,0.35)]'
                  : 'hover:bg-white dark:hover:bg-white/[0.08] text-slate-600 dark:text-slate-300'
              }`}
            >
              <span className={`font-medium ${onlyUnread ? 'text-white/90' : 'text-slate-400'}`}>Sin leer</span>
              <span className={`font-bold ${onlyUnread ? 'text-white' : unreadChatsCount > 0 ? 'text-[#1877F2] dark:text-sky-400' : 'text-slate-600 dark:text-slate-300'}`}>
                {unreadChatsCount}
              </span>
            </button>
            <div className="h-3.5 w-px bg-slate-200/80 dark:bg-white/[0.08]" />
            <div className="flex items-center gap-1 px-1.5">
              <span className="text-slate-400 font-medium">Total</span>
              <span className="font-bold text-slate-800 dark:text-white">{scopedConversations.length}</span>
            </div>
          </div>
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400" />
            <input
              type="text" value={search} onChange={e => setSearch(e.target.value)}
              placeholder="Buscar conversación…"
              className="w-full pl-8 pr-8 py-2 bg-slate-100/80 dark:bg-white/[0.05] border border-transparent focus:border-[#1877F2]/40 focus:bg-white dark:focus:bg-[#0A101E] focus:shadow-[0_0_0_3px_rgba(24,119,242,0.08)] rounded-xl text-xs font-medium outline-none transition-all"
            />
            {search.length > 0 && (
              <button
                type="button"
                onClick={() => setSearch('')}
                aria-label="Limpiar búsqueda"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 rounded-full text-slate-400 hover:text-slate-600 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-white/10 transition-colors"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>
          <div className="flex items-center gap-1 p-0.5 rounded-xl bg-slate-100/80 dark:bg-white/[0.04]">
            <button
              type="button"
              onClick={() => setQualFilter('all')}
              className={`flex-1 py-1 px-2 rounded-lg text-[10px] font-semibold transition-all ${
                qualFilter === 'all'
                  ? 'bg-white text-slate-900 dark:bg-[#0A101E] dark:text-white shadow-sm'
                  : 'text-slate-500 hover:text-slate-700 dark:text-slate-400'
              }`}
            >
              Todos ({scopedConversations.length})
            </button>
            <button
              type="button"
              onClick={() => setQualFilter('qualified')}
              className={`flex-1 py-1 px-2 rounded-lg text-[10px] font-semibold transition-all ${
                qualFilter === 'qualified'
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : 'text-emerald-700 dark:text-emerald-400 hover:bg-emerald-500/10'
              }`}
            >
              ✓ Calif.{qualifiedCount > 0 ? ` (${qualifiedCount})` : ''}
            </button>
            <button
              type="button"
              onClick={() => setQualFilter('disqualified')}
              className={`flex-1 py-1 px-2 rounded-lg text-[10px] font-semibold transition-all ${
                qualFilter === 'disqualified'
                  ? 'bg-slate-600 text-white shadow-sm'
                  : 'text-slate-500 dark:text-slate-400 hover:bg-slate-200/60 dark:hover:bg-white/[0.06]'
              }`}
            >
              No cal.{disqualifiedCount > 0 ? ` (${disqualifiedCount})` : ''}
            </button>
          </div>
        </div>

        {/* Conversation list */}
        <div className="flex-1 overflow-y-auto scrollbar-hide py-1.5">
          {isLoadingInbox && (
            <div className="flex items-center justify-center py-8">
              <Loader2 className="w-5 h-5 text-[#1877F2] animate-spin" />
            </div>
          )}
          {filteredConvs.length === 0 && !isLoadingInbox && (
            <div className="px-4 py-10 text-center">
              <MessageSquareText className="w-8 h-8 text-slate-200 dark:text-slate-700 mx-auto mb-2" />
              <p className="text-xs text-slate-400">
                {onlyUnread ? 'No tenés mensajes sin leer' : 'Sin conversaciones'}
              </p>
              {onlyUnread && (
                <button
                  type="button"
                  onClick={() => setOnlyUnread(false)}
                  className="mt-2 text-[11px] font-bold text-[#1877F2] hover:underline"
                >
                  Ver todas
                </button>
              )}
            </div>
          )}
          {filteredConvs.map(conv => {
            const unread = (conv.unreadCount || 0) > 0;
            const lead = leads.find(l => l.id === conv.leadId);
            const leadStage = lead?.stage || '';
            const isSeguimiento = leadStage === 'Seguimiento';
            const isAgendado = leadStage === 'Agendado';
            const qualStatus = getConvQualification(conv);
            const isQualified = qualStatus === 'qualified';
            const isDisqualified = qualStatus === 'disqualified';
            const isSelected = activeConversation === conv.id;
            const channelDotClass =
              conv.source === 'instagram'
                ? 'bg-pink-500'
                : conv.source === 'facebook'
                  ? 'bg-blue-500'
                  : 'bg-emerald-500';
            return (
            <div key={conv.id} onClick={() => setActiveConversation(conv.id)}
              className={`mx-2 my-1 px-3 py-2.5 rounded-2xl cursor-pointer transition-all duration-150 ${
                isQualified
                  ? isSelected
                    ? 'bg-gradient-to-r from-emerald-500/14 via-emerald-500/8 to-white dark:from-emerald-950/60 dark:to-[#131D30] ring-1 ring-emerald-500/35 shadow-sm'
                    : 'bg-emerald-50/70 dark:bg-emerald-950/20 hover:bg-emerald-100/60 dark:hover:bg-emerald-950/35 ring-1 ring-emerald-500/20'
                  : isDisqualified
                    ? isSelected
                      ? 'bg-slate-200/75 dark:bg-slate-800/80 ring-1 ring-slate-300 opacity-80 grayscale'
                      : 'bg-slate-100/50 dark:bg-slate-900/40 hover:bg-slate-100 opacity-60 grayscale'
                    : isSelected
                      ? 'bg-gradient-to-r from-[#1877F2]/[0.09] via-[#1877F2]/[0.04] to-white dark:from-[#1877F2]/20 dark:to-[#131D30] ring-1 ring-[#1877F2]/25 shadow-sm'
                      : unread
                        ? 'bg-white dark:bg-slate-800/60 hover:bg-sky-50/60 dark:hover:bg-slate-800 ring-1 ring-slate-200/80 dark:ring-white/[0.08] shadow-[0_1px_4px_rgba(15,23,42,0.04)]'
                        : 'hover:bg-slate-50/90 dark:hover:bg-white/[0.04]'
              }`}
            >
              <div className="flex items-start gap-2.5">
                <div className="relative shrink-0 mt-0.5">
                  <div className={`w-10 h-10 rounded-full bg-gradient-to-br ${getAvatarGradient(conv.contactName || conv.phoneE164 || conv.id)} flex items-center justify-center font-display text-xs font-bold shadow-sm ${
                    isQualified ? 'ring-2 ring-emerald-400 ring-offset-1 ring-offset-white dark:ring-offset-[#0E1525]' : ''
                  }`}>
                    {getContactInitials(conv.contactName)}
                  </div>
                  <span className={`absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full border-2 border-white dark:border-[#0E1525] ${channelDotClass}`} />
                  {conv.aiSentiment && (
                    <span className="absolute -top-1 -right-1 text-[10px] leading-none bg-white dark:bg-[#0E1525] rounded-full shadow-sm">
                      {conv.aiSentiment === 'positive' ? '😊' : conv.aiSentiment === 'critical' ? '😡' : '😐'}
                    </span>
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-1 mb-0.5">
                    <span className={`text-[13px] truncate ${
                      isQualified
                        ? 'font-bold text-emerald-950 dark:text-emerald-100'
                        : isDisqualified
                          ? 'font-medium text-slate-400 line-through decoration-slate-300'
                          : unread
                            ? 'font-bold text-slate-900 dark:text-white'
                            : 'font-semibold text-slate-700 dark:text-slate-200'
                    }`}>{conv.contactName}</span>
                    <div className="flex items-center gap-1.5 shrink-0 ml-1">
                      {unread && !isDisqualified && (
                        <span className={`min-w-[18px] h-[18px] px-1 text-white text-[10px] font-black rounded-full flex items-center justify-center shadow-sm ${
                          isQualified ? 'bg-emerald-600 shadow-emerald-500/30' : 'bg-[#1877F2] shadow-[#1877F2]/35'
                        }`}>
                          {conv.unreadCount > 9 ? '9+' : conv.unreadCount}
                        </span>
                      )}
                      <span className={`text-[10px] tabular-nums ${unread ? 'font-bold text-[#1877F2] dark:text-sky-400' : 'text-slate-400'}`}>
                        {conv.lastMessageDate ? formatChatTimestamp(conv.lastMessageDate) : ''}
                      </span>
                    </div>
                  </div>
                  <p className={`text-xs truncate leading-relaxed ${
                    isDisqualified
                      ? 'text-slate-400'
                      : unread
                        ? 'text-slate-700 dark:text-slate-200 font-semibold'
                        : 'text-slate-500 dark:text-slate-400'
                  }`}>{conv.lastMessage || 'Nuevo chat'}</p>
                  <div className="flex items-center justify-between mt-1.5 gap-1">
                    <div className="flex items-center gap-1 flex-wrap min-w-0">
                      {isQualified && (
                        <span className="text-[9px] font-bold uppercase tracking-wide px-1.5 py-0.5 rounded-full bg-emerald-600 text-white">
                          ✓ Calificado
                        </span>
                      )}
                      {isDisqualified && (
                        <span className="text-[9px] font-bold uppercase tracking-wide px-1.5 py-0.5 rounded-full bg-slate-200 text-slate-500 dark:bg-slate-700 dark:text-slate-400">
                          No califica
                        </span>
                      )}
                      <WhatsappWindowBadge lastInboundDate={conv.lastInboundDate || (conv.lastMessageSender === 'lead' ? conv.lastMessageDate : null)} />
                      {isSeguimiento && !isDisqualified && (
                        <span className="text-[9px] font-bold uppercase tracking-wide px-1.5 py-0.5 rounded-full bg-orange-100 text-orange-600 dark:bg-orange-900/30 dark:text-orange-400">
                          Seguimiento
                        </span>
                      )}
                      {isAgendado && !isDisqualified && (
                        <span className="text-[9px] font-bold uppercase tracking-wide px-1.5 py-0.5 rounded-full bg-violet-100 text-violet-600 dark:bg-violet-900/30 dark:text-violet-400">
                          Agendado
                        </span>
                      )}
                    </div>
                    {conv.advisorId && (
                      <span className="text-[9px] font-semibold text-slate-500 dark:text-slate-300 bg-slate-100 dark:bg-white/[0.08] px-1.5 py-0.5 rounded-full shrink-0">
                        {/* Fallback (m.userId || m.id) — un asesor prepared/pending recién
                            asignado por Multi-Agente no tiene userId todavía (solo el id de
                            membership), y sin este fallback el badge mostraba "Agente" genérico
                            en vez de su nombre real. */}
                        {team.find(m => (m.userId || m.id) === conv.advisorId)?.name?.split(' ')[0] || 'Agente'}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            </div>
            );
          })}
        </div>
      </div>

      {/* ── Chat area ── */}
      <div
        className={`${!activeChat ? 'hidden md:flex' : 'flex'} flex-1 flex-col bg-gradient-to-b from-[#f8fbff] via-[#f4f7fc] to-[#eef4fb] dark:from-[#0b1320] dark:via-[#0d1726] dark:to-[#0a101b] w-full md:w-auto overflow-hidden min-w-0`}
      >
        {activeChat ? (
          <>
            {/* Chat header */}
            <div className="bg-white/90 dark:bg-[#111A2E]/90 backdrop-blur-md border-b border-slate-200/70 dark:border-white/[0.07] px-3 sm:px-5 py-3 shrink-0 shadow-[0_2px_12px_rgba(15,23,42,0.03)]">
              <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 sm:gap-3">
                <button onClick={() => setActiveConversation('')} aria-label="Volver a las conversaciones" className="md:hidden p-1.5 -m-1.5 text-slate-400 hover:text-slate-600">
                  <ArrowLeft className="w-5 h-5" />
                </button>

                {/* Avatar + info */}
                <div className="relative shrink-0">
                  <div className={`w-10 h-10 rounded-full bg-gradient-to-br ${getAvatarGradient(activeChat.contactName || activeChat.phoneE164 || activeChat.id)} flex items-center justify-center font-display text-sm font-bold shadow-sm`}>
                    {getContactInitials(activeChat.contactName)}
                  </div>
                  <div className={`absolute bottom-0 right-0 w-3 h-3 border-2 border-white dark:border-[#111A2E] rounded-full ${
                    windowInfo.status === 'active'
                      ? 'bg-emerald-500 shadow-[0_0_6px_rgba(16,185,129,0.8)]'
                      : windowInfo.status === 'expiring'
                        ? 'bg-amber-400'
                        : 'bg-slate-300 dark:bg-slate-600'
                  }`} />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <h2 className="font-display font-bold text-slate-900 dark:text-white text-sm truncate">{activeChat.contactName}</h2>
                    {getSourceIcon(activeChat.source)}
                    {getConvQualification(activeChat) === 'qualified' && (
                      <span className="text-[10px] font-bold uppercase tracking-wide px-2 py-0.5 rounded-full bg-emerald-600 text-white shrink-0">
                        ✓ Calificado
                      </span>
                    )}
                    {getConvQualification(activeChat) === 'disqualified' && (
                      <span className="text-[10px] font-bold uppercase tracking-wide px-2 py-0.5 rounded-full bg-slate-200 text-slate-500 dark:bg-slate-700 dark:text-slate-400 shrink-0">
                        No califica
                      </span>
                    )}
                  </div>
                  {activeChat.phoneE164 || activeChat.phoneRaw ? (
                    <button
                      type="button"
                      onClick={() => {
                        const phone = activeChat.phoneE164 || activeChat.phoneRaw || '';
                        if (phone && navigator.clipboard) {
                          navigator.clipboard.writeText(phone).catch(() => {});
                          addToast('Número copiado', 'success');
                        }
                      }}
                      title="Copiar número"
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 dark:text-slate-400 hover:text-[#1877F2] transition-colors"
                    >
                      <span>{activeChat.phoneE164 || activeChat.phoneRaw}</span>
                      <Copy className="w-2.5 h-2.5 opacity-60" />
                    </button>
                  ) : (
                    <p className="text-[11px] text-slate-400">
                      {activeChat.source === 'instagram' ? 'Instagram DM' : 'Messenger'}
                    </p>
                  )}
                </div>

                {/* Tomar conversación — Modo Libre; con asignación automática solo Owner/Admin (contingencia). En móvil baja a una fila propia (order-last + w-full) para no invadir nombre/teléfono/acciones. */}
                {canShowTakeButton(activeChat, !!multiAgentConfig?.isAutoDistributionEnabled, activeMembership?.role) && (
                  <button
                    onClick={() => handleClaim(activeChat.id)}
                    disabled={isClaiming}
                    aria-label="Tomar conversación"
                    className="order-last w-full justify-center sm:order-none sm:w-auto flex items-center gap-1.5 bg-emerald-50 dark:bg-emerald-900/20 border border-emerald-200 dark:border-emerald-800 text-emerald-600 dark:text-emerald-400 px-3 py-1.5 rounded-full shrink-0 text-[10px] font-black uppercase tracking-tight hover:bg-emerald-100 dark:hover:bg-emerald-900/30 transition-colors disabled:opacity-50"
                    title="Tomar esta conversación sin asignar"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    {isClaiming ? 'Tomando...' : 'Tomar'}
                  </button>
                )}

                {/* Assign agent — solo Owner/Admin; oculto en móvil */}
                {isAdmin && (
                  <div className="hidden md:flex items-center gap-1.5 bg-slate-50/90 dark:bg-white/[0.05] border border-slate-200/80 dark:border-white/10 px-3 py-1.5 rounded-full shrink-0 hover:border-[#1877F2]/30 transition-colors">
                    <UserPlus className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <select
                      value={activeChat.advisorId || ''}
                      onChange={e => handleAssignAgent(activeChat.id, e.target.value)}
                      className="bg-transparent text-[11px] font-semibold text-slate-700 dark:text-slate-200 outline-none cursor-pointer max-w-[140px]"
                    >
                      <option value="">Sin asignar</option>
                      {team.map(m => {
                        const effectiveId = m.userId || m.id;
                        const isActive = m.status === 'active';
                        const label = `${m.name || m.email || 'Sin nombre'}${!isActive ? ` (${TEAM_STATUS_LABEL[m.status] || m.status})` : ''}`;
                        return (
                          <option key={m.id} value={effectiveId} disabled={!isActive} title={!isActive ? 'Solo se puede asignar a miembros con acceso activo' : undefined}>
                            {label}
                          </option>
                        );
                      })}
                    </select>
                  </div>
                )}

                {/* Lead Score — oculto en móvil */}
                <div
                  title="Puntaje de calificación IA (0–100)"
                  className={`hidden md:flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs font-bold shrink-0 tabular-nums ${scoreColor(activeChat.aiScore || 0)}`}
                >
                  <Zap className="w-3.5 h-3.5 fill-current" />
                  <span>{activeChat.aiScore || 0}</span>
                </div>

                {/* Window badge — oculto en móvil */}
                <div className="hidden md:block"><WhatsappWindowBanner windowInfo={windowInfo} /></div>

                {/* Action buttons */}
                <div className="flex items-center gap-0.5 sm:gap-1 shrink-0 ml-auto md:ml-0">
                  <button
                    type="button"
                    onClick={() => {
                      playModuleLaunchSound();
                      const q = activeChat.contactName || activeChat.phoneE164 || '';
                      const targetUrl = activeChat.leadId
                        ? `/crm?leadId=${encodeURIComponent(activeChat.leadId)}&search=${encodeURIComponent(q)}`
                        : `/crm?search=${encodeURIComponent(q)}`;
                      navigate(targetUrl);
                    }}
                    className="flex flex-col items-center gap-0.5 w-10 h-10 justify-center rounded-xl hover:bg-blue-50 dark:hover:bg-[#1877F2]/15 text-[#1877F2] dark:text-sky-300 transition-colors"
                    title="Ver cliente en el CRM"
                  >
                    <Users className="w-4 h-4" />
                    <span className="text-[9px] font-bold hidden sm:block">CRM</span>
                  </button>
                  <button
                    onClick={() => {
                      const phone = activeChat.phoneRaw || activeChat.phoneE164;
                      phone ? window.open(`tel:${phone}`, '_self') : addToast('Sin número válido', 'error');
                    }}
                    className="flex flex-col items-center gap-0.5 w-10 h-10 justify-center rounded-xl hover:bg-blue-50 dark:hover:bg-white/[0.06] text-[#1877F2] dark:text-sky-300 transition-colors" title="Llamar">
                    <Phone className="w-4 h-4" />
                    <span className="text-[9px] font-bold hidden sm:block">Llamar</span>
                  </button>
                  <button
                    onClick={async () => {
                      const on = !(activeChat as any).botEnabled;
                      await toggleBot(activeChat.id, on);
                      addToast(on ? '🤖 Bot activado' : '👤 Bot desactivado', 'success');
                    }}
                    className={`flex flex-col items-center gap-0.5 w-10 h-10 justify-center rounded-xl transition-colors ${
                      (activeChat as any).botEnabled ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300' : 'hover:bg-slate-100 dark:hover:bg-white/[0.06] text-slate-400'
                    }`} title="Bot IA">
                    <Bot className="w-4 h-4" />
                    <span className="text-[9px] font-bold hidden sm:block">{(activeChat as any).botEnabled ? 'Bot ON' : 'Bot OFF'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowContactPanel(v => !v)}
                    className={`hidden xl:flex flex-col items-center gap-0.5 w-10 h-10 justify-center rounded-xl transition-colors ${
                      showContactPanel
                        ? 'bg-[#1877F2]/12 text-[#1877F2] dark:text-sky-300'
                        : 'hover:bg-slate-100 dark:hover:bg-white/[0.06] text-slate-400'
                    }`}
                    title={showContactPanel ? 'Ocultar ficha del cliente' : 'Mostrar ficha del cliente'}
                  >
                    <PanelRight className="w-4 h-4" />
                    <span className="text-[9px] font-bold">Ficha</span>
                  </button>
                  <button
                    onClick={() => addToast(`${activeChat.contactName} · ${activeChat.phoneE164 || 'Sin número'}`, 'info')}
                    className="flex flex-col items-center gap-0.5 w-9 h-10 justify-center rounded-xl hover:bg-slate-100 dark:hover:bg-white/[0.06] text-slate-400 transition-colors" title="Opciones">
                    <MoreVertical className="w-4 h-4" />
                    <span className="text-[9px] font-bold hidden sm:block">Más</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Messages */}
            <div
              ref={messagesScrollRef}
              className="flex-1 overflow-y-auto overflow-x-hidden px-3 md:px-6 py-5 scrollbar-hide"
              style={{
                backgroundImage: 'radial-gradient(rgba(148, 163, 184, 0.22) 1px, transparent 1px)',
                backgroundSize: '22px 22px',
              }}
            >
              <div className="max-w-4xl mx-auto w-full space-y-3">
              {activeMessages.map((msg, idx) => {
                const prevMsg = idx > 0 ? activeMessages[idx - 1] : null;
                const showDayDivider =
                  Boolean(msg.timestamp) &&
                  (!prevMsg || !isSameCalendarDay(prevMsg.timestamp, msg.timestamp));
                const dayLabel = showDayDivider && msg.timestamp ? formatDayDividerLabel(msg.timestamp) : '';
                const friendlyError = formatFriendlySendError(msg.errorMessage);
                return (
                <div key={msg.id} className="space-y-3">
                  {dayLabel && (
                    <div className="flex justify-center py-1">
                      <span className="px-3 py-1 rounded-full bg-white/90 dark:bg-[#131D30]/90 border border-slate-200/80 dark:border-white/10 shadow-[0_2px_8px_rgba(15,23,42,0.05)] text-[10px] font-bold text-slate-500 dark:text-slate-300 uppercase tracking-wider backdrop-blur-sm">
                        {dayLabel}
                      </span>
                    </div>
                  )}
                  <div className={`flex flex-col ${msg.sender === 'advisor' ? 'items-end' : 'items-start'}`}>
                  <div className={`max-w-[85%] md:max-w-[72%] rounded-2xl px-3.5 md:px-4 py-2.5 ${
                    msg.sender === 'advisor'
                      ? 'bg-gradient-to-br from-[#e7fbe9] to-[#d6f6da] dark:from-[#065f46] dark:to-[#044e3b] border border-emerald-200/70 dark:border-emerald-700/40 text-slate-900 dark:text-white rounded-tr-md shadow-[0_2px_10px_rgba(16,185,129,0.1)]'
                      : 'bg-white dark:bg-[#152036] border border-slate-200/70 dark:border-white/[0.08] text-slate-900 dark:text-white rounded-tl-md shadow-[0_2px_10px_rgba(15,23,42,0.05)]'
                  }`}>
                    {msg.type === 'audio' ? (
                      msg.mediaUrl ? (
                        <div className="mb-1 w-full space-y-1.5">
                          <AudioMessagePlayer src={msg.mediaUrl} />
                          {msg.transcript && (
                            <p className="text-xs italic text-slate-600 dark:text-slate-300 bg-black/5 dark:bg-white/10 rounded-lg px-2.5 py-1.5">
                              📝 {msg.transcript}
                            </p>
                          )}
                        </div>
                      ) : (
                        <div className="mb-1 flex items-center gap-2 bg-slate-100 dark:bg-slate-700 rounded-xl px-3 py-2 min-w-[160px]">
                          <div className="w-7 h-7 rounded-full bg-slate-300 dark:bg-slate-600 flex items-center justify-center shrink-0">
                            <Mic className="w-3.5 h-3.5 text-slate-500" />
                          </div>
                          <div>
                            <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">Mensaje de voz</p>
                            <p className="text-[10px] text-slate-400">procesando...</p>
                          </div>
                        </div>
                      )
                    ) : msg.mediaUrl && (msg.type === 'image' || msg.text?.includes('[Imagen Enviada]')) ? (
                      <div className="mb-2 rounded-xl overflow-hidden max-h-56 border border-black/5">
                        <img src={msg.mediaUrl} alt="adjunto" className="w-full h-full object-cover cursor-pointer"
                          onClick={() => window.open(msg.mediaUrl, '_blank')} />
                      </div>
                    ) : msg.mediaUrl && (msg.type === 'video' || /\.(mp4|mov|3gp|webm)($|\?)/i.test(msg.mediaUrl) || msg.text?.includes('[Video Enviado]')) ? (
                      <div className="mb-2 rounded-xl overflow-hidden max-h-64 border border-black/5">
                        <video src={msg.mediaUrl} controls preload="metadata" className="w-full max-h-64 rounded-xl bg-black" />
                      </div>
                    ) : msg.mediaUrl ? (
                      <div className="mb-2 flex items-center gap-2 p-2.5 bg-black/5 dark:bg-white/5 rounded-xl">
                        <FileText className="w-4 h-4 text-red-500 shrink-0" />
                        <p className="text-xs font-bold flex-1 truncate">Documento adjunto</p>
                        <a href={msg.mediaUrl} target="_blank" rel="noopener noreferrer"
                          className="p-1.5 bg-white dark:bg-slate-700 rounded-lg shadow-sm">
                          <Download className="w-3.5 h-3.5 text-slate-500" />
                        </a>
                      </div>
                    ) : null}
                    {(msg.type !== 'audio' || !msg.mediaUrl) && (
                      <p className="text-sm leading-relaxed whitespace-pre-wrap break-words">
                        {msg.text?.replace(/^\[Imagen Enviada\]\n/, '').replace(/^\[Documento Enviado:.*?\]\n/, '').replace(/^\[Error al enviar.*?\]\n/, '')}
                      </p>
                    )}
                    <div className="flex justify-end items-center gap-1 mt-1.5">
                      <span className="text-[10px] opacity-40">
                        {msg.timestamp ? formatChatTimestamp(msg.timestamp) : '...'}
                      </span>
                      {/* LOOP nocturno USADITOS, Fase 5: antes esto era un
                          CheckCheck azul fijo para TODO mensaje del asesor,
                          sin mirar msg.status — un mensaje con status:'failed'
                          se veía idéntico a uno realmente entregado. Ahora
                          refleja el estado real que ya guarda el backend. */}
                      {msg.sender === 'advisor' && (
                        msg.status === 'failed' ? (
                          <AlertCircle className="w-3.5 h-3.5 text-red-500" />
                        ) : msg.status === 'read' ? (
                          <CheckCheck className="w-3.5 h-3.5 text-[#1877F2]" />
                        ) : msg.status === 'delivered' ? (
                          <CheckCheck className="w-3.5 h-3.5 opacity-40" />
                        ) : msg.status === 'sent' ? (
                          <Check className="w-3.5 h-3.5 opacity-40" />
                        ) : (
                          <Loader2 className="w-3.5 h-3.5 opacity-40 animate-spin" />
                        )
                      )}
                    </div>
                    {msg.sender === 'advisor' && msg.status === 'failed' && (
                      <div className="flex items-center gap-1.5 mt-1.5 pt-1.5 border-t border-rose-500/20 text-[10px] font-bold text-rose-600 dark:text-rose-400">
                        <span className="flex-1 min-w-0 truncate" title={msg.errorMessage}>
                          No enviado{friendlyError ? ` — ${friendlyError}` : ''}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleRetryFailedMessage(msg)}
                          disabled={retryingMsgId === msg.id}
                          className="inline-flex items-center gap-1 shrink-0 text-[#1877F2] hover:underline disabled:opacity-50"
                        >
                          {retryingMsgId === msg.id
                            ? <Loader2 className="w-3 h-3 animate-spin" />
                            : <RotateCcw className="w-3 h-3" />}
                          Reintentar
                        </button>
                      </div>
                    )}
                  </div>
                  {msg.aiCoachingTip && (
                    <div className="mt-1 flex items-center gap-1.5 px-3 py-1 bg-amber-50 dark:bg-amber-900/20 border border-amber-100 rounded-full">
                      <Sparkles className="w-3 h-3 text-amber-500" />
                      <span className="text-[9px] font-bold text-amber-700 dark:text-amber-400">{msg.aiCoachingTip}</span>
                    </div>
                  )}
                </div>
                </div>
                );
              })}
              <div ref={messagesEndRef} />
              </div>
            </div>

            {/* Tarjeta de resumen IA (cerrable, solo cuando el panel lateral no está visible) */}
            {copilotSummary && (
              <div className={`${showContactPanel ? 'xl:hidden' : ''} mx-3 md:mx-6 mb-2 p-3.5 bg-indigo-50/90 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800/50 rounded-2xl flex items-start justify-between gap-3 shrink-0 shadow-sm`}>
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-[10px] font-black text-indigo-700 dark:text-indigo-300 uppercase tracking-widest">📝 Resumen IA</span>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                      {copilotSummary.intent}
                    </span>
                  </div>
                  <p className="text-xs text-slate-700 dark:text-slate-200 leading-relaxed">{copilotSummary.summary}</p>
                  {copilotSummary.nextStep && (
                    <p className="text-[11px] font-bold text-indigo-700 dark:text-indigo-300">
                      Siguiente paso: {copilotSummary.nextStep}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setCopilotSummary(null)}
                  className="p-1 text-slate-400 hover:text-slate-600 shrink-0"
                  aria-label="Cerrar resumen"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}

            {/* AI suggested reply */}
            {(copilotSuggestion?.suggestion || activeChat.aiSuggestedReply) && !isWindowExpired && (
              <div className="px-4 md:px-5 py-2.5 bg-gradient-to-r from-sky-50/95 via-white to-indigo-50/70 dark:from-[#122038] dark:via-[#111A2E] dark:to-[#171d38] border-t border-sky-200/70 dark:border-white/[0.08] flex items-center gap-3 shrink-0">
                <div className="p-2 bg-[#1877F2]/12 rounded-xl shrink-0">
                  <Sparkles className="w-4 h-4 text-[#1877F2] dark:text-sky-300" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-[9px] font-black text-[#1877F2] dark:text-sky-300 uppercase tracking-widest mb-0.5">
                    Sugerencia IA {copilotSuggestion?.reasoning ? `· ${copilotSuggestion.reasoning}` : ''}
                  </p>
                  <p className="text-xs text-slate-700 dark:text-slate-200 italic truncate">
                    "{copilotSuggestion?.suggestion || activeChat.aiSuggestedReply}"
                  </p>
                </div>
                <button onClick={() => {
                  setInputText(copilotSuggestion?.suggestion || activeChat.aiSuggestedReply || '');
                  setCopilotSuggestion(null);
                }}
                  className="px-3.5 py-1.5 bg-[#1877F2] text-white text-[10px] font-bold rounded-full hover:bg-blue-600 shadow-sm transition-colors shrink-0">
                  Usar
                </button>
                {copilotSuggestion && (
                  <button
                    type="button"
                    onClick={() => setCopilotSuggestion(null)}
                    className="p-1 text-slate-400 hover:text-slate-600 shrink-0"
                    aria-label="Descartar sugerencia"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            )}

            {/* Input area */}
            <div className="bg-white/95 dark:bg-[#111A2E]/95 backdrop-blur-md border-t border-slate-200/70 dark:border-white/[0.07] shrink-0">
              {isWindowExpired && (
                showQuotaPanel ? (
                  <div>
                    <button
                      type="button"
                      onClick={() => setShowQuotaPanel(false)}
                      className="w-full flex items-center justify-between px-4 pt-3 text-[10px] font-black text-slate-400 uppercase tracking-widest"
                    >
                      Ocultar estado de cuotas
                      <span>▲</span>
                    </button>
                    <WhatsappUsageStats quota={activeQuota} onUpgrade={() => setShowCreditsModal(true)} />
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setShowQuotaPanel(true)}
                    className="w-full flex items-center justify-between px-4 py-2 bg-slate-50/80 dark:bg-slate-900/50 border-b border-slate-200/70 dark:border-slate-700/60 text-[10px] font-black text-slate-400 uppercase tracking-widest"
                  >
                    <span className="flex items-center gap-1.5"><Zap className="w-3 h-3 text-amber-500" /> Estado de cuotas WhatsApp</span>
                    <span>▼</span>
                  </button>
                )
              )}
              <div className="px-3 md:px-5 pt-2.5 pb-3 max-w-4xl mx-auto w-full">
                {/* Aviso EN LÍNEA (no flotante: no tapa la barra de adjuntos). */}
                {openInChromeHint && (
                  <div role="alert" data-open-in-chrome className="mb-2.5 rounded-2xl border border-amber-200 dark:border-amber-800/50 bg-amber-50 dark:bg-amber-900/20 p-3">
                    <div className="flex items-start gap-2">
                      <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                      <p className="flex-1 text-xs font-bold text-amber-800 dark:text-amber-200">
                        Para adjuntar fotos y videos, abrí SmartFlow directamente en Google Chrome.
                      </p>
                      <button type="button" onClick={() => setOpenInChromeHint(false)} aria-label="Cerrar aviso"
                        className="p-0.5 text-amber-500 hover:text-amber-700 shrink-0">
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <div className="mt-2 flex gap-2">
                      <a href={chromeIntentUrl(window.location.href)}
                        className="flex-1 text-center px-3 py-2.5 bg-[#1877F2] hover:bg-blue-600 text-white rounded-xl text-xs font-black uppercase tracking-wide">
                        Abrir en Chrome
                      </a>
                      <button type="button" onClick={copySmartflowLink}
                        className="px-3 py-2.5 bg-white dark:bg-slate-800 border border-amber-200 dark:border-amber-800/50 text-amber-700 dark:text-amber-300 rounded-xl text-xs font-bold">
                        Copiar enlace
                      </button>
                    </div>
                  </div>
                )}

                {isWindowExpired && <WhatsappWindowHint status={windowInfo.status} />}

                {/* Barra unificada luminosa: IA + acciones comerciales siempre accesibles */}
                <div className="flex items-center gap-1.5 mb-2 overflow-x-auto md:overflow-visible md:flex-wrap scrollbar-hide pb-0.5">
                  {!isWindowExpired && (
                    <button
                      type="button"
                      onClick={() => handleInboxCopilot('suggest_reply')}
                      disabled={copilotLoading !== null}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-gradient-to-r from-[#1877F2]/10 to-sky-500/10 hover:from-[#1877F2]/18 hover:to-sky-500/18 border border-[#1877F2]/25 text-[11px] font-bold text-[#1877F2] dark:text-sky-300 transition-all disabled:opacity-50 whitespace-nowrap shrink-0"
                    >
                      {copilotLoading === 'suggest' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                      Sugerir IA
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => handleInboxCopilot('summarize')}
                    disabled={copilotLoading !== null}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-indigo-500/8 hover:bg-indigo-500/15 border border-indigo-500/20 text-[11px] font-bold text-indigo-600 dark:text-indigo-300 transition-all disabled:opacity-50 whitespace-nowrap shrink-0"
                  >
                    {copilotLoading === 'summarize' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FileText className="w-3.5 h-3.5" />}
                    Resumir
                  </button>
                  {!isWindowExpired && (
                    <>
                      {/* Quick templates dropdown */}
                      <div className="relative shrink-0">
                        <button
                          type="button"
                          onClick={() => setShowQuickTemplates(v => !v)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white dark:bg-white/[0.06] hover:bg-slate-50 dark:hover:bg-white/[0.1] border border-slate-200/80 dark:border-white/10 text-[11px] font-bold text-slate-700 dark:text-slate-200 transition-all whitespace-nowrap"
                        >
                          <MessageSquare className="w-3.5 h-3.5 text-[#1877F2]" /> Plantillas
                        </button>
                        {showQuickTemplates && (
                          <div className="absolute bottom-full left-0 mb-2 w-[calc(100vw-2rem)] sm:w-72 max-w-sm bg-white dark:bg-slate-800 rounded-2xl shadow-xl border border-slate-200 dark:border-slate-700 z-30 overflow-hidden">
                            <div className="px-4 py-2.5 border-b border-slate-100 dark:border-slate-700">
                              <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Plantillas rápidas</p>
                              <p className="text-[9px] text-slate-400 mt-0.5">Se rellenan con el nombre del cliente automáticamente</p>
                            </div>
                            {[
                              { label: 'Bienvenida', text: quickTemplates.welcomeMessage },
                              { label: 'Envío de Cotización', text: quickTemplates.quoteMessage },
                              { label: 'Recordatorio de Reunión', text: quickTemplates.meetingReminder },
                              { label: 'Seguimiento', text: quickTemplates.followUpMessage },
                            ].map(({ label, text }) => {
                              const filled = text
                                .replace(/\{\{leadName\}\}/g, activeChat?.contactName?.split(' ')[0] || 'Cliente')
                                .replace(/\{\{companyName\}\}/g, company?.tradeName || company?.legalName || 'nuestra empresa')
                                .replace(/\{\{quoteNumber\}\}/g, '—')
                                .replace(/\{\{savings\}\}/g, '—');
                              return (
                                <button
                                  key={label}
                                  type="button"
                                  onClick={() => { setInputText(filled); setShowQuickTemplates(false); }}
                                  className="w-full text-left px-4 py-3 hover:bg-slate-50 dark:hover:bg-slate-700/60 transition-colors border-b border-slate-100 dark:border-slate-700 last:border-0 group"
                                >
                                  <p className="text-[11px] font-bold text-slate-700 dark:text-white group-hover:text-[#1877F2] transition-colors">{label}</p>
                                  <p className="text-[10px] text-slate-400 mt-0.5 line-clamp-2 leading-relaxed">{filled}</p>
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => setShowCatalogDrawer(true)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white dark:bg-white/[0.06] hover:bg-slate-50 dark:hover:bg-white/[0.1] border border-slate-200/80 dark:border-white/10 text-[11px] font-bold text-slate-700 dark:text-slate-200 transition-all whitespace-nowrap shrink-0"
                      >
                        <Package className="w-3.5 h-3.5 text-sky-500" /> Catálogo
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowPaymentModal(true)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-600 hover:to-teal-600 active:scale-[0.98] text-[11px] font-bold text-white shadow-[0_2px_10px_rgba(16,185,129,0.28)] transition-all whitespace-nowrap shrink-0"
                      >
                        <CreditCard className="w-3.5 h-3.5" /> Cobrar
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (canOpenQuotesModule) { navigate('/cotizaciones'); return; }
                          const plantilla = (quickTemplates?.quoteMessage || '').replace(/{{quoteNumber}}/g, '—');
                          setInputText(prev => prev ? `${prev}\n${plantilla}` : plantilla);
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white dark:bg-white/[0.06] hover:bg-slate-50 dark:hover:bg-white/[0.1] border border-slate-200/80 dark:border-white/10 text-[11px] font-bold text-slate-700 dark:text-slate-200 transition-all whitespace-nowrap shrink-0"
                      >
                        <FileText className="w-3.5 h-3.5 text-slate-400" /> Cotizar
                      </button>
                    </>
                  )}
                </div>

                {isWindowExpired ? (
                  <div className="flex flex-col md:flex-row gap-2.5">
                    <div className="flex-1 flex items-center gap-3 px-4 py-3 bg-red-50 dark:bg-red-900/10 border border-red-200 dark:border-red-800/40 rounded-2xl text-red-600">
                      <AlertCircle className="w-4 h-4 shrink-0" />
                      <div>
                        <p className="text-xs font-bold">Ventana libre vencida</p>
                        <p className="text-[10px] opacity-70">Reactivá con una plantilla aprobada.</p>
                      </div>
                    </div>
                    <button onClick={() => setShowTemplateSelector(true)}
                      className="px-6 py-3 bg-[#10B981] hover:bg-emerald-600 text-white font-black text-xs rounded-2xl flex items-center gap-2 transition-colors">
                      <LayoutTemplate className="w-4 h-4" /> Reactivar chat
                    </button>
                  </div>
                ) : (
                  <form onSubmit={handleSendMessage}>
                    {/* Previews múltiples (Adjuntar/Galería/Foto/Video) — preview local instantánea,
                        cada ítem muestra su propio estado de subida y se puede quitar individualmente.
                        Scroll horizontal encapsulado a esta franja, nunca a la página. */}
                    {mediaNotices.map(n => (
                      <div key={n.id} role="alert" className="flex items-start gap-2 p-3 mb-2 rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/30">
                        <AlertCircle className="w-4 h-4 text-red-500 shrink-0 mt-0.5" />
                        <div className="flex-1 min-w-0">
                          <p className="text-xs font-bold text-red-700 dark:text-red-300">{n.title}</p>
                          <p className="text-xs text-red-700/90 dark:text-red-300/90 mt-0.5">{n.detail}</p>
                        </div>
                        <button type="button" onClick={() => setMediaNotices(prev => prev.filter(x => x.id !== n.id))} aria-label="Cerrar aviso" title="Cerrar"
                          className="shrink-0 p-1 text-red-400 hover:text-red-600 rounded-lg transition-colors">
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                    {pendingMedia.length > 0 && (
                      <div className="flex items-center gap-2 mb-1 overflow-x-auto pb-1 -mx-1 px-1">
                        {pendingMedia.map(item => (
                          <div key={item.id} className="relative shrink-0 w-16 h-16 rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-900">
                            {item.kind === 'image' ? (
                              <img src={item.localPreviewUrl} alt="" className="w-full h-full object-cover" />
                            ) : item.kind === 'video' ? (
                              <video src={item.localPreviewUrl} muted className="w-full h-full object-cover" />
                            ) : item.kind === 'audio' ? (
                              <div className="w-full h-full flex items-center justify-center"><Mic className="w-5 h-5 text-slate-400" /></div>
                            ) : (
                              <div className="w-full h-full flex items-center justify-center"><FileText className="w-5 h-5 text-slate-400" /></div>
                            )}
                            {item.status === 'uploading' && (
                              <div className="absolute inset-0 bg-black/45 flex flex-col items-center justify-center gap-0.5">
                                <Loader2 className="w-4 h-4 text-white animate-spin" />
                                <span className="text-[10px] font-bold text-white tabular-nums">{item.progress}%</span>
                                <div className="absolute bottom-0 left-0 h-1 bg-white/90" style={{ width: `${item.progress}%` }} />
                              </div>
                            )}
                            {item.status === 'sending' && (
                              <div className="absolute inset-0 bg-black/45 flex items-center justify-center">
                                <Loader2 className="w-4 h-4 text-white animate-spin" />
                              </div>
                            )}
                            {item.status === 'sent' && (
                              <div className="absolute inset-0 bg-emerald-500/60 flex items-center justify-center">
                                <Check className="w-4 h-4 text-white" />
                              </div>
                            )}
                            {item.status === 'error' && (
                              <div className="absolute inset-0 bg-red-500/70 flex items-center justify-center">
                                <AlertCircle className="w-4 h-4 text-white" />
                              </div>
                            )}
                            <button type="button" onClick={() => removePendingMedia(item.id)} title="Quitar"
                              className="absolute top-0.5 right-0.5 w-4 h-4 bg-black/60 hover:bg-black/80 rounded-full flex items-center justify-center transition-colors">
                              <X className="w-2.5 h-2.5 text-white" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                    {(() => {
                      const line = statusLine(pendingMedia);
                      return line ? (
                        <p aria-live="polite" className={`text-[11px] font-semibold mb-2 ${line.tone === 'error' ? 'text-red-600 dark:text-red-400' : 'text-slate-500 dark:text-slate-400'}`}>{line.text}</p>
                      ) : null;
                    })()}
                    {mediaUrl && (
                      <div className="flex items-center gap-2.5 p-2.5 bg-blue-50 dark:bg-blue-950/30 border border-blue-100 dark:border-blue-900 rounded-xl mb-2 relative max-w-sm">
                        {/\.(jpg|jpeg|png|webp|gif)($|\?)/i.test(mediaUrl) ? (
                          <div className="w-10 h-10 rounded-lg overflow-hidden shrink-0"><img src={mediaUrl} alt="" className="w-full h-full object-cover" /></div>
                        ) : /\.(ogg|mp3|m4a|aac|wav|opus|audio)($|\?)/i.test(mediaUrl) || (mediaFilename && /\.(ogg|mp3|m4a|aac|wav|opus)$/i.test(mediaFilename)) ? (
                          <div className="w-10 h-10 rounded-lg bg-emerald-100 flex items-center justify-center shrink-0"><Mic className="w-5 h-5 text-emerald-600" /></div>
                        ) : (
                          <div className="w-10 h-10 rounded-lg bg-red-100 flex items-center justify-center shrink-0"><FileText className="w-5 h-5 text-red-500" /></div>
                        )}
                        <p className="text-xs font-bold text-slate-700 flex-1 truncate">{mediaFilename || 'Archivo adjunto'}</p>
                        <button type="button" onClick={() => { setMediaUrl(null); setMediaFilename(null); }}
                          className="p-1 text-slate-400 hover:text-red-500 rounded-lg transition-colors">
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                    {/* capture="environment" abre la camara directo en celular, no la galeria.
                        accept mezclado "image/*,video/*" no abre la camara en varios navegadores
                        de Android — un solo tipo por input es lo confiable. Sin "multiple": una
                        captura de cámara siempre es una sola foto/video por naturaleza. */}
                    <div className="flex items-center gap-2 rounded-2xl bg-white dark:bg-[#131D30] border border-slate-200/90 dark:border-white/10 shadow-[0_6px_24px_rgba(15,23,42,0.06)] focus-within:border-[#1877F2]/50 focus-within:shadow-[0_6px_28px_rgba(24,119,242,0.12)] px-2.5 py-2 transition-all">
                      {/* CLIP — fotos y videos. El input transparente ES la superficie
                          que se toca (ver FileTapTarget): sin label ni click programático
                          de por medio. accept="image/*,video/*" sin capture, para pedir
                          el selector de medios y no la cámara. */}
                      <FileTapTarget
                        diag="CLIP"
                        control="clip"
                        inputKind="gallery"
                        accept="image/*,video/*"
                        multiple
                        title="Fotos y videos"
                        onFiles={files => handleFilesSelected(files, 'GALLERY')}
                        onFastCancel={warnPickerBlocked}
                        className={`w-9 h-9 shrink-0 ${isRecording ? 'hidden' : ''}`}>
                        <span className="w-9 h-9 flex items-center justify-center bg-slate-100 dark:bg-slate-700 text-slate-500 rounded-xl pointer-events-none">
                          <Paperclip className="w-4 h-4" />
                        </span>
                      </FileTapTarget>
                      {/* CÁMARA — un icono con dos opciones: Tomar foto y Grabar video,
                          cada una con su propio input capture="environment" que el dedo
                          toca directamente.

                          El menú queda SIEMPRE MONTADO y se oculta con CSS, y se cierra
                          recién cuando el input avisa que terminó (change o cancel), nunca
                          con focus/blur: en Android el foco vuelve ANTES de que llegue el
                          archivo. Antes el menú se desmontaba con ese foco y la foto o el
                          video se perdían sin ningún evento (reproducido en el QA local). */}
                      <div data-media-control="camera" className={`relative shrink-0 ${isRecording ? 'hidden' : ''}`}>
                        <button type="button" onClick={() => { mediaUi('CAMERA_MENU_TAP'); setShowCameraChoice(v => !v); }}
                          title="Cámara"
                          className="w-9 h-9 flex items-center justify-center bg-slate-100 dark:bg-slate-700 hover:bg-slate-200 dark:hover:bg-slate-600 text-slate-500 rounded-xl transition-colors disabled:opacity-40">
                          <Camera className="w-4 h-4" />
                        </button>
                          <div
                            data-camera-menu={showCameraChoice ? 'abierto' : 'cerrado'}
                            className={`absolute bottom-full left-0 mb-2 w-40 bg-white dark:bg-slate-800 rounded-2xl shadow-xl border border-slate-200 dark:border-slate-700 z-30 overflow-hidden ${showCameraChoice ? '' : 'hidden'}`}>
                            <FileTapTarget
                              diag="PHOTO"
                              control="photo"
                              inputKind="photo"
                              accept="image/*"
                              capture="environment"
                              title="Tomar foto"
                              onFiles={files => handleFilesSelected(files, 'PHOTO')}
                              onSettled={() => setShowCameraChoice(false)}
                              onFastCancel={warnPickerBlocked}>
                              <span className="w-full px-4 py-3 text-xs font-bold text-slate-600 dark:text-slate-300 flex items-center gap-2 pointer-events-none">
                                <Camera className="w-3.5 h-3.5" /> Tomar foto
                              </span>
                            </FileTapTarget>
                            {/* Grabador propio (VideoRecorderModal) desactivado: en Android el MP4
                                del MediaRecorder sale sin duración válida (preview negro, 0:00).
                                Se usa la cámara nativa del teléfono, igual que para la foto. */}
                            {liveVideoSupport.supported && !liveVideoDisabled ? (
                              <button type="button"
                                title="Grabar video"
                                data-media-control="live-video"
                                onClick={() => { mediaUi('LIVE_VIDEO_OPEN', { mime: liveVideoSupport.mime.chosen }); setShowCameraChoice(false); setLiveVideoOpen(true); }}
                                className="w-full border-t border-slate-100 dark:border-slate-700 px-4 py-3 text-xs font-bold text-slate-600 dark:text-slate-300 flex items-center gap-2 text-left">
                                <Play className="w-3.5 h-3.5" /> Grabar video
                              </button>
                            ) : (
                              <>
                            <FileTapTarget
                              diag="VIDEO"
                              control="video"
                              inputKind="video"
                              accept="video/*"
                              capture="environment"
                              title="Grabar video"
                              onFiles={files => {
                                Array.from(files).forEach(f => debugAttach('VIDEO_NATIVE_CHANGE', {
                                  name: f.name, type: f.type, size: f.size, sizeMB: +(f.size / 1048576).toFixed(2),
                                }));
                                return handleFilesSelected(files, 'VIDEO');
                              }}
                              onSettled={() => setShowCameraChoice(false)}
                              onFastCancel={warnPickerBlocked}
                              className="border-t border-slate-100 dark:border-slate-700">
                              <span className="w-full px-4 py-3 text-xs font-bold text-slate-600 dark:text-slate-300 flex items-center gap-2 pointer-events-none">
                                <Play className="w-3.5 h-3.5" /> Grabar video
                              </span>
                            </FileTapTarget>
                              </>
                            )}
                          </div>
                      </div>

                      {/* Área central: texto (reposo) · grabando */}
                      <div className="flex-1 min-w-0">
                        {isRecording ? (
                          <div className="flex items-center gap-2 bg-rose-50 dark:bg-rose-950/30 border border-rose-100 dark:border-rose-900 rounded-2xl pl-2 pr-3 py-1.5">
                            <button type="button" onClick={cancelRecording} title="Cancelar" disabled={isUploading}
                              className="w-9 h-9 flex items-center justify-center text-slate-400 hover:text-rose-500 transition-colors shrink-0 disabled:opacity-40">
                              <Trash2 className="w-4 h-4" />
                            </button>
                            <span className="w-2.5 h-2.5 rounded-full bg-rose-500 animate-pulse shrink-0" />
                            <span className="text-sm font-bold text-rose-600 tabular-nums flex-1">
                              {String(Math.floor(recordSeconds / 60)).padStart(2, '0')}:{String(recordSeconds % 60).padStart(2, '0')}
                            </span>
                            <span className="text-xs font-semibold text-rose-500/70 truncate">Tocá enviar para mandar</span>
                          </div>
                        ) : (
                          <textarea
                            value={inputText}
                            onChange={e => setInputText(e.target.value)}
                            onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSendMessage(e); } }}
                            placeholder="Escribí un mensaje..."
                            rows={1}
                            className="w-full bg-transparent px-2.5 py-2 text-sm text-slate-800 dark:text-slate-100 placeholder:text-slate-400 outline-none resize-none"
                          />
                        )}
                      </div>

                      {/* Mic/Enviar unificado: en reposo muestra Mic (tap inicia), grabando
                          cambia AL INSTANTE a Enviar (mismo botón, tap detiene y envía directo,
                          sin preview intermedio) — Cancelar arriba es la acción secundaria. */}
                      <button type="button"
                        onClick={handleMicTap}
                        disabled={isUploading}
                        title={isUploading ? 'Enviando…' : isRecording ? 'Enviar nota de voz' : 'Tocá para grabar'}
                        className={`flex items-center justify-center rounded-2xl transition-all shrink-0 disabled:opacity-40 ${isRecording ? 'w-12 h-12 bg-emerald-500 text-white scale-110 shadow-lg shadow-emerald-500/30' : 'w-9 h-9 bg-slate-100 dark:bg-slate-700 text-slate-500 hover:text-emerald-600 hover:bg-emerald-100 dark:hover:bg-emerald-900/20'}`}>
                        {isUploading ? <Loader2 className="w-4 h-4 animate-spin" /> : isRecording ? <Send className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                      </button>

                      {/* Enviar texto (solo en reposo — mientras graba, el botón de arriba ya es Enviar) */}
                      {!isRecording && (
                        <button type="submit"
                          disabled={(!inputText.trim() && !mediaUrl && pendingMedia.length === 0) || isSending || isMediaBusy(pendingMedia)}
                          title={isMediaBusy(pendingMedia) ? 'Esperando a que terminen de subir los adjuntos…' : undefined}
                          className="w-10 h-10 flex items-center justify-center bg-gradient-to-br from-[#1877F2] to-sky-500 hover:from-blue-600 hover:to-sky-600 text-white rounded-xl shadow-[0_4px_14px_rgba(24,119,242,0.35)] disabled:opacity-35 disabled:shadow-none transition-all shrink-0">
                          {isSending || isMediaBusy(pendingMedia) ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                        </button>
                      )}
                    </div>
                  </form>
                )}
              </div>
            </div>
          </>
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center text-slate-400 p-12">
            <div className="max-w-sm w-full rounded-3xl bg-white/85 dark:bg-[#111A2E]/85 backdrop-blur-md border border-slate-200/70 dark:border-white/[0.08] shadow-[0_12px_40px_rgba(15,23,42,0.06)] p-8 text-center">
              <div className="w-16 h-16 bg-gradient-to-br from-[#1877F2] to-sky-400 rounded-2xl flex items-center justify-center mx-auto mb-5 shadow-[0_8px_24px_rgba(24,119,242,0.28)]">
                <MessageSquareText className="w-8 h-8 text-white" />
              </div>
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-white mb-1.5">Bandeja de entrada</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                Seleccioná una conversación para responder, consultar la ficha del cliente y usar el copiloto IA.
              </p>
              <button
                type="button"
                onClick={() => {
                  playModuleLaunchSound();
                  navigate('/crm');
                }}
                className="sf-pill-btn mt-6 inline-flex items-center gap-2 px-5 py-2.5 bg-[#1877F2] hover:bg-blue-600 text-white text-xs font-bold shadow-sm"
              >
                <Users className="w-3.5 h-3.5" />
                Ir al CRM
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Ficha del cliente (panel derecho contextual en escritorio ancho) */}
      {activeChat && showContactPanel && (
        <ContactContextPanel
          conversation={activeChat}
          lead={leads.find(l => l.id === activeChat.leadId)}
          advisorName={
            activeChat.advisorId
              ? team.find(m => (m.userId || m.id) === activeChat.advisorId)?.name || 'Agente'
              : undefined
          }
          windowInfo={windowInfo}
          copilotSummary={copilotSummary}
          copilotLoading={copilotLoading}
          onClose={() => setShowContactPanel(false)}
          onOpenCrm={() => {
            playModuleLaunchSound();
            const q = activeChat.contactName || activeChat.phoneE164 || '';
            const targetUrl = activeChat.leadId
              ? `/crm?leadId=${encodeURIComponent(activeChat.leadId)}&search=${encodeURIComponent(q)}`
              : `/crm?search=${encodeURIComponent(q)}`;
            navigate(targetUrl);
          }}
          onCall={() => {
            const phone = activeChat.phoneRaw || activeChat.phoneE164;
            phone ? window.open(`tel:${phone}`, '_self') : addToast('Sin número válido', 'error');
          }}
          onToggleBot={async () => {
            const on = !(activeChat as any).botEnabled;
            await toggleBot(activeChat.id, on);
            addToast(on ? '🤖 Bot activado' : '👤 Bot desactivado', 'success');
          }}
          onOpenPayment={() => setShowPaymentModal(true)}
          onOpenCatalog={() => setShowCatalogDrawer(true)}
          onOpenTemplates={() => setShowTemplateSelector(true)}
          onSummarize={() => handleInboxCopilot('summarize')}
          onCopyPhone={() => {
            const phone = activeChat.phoneE164 || activeChat.phoneRaw || '';
            if (phone && navigator.clipboard) {
              navigator.clipboard.writeText(phone).catch(() => {});
              addToast('Número copiado', 'success');
            }
          }}
        />
      )}

      {/* Modals */}
      {showTemplateSelector && activeChat && (
        <TemplateSelector templates={whatsappTemplates} contactName={activeChat.contactName}
          onSend={handleSendTemplate} onClose={() => setShowTemplateSelector(false)} />
      )}
      {showCreditsModal && <TemplateCreditsModal onClose={() => setShowCreditsModal(false)} />}
      {showPaymentModal && activeChat && (
        <CreatePaymentLinkModal
          initialCustomerName={activeChat.contactName} conversationId={activeChat.id}
          onClose={() => { setShowPaymentModal(false); setSelectedCatalogItemForPayment(null); }}
          initialConcept={selectedCatalogItemForPayment?.name || ''}
          initialAmount={selectedCatalogItemForPayment?.rate || ''}
          initialCurrency={selectedCatalogItemForPayment?.currency}
        />
      )}
      {showConnectionModal && activeMembership?.tenantId && (
        <WhatsappConnectionModal
          onClose={() => setShowConnectionModal(false)}
          tenantId={activeMembership.tenantId}
        />
      )}
      {/* Catalog Drawer */}
      {showCatalogDrawer && (
        <div className="fixed inset-y-0 right-0 z-50 w-full max-w-sm bg-white dark:bg-slate-800 shadow-2xl border-l border-slate-200 dark:border-slate-700 flex flex-col">
          <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-700 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="p-2 bg-[#1877F2]/10 rounded-xl">
                <Package className="w-4 h-4 text-[#1877F2]" />
              </div>
              <div>
                <h3 className="text-sm font-black text-slate-900 dark:text-white">Catálogo</h3>
                <p className="text-[10px] text-slate-400">Insertá productos en el chat</p>
              </div>
            </div>
            <button onClick={() => setShowCatalogDrawer(false)}
              className="p-2 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-xl text-slate-400 transition-colors">
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-700">
              <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-300" />
              <input type="text" placeholder="Buscar producto..." value={catalogSearch}
                onChange={e => setCatalogSearch(e.target.value)}
                className="w-full pl-9 pr-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs outline-none focus:border-[#1877F2]/50 transition-colors" />
            </div>
          </div>
          <div className="flex-1 overflow-y-auto p-4 space-y-3 scrollbar-hide">
            {catalogItems
              .filter(i => i.name.toLowerCase().includes(catalogSearch.toLowerCase()) || i.description?.toLowerCase().includes(catalogSearch.toLowerCase()))
              .map(item => {
                const img = item.imageUrl || (item.images?.[0] || null);
                return (
                  <div key={item.id} className="p-3 bg-slate-50 dark:bg-slate-900/40 border border-slate-100 dark:border-slate-700 rounded-2xl flex gap-3 hover:border-[#1877F2]/30 transition-all">
                    {img ? (
                      <img src={img} alt={item.name} className="w-14 h-14 rounded-xl object-cover shrink-0 border border-black/5" />
                    ) : (
                      <div className="w-14 h-14 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center shrink-0">
                        <Package className="w-5 h-5 text-slate-300" />
                      </div>
                    )}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-1 mb-0.5">
                        <h4 className="text-xs font-black text-slate-900 dark:text-white truncate">{item.name}</h4>
                        <span className="text-xs font-black text-[#1877F2] shrink-0">
                          {item.currency === 'CRC' ? '₡' : '$'}{item.rate.toLocaleString()}
                        </span>
                      </div>
                      <p className="text-[10px] text-slate-400 line-clamp-2">{item.description || 'Sin descripción'}</p>
                      <div className="flex gap-2 mt-2">
                        <button onClick={() => {
                          setInputText(`🛍️ *${item.name}*\n\n${item.description || ''}\n\n💵 *Precio:* ${item.currency || 'USD'} ${item.rate.toLocaleString()}`);
                          if (img) { setMediaUrl(img); setMediaFilename(`${item.name}.png`); }
                          setShowCatalogDrawer(false);
                          addToast('Producto listo en el editor', 'success');
                        }} className="flex-1 py-1.5 bg-[#1877F2] hover:bg-blue-600 text-white rounded-lg text-[9px] font-black uppercase transition-colors">
                          Insertar
                        </button>
                        <button onClick={() => { setSelectedCatalogItemForPayment(item); setShowPaymentModal(true); }}
                          className="px-2.5 bg-emerald-500 hover:bg-emerald-600 text-white rounded-lg transition-colors flex items-center">
                          <CreditCard className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            {catalogItems.length === 0 && (
              <div className="text-center py-10">
                <Package className="w-8 h-8 text-slate-200 mx-auto mb-2" />
                <p className="text-xs text-slate-400 mb-2">Catálogo vacío</p>
                {/* Cargar productos es del Owner/Admin: al asesor este botón lo
                    mandaba a /catalogo, que para él es "Acceso restringido". */}
                {canOpenQuotesModule ? (
                  <button onClick={() => { setShowCatalogDrawer(false); navigate('/catalogo'); }}
                    className="text-xs font-bold text-[#1877F2] hover:underline">
                    Agregar productos
                  </button>
                ) : (
                  <p className="text-[10px] text-slate-400">Pedile a tu administrador que cargue los productos.</p>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
