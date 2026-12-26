export interface PillarHudMeta {
  code: string;
  tagline: string;
  accentFrom: string;
  accentTo: string;
  glowColor: string;
}

export interface ModuleHudMeta {
  description: string;
  accent: string;
  badge?: string;
}

const DEFAULT_PILLAR_META: PillarHudMeta = {
  code: 'SYS-00',
  tagline: 'Control inteligente de tu oficina digital',
  accentFrom: '#1877F2',
  accentTo: '#06B6D4',
  glowColor: 'rgba(56, 189, 248, 0.35)',
};

const DEFAULT_MODULE_META: ModuleHudMeta = {
  description: 'Abrir módulo operativo',
  accent: '#38BDF8',
};

export const PILLAR_HUD_META: Record<string, PillarHudMeta> = {
  hubMaestro: {
    code: 'CMD-01',
    tagline: 'Centro de mando maestro de toda tu red',
    accentFrom: '#1877F2',
    accentTo: '#06B6D4',
    glowColor: 'rgba(6, 182, 212, 0.42)',
  },
  atender: {
    code: 'OPS-02',
    tagline: 'Conversaciones, tareas y citas en vivo',
    accentFrom: '#10B981',
    accentTo: '#06B6D4',
    glowColor: 'rgba(16, 185, 129, 0.38)',
  },
  vender: {
    code: 'REV-03',
    tagline: 'Pipeline comercial, cotizaciones y cobros',
    accentFrom: '#3B82F6',
    accentTo: '#8B5CF6',
    glowColor: 'rgba(99, 102, 241, 0.40)',
  },
  agente: {
    code: 'AI-04',
    tagline: 'Entrenamiento y control de tu Agente IA 24/7',
    accentFrom: '#8B5CF6',
    accentTo: '#EC4899',
    glowColor: 'rgba(139, 92, 246, 0.45)',
  },
  resultados: {
    code: 'KPI-05',
    tagline: 'Auditoría inteligente y rendimiento',
    accentFrom: '#F59E0B',
    accentTo: '#10B981',
    glowColor: 'rgba(245, 158, 11, 0.38)',
  },
  ajustes: {
    code: 'SYS-06',
    tagline: 'Configuración, equipo, integraciones y plan',
    accentFrom: '#0EA5E9',
    accentTo: '#6366F1',
    glowColor: 'rgba(14, 165, 233, 0.38)',
  },
};

export const MODULE_HUD_META: Record<string, ModuleHudMeta> = {
  '/dashboard': {
    description: 'Resumen en vivo de métricas, metas y actividad',
    accent: '#38BDF8',
    badge: 'EN VIVO',
  },
  '/super-admin': {
    description: 'Monitoreo global de negocios, MRR y WhatsApp',
    accent: '#38BDF8',
    badge: 'MAESTRO',
  },
  '/super-admin/agente-global': {
    description: 'Cerebro IA maestro y prompts del ecosistema',
    accent: '#A78BFA',
    badge: 'IA',
  },
  '/super-admin/tools': {
    description: 'Activa y controla herramientas de la librería',
    accent: '#FBBF24',
  },
  '/super-admin/marketing': {
    description: 'Estudio creativo y contenido para redes con IA',
    accent: '#F472B6',
    badge: 'STUDIO',
  },
  '/admin-mail': {
    description: 'Bandeja central de correos y soporte',
    accent: '#60A5FA',
  },
  '/academia': {
    description: 'Guías, lecciones y capacitación de clientes',
    accent: '#34D399',
  },
  '/partners': {
    description: 'Red de aliados comerciales y comisiones',
    accent: '#F59E0B',
  },
  '/tareas': {
    description: 'Pendientes diarios y seguimientos rápidos',
    accent: '#38BDF8',
  },
  '/conversaciones': {
    description: 'WhatsApp Coexistente unificado en tiempo real',
    accent: '#34D399',
    badge: 'LIVE',
  },
  '/multi-agent': {
    description: 'Panel multi-asesor para atender en equipo',
    accent: '#2DD4BF',
  },
  '/agenda': {
    description: 'Citas, visitas y calendario conectado',
    accent: '#FBBF24',
  },
  '/crm': {
    description: 'Embudo visual de clientes y oportunidades',
    accent: '#60A5FA',
  },
  '/cotizaciones': {
    description: 'Crea y envía propuestas profesionales al instante',
    accent: '#38BDF8',
  },
  '/catalogo': {
    description: 'Productos, precios y fichas listas para vender',
    accent: '#F472B6',
  },
  '/paquetes': {
    description: 'Combos comerciales y ofertas empaquetadas',
    accent: '#FB923C',
  },
  '/pagos': {
    description: 'Links de cobro por WhatsApp, tarjeta o PayPal',
    accent: '#34D399',
  },
  '/ai-agent': {
    description: 'Configura, entrena y prueba tu IA 24/7',
    accent: '#A78BFA',
    badge: 'IA 24/7',
  },
  '/auditoria': {
    description: 'Evalúa chats y detecta cierres perdidos',
    accent: '#FBBF24',
    badge: 'AUDITOR',
  },
  '/usuarios': {
    description: 'Invita vendedores y gestiona permisos',
    accent: '#60A5FA',
  },
  '/configuracion': {
    description: 'Datos del negocio, branding y automatizaciones',
    accent: '#94A3B8',
  },
  '/integraciones': {
    description: 'Conecta WhatsApp, Meta y APIs externas',
    accent: '#818CF8',
  },
  '/tienda': {
    description: 'Agrega módulos nuevos cuando tu negocio crezca',
    accent: '#F472B6',
  },
  '/suscripcion': {
    description: 'Tu plan actual, facturación y mejoras',
    accent: '#34D399',
  },
};

export function getPillarMeta(key: string): PillarHudMeta {
  return PILLAR_HUD_META[key] ?? DEFAULT_PILLAR_META;
}

export function getModuleMeta(href: string): ModuleHudMeta {
  return MODULE_HUD_META[href] ?? DEFAULT_MODULE_META;
}
