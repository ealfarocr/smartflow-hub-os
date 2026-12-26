import { describe, it, expect } from 'vitest';
import { buildActivationChecklist } from './activationChecklist';

describe('buildActivationChecklist', () => {
  it('marca 0% cuando un negocio acaba de empezar sin datos', () => {
    const res = buildActivationChecklist({
      company: null,
      features: {},
      aiAgentConfig: {},
      teamCount: 1,
      conversationsCount: 0,
      leadsCount: 0,
    });
    expect(res.completedCount).toBe(0);
    expect(res.percent).toBe(0);
    expect(res.isComplete).toBe(false);
  });

  it('marca 100% cuando empresa, canal, agente, equipo y actividad están listos', () => {
    const res = buildActivationChecklist({
      company: { tradeName: 'Iguana Park' },
      features: { hasMultiAgent: true },
      aiAgentConfig: { knowledgeFiles: [{ name: 'doc.txt', url: 'manual', type: 'text/plain', content: 'info' }] },
      teamCount: 3,
      conversationsCount: 5,
      leadsCount: 2,
    });
    expect(res.completedCount).toBe(5);
    expect(res.percent).toBe(100);
    expect(res.isComplete).toBe(true);
  });

  it('mantiene el paso de WhatsApp pendiente si hasConnectedWhatsapp es false aunque el plan tenga hasMultiAgent', () => {
    const res = buildActivationChecklist({
      company: { tradeName: 'Clínica Demo' },
      features: { hasMultiAgent: true },
      aiAgentConfig: {},
      teamCount: 1,
      conversationsCount: 0,
      leadsCount: 0,
      hasConnectedWhatsapp: false,
    });
    const channelStep = res.steps.find((s) => s.id === 'channel');
    expect(channelStep?.status).toBe('pending');
  });
});
