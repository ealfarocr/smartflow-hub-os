import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/firebase', () => ({
  db: {},
  storage: {},
}));

import { roundAnimatedValue } from '@/components/ui/AnimatedNumber';
import { migrateSettings, normalizePipelineStages } from '@/services/firebase/SettingsService';

describe('Sprint A audit fixes', () => {
  describe('roundAnimatedValue', () => {
    it('redondea enteros por defecto durante la animación', () => {
      expect(roundAnimatedValue(0.8847721374700977)).toBe(1);
      expect(roundAnimatedValue(0.3219)).toBe(0);
      expect(roundAnimatedValue(Number.NaN)).toBe(0);
    });

    it('respeta decimals cuando se solicita', () => {
      expect(roundAnimatedValue(12.3456, 2)).toBe(12.35);
      expect(roundAnimatedValue(12.3456, 1)).toBe(12.3);
    });
  });

  describe('normalizePipelineStages', () => {
    it('convierte arrays legacy de strings en PipelineStage[] válidos', () => {
      const stages = normalizePipelineStages(['Nuevo', 'Seguimiento', 'Venta Realizada', 'Perdido']);
      expect(stages).toHaveLength(4);
      expect(stages[0]).toMatchObject({
        id: 'nuevo',
        label: 'Nuevo',
        order: 0,
        isDefault: true,
        isClosed: false,
      });
      expect(stages[2]).toMatchObject({
        id: 'venta-realizada',
        label: 'Venta Realizada',
        order: 2,
        isClosed: true,
      });
      expect(stages[3].isClosed).toBe(true);
    });

    it('conserva objetos PipelineStage existentes y completa campos faltantes', () => {
      const stages = normalizePipelineStages([
        { id: 'lead', label: 'Prospecto', order: 0, color: '#111111' },
      ]);
      expect(stages[0]).toEqual({
        id: 'lead',
        label: 'Prospecto',
        order: 0,
        color: '#111111',
        isDefault: true,
        isClosed: false,
      });
    });

    it('devuelve etapas por defecto si no hay datos', () => {
      expect(normalizePipelineStages([])).toHaveLength(5);
      expect(normalizePipelineStages(null)).toHaveLength(5);
    });
  });

  describe('migrateSettings', () => {
    it('normaliza moneda MX -> MXN y preserva USD por defecto', () => {
      expect(migrateSettings({ commercial: { currency: 'MX' } }).commercial.currency).toBe('MXN');
      expect(migrateSettings({ commercial: { currency: 'MXN' } }).commercial.currency).toBe('MXN');
      expect(migrateSettings({}).commercial.currency).toBe('USD');
    });

    it('normaliza pipeline.stages legacy de strings al migrar', () => {
      const migrated = migrateSettings({ pipeline: { stages: ['Nuevo', 'Cerrado'] } });
      expect(migrated.pipeline.stages[0].label).toBe('Nuevo');
      expect(migrated.pipeline.stages[0].order).toBe(0);
      expect(migrated.pipeline.stages[1].isClosed).toBe(true);
    });
  });
});
