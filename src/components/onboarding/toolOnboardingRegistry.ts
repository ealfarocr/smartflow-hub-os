import type { AIAgentConfig, MultiAgentConfig } from '@/types';

export interface ToolOnboardingStep {
  id: string;
  title: string;
  description: string;
  tip: string;
  ctaLabel?: string;
  ctaRoute?: string;
}

export interface ToolOnboardingGuide {
  id: string;
  route: string;
  title: string;
  subtitle: string;
  steps: ToolOnboardingStep[];
}

export interface ToolLiveSnapshot {
  aiAgentConfig?: Partial<AIAgentConfig> | null;
  multiAgentConfig?: Partial<MultiAgentConfig> | null;
  company?: {
    legalName?: string;
    tradeName?: string;
    phone?: string;
    email?: string;
    physicalAddress?: string;
    website?: string;
  } | null;
  branding?: {
    logoUrl?: string;
    primaryColor?: string;
  } | null;
  paypalEmail?: string;
  hasWhatsapp?: boolean;
}

export interface ToolOnboardingProgress {
  percent: number;
  completedCount: number;
  totalCount: number;
  isComplete: boolean;
  stepDoneMap: Record<string, boolean>;
}

export const TOOL_ONBOARDING_GUIDES: ToolOnboardingGuide[] = [
  {
    id: 'ai-agent',
    route: '/ai-agent',
    title: 'Mi Agente IA',
    subtitle: 'Configúralo paso a paso sin escribir prompts técnicos.',
    steps: [
      {
        id: 'tone_info',
        title: 'Define personalidad e información',
        description: 'Elige cómo habla tu asistente y escribe qué vendes, precios y horarios.',
        tip: 'Usa el Asistente rápido de 3 preguntas si no sabes qué escribir.',
      },
      {
        id: 'sources_web',
        title: 'Sube PDFs, precios o tu página web',
        description: 'Agrega folletos, listas de precios o la URL oficial de tu negocio.',
        tip: 'El buscador inteligente lee documentos grandes sin cortar el final.',
      },
      {
        id: 'guard_schedule',
        title: 'Activa Modo Guardia 24/7',
        description: 'Configura tu horario laboral y feriados para que la IA venda noches y fines de semana.',
        tip: 'Si un asesor responde manualmente, la IA le cede el control.',
      },
      {
        id: 'shield_audit',
        title: 'Verifica el Doble Escudo',
        description: 'Corre la Prueba de Fuego para confirmar que nunca inventará precios ni promos.',
        tip: 'Cualquier dato fuera de tus documentos se bloquea antes de salir.',
      },
    ],
  },
  {
    id: 'conversaciones',
    route: '/conversaciones',
    title: 'WhatsApp Coexistente',
    subtitle: 'Atiende a tus clientes desde la web o tu celular sin perder historial.',
    steps: [
      {
        id: 'connect_wa',
        title: 'Conecta tu número de WhatsApp',
        description: 'Vincula tu WhatsApp Business con el botón oficial de 1 clic.',
        tip: 'Puedes seguir usando la app en tu teléfono al mismo tiempo.',
        ctaLabel: 'Ir a Integraciones',
        ctaRoute: '/integraciones',
      },
      {
        id: 'open_shift',
        title: 'Abre tu turno (“Trabajando”)',
        description: 'Arriba a la derecha cambia tu estado a Trabajando para recibir o tomar chats.',
        tip: 'Así el equipo sabe en vivo quién está atendiendo clientes.',
      },
      {
        id: 'crm_link',
        title: 'Pasa leads al CRM en 1 clic',
        description: 'Usa el botón CRM dentro del chat para ver o mover el negocio de etapa.',
        tip: 'Cada mensaje queda sincronizado con el embudo comercial.',
        ctaLabel: 'Abrir CRM',
        ctaRoute: '/crm',
      },
    ],
  },
  {
    id: 'multi-agent',
    route: '/multi-agent',
    title: 'Multi-Agente',
    subtitle: 'Reparte los mensajes entre tu equipo de forma justa y automática.',
    steps: [
      {
        id: 'add_team',
        title: 'Agrega a tus asesores',
        description: 'Invita a un vendedor nuevo o elige miembros ya creados en tu equipo.',
        tip: 'Los invitados quedan incluidos en la lista automáticamente.',
      },
      {
        id: 'choose_mode',
        title: 'Elige Modo Libre o Automático',
        description: 'En Libre cualquiera toma chats; en Automático se turnan (Round-Robin).',
        tip: 'Recomendamos Automático cuando entran muchos mensajes al día.',
      },
      {
        id: 'shift_check',
        title: 'Pide a todos iniciar turno',
        description: 'Solo los asesores marcados como “● En turno” reciben conversaciones nuevas.',
        tip: 'Revisa el contador superior “X en turno” antes de lanzar campañas.',
      },
    ],
  },
  {
    id: 'crm',
    route: '/crm',
    title: 'CRM de Ventas',
    subtitle: 'Controla tus prospectos, seguimientos y cierres en un solo lugar.',
    steps: [
      {
        id: 'add_or_sync_lead',
        title: 'Crea o recibe tu primer lead',
        description: 'Los chats de WhatsApp entran solos o puedes agregar un cliente manualmente.',
        tip: 'Puedes alternar entre vista Embudo y vista Lista cuando quieras.',
      },
      {
        id: 'move_stage',
        title: 'Mueve el cliente de etapa',
        description: 'Arrastra la tarjeta a Seguimiento, Visita o Venta para medir tus ingresos.',
        tip: 'El panel superior calcula automáticamente el valor de tu embudo.',
      },
      {
        id: 'export_filters',
        title: 'Usa filtros rápidos y exportación',
        description: 'Filtra clientes calientes o sin respuesta (+24h) y exporta a CSV en 1 clic.',
        tip: 'Haz clic en cualquier tarjeta para abrir su ficha detallada lateral.',
      },
    ],
  },
  {
    id: 'auditoria',
    route: '/auditoria',
    title: 'Auditor IA',
    subtitle: 'Detecta objeciones, chats fríos y oportunidades de venta perdidas.',
    steps: [
      {
        id: 'run_audit',
        title: 'Ejecuta tu primera auditoría IA',
        description: 'Pulsa “Auditar con IA” para analizar tus conversaciones más recientes.',
        tip: 'También detecta clientes que escribieron y nadie les respondió.',
      },
      {
        id: 'review_advisors',
        title: 'Revisa el desempeño por asesor',
        description: 'Compara cierres, chats activos y puntaje sin perder ningún lead.',
        tip: 'Usa los consejos automáticos en tu reunión semanal de ventas.',
      },
      {
        id: 'rescue_leads',
        title: 'Rescata oportunidades perdidas',
        description: 'Copia los mensajes sugeridos para retomar prospectos que se enfriaron.',
        tip: 'Un seguimiento a tiempo suele recuperar entre 15% y 30% de ventas.',
      },
    ],
  },
  {
    id: 'catalogo',
    route: '/catalogo',
    title: 'Catálogo Digital',
    subtitle: 'Carga tus productos y precios reales para el Agente IA y cotizaciones.',
    steps: [
      {
        id: 'create_item',
        title: 'Crea tu primer producto o servicio',
        description: 'Agrega nombre, precio, moneda y una descripción clara y corta.',
        tip: 'El Agente IA lee automáticamente tu catálogo oficial.',
      },
      {
        id: 'add_media',
        title: 'Sube foto o categoría',
        description: 'Ordena por categorías para encontrar y compartir todo más rápido.',
        tip: 'Así tus vendedores no cometen errores de precio al cotizar.',
      },
      {
        id: 'verify_prices',
        title: 'Mantén precios al día',
        description: 'Si cambia un precio, edítalo aquí y quedará actualizado en todo SmartFlow.',
        tip: 'También puedes desactivar productos agotados sin borrarlos.',
      },
    ],
  },
  {
    id: 'agenda',
    route: '/agenda',
    title: 'Agenda Inteligente',
    subtitle: 'Organiza citas, llamadas y visitas sin cruces de horario.',
    steps: [
      {
        id: 'first_event',
        title: 'Crea tu primera cita o visita',
        description: 'Elige fecha, hora y cliente para reservar el espacio en tu calendario.',
        tip: 'El Agente IA consulta esta agenda antes de confirmar citas.',
      },
      {
        id: 'link_lead',
        title: 'Vincula la cita con un lead',
        description: 'Asocia cada reunión a su ficha para tener todo el contexto comercial.',
        tip: 'Así sabes de dónde vino cada cita agendada.',
      },
      {
        id: 'review_week',
        title: 'Revisa tus bloques disponibles',
        description: 'Marca ocupaciones personales o festivos para evitar reservas dobles.',
        tip: 'Combínala con Modo Guardia 24/7 para agendar fines de semana.',
      },
    ],
  },
  {
    id: 'pagos',
    route: '/pagos',
    title: 'Links de Pago',
    subtitle: 'Cobra por WhatsApp con enlaces seguros en segundos.',
    steps: [
      {
        id: 'paypal_config',
        title: 'Configura tu correo de cobro',
        description: 'Asegúrate de tener tu cuenta PayPal registrada en Configuración.',
        tip: 'El Agente IA solo genera links cuando tienes esta opción activa.',
        ctaLabel: 'Ir a Configuración',
        ctaRoute: '/configuracion',
      },
      {
        id: 'create_link',
        title: 'Genera tu primer link de pago',
        description: 'Define concepto, monto y moneda y compártelo directo por WhatsApp.',
        tip: 'Cada enlace muestra su estado: pendiente o pagado.',
      },
      {
        id: 'track_status',
        title: 'Confirma y actualiza el CRM',
        description: 'Cuando recibas el pago, marca la venta como ganada en el embudo.',
        tip: 'Tendrás tu historial ordenado de ingresos por link.',
      },
    ],
  },
  {
    id: 'cotizaciones',
    route: '/cotizaciones',
    title: 'Cotizaciones PDF',
    subtitle: 'Envía propuestas profesionales con tu marca en menos de 1 minuto.',
    steps: [
      {
        id: 'brand_ready',
        title: 'Verifica tu logo y datos fiscales',
        description: 'Revisa que tu nombre comercial y logo aparezcan en el encabezado.',
        tip: 'Se aplican automáticamente a todas tus cotizaciones.',
        ctaLabel: 'Revisar Ajustes',
        ctaRoute: '/configuracion',
      },
      {
        id: 'add_items',
        title: 'Arma tu primera cotización',
        description: 'Selecciona cliente y agrega productos o servicios desde tu Catálogo.',
        tip: 'El sistema calcula impuestos y totales automáticamente.',
      },
      {
        id: 'share_pdf',
        title: 'Descarga y envía el PDF',
        description: 'Comparte la propuesta por WhatsApp o correo con 1 clic.',
        tip: 'Anota la vigencia para generar cierre oportuno.',
      },
    ],
  },
  {
    id: 'integraciones',
    route: '/integraciones',
    title: 'Integraciones',
    subtitle: 'Conecta tus canales oficiales de mensajería en minutos.',
    steps: [
      {
        id: 'wa_official',
        title: 'Conecta WhatsApp Coexistente',
        description: 'Pulsa el botón oficial de Meta para enlazar tu número de negocio.',
        tip: 'Tu app de WhatsApp Business seguirá funcionando normal.',
      },
      {
        id: 'test_message',
        title: 'Envía un mensaje de prueba',
        description: 'Escríbete desde otro teléfono y confirma que entre en WhatsApp del Hub.',
        tip: 'Si el estado marca verde, la conexión quedó lista.',
      },
      {
        id: 'meta_channels',
        title: 'Conecta Facebook o Instagram (opcional)',
        description: 'Centraliza todos tus mensajes en una sola bandeja con IA.',
        tip: 'Todos usan la misma base de conocimiento de tu Agente IA.',
      },
    ],
  },
  {
    id: 'usuarios',
    route: '/usuarios',
    title: 'Equipo y Accesos',
    subtitle: 'Invita vendedores, define roles y controla quién ve cada módulo.',
    steps: [
      {
        id: 'invite_member',
        title: 'Invita a tu primer colaborador',
        description: 'Registra su nombre, correo y rol (Admin o Asesor Comercial).',
        tip: 'También puedes configurar acceso rápido por PIN para vendedores.',
      },
      {
        id: 'set_permissions',
        title: 'Ajusta qué herramientas puede ver',
        description: 'Activa solo los módulos que necesita cada rol para evitar confusiones.',
        tip: 'Por ejemplo: un asesor solo necesita WhatsApp, CRM y Agenda.',
      },
      {
        id: 'sync_multiagent',
        title: 'Inclúyelo en Multi-Agente',
        description: 'Revisa quiénes reciben leads automáticos en el reparto de turnos.',
        tip: 'Cuando acepte la invitación, su estado pasará a Activo.',
        ctaLabel: 'Ir a Multi-Agente',
        ctaRoute: '/multi-agent',
      },
    ],
  },
  {
    id: 'configuracion',
    route: '/configuracion',
    title: 'Ajustes del Negocio',
    subtitle: 'Personaliza tu marca, datos comerciales y correo de cobros.',
    steps: [
      {
        id: 'business_info',
        title: 'Completa la identidad del negocio',
        description: 'Agrega nombre comercial, teléfono, correo y dirección oficial.',
        tip: 'Estos datos salen en cotizaciones, correos y respuestas del sistema.',
      },
      {
        id: 'brand_logo',
        title: 'Sube tu logo y color principal',
        description: 'Dale tu identidad visual a los PDFs y a tu oficina digital.',
        tip: 'Usa un logo en PNG con fondo transparente si lo tienes.',
      },
      {
        id: 'commercial_defaults',
        title: 'Define moneda e impuestos por defecto',
        description: 'Configura la validez de cotizaciones, moneda y PayPal si cobras en línea.',
        tip: 'Así todo tu equipo trabaja con las mismas reglas.',
      },
    ],
  },
];

