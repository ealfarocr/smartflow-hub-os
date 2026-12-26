import { AIAgentConfig, TenantFeatures } from '@/types';
import { BankAccount, OnboardingState } from '@/services/firebase/SettingsService';

export type SetupPlanTier = 'free' | 'pro' | 'buffet';

export type SetupStepId =
  | 'business'
  | 'pipeline'
  | 'whatsapp'
  | 'ai_agent'
  | 'payments'
  | 'commercial_tools'
  | 'first_lead'
  | 'team';

export interface PlatformSetupStep {
  id: SetupStepId;
  title: string;
  shortLabel: string;
  description: string;
  isComplete: boolean;
  optional?: boolean;
}

export interface PlatformSetupPlan {
  planTier: SetupPlanTier;
  planLabel: string;
  paidModulesCount: number;
  steps: PlatformSetupStep[];
  completedCount: number;
  totalCount: number;
  percent: number;
  isComplete: boolean;
  nextStepIndex: number;
}

const PAID_MODULE_KEYS: Array<keyof TenantFeatures> = [
  'hasMultiAgent',
  'hasAiAgent',
  'hasQualityAuditor',
  'hasPaymentLinks',
  'hasQuotes',
  'hasCatalog',
  'hasAgenda',
];

export interface BuildPlatformSetupInput {
  company?: { tradeName?: string; legalName?: string; phone?: string } | null;
  features?: Partial<TenantFeatures> | null;
  aiAgentConfig?: Partial<AIAgentConfig> | null;
  paypalEmail?: string | null;
  sinpePhone?: string | null;
  bankAccounts?: BankAccount[] | null;
  onboarding?: Partial<OnboardingState> | null;
  teamCount: number;
  leadsCount: number;
  conversationsCount: number;
  quotesCount: number;
  hasConnectedWhatsapp?: boolean;
}

export function buildPlatformSetupPlan(input: BuildPlatformSetupInput): PlatformSetupPlan {
  const f = input.features || {};
  const doneIds = new Set(input.onboarding?.completedSetupSteps || []);

  const paidModulesCount = PAID_MODULE_KEYS.filter((k) => Boolean(f[k])).length;
  const planTier: SetupPlanTier =
    paidModulesCount >= 5 ? 'buffet' : paidModulesCount >= 1 ? 'pro' : 'free';
  const planLabel =
    planTier === 'buffet'
      ? 'Plan Buffet Completo'
      : planTier === 'pro'
        ? 'Plan Modular Pro'
        : 'Plan Base Gratis (CRM + Regalos)';

  const hasTradeName = Boolean((input.company?.tradeName || input.company?.legalName || '').trim());
  const hasPhone = Boolean((input.company?.phone || '').trim());
  const hasAgentTraining = Boolean(
    (input.aiAgentConfig?.customSystemPrompt && input.aiAgentConfig.customSystemPrompt.trim().length > 20) ||
      (input.aiAgentConfig?.promptOverrides && input.aiAgentConfig.promptOverrides.trim().length > 20) ||
      (Array.isArray(input.aiAgentConfig?.knowledgeFiles) && input.aiAgentConfig.knowledgeFiles.length > 0) ||
      (Array.isArray(input.aiAgentConfig?.productFiles) && input.aiAgentConfig.productFiles.length > 0),
  );
  const hasPaymentsConfig = Boolean(
    (input.paypalEmail || '').trim() ||
      (input.sinpePhone || '').trim() ||
      (Array.isArray(input.bankAccounts) && input.bankAccounts.length > 0) ||
      doneIds.has('payments'),
  );

  const steps: PlatformSetupStep[] = [
    {
      id: 'business',
      title: 'Identidad de tu negocio',
      shortLabel: 'Negocio',
      description: 'Nombre comercial, WhatsApp de contacto, moneda y color de tu marca.',
      isComplete: hasTradeName && (hasPhone || doneIds.has('business')),
    },
    {
      id: 'pipeline',
      title: 'Etapas de tu CRM',
      shortLabel: 'CRM',
      description: 'Elige una plantilla lista para tu giro y ordena cómo avanzan tus clientes.',
      isComplete: doneIds.has('pipeline') || input.leadsCount > 0,
    },
  ];

  if (f.hasMultiAgent || f.hasIntegrations) {
    steps.push({
      id: 'whatsapp',
      title: 'Conecta tu WhatsApp oficial',
      shortLabel: 'WhatsApp',
      description: 'Vincula tu número sin perder el historial de tu celular (Coexistente).',
      isComplete: input.hasConnectedWhatsapp === true || input.conversationsCount > 0,
    });
  }

  if (f.hasAiAgent) {
    steps.push({
      id: 'ai_agent',
      title: 'Entrena y enciende tu Agente IA',
      shortLabel: 'Agente IA',
      description: 'Dile qué vendes, precios, horarios y el tono para responder 24/7.',
      isComplete: hasAgentTraining,
    });
  }

  if (f.hasPaymentLinks) {
    steps.push({
      id: 'payments',
      title: 'Configura cómo cobras',
      shortLabel: 'Cobros',
      description: 'Activa SINPE Móvil, PayPal o cuentas para enviar links de pago en el chat.',
      isComplete: hasPaymentsConfig,
    });
  }

  if (f.hasCatalog || f.hasQuotes || f.hasAgenda) {
    steps.push({
      id: 'commercial_tools',
      title: 'Catálogo, Cotizaciones y Agenda',
      shortLabel: 'Herramientas',
      description: 'Ajusta impuestos, vigencia de propuestas y abre tus módulos comerciales.',
      isComplete: input.quotesCount > 0 || doneIds.has('commercial_tools'),
    });
  }

  steps.push({
    id: 'first_lead',
    title: 'Tu primer cliente y regalos',
    shortLabel: '1er Cliente',
    description: 'Agrega un cliente real (o de prueba) y revisa tus regalos: Tareas y Paquetes.',
    isComplete: input.leadsCount > 0 || doneIds.has('first_lead'),
  });

  steps.push({
    id: 'team',
    title: f.hasMultiAgentPanel ? 'Tu equipo y Multi-Agente' : 'Tu equipo comercial',
    shortLabel: 'Equipo',
    description: f.hasMultiAgentPanel
      ? 'Invita asesores para repartir chats automáticamente o continúa solo por ahora.'
      : 'Invita a tus vendedores gratis sin límite o continúa solo por ahora.',
    isComplete: input.teamCount >= 2 || doneIds.has('team'),
    optional: true,
  });

  const completedCount = steps.filter((s) => s.isComplete).length;
  const totalCount = steps.length;
  const percent = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;
  const nextStepIndex = steps.findIndex((s) => !s.isComplete);

  return {
    planTier,
    planLabel,
    paidModulesCount,
    steps,
    completedCount,
    totalCount,
    percent,
    isComplete: completedCount === totalCount,
    nextStepIndex: nextStepIndex === -1 ? Math.max(0, totalCount - 1) : nextStepIndex,
  };
}
