import { describe, it, expect } from 'vitest';
import {
  parseInboxSuggestJson,
  parseInboxSummarizeJson,
  parseSupportCopilotJson,
  parseAuditAiJson,
  toTimestampMs,
} from './aiCopilots';

describe('aiCopilots parsers', () => {
  it('parseInboxSuggestJson extrae sugerencia y razonamiento', () => {
    const res = parseInboxSuggestJson('```json\n{"suggestion":"Hola, te comparto el precio.","reasoning":"Responde directo."}\n```');
    expect(res).toEqual({
      suggestion: 'Hola, te comparto el precio.',
      reasoning: 'Responde directo.',
    });
  });

  it('parseInboxSummarizeJson normaliza sentimiento y campos', () => {
    const res = parseInboxSummarizeJson('{"summary":"Cliente interesado.","intent":"Cotizar","nextStep":"Enviar PDF","sentiment":"POSITIVE"}');
    expect(res).toEqual({
      summary: 'Cliente interesado.',
      intent: 'Cotizar',
      nextStep: 'Enviar PDF',
      sentiment: 'positive',
    });

    const fallback = parseInboxSummarizeJson('{"summary":"Duda","sentiment":"raro"}');
    expect(fallback.sentiment).toBe('neutral');
  });

  it('parseSupportCopilotJson valida suggestedRoute y shouldEscalate', () => {
    const ok = parseSupportCopilotJson('{"reply":"Ve a Integraciones.","suggestedRoute":"/integraciones","shouldEscalate":false}');
    expect(ok).toEqual({
      reply: 'Ve a Integraciones.',
      suggestedRoute: '/integraciones',
      shouldEscalate: false,
    });

    const invalidRoute = parseSupportCopilotJson('{"reply":"Hola","suggestedRoute":"https://evil.com","shouldEscalate":true}');
    expect(invalidRoute.suggestedRoute).toBeUndefined();
    expect(invalidRoute.shouldEscalate).toBe(true);
  });

  it('parseAuditAiJson acota score 0..100 y limita listas', () => {
    const res = parseAuditAiJson(
      JSON.stringify({
        overallScore: 145,
        summary: 'Buen ritmo de respuesta.',
        topObjections: ['Precio', 'Tiempo', 'Envío', 'Garantía', 'Pago', 'Extra'],
        missedOpportunities: [
          { contactName: 'Ana', reason: 'Sin seguimiento', suggestedFollowUp: '¿Seguimos?' },
        ],
        coachingTips: ['Cerrar con horario concreto.'],
      }),
      4
    );
    expect(res.overallScore).toBe(100);
    expect(res.topObjections).toHaveLength(5);
    expect(res.missedOpportunities[0].contactName).toBe('Ana');
    expect(res.analyzedCount).toBe(4);
  });
});

describe('toTimestampMs', () => {
  it('convierte Timestamp de Firestore con toMillis', () => {
    expect(toTimestampMs({ toMillis: () => 1700000000000 })).toBe(1700000000000);
  });

  it('convierte objetos planos seconds y _seconds', () => {
    expect(toTimestampMs({ seconds: 1700000000 })).toBe(1700000000000);
    expect(toTimestampMs({ _seconds: 1700000005 })).toBe(1700000005000);
  });

  it('convierte Date, number y string ISO', () => {
    const iso = '2026-12-25T15:00:00.000Z';
    const ms = Date.parse(iso);
    expect(toTimestampMs(new Date(ms))).toBe(ms);
    expect(toTimestampMs(ms)).toBe(ms);
    expect(toTimestampMs(iso)).toBe(ms);
  });

  it('retorna 0 para null, undefined o cadenas inválidas', () => {
    expect(toTimestampMs(null)).toBe(0);
    expect(toTimestampMs(undefined)).toBe(0);
    expect(toTimestampMs('no-es-fecha')).toBe(0);
    expect(toTimestampMs(NaN)).toBe(0);
  });
});