export function getToolGuideByPath(pathname: string): ToolOnboardingGuide | null {
  const clean = (pathname || '').split('?')[0].replace(/\/+$/, '') || '/';
  return TOOL_ONBOARDING_GUIDES.find((g) => g.route === clean) || null;
}

function autoDetectStepDone(toolId: string, stepId: string, snapshot?: ToolLiveSnapshot | null): boolean {
  if (!snapshot) return false;
  const ai = snapshot.aiAgentConfig || {};
  const ma = snapshot.multiAgentConfig || {};
  const co = snapshot.company || {};
  const br = snapshot.branding || {};

  if (toolId === 'ai-agent') {
    const manualLen = (ai.knowledgeFiles || []).find((f) => f.url === 'manual')?.content?.trim().length || 0;
    if (stepId === 'tone_info') return manualLen >= 30;
    if (stepId === 'sources_web') {
      return (ai.knowledgeFiles || []).some((f) => f.url !== 'manual') ||
        (ai.productFiles || []).length > 0 ||
        (ai.websiteSources || []).length > 0;
    }
    if (stepId === 'guard_schedule') return Boolean(ai.guardSchedule?.enabled);
    if (stepId === 'shield_audit') return Boolean(ai.lastSafetyAudit?.runAt);
  }

  if (toolId === 'conversaciones' || toolId === 'integraciones') {
    if (stepId === 'connect_wa' || stepId === 'wa_official') return Boolean(snapshot.hasWhatsapp);
  }

  if (toolId === 'multi-agent') {
    if (stepId === 'add_team') return (ma.includedUserIds || []).length > 0;
    if (stepId === 'choose_mode') return typeof ma.isAutoDistributionEnabled === 'boolean';
  }

  if (toolId === 'pagos') {
    if (stepId === 'paypal_config') return Boolean(snapshot.paypalEmail?.trim());
  }

  if (toolId === 'cotizaciones' || toolId === 'configuracion') {
    if (stepId === 'brand_ready' || stepId === 'brand_logo') return Boolean(br.logoUrl?.trim());
    if (stepId === 'business_info') {
      const hasName = Boolean((co.tradeName || co.legalName || '').trim()) && co.legalName !== 'SmartFlow Hub OS';
      return hasName && Boolean((co.phone || co.email || '').trim());
    }
  }

  return false;
}

