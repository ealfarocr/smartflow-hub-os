import { describe, it, expect } from 'vitest';
import {
  isHumanAdvisorMessage,
  parseHumanPlaybookJson,
  mergePendingPlaybookEntries,
  formatApprovedPlaybookBlock,
} from './humanPlaybook';

describe('humanPlaybook', () => {
  it('distingue mensajes humanos de mensajes del bot ai.*', () => {
    expect(isHumanAdvisorMessage({ sender: 'advisor', externalId: 'wamid.123', text: 'Hola con gusto' })).toBe(true);
    expect(isHumanAdvisorMessage({ sender: 'advisor', externalId: 'ai.abcd1234', text: 'Hola soy bot' })).toBe(false);
    expect(isHumanAdvisorMessage({ sender: 'lead', externalId: 'wamid.123', text: 'Hola' })).toBe(false);
  });

  it('parsea JSON válido de playbook y preguntas sin cubrir', () => {
    const raw = JSON.stringify({
      entries: [
        { objection: 'Está muy caro', winningReply: 'Entiendo, por eso manejamos pagos por etapas.', context: 'Manejo de precio' },
      ],
      unansweredQuestions: ['¿Aceptan pagos con tarjeta internacional?'],
    });
    const parsed = parseHumanPlaybookJson(raw);
    expect(parsed.entries).toHaveLength(1);
    expect(parsed.unansweredQuestions).toHaveLength(1);
  });

  it('mergePendingPlaybookEntries no duplica ni sobrescribe aprobadas', () => {
    const existing = [
      { id: 'pb_1', objection: 'Está muy caro', winningReply: 'Aprobada por dueño', extractedAt: '2026-12-20', status: 'approved' as const },
    ];
    const merged = mergePendingPlaybookEntries(existing, [
      { objection: 'esta muy caro', winningReply: 'Otra distinta' },
      { objection: 'Cuánto tarda la entrega', winningReply: 'Entregamos en 48h hábiles según tu zona.' },
    ]);
    expect(merged).toHaveLength(2);
    expect(merged[0].winningReply).toBe('Aprobada por dueño');
    expect(merged[1].status).toBe('pending');
  });

  it('formatApprovedPlaybookBlock solo inyecta entradas approved', () => {
    const block = formatApprovedPlaybookBlock([
      { id: '1', objection: 'Objeción A', winningReply: 'Respuesta A', extractedAt: '2026', status: 'approved' },
      { id: '2', objection: 'Objeción B', winningReply: 'Respuesta B', extractedAt: '2026', status: 'pending' },
    ]);
    expect(block).toContain('Respuesta A');
    expect(block).not.toContain('Respuesta B');
  });
});
