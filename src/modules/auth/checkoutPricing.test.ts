import { describe, it, expect } from 'vitest';
import {
  CHECKOUT_TOOLS,
  PACK_CONFIG,
  PRICE_CAP_USD,
  calculateCheckoutTotal,
  parseToolsParam,
} from './checkoutPricing';

describe('checkoutPricing', () => {
  it('devuelve $0 cuando no hay módulos seleccionados (CRM gratis)', () => {
    const result = calculateCheckoutTotal({ selectedTools: [] });
    expect(result).toEqual({
      rawTotal: 0,
      cappedTotal: 0,
      isCapped: false,
      discountPercent: 0,
      discountAmount: 0,
      finalTotal: 0,
      appliedPromoCode: null,
      activePack: null,
    });
  });

  it('suma módulos individuales correctamente sin exceder el tope', () => {
    const result = calculateCheckoutTotal({
      selectedTools: ['hasMultiAgent', 'hasAiAgent', 'hasPaymentLinks'],
    });
    expect(result.rawTotal).toBe(69 + 49 + 12);
    expect(result.cappedTotal).toBe(130);
    expect(result.isCapped).toBe(false);
    expect(result.finalTotal).toBe(130);
  });

  it('aplica el tope máximo de $197 cuando todos los módulos superan ese monto', () => {
    const allKeys = CHECKOUT_TOOLS.map((t) => t.key);
    const result = calculateCheckoutTotal({ selectedTools: allKeys });
    expect(result.rawTotal).toBe(217);
    expect(result.cappedTotal).toBe(PRICE_CAP_USD);
    expect(result.isCapped).toBe(true);
    expect(result.finalTotal).toBe(197);
  });

  it('calcula exactamente los precios de los 3 packs oficiales', () => {
    const esencial = calculateCheckoutTotal({ selectedTools: [], packKey: 'esencial' });
    expect(esencial.finalTotal).toBe(100);
    expect(esencial.rawTotal).toBe(118);
    expect(esencial.discountAmount).toBe(18);
    expect(esencial.activePack).toEqual(PACK_CONFIG.esencial);

    const equipo = calculateCheckoutTotal({ selectedTools: [], packKey: 'equipo' });
    expect(equipo.finalTotal).toBe(113);
    expect(equipo.rawTotal).toBe(133);
    expect(equipo.discountAmount).toBe(20);
    expect(equipo.activePack?.tools).toContain('hasMultiAgentPanel');
    expect(equipo.activePack?.tools).toContain('hasQuotes');

    const completo = calculateCheckoutTotal({ selectedTools: [], packKey: 'completo' });
    expect(completo.finalTotal).toBe(167);
    expect(completo.rawTotal).toBe(197);
    expect(completo.discountAmount).toBe(30);
  });

  it('aplica el cupón SMARTFLOW15 (15%) en selección a la carta', () => {
    const result = calculateCheckoutTotal({
      selectedTools: ['hasMultiAgent', 'hasAiAgent'],
      promoCode: 'smartflow15',
    });
    expect(result.cappedTotal).toBe(118);
    expect(result.appliedPromoCode).toBe('SMARTFLOW15');
    expect(result.discountPercent).toBe(15);
    expect(result.finalTotal).toBe(Math.round(118 * 0.85));
    expect(result.discountAmount).toBe(118 - result.finalTotal);
  });

  it('NO aplica doble descuento cuando ya viene un pack con SMARTFLOW15', () => {
    const result = calculateCheckoutTotal({
      selectedTools: PACK_CONFIG.esencial.tools,
      packKey: 'esencial',
      promoCode: 'SMARTFLOW15',
    });
    expect(result.finalTotal).toBe(100);
    expect(result.appliedPromoCode).toBeNull();
    expect(result.discountAmount).toBe(18);
  });

  it('ignora el pack cuando ignorePackMode es true y calcula a la carta', () => {
    const result = calculateCheckoutTotal({
      selectedTools: [],
      packKey: 'equipo',
      promoCode: 'SMARTFLOW15',
      ignorePackMode: true,
    });
    expect(result.activePack).toBeNull();
    expect(result.finalTotal).toBe(0);
    expect(result.appliedPromoCode).toBeNull();
  });

  it('filtra claves inválidas y duplicadas en parseToolsParam', () => {
    expect(
      parseToolsParam('hasMultiAgent, invalidTool, hasAiAgent, hasMultiAgent, hasMultiAgentPanel, ')
    ).toEqual(['hasMultiAgent', 'hasAiAgent', 'hasMultiAgentPanel']);
    expect(parseToolsParam(null)).toEqual([]);
    expect(parseToolsParam('')).toEqual([]);
  });
});
