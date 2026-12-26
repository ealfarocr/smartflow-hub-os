import { describe, it, expect } from 'vitest';
import {
  TOOL_ONBOARDING_GUIDES,
  getToolGuideByPath,
  computeToolOnboardingProgress,
} from './toolOnboardingRegistry';

describe('toolOnboardingRegistry', () => {
  it('incluye las 12 herramientas principales con pasos claros', () => {
    expect(TOOL_ONBOARDING_GUIDES).toHaveLength(12);
    for (const g of TOOL_ONBOARDING_GUIDES) {
      expect(g.steps.length).toBeGreaterThanOrEqual(3);
      expect(getToolGuideByPath(g.route)?.id).toBe(g.id);
    }
    expect(getToolGuideByPath('/dashboard')).toBeNull();
    expect(getToolGuideByPath('/super-admin')).toBeNull();
  });

  it('calcula 0% sin datos y sube hasta 100% al completar pasos', () => {
    const empty = computeToolOnboardingProgress('crm', null, []);
    expect(empty.percent).toBe(0);
    expect(empty.isComplete).toBe(false);

    const partial = computeToolOnboardingProgress('crm', null, ['add_or_sync_lead']);
    expect(partial.percent).toBe(33);
    expect(partial.completedCount).toBe(1);

    const full = computeToolOnboardingProgress('crm', null, ['add_or_sync_lead', 'move_stage', 'export_filters']);
    expect(full.percent).toBe(100);
    expect(full.isComplete).toBe(true);
  });

  it('detecta automáticamente progreso real desde settings del tenant', () => {
    const res = computeToolOnboardingProgress('ai-agent', {
      aiAgentConfig: {
        knowledgeFiles: [
          { name: 'Info', url: 'manual', type: 'text/plain', content: 'Somos una clínica dental con precios claros desde $45 USD.' },
          { name: 'Catalogo.pdf', url: 'https://cdn/cat.pdf', type: 'application/pdf' },
        ],
        guardSchedule: {
          enabled: true,
          timeZone: 'America/Costa_Rica',
          days: {
            mon: { enabled: true, open: '08:00', close: '18:00' },
            tue: { enabled: true, open: '08:00', close: '18:00' },
            wed: { enabled: true, open: '08:00', close: '18:00' },
            thu: { enabled: true, open: '08:00', close: '18:00' },
            fri: { enabled: true, open: '08:00', close: '18:00' },
            sat: { enabled: false, open: '08:00', close: '12:00' },
            sun: { enabled: false, open: '08:00', close: '12:00' },
          },
          holidays: [],
        },
        lastSafetyAudit: { score: 100, passedCount: 5, total: 5, runAt: '2026-12-25T12:00:00Z' },
      },
    });
    expect(res.percent).toBe(100);
    expect(res.isComplete).toBe(true);
  });

  it('detecta configuración de pagos y empresa', () => {
    const pay = computeToolOnboardingProgress('pagos', { paypalEmail: 'cobros@negocio.com' });
    expect(pay.stepDoneMap.paypal_config).toBe(true);
    expect(pay.percent).toBe(33);

    const cfg = computeToolOnboardingProgress('configuracion', {
      company: { tradeName: 'Clínica Sol', phone: '8888-8888' },
      branding: { logoUrl: 'https://cdn/logo.png' },
    });
    expect(cfg.stepDoneMap.business_info).toBe(true);
    expect(cfg.stepDoneMap.brand_logo).toBe(true);
    expect(cfg.percent).toBe(67);
  });
});
