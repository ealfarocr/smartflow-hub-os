import type { Lead } from '@/types';

const CLOSED_STAGE_RE = /venta|cerrad|ganad|perdid|descart/i;
const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Extrae el valor numérico estimado de `keyData` (ej. "$1,250 USD", "₡450,000", "$1200.50").
 * Devuelve 0 para textos no numéricos como "Pendiente de calificar".
 */
export function parseLeadValue(keyData?: string): number {
  if (!keyData) return 0;
  if (/pendiente/i.test(keyData)) return 0;
  const cleaned = keyData.replace(/[^\d.,-]/g, '').trim();
  if (!cleaned) return 0;

  // Caso con comas y punto decimal (ej. 1,250.50)
  let normalized = cleaned;
  if (cleaned.includes(',') && cleaned.includes('.')) {
    normalized = cleaned.lastIndexOf('.') > cleaned.lastIndexOf(',')
      ? cleaned.replace(/,/g, '')
      : cleaned.replace(/\./g, '').replace(',', '.');
  } else if (cleaned.includes(',')) {
    const parts = cleaned.split(',');
    // Si la última parte tiene 3 dígitos, es separador de miles (ej. 450,000)
    normalized = parts[parts.length - 1].length === 3
      ? cleaned.replace(/,/g, '')
      : cleaned.replace(',', '.');
  }

  const parsed = Number.parseFloat(normalized);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
}

/**
 * Determina si un lead es "caliente" según su score o propensión IA (>= 75%).
 */
export function isLeadHot(lead: Pick<Lead, 'aiPropensity' | 'aiScore'>): boolean {
  const score = lead.aiPropensity ?? lead.aiScore ?? 0;
  return score >= 75;
}

/**
 * Determina si un lead activo lleva más de 24h sin movimiento o fue marcado en frío por la IA.
 * Nunca marca etapas cerradas/ganadas/perdidas.
 */
export function isLeadCooling(
  lead: Pick<Lead, 'lastActivity' | 'createdAt' | 'aiIsCold' | 'stage'>,
  nowMs: number = Date.now(),
): boolean {
  if (CLOSED_STAGE_RE.test(lead.stage || '')) return false;
  if (lead.aiIsCold === true) return true;
  const ref = lead.lastActivity || lead.createdAt;
  if (!ref) return false;
  const ts = Date.parse(ref);
  if (!Number.isFinite(ts)) return false;
  return nowMs - ts > DAY_MS;
}

export interface CrmSummary {
  total: number;
  hotCount: number;
  coolingCount: number;
  unassignedCount: number;
  totalValue: number;
}

export function computeCrmSummary(leads: Lead[], nowMs: number = Date.now()): CrmSummary {
  let hotCount = 0;
  let coolingCount = 0;
  let unassignedCount = 0;
  let totalValue = 0;

  for (const lead of leads) {
    if (isLeadHot(lead)) hotCount += 1;
    if (isLeadCooling(lead, nowMs)) coolingCount += 1;
    if (!lead.advisorId || lead.advisorId === 'unassigned') unassignedCount += 1;
    totalValue += parseLeadValue(lead.keyData);
  }

  return {
    total: leads.length,
    hotCount,
    coolingCount,
    unassignedCount,
    totalValue,
  };
}

function escapeCsvCell(value: unknown): string {
  const str = String(value ?? '');
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * Genera un CSV compatible con Excel (UTF-8 con BOM) a partir de los leads filtrados.
 */
export function buildLeadsCsv(leads: Lead[], agentNames: Record<string, string>): string {
  const header = [
    'Nombre',
    'Teléfono',
    'Correo',
    'Ciudad',
    'Etapa',
    'Canal',
    'Monto / Dato clave',
    'Asesor',
    'Score IA',
    'Última actividad',
    'Notas',
  ];

  const rows = leads.map((lead) => [
    lead.name,
    lead.phone,
    lead.email || '',
    lead.city || '',
    lead.stage,
    lead.source,
    lead.keyData || '',
    agentNames[lead.advisorId] || (lead.advisorId && lead.advisorId !== 'unassigned' ? lead.advisorId : 'Sin asignar'),
    lead.aiPropensity ?? lead.aiScore ?? '',
    lead.lastActivity || lead.createdAt || '',
    lead.notes || '',
  ]);

  const lines = [header, ...rows].map((row) => row.map(escapeCsvCell).join(','));
  return `\uFEFF${lines.join('\r\n')}`;
}
