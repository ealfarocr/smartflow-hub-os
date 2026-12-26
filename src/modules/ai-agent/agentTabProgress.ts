import type { AIAgentConfig } from '@/types';

export type AgentTabKey = 'entrenar' | 'documentos' | 'guardia' | 'playbook' | 'versiones';

export interface AgentTabProgress {
  tab: AgentTabKey;
  label: string;
  percent: number;
  isComplete: boolean;
  missingHint: string;
}

export interface AgentTabsProgressSummary {
  overallPercent: number;
  tabs: Record<AgentTabKey, AgentTabProgress>;
}

const WEIGHTS: Record<AgentTabKey, number> = {
  entrenar: 0.35,
  documentos: 0.25,
  guardia: 0.2,
  playbook: 0.1,
  versiones: 0.1,
};

/**
 * Calcula el porcentaje real (0..100%) de configuración de cada pestaña
 * de Mi Agente IA y el avance global ponderado.
 */
export function computeAgentTabsProgress(
  config: Partial<AIAgentConfig> | null | undefined,
  manualKnowledge: string,
  reviewedTabs: Partial<Record<AgentTabKey, boolean>> = {},
): AgentTabsProgressSummary {
  const cfg = config || {};

  // 1. ENTRENAR
  const hasTone = Boolean((cfg.promptOverrides || '').trim());
  const hasInfo = manualKnowledge.trim().length >= 30;
  const hasShield = cfg.groundingCheckEnabled !== false;
  const hasAuditOrVersion = Boolean(cfg.lastSafetyAudit?.runAt) || (cfg.configVersions || []).length > 0;
  const entrenarPct =
    (hasTone ? 25 : 0) +
    (hasInfo ? 35 : 0) +
    (hasShield ? 20 : 0) +
    (hasAuditOrVersion ? 20 : 0);
  const entrenarMissing = !hasInfo
    ? 'Escribe la información de tu negocio'
    : !hasTone
      ? 'Elige una personalidad'
      : !hasAuditOrVersion
        ? 'Guarda cambios o corre la Prueba de Fuego'
        : '¡Listo y blindado!';

  // 2. FUENTES / WEB
  const hasPdfDoc = (cfg.knowledgeFiles || []).some((f) => f.url && f.url !== 'manual');
  const hasPriceList = (cfg.productFiles || []).length > 0;
  const hasWeb = (cfg.websiteSources || []).length > 0;
  const docsPct = (hasPdfDoc ? 35 : 0) + (hasPriceList ? 30 : 0) + (hasWeb ? 35 : 0);
  const docsMissing = !hasPdfDoc
    ? 'Sube al menos 1 PDF o documento'
    : !hasPriceList
      ? 'Sube tu lista de precios'
      : !hasWeb
        ? 'Conecta tu página web oficial'
        : 'Todas las fuentes conectadas';

  // 3. GUARDIA 24/7
  const guardEnabled = Boolean(cfg.guardSchedule?.enabled);
  const hasAnyDayConfigured = Boolean(
    cfg.guardSchedule?.days && Object.values(cfg.guardSchedule.days).some((d) => d?.enabled)
  );
  const hasExtraRule = Boolean(
    (cfg.guardSchedule?.holidays || []).length > 0 ||
    cfg.guardSchedule?.autoTakeoverWhenNoAdvisors === true
  );
  const guardiaPct =
    (guardEnabled ? 45 : 0) +
    (guardEnabled && hasAnyDayConfigured ? 30 : 0) +
    (guardEnabled && hasExtraRule ? 25 : 0);
  const guardiaMissing = !guardEnabled
    ? 'Activa el Modo Guardia para noches y fines de semana'
    : !hasAnyDayConfigured
      ? 'Elige los días de atención humana'
      : !hasExtraRule
        ? 'Agrega feriados o activa relevo sin asesores'
        : 'Modo Guardia 24/7 activo';

  // 4. PLAYBOOK
  const pbEntries = cfg.playbookEntries || [];
  const hasApprovedPb = pbEntries.some((e) => e.status === 'approved');
  const hasReviewedPb = Boolean(reviewedTabs.playbook);
  const hasAnyPbOrReviewed = pbEntries.length > 0 || hasReviewedPb;
  const playbookPct = (hasAnyPbOrReviewed ? 40 : 0) + (hasApprovedPb || (hasReviewedPb && (cfg.unansweredQuestions || []).length === 0) ? 60 : 0);
  const playbookMissing = !hasAnyPbOrReviewed
    ? 'Analiza chats de tus asesores humanos'
    : !hasApprovedPb && pbEntries.some((e) => e.status === 'pending')
      ? 'Aprueba las respuestas sugeridas'
      : playbookPct === 100
        ? 'Playbook listo'
        : 'Revisa preguntas sin responder';

  // 5. VERSIONES
  const hasVersion = (cfg.configVersions || []).length > 0;
  const hasReviewedVersions = Boolean(reviewedTabs.versiones) || (cfg.learnedGuidelines || []).length > 0;
  const versionesPct = (hasVersion ? 50 : 0) + (hasReviewedVersions ? 50 : 0);
  const versionesMissing = !hasVersion
    ? 'Guarda cambios para crear tu versión v1'
    : !hasReviewedVersions
      ? 'Revisa la guía rápida de rollback'
      : 'Historial y respaldo activos';

  const tabs: Record<AgentTabKey, AgentTabProgress> = {
    entrenar: {
      tab: 'entrenar',
      label: 'Entrenar',
      percent: entrenarPct,
      isComplete: entrenarPct === 100,
      missingHint: entrenarMissing,
    },
    documentos: {
      tab: 'documentos',
      label: 'Fuentes / Web',
      percent: docsPct,
      isComplete: docsPct === 100,
      missingHint: docsMissing,
    },
    guardia: {
      tab: 'guardia',
      label: 'Guardia 24/7',
      percent: guardiaPct,
      isComplete: guardiaPct === 100,
      missingHint: guardiaMissing,
    },
    playbook: {
      tab: 'playbook',
      label: 'Playbook',
      percent: playbookPct,
      isComplete: playbookPct === 100,
      missingHint: playbookMissing,
    },
    versiones: {
      tab: 'versiones',
      label: 'Versiones',
      percent: versionesPct,
      isComplete: versionesPct === 100,
      missingHint: versionesMissing,
    },
  };

  const overallPercent = Math.round(
    (Object.keys(WEIGHTS) as AgentTabKey[]).reduce((acc, k) => acc + tabs[k].percent * WEIGHTS[k], 0)
  );

  return { overallPercent, tabs };
}
