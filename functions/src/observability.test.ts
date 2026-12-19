import { describe, it, expect } from 'vitest';
import { createCorrelationId, redactLogPayload } from './observability';

describe('observability — correlationId y redacción de PII en logs', () => {
  it('genera correlationIds únicos con prefijo', () => {
    const a = createCorrelationId('wa');
    const b = createCorrelationId('wa');
    expect(a.startsWith('wa_')).toBe(true);
    expect(a).not.toBe(b);
  });

  it('redacta tokens, secretos, teléfonos y textos conservando IDs operativos', () => {
    const safe = redactLogPayload({
      correlationId: 'wa_123',
      tenantId: 't-1',
      conversationId: 'conv-1',
      phone: '+50688887777',
      accessToken: 'EAAB-super-secret',
      text: 'Hola quiero comprar',
      nested: { appSecret: 'sec123', status: 'ok' },
    });

    expect(safe.correlationId).toBe('wa_123');
    expect(safe.tenantId).toBe('t-1');
    expect(safe.conversationId).toBe('conv-1');
    expect(safe.phone).toBe('[REDACTED:12]');
    expect(safe.accessToken).toBe('[REDACTED:17]');
    expect(safe.text).toBe('[REDACTED:19]');
    expect((safe.nested as any).appSecret).toBe('[REDACTED:6]');
    expect((safe.nested as any).status).toBe('ok');
  });
});
