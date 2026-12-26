import { AIAgentConfig, TenantFeatures } from '@/types';

export type ChecklistStepStatus = 'complete' | 'pending';

export interface ActivationStep {
  id: string;
  title: string;
  description: string;
  href: string;
  status: ChecklistStepStatus;
}

export interface ActivationChecklistSummary {
  steps: ActivationStep[];
  completedCount: number;
  totalCount: number;
  percent: number;
  isComplete: boolean;
}

export function buildActivationChecklist(input: {
  company?: { tradeName?: string; legalName?: string } | null;
  features?: Partial<TenantFeatures> | null;
  aiAgentConfig?: Partial<AIAgentConfig> | null;
  teamCount: number;
  conversationsCount: number;
  leadsCount: number;
  hasConnectedWhatsapp?: boolean;
}): ActivationChecklistSummary {
  const hasCompany = Boolean(
    (input.company?.tradeName || input.company?.legalName || '').trim()
  );
  const hasChannel =
    typeof input.hasConnectedWhatsapp === 'boolean'
      ? Boolean(input.hasConnectedWhatsapp || input.conversationsCount > 0)
      : Boolean(input.features?.hasMultiAgent || input.conversationsCount > 0);
  const hasAgentKnowledge = Boolean(
    (input.aiAgentConfig?.customSystemPrompt && input.aiAgentConfig.customSystemPrompt.trim().length > 20) ||
    (Array.isArray(input.aiAgentConfig?.knowledgeFiles) && input.aiAgentConfig!.knowledgeFiles!.length > 0) ||
    (Array.isArray(input.aiAgentConfig?.productFiles) && input.aiAgentConfig!.productFiles!.length > 0)
  );
  const hasTeam = input.teamCount >= 2;
  const hasFirstActivity = input.conversationsCount > 0 || input.leadsCount > 0;

  const steps: ActivationStep[] = [
    {
      id: 'company',
      title: 'Configura los datos de tu negocio',
      description: 'Nombre comercial, moneda y branding de tu cuenta.',
      href: '/configuracion',
      status: hasCompany ? 'complete' : 'pending',
    },
    {
      id: 'channel',
      title: 'Conecta tu canal de WhatsApp',
      description: 'Recibe y responde clientes desde el inbox centralizado.',
      href: '/integraciones',
      status: hasChannel ? 'complete' : 'pending',
    },
    {
      id: 'agent',
      title: 'Entrena tu Agente IA',
      description: 'Sube tus documentos o define las reglas de atención.',
      href: '/ai-agent',
      status: hasAgentKnowledge ? 'complete' : 'pending',
    },
    {
      id: 'team',
      title: 'Invita a tu equipo comercial',
      description: 'Asigna asesores y activa la distribución automática.',
      href: '/usuarios',
      status: hasTeam ? 'complete' : 'pending',
    },
    {
      id: 'activity',
      title: 'Atiende tu primer prospecto',
      description: 'Registra o recibe tu primera conversación en el CRM.',
      href: '/conversaciones',
      status: hasFirstActivity ? 'complete' : 'pending',
    },
  ];

  const completedCount = steps.filter((s) => s.status === 'complete').length;
  const totalCount = steps.length;
  const percent = Math.round((completedCount / totalCount) * 100);

  return {
    steps,
    completedCount,
    totalCount,
    percent,
    isComplete: completedCount === totalCount,
  };
}
