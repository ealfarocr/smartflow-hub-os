import { describe, it, expect } from 'vitest';
import { SmartFlowScoreService } from './SmartFlowScoreService';

describe('SmartFlowScoreService (Q1 — métricas honestas)', () => {
  it('devuelve hasData: false y total 0 cuando no hay leads ni conversaciones (sin placeholder 85)', () => {
    const res = SmartFlowScoreService.calculateScore([], []);
    expect(res.hasData).toBe(false);
    expect(res.total).toBe(0);
    expect(res.paymentScore).toBeNull();
    expect(res.suggestions[0]).toContain('SIN DATOS');
  });

  it('calcula score real ponderado cuando hay leads y conversaciones', () => {
    const nowIso = new Date().toISOString();
    const res = SmartFlowScoreService.calculateScore(
      [
        { id: 'l1', stage: 'Seguimiento', lastActivity: nowIso } as any,
        { id: 'l2', stage: 'Venta Realizada', lastActivity: nowIso } as any,
      ],
      [
        { id: 'c1', unreadCount: 0 } as any,
      ]
    );
    expect(res.hasData).toBe(true);
    expect(res.total).toBe(100);
    expect(res.paymentScore).toBeNull();
  });
});