export function computeToolOnboardingProgress(
  toolId: string,
  liveSnapshot?: ToolLiveSnapshot | null,
  checkedStepIds: string[] = [],
): ToolOnboardingProgress {
  const guide = TOOL_ONBOARDING_GUIDES.find((g) => g.id === toolId);
  if (!guide) {
    return { percent: 0, completedCount: 0, totalCount: 0, isComplete: false, stepDoneMap: {} };
  }

  const checkedSet = new Set(checkedStepIds);
  const stepDoneMap: Record<string, boolean> = {};
  let completedCount = 0;

  for (const step of guide.steps) {
    const done = checkedSet.has(step.id) || autoDetectStepDone(toolId, step.id, liveSnapshot);
    stepDoneMap[step.id] = done;
    if (done) completedCount++;
  }

  const totalCount = guide.steps.length;
  const percent = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;

  return {
    percent,
    completedCount,
    totalCount,
    isComplete: completedCount === totalCount && totalCount > 0,
    stepDoneMap,
  };
}

function getStorageKey(prefix: string, tenantId: string, toolId: string): string {
  return `sf_tool_onb_${prefix}_${tenantId || 'global'}_${toolId}`;
}

export function loadToolChecklist(tenantId: string, toolId: string): string[] {
  try {
    const raw = window.localStorage.getItem(getStorageKey('steps', tenantId, toolId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export function saveToolChecklist(tenantId: string, toolId: string, stepIds: string[]): void {
  try {
    window.localStorage.setItem(getStorageKey('steps', tenantId, toolId), JSON.stringify([...new Set(stepIds)]));
  } catch {
    // ignore storage quota errors
  }
}

export function hasDismissedToolAutoOpen(tenantId: string, toolId: string): boolean {
  try {
    return window.localStorage.getItem(getStorageKey('dismissed', tenantId, toolId)) === '1';
  } catch {
    return true;
  }
}

export function markToolAutoOpenDismissed(tenantId: string, toolId: string): void {
  try {
    window.localStorage.setItem(getStorageKey('dismissed', tenantId, toolId), '1');
  } catch {
    // ignore storage quota errors
  }
}
