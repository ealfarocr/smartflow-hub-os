import { describe, expect, it } from 'vitest';
import {
  buildNormalizedFeatures,
  calculateExpectedBillingAmount,
  isCapturedAmountValid,
} from './billingPricing';

describe('billingPricing', () => {
  it('calcula precios individuales, tope $197, packs y cupón SMARTFLOW15', () => {
    expect(calculateExpectedBillingAmount({ selectedFeatures: [] }).finalTotal).toBe(0);
    expect(
      calculateExpectedBillingAmount({ selectedFeatures: ['hasMultiAgent', 'hasAiAgent'] }).finalTotal
    ).toBe(118);
    expect(
      calculateExpectedBillingAmount({
        selectedFeatures: ['hasMultiAgent', 'hasAiAgent'],
        packKey: 'esencial',
      }).finalTotal
    ).toBe(100);
    expect(
      calculateExpectedBillingAmount({
        selectedFeatures: ['hasMultiAgent', 'hasAiAgent'],
        promoCode: 'smartflow15',
      }).finalTotal
    ).toBe(100);
    const full = calculateExpectedBillingAmount({
      selectedFeatures: [
        'hasMultiAgent',
        'hasAiAgent',
        'hasQualityAuditor',
        'hasPaymentLinks',
        'hasQuotes',
        'hasCatalog',
        'hasAgenda',
      ],
    });
    expect(full.isCapped).toBe(true);
    expect(full.finalTotal).toBe(197);
  });

  it('valida monto y moneda capturados en PayPal', () => {
    expect(isCapturedAmountValid({ currency_code: 'USD', value: '100.00' }, 100)).toBe(true);
    expect(isCapturedAmountValid({ currency_code: 'USD', value: '99.99' }, 100)).toBe(true);
    expect(isCapturedAmountValid({ currency_code: 'USD', value: '0.01' }, 100)).toBe(false);
    expect(isCapturedAmountValid({ currency_code: 'CRC', value: '50000' }, 100)).toBe(false);
    expect(isCapturedAmountValid(null, 10)).toBe(false);
    expect(isCapturedAmountValid(null, 0)).toBe(true);
  });

  it('normaliza features asegurando módulos base y acoplamiento WhatsApp', () => {
    const f = buildNormalizedFeatures(['hasMultiAgent', 'hasQuotes']);
    expect(f.hasCrm).toBe(true);
    expect(f.hasTasks).toBe(true);
    expect(f.hasPackages).toBe(true);
    expect(f.hasMultiAgent).toBe(true);
    expect(f.hasMultiAgentPanel).toBe(true);
    expect(f.hasIntegrations).toBe(true);
    expect(f.hasQuotes).toBe(true);
    expect(f.hasAiAgent).toBe(false);
  });
});
