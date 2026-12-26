import { describe, expect, it } from 'vitest';
import type { Lead } from '@/types';
import {
  buildLeadsCsv,
  computeCrmSummary,
  isLeadCooling,
  isLeadHot,
  parseLeadValue,
} from './crmHelpers';

function makeLead(overrides: Partial<Lead> = {}): Lead {
  return {
    id: 'l1',
    tenantId: 't1',
    name: 'Ana Pérez',
    phone: '50688887777',
    city: 'San José',
    clientType: 'Residencial',
    keyData: '$1,250 USD',
    advisorId: 'a1',
    source: 'WhatsApp',
    stage: 'Nuevo',
    lastActivity: '2026-12-25T10:00:00.000Z',
    createdAt: '2026-12-24T10:00:00.000Z',
    orderIndex: 0,
    ...overrides,
  };
}

describe('crmHelpers', () => {
  it('parseLeadValue extrae montos de distintos formatos y devuelve 0 si está pendiente', () => {
    expect(parseLeadValue('$1,250 USD')).toBe(1250);
    expect(parseLeadValue('₡450,000')).toBe(450000);
    expect(parseLeadValue('$1200.50')).toBe(1200.5);
    expect(parseLeadValue('1.500,75 EUR')).toBe(1500.75);
    expect(parseLeadValue('Pendiente de calificar')).toBe(0);
    expect(parseLeadValue('')).toBe(0);
  });

  it('isLeadHot detecta leads calientes >= 75', () => {
    expect(isLeadHot({ aiPropensity: 82, aiScore: 40 })).toBe(true);
    expect(isLeadHot({ aiScore: 75 })).toBe(true);
    expect(isLeadHot({ aiPropensity: 74 })).toBe(false);
    expect(isLeadHot({})).toBe(false);
  });

  it('isLeadCooling detecta leads >24h sin tocar etapas cerradas o perdidas', () => {
    const now = Date.parse('2026-12-25T12:00:00.000Z');
    expect(isLeadCooling(makeLead({ lastActivity: '2026-12-23T10:00:00.000Z' }), now)).toBe(true);
    expect(isLeadCooling(makeLead({ aiIsCold: true }), now)).toBe(true);
    expect(isLeadCooling(makeLead({ lastActivity: '2026-12-25T10:00:00.000Z' }), now)).toBe(false);
    expect(isLeadCooling(makeLead({ stage: 'Venta Cerrada', lastActivity: '2026-12-01T00:00:00.000Z' }), now)).toBe(false);
    expect(isLeadCooling(makeLead({ stage: 'Perdido', aiIsCold: true }), now)).toBe(false);
  });

  it('computeCrmSummary calcula totales, calientes, enfriándose y sin asignar', () => {
    const now = Date.parse('2026-12-25T12:00:00.000Z');
    const summary = computeCrmSummary(
      [
        makeLead({ id: '1', keyData: '$1,000 USD', aiScore: 85 }),
        makeLead({ id: '2', keyData: '$500', advisorId: 'unassigned', lastActivity: '2026-12-22T00:00:00.000Z' }),
        makeLead({ id: '3', keyData: 'Pendiente de calificar', stage: 'Cerrado', lastActivity: '2026-12-01T00:00:00.000Z' }),
      ],
      now,
    );
    expect(summary).toEqual({
      total: 3,
      hotCount: 1,
      coolingCount: 1,
      unassignedCount: 1,
      totalValue: 1500,
    });
  });

  it('buildLeadsCsv agrega BOM UTF-8 y escapa comas y comillas correctamente', () => {
    const csv = buildLeadsCsv(
      [
        makeLead({
          name: 'Gómez, "Solar" S.A.',
          notes: 'Llamar mañana, urge cotización',
        }),
      ],
      { a1: 'Carlos Vega' },
    );
    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv).toContain('Nombre,Teléfono,Correo,Ciudad,Etapa,Canal,Monto / Dato clave,Asesor,Score IA,Última actividad,Notas');
    expect(csv).toContain('"Gómez, ""Solar"" S.A."');
    expect(csv).toContain('Carlos Vega');
    expect(csv).toContain('"Llamar mañana, urge cotización"');
  });
});
