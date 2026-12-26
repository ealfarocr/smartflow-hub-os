import { describe, it, expect } from 'vitest';
import { getIndustryTemplate, INDUSTRY_TEMPLATES, detectCurrencyFromTimezone } from './industryTemplates';

describe('industryTemplates — plantillas de pipeline por industria', () => {
  it('devuelve etapas específicas para inmobiliaria, salud y automotriz', () => {
    expect(getIndustryTemplate('inmobiliaria').stages.map((s) => s.label)).toContain('Precalificado');
    expect(getIndustryTemplate('salud').stages.map((s) => s.label)).toContain('Cita Agendada');
    expect(getIndustryTemplate('automotriz').stages.map((s) => s.label)).toContain('Financiamiento');
  });

  it('usa plantilla general como respaldo para industrias desconocidas', () => {
    const tpl = getIndustryTemplate('industria-inexistente');
    expect(tpl.id).toBe('general');
    expect(tpl.stages.length).toBeGreaterThanOrEqual(4);
  });

  it('todas las plantillas incluyen etapa de cierre Venta Realizada (compatible con Meta CAPI)', () => {
    for (const tpl of Object.values(INDUSTRY_TEMPLATES)) {
      expect(tpl.stages.some((s) => s.label === 'Venta Realizada')).toBe(true);
    }
  });

  it('detecta moneda principal desde la zona horaria', () => {
    expect(detectCurrencyFromTimezone('America/Costa_Rica')).toBe('CRC');
    expect(detectCurrencyFromTimezone('America/Mexico_City')).toBe('MXN');
    expect(detectCurrencyFromTimezone('America/Bogota')).toBe('COP');
    expect(detectCurrencyFromTimezone('America/Lima')).toBe('PEN');
    expect(detectCurrencyFromTimezone('America/Santiago')).toBe('CLP');
    expect(detectCurrencyFromTimezone('America/Argentina/Buenos_Aires')).toBe('ARS');
    expect(detectCurrencyFromTimezone('America/Guatemala')).toBe('GTQ');
    expect(detectCurrencyFromTimezone('America/Tegucigalpa')).toBe('HNL');
    expect(detectCurrencyFromTimezone('America/Managua')).toBe('NIO');
    expect(detectCurrencyFromTimezone('America/Santo_Domingo')).toBe('DOP');
    expect(detectCurrencyFromTimezone('Europe/Madrid')).toBe('EUR');
    expect(detectCurrencyFromTimezone('America/New_York')).toBe('USD');
  });
});
