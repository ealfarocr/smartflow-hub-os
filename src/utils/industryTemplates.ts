export interface IndustryPipelineStage {
  id: string;
  label: string;
  color: string;
}

export interface IndustryTemplate {
  id: string;
  label: string;
  defaultCurrency: string;
  stages: IndustryPipelineStage[];
}

const DEFAULT_STAGES: IndustryPipelineStage[] = [
  { id: 'nuevo', label: 'Nuevo', color: '#3B82F6' },
  { id: 'seguimiento', label: 'Seguimiento', color: '#F59E0B' },
  { id: 'propuesta', label: 'Propuesta / Cotización', color: '#8B5CF6' },
  { id: 'venta', label: 'Venta Realizada', color: '#10B981' },
  { id: 'perdido', label: 'Perdido', color: '#94A3B8' },
];

export const INDUSTRY_TEMPLATES: Record<string, IndustryTemplate> = {
  inmobiliaria: {
    id: 'inmobiliaria',
    label: 'Bienes Raíces / Proyectos',
    defaultCurrency: 'USD',
    stages: [
      { id: 'nuevo', label: 'Nuevo', color: '#3B82F6' },
      { id: 'precalificado', label: 'Precalificado', color: '#0EA5E9' },
      { id: 'visita', label: 'Visita Agendada', color: '#8B5CF6' },
      { id: 'reserva', label: 'En Trámite / Reserva', color: '#F59E0B' },
      { id: 'venta', label: 'Venta Realizada', color: '#10B981' },
      { id: 'perdido', label: 'Perdido', color: '#94A3B8' },
    ],
  },
  automotriz: {
    id: 'automotriz',
    label: 'Automotriz / Vehículos',
    defaultCurrency: 'USD',
    stages: [
      { id: 'nuevo', label: 'Nuevo', color: '#3B82F6' },
      { id: 'interesado', label: 'Consulta Modelo', color: '#0EA5E9' },
      { id: 'testdrive', label: 'Visita / Test Drive', color: '#8B5CF6' },
      { id: 'financiamiento', label: 'Financiamiento', color: '#F59E0B' },
      { id: 'venta', label: 'Venta Realizada', color: '#10B981' },
      { id: 'perdido', label: 'Perdido', color: '#94A3B8' },
    ],
  },
  salud: {
    id: 'salud',
    label: 'Salud / Clínicas',
    defaultCurrency: 'USD',
    stages: [
      { id: 'nuevo', label: 'Nuevo', color: '#3B82F6' },
      { id: 'valoracion', label: 'Valoración', color: '#0EA5E9' },
      { id: 'cita', label: 'Cita Agendada', color: '#8B5CF6' },
      { id: 'tratamiento', label: 'En Tratamiento', color: '#F59E0B' },
      { id: 'venta', label: 'Venta Realizada', color: '#10B981' },
      { id: 'perdido', label: 'Perdido', color: '#94A3B8' },
    ],
  },
  ecommerce: {
    id: 'ecommerce',
    label: 'Ecommerce / Retail',
    defaultCurrency: 'USD',
    stages: [
      { id: 'nuevo', label: 'Nuevo', color: '#3B82F6' },
      { id: 'catalogo', label: 'Cotizado / Carrito', color: '#F59E0B' },
      { id: 'pago', label: 'Link de Pago Enviado', color: '#8B5CF6' },
      { id: 'venta', label: 'Venta Realizada', color: '#10B981' },
      { id: 'perdido', label: 'Perdido', color: '#94A3B8' },
    ],
  },
  gastronomia: {
    id: 'gastronomia',
    label: 'Restaurantes / Eventos',
    defaultCurrency: 'USD',
    stages: [
      { id: 'nuevo', label: 'Nuevo', color: '#3B82F6' },
      { id: 'menu', label: 'Menú / Reserva', color: '#F59E0B' },
      { id: 'confirmado', label: 'Confirmado', color: '#8B5CF6' },
      { id: 'venta', label: 'Venta Realizada', color: '#10B981' },
      { id: 'perdido', label: 'Perdido', color: '#94A3B8' },
    ],
  },
  servicios: {
    id: 'servicios',
    label: 'Servicios Profesionales',
    defaultCurrency: 'USD',
    stages: DEFAULT_STAGES,
  },
  tecnologia: {
    id: 'tecnologia',
    label: 'Tecnología / SaaS',
    defaultCurrency: 'USD',
    stages: [
      { id: 'nuevo', label: 'Nuevo', color: '#3B82F6' },
      { id: 'demo', label: 'Demo Agendada', color: '#8B5CF6' },
      { id: 'trial', label: 'Prueba Activa', color: '#F59E0B' },
      { id: 'venta', label: 'Venta Realizada', color: '#10B981' },
      { id: 'perdido', label: 'Perdido', color: '#94A3B8' },
    ],
  },
  general: {
    id: 'general',
    label: 'General',
    defaultCurrency: 'USD',
    stages: DEFAULT_STAGES,
  },
};

export function getIndustryTemplate(industryId?: string | null): IndustryTemplate {
  const key = (industryId || 'general').trim().toLowerCase();
  return INDUSTRY_TEMPLATES[key] ?? INDUSTRY_TEMPLATES.general;
}

export function detectCurrencyFromTimezone(tz?: string): string {
  let zone = tz;
  if (!zone) {
    try {
      zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    } catch {
      zone = '';
    }
  }
  const z = zone || '';
  if (/Costa_Rica/i.test(z)) return 'CRC';
  if (/Mexico|Monterrey|Tijuana|Cancun|Merida|Hermosillo|Chihuahua|Mazatlan/i.test(z)) return 'MXN';
  if (/Bogota/i.test(z)) return 'COP';
  if (/Lima/i.test(z)) return 'PEN';
  if (/Santiago/i.test(z)) return 'CLP';
  if (/Buenos_Aires|Argentina/i.test(z)) return 'ARS';
  if (/Guatemala/i.test(z)) return 'GTQ';
  if (/Tegucigalpa/i.test(z)) return 'HNL';
  if (/Managua/i.test(z)) return 'NIO';
  if (/Santo_Domingo/i.test(z)) return 'DOP';
  if (/^Europe\//i.test(z)) return 'EUR';
  return 'USD';
}
