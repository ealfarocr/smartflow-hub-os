import { describe, it, expect } from 'vitest';
import { computeAgentTabsProgress } from './agentTabProgress';

describe('agentTabProgress', () => {
  it('muestra avance inicial realista y sube a 100% cuando todo está completo', () => {
    const empty = computeAgentTabsProgress({}, '');
    // Escudo semántico tiene default true -> 20% en entrenar -> 7% global
    expect(empty.tabs.entrenar.percent).toBe(20);
    expect(empty.tabs.documentos.percent).toBe(0);
    expect(empty.tabs.guardia.percent).toBe(0);
    expect(empty.overallPercent).toBe(7);

    const complete = computeAgentTabsProgress(
      {
        promptOverrides: 'TONO DE ATENCIÓN: Amigable',
        groundingCheckEnabled: true,
        lastSafetyAudit: { score: 100, passedCount: 5, total: 5, runAt: '2026-12-25T12:00:00Z' },
        knowledgeFiles: [{ name: 'Manual.pdf', url: 'https://cdn/m.pdf', type: 'application/pdf' }],
        productFiles: [{ name: 'Precios.csv', url: 'https://cdn/p.csv', type: 'text/csv' }],
        websiteSources: [{ id: 'w1', url: 'https://negocio.com', title: 'Inicio', content: 'Hola', syncedAt: '2026', charCount: 4 }],
        guardSchedule: {
          enabled: true,
          timeZone: 'America/Costa_Rica',
          autoTakeoverWhenNoAdvisors: true,
          holidays: ['2026-12-25'],
          days: {
            mon: { enabled: true, open: '08:00', close: '18:00' },
            tue: { enabled: true, open: '08:00', close: '18:00' },
            wed: { enabled: true, open: '08:00', close: '18:00' },
            thu: { enabled: true, open: '08:00', close: '18:00' },
            fri: { enabled: true, open: '08:00', close: '18:00' },
            sat: { enabled: false, open: '08:00', close: '12:00' },
            sun: { enabled: false, open: '08:00', close: '12:00' },
          },
        },
        playbookEntries: [
          { id: 'p1', objection: 'Caro', winningReply: 'Pagos por etapas', extractedAt: '2026', status: 'approved' },
        ],
        configVersions: [{ version: 1, createdAt: '2026', snapshot: {} }],
      },
      'Somos clínica dental profesional con precios desde $45 USD en Costa Rica.',
      { versiones: true }
    );

    expect(complete.tabs.entrenar.percent).toBe(100);
    expect(complete.tabs.documentos.percent).toBe(100);
    expect(complete.tabs.guardia.percent).toBe(100);
    expect(complete.tabs.playbook.percent).toBe(100);
    expect(complete.tabs.versiones.percent).toBe(100);
    expect(complete.overallPercent).toBe(100);
  });
});
