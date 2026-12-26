import { describe, it, expect } from 'vitest';
import {
  extractPriceTokens,
  hasCommercialClaim,
  validateAiReplyClaims,
} from './aiGuardrails';

describe('aiGuardrails', () => {
  const source = 'Ofrecemos limpieza dental en $45 USD y blanqueamiento en $120 USD. Atendemos lunes a sábado de 8am a 6pm.';

  it('extrae tokens de precio correctamente', () => {
    const tokens = extractPriceTokens(source);
    expect(tokens.has('45')).toBe(true);
    expect(tokens.has('120')).toBe(true);
  });

  it('acepta precios que existen en la fuente oficial', () => {
    const res = validateAiReplyClaims('La limpieza dental cuesta $45 USD.', source);
    expect(res.ok).toBe(true);
    expect(res.violations).toHaveLength(0);
  });

  it('bloquea precios inventados', () => {
    const res = validateAiReplyClaims('Te la dejo en $30 USD solo hoy.', source);
    expect(res.ok).toBe(false);
    expect(res.reason).toBe('price_not_in_source');
    expect(res.invalidTokens).toContain('30');
  });

  it('bloquea envío gratis no respaldado', () => {
    const res = validateAiReplyClaims('¡Claro! Incluye envío gratis a todo el país.', source);
    expect(res.ok).toBe(false);
    expect(res.reason).toBe('free_shipping_not_in_source');
  });

  it('bloquea descuentos/promos/regalos inventados', () => {
    expect(validateAiReplyClaims('Tenemos promoción 2x1 este fin de semana.', source).ok).toBe(false);
    expect(validateAiReplyClaims('Te damos un descuento especial por pagar hoy.', source).ok).toBe(false);
    expect(validateAiReplyClaims('Llevas una consulta de regalo.', source).ok).toBe(false);
  });

  it('bloquea garantías o aprobaciones garantizadas inventadas', () => {
    expect(validateAiReplyClaims('Tienes garantía escrita con devolución 100%.', source).ok).toBe(false);
    expect(validateAiReplyClaims('Seguro te aprueban el crédito hoy mismo.', source).ok).toBe(false);
  });

  it('PERMITE negaciones legítimas (no ofrecemos envío gratis / sin descuentos adicionales)', () => {
    expect(validateAiReplyClaims('No ofrecemos envío gratis por el momento.', source).ok).toBe(true);
    expect(validateAiReplyClaims('Ese es el precio final sin descuentos adicionales.', source).ok).toBe(true);
    expect(validateAiReplyClaims('No garantizamos aprobación ni devolución 100%.', source).ok).toBe(true);
  });

  it('PERMITE derivar una consulta de descuento al asesor', () => {
    expect(validateAiReplyClaims('El tema de descuento lo confirma un asesor directamente. Te lo consulto.', source).ok).toBe(true);
  });

  it('detecta afirmaciones comerciales con hasCommercialClaim', () => {
    expect(hasCommercialClaim('Hola, ¿cómo te llamas?')).toBe(false);
    expect(hasCommercialClaim('Tiene un costo de $45 USD.')).toBe(true);
    expect(hasCommercialClaim('Incluye envío gratis.')).toBe(true);
  });
});
