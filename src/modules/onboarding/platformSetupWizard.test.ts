import { describe, expect, it } from 'vitest';
import { buildPlatformSetupPlan } from './platformSetupWizard';

describe('buildPlatformSetupPlan', () => {
  it('en Plan Base Gratis solo muestra 4 pasos (CRM + Regalos), sin pasos pagos bloqueados', () => {
    const plan = buildPlatformSetupPlan({
      company: { tradeName: 'Tienda Sol', phone: '' },
      features: { hasCrm: true, hasTasks: true, hasPackages: true },
      aiAgentConfig: {},
      onboarding: { dismissedNotificationIds: [] },
      teamCount: 1,
      leadsCount: 0,
      conversationsCount: 0,
      quotesCount: 0,
      hasConnectedWhatsapp: false,
    });

    expect(plan.planTier).toBe('free');
    expect(plan.planLabel).toContain('Gratis');
    expect(plan.steps.map((s) => s.id)).toEqual(['business', 'pipeline', 'first_lead', 'team']);
    expect(plan.completedCount).toBe(0);
    expect(plan.isComplete).toBe(false);
  });

  it('en Plan Buffet Completo muestra los 8 pasos en orden lógico', () => {
    const plan = buildPlatformSetupPlan({
      company: { tradeName: 'Clínica Premium', phone: '50661139919' },
      features: {
        hasCrm: true,
        hasTasks: true,
        hasPackages: true,
        hasMultiAgent: true,
        hasMultiAgentPanel: true,
        hasIntegrations: true,
        hasAiAgent: true,
        hasQualityAuditor: true,
        hasPaymentLinks: true,
        hasQuotes: true,
        hasCatalog: true,
        hasAgenda: true,
      },
      aiAgentConfig: {},
      onboarding: { dismissedNotificationIds: [] },
      teamCount: 1,
      leadsCount: 0,
      conversationsCount: 0,
      quotesCount: 0,
      hasConnectedWhatsapp: false,
    });

    expect(plan.planTier).toBe('buffet');
    expect(plan.planLabel).toBe('Plan Buffet Completo');
    expect(plan.steps.map((s) => s.id)).toEqual([
      'business',
      'pipeline',
      'whatsapp',
      'ai_agent',
      'payments',
      'commercial_tools',
      'first_lead',
      'team',
    ]);
    expect(plan.completedCount).toBe(1); // business
    expect(plan.nextStepIndex).toBe(1); // pipeline
  });

  it('en Plan Pro parcial solo incluye los módulos contratados', () => {
    const plan = buildPlatformSetupPlan({
      company: { tradeName: 'AutoPro', phone: '50660000000' },
      features: { hasCrm: true, hasMultiAgent: true, hasAiAgent: true },
      aiAgentConfig: {},
      onboarding: { dismissedNotificationIds: [] },
      teamCount: 1,
      leadsCount: 0,
      conversationsCount: 0,
      quotesCount: 0,
      hasConnectedWhatsapp: false,
    });

    expect(plan.planTier).toBe('pro');
    expect(plan.steps.map((s) => s.id)).toEqual([
      'business',
      'pipeline',
      'whatsapp',
      'ai_agent',
      'first_lead',
      'team',
    ]);
  });

  it('alcanza 100% cuando todos los pasos aplicables están listos o marcados (incluido trabajo solo)', () => {
    const plan = buildPlatformSetupPlan({
      company: { tradeName: 'Mi Negocio', phone: '50661139919' },
      features: { hasCrm: true },
      aiAgentConfig: {},
      onboarding: {
        dismissedNotificationIds: [],
        completedSetupSteps: ['pipeline', 'first_lead', 'team'],
      },
      teamCount: 1,
      leadsCount: 0,
      conversationsCount: 0,
      quotesCount: 0,
    });

    expect(plan.completedCount).toBe(4);
    expect(plan.percent).toBe(100);
    expect(plan.isComplete).toBe(true);
  });
});
