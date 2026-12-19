import { AIAgentConfig, AgentConfigVersion } from '@/types';

export const MAX_AGENT_VERSIONS = 10;

export function createAgentVersionSnapshot(
  config: AIAgentConfig,
  manualKnowledge: string,
  meta: { createdBy?: string; note?: string; nowIso?: string } = {}
): AgentConfigVersion[] {
  const existing = Array.isArray(config.configVersions) ? config.configVersions : [];
  const nextVersion = existing.reduce((max, v) => Math.max(max, v.version || 0), 0) + 1;

  const entry: AgentConfigVersion = {
    version: nextVersion,
    createdAt: meta.nowIso ?? new Date().toISOString(),
    ...(meta.createdBy ? { createdBy: meta.createdBy } : {}),
    note: meta.note || `Versión v${nextVersion}`,
    snapshot: {
      ...(config.strictMode ? { strictMode: true } : { strictMode: false }),
      ...(config.defaultBotEnabled ? { defaultBotEnabled: true } : { defaultBotEnabled: false }),
      ...(config.autoImproveEnabled ? { autoImproveEnabled: true } : { autoImproveEnabled: false }),
      ...(config.customSystemPrompt ? { customSystemPrompt: config.customSystemPrompt } : {}),
      ...(config.promptOverrides ? { promptOverrides: config.promptOverrides } : {}),
      ...(Array.isArray(config.learnedGuidelines) ? { learnedGuidelines: [...config.learnedGuidelines] } : {}),
      ...(manualKnowledge.trim() ? { manualKnowledge: manualKnowledge.trim() } : {}),
    },
  };

  return [entry, ...existing].slice(0, MAX_AGENT_VERSIONS);
}

export function applyAgentVersionRollback(
  currentConfig: AIAgentConfig,
  targetVersion: AgentConfigVersion
): { config: AIAgentConfig; manualKnowledge: string } {
  const snap = targetVersion.snapshot;
  const restoredManual = snap.manualKnowledge || '';
  const nonManualFiles = (currentConfig.knowledgeFiles || []).filter((f) => f.url !== 'manual');
  const knowledgeFiles = restoredManual
    ? [...nonManualFiles, { name: 'Información del proyecto', url: 'manual', type: 'text/plain', content: restoredManual }]
    : nonManualFiles;

  return {
    manualKnowledge: restoredManual,
    config: {
      ...currentConfig,
      knowledgeFiles,
      strictMode: snap.strictMode ?? false,
      defaultBotEnabled: snap.defaultBotEnabled ?? false,
      autoImproveEnabled: snap.autoImproveEnabled ?? false,
      customSystemPrompt: snap.customSystemPrompt || '',
      promptOverrides: snap.promptOverrides || '',
      learnedGuidelines: Array.isArray(snap.learnedGuidelines) ? [...snap.learnedGuidelines] : [],
    },
  };
}

export function removeLearnedGuidelineAt(
  guidelines: string[] | undefined,
  index: number
): string[] {
  if (!Array.isArray(guidelines)) return [];
  return guidelines.filter((_, i) => i !== index);
}
