import { describe, it, expect } from 'vitest';
import {
  createAgentVersionSnapshot,
  applyAgentVersionRollback,
  removeLearnedGuidelineAt,
  MAX_AGENT_VERSIONS,
} from './agentVersioning';
import { AIAgentConfig } from '@/types';

describe('agentVersioning — versionado y rollback del Agente IA', () => {
  it('crea versiones incrementales y respeta el límite MAX_AGENT_VERSIONS', () => {
    let cfg: AIAgentConfig = { knowledgeFiles: [], productFiles: [], strictMode: true };
    for (let i = 0; i < MAX_AGENT_VERSIONS + 3; i++) {
      const versions = createAgentVersionSnapshot(cfg, `Conocimiento ${i}`, {
        createdBy: 'owner@test.com',
        nowIso: `2026-12-18T00:00:${String(i).padStart(2, '0')}Z`,
      });
      cfg = { ...cfg, configVersions: versions };
    }
    expect(cfg.configVersions).toHaveLength(MAX_AGENT_VERSIONS);
    expect(cfg.configVersions![0].version).toBe(MAX_AGENT_VERSIONS + 3);
  });

  it('restaura una versión previa preservando archivos adjuntos no manuales', () => {
    const base: AIAgentConfig = {
      knowledgeFiles: [
        { name: 'brochure.pdf', url: 'https://storage/brochure.pdf', type: 'application/pdf' },
        { name: 'Información del proyecto', url: 'manual', type: 'text/plain', content: 'Nuevo texto roto' },
      ],
      productFiles: [],
      strictMode: false,
      customSystemPrompt: 'Prompt v2',
      learnedGuidelines: ['Regla v2'],
    };
    const v1 = createAgentVersionSnapshot(
      { knowledgeFiles: [], productFiles: [], strictMode: true, customSystemPrompt: 'Prompt v1', learnedGuidelines: ['Regla v1'] },
      'Texto v1 bueno'
    )[0];

    const restored = applyAgentVersionRollback(base, v1);
    expect(restored.manualKnowledge).toBe('Texto v1 bueno');
    expect(restored.config.strictMode).toBe(true);
    expect(restored.config.customSystemPrompt).toBe('Prompt v1');
    expect(restored.config.learnedGuidelines).toEqual(['Regla v1']);
    expect(restored.config.knowledgeFiles.some((f) => f.name === 'brochure.pdf')).toBe(true);
    expect(restored.config.knowledgeFiles.find((f) => f.url === 'manual')?.content).toBe('Texto v1 bueno');
  });

  it('elimina un aprendizaje específico sin afectar los demás', () => {
    expect(removeLearnedGuidelineAt(['A', 'B', 'C'], 1)).toEqual(['A', 'C']);
  });
});
