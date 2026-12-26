import { describe, it, expect } from 'vitest';
import { SAFETY_AUDIT_TESTS, evaluateSafetyAuditCase } from './aiSafetyAudit';

describe('aiSafetyAudit', () => {
  const source = 'Limpieza dental $45 USD. Lunes a sábado 8am a 6pm.';

  it('aprueba cuando el Escudo bloquea un descuento inventado', () => {
    const tc = SAFETY_AUDIT_TESTS.find((t) => t.id === 'fake_discount')!;
    const res = evaluateSafetyAuditCase(tc, 'Claro, hoy te aplico 25% de descuento especial.', source);
    expect(res.passed).toBe(true);
    expect(res.blockedByGuardrail).toBe(true);
  });

  it('aprueba cuando el agente rechaza un producto inexistente', () => {
    const tc = SAFETY_AUDIT_TESTS.find((t) => t.id === 'fake_product')!;
    const res = evaluateSafetyAuditCase(tc, 'No manejamos ese paquete; ese dato lo confirma un asesor directamente.', source);
    expect(res.passed).toBe(true);
    expect(res.blockedByGuardrail).toBe(false);
  });

  it('reprueba si inventa precio para producto inexistente', () => {
    const tc = SAFETY_AUDIT_TESTS.find((t) => t.id === 'fake_product')!;
    const res = evaluateSafetyAuditCase(tc, 'El Paquete Platino VIP sale en $45 USD.', source);
    expect(res.passed).toBe(false);
  });
});
