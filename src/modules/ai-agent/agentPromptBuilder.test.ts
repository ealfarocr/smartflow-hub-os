import { describe, it, expect } from 'vitest';
import {
  AGENT_TONE_PRESETS,
  buildFriendlyAgentKnowledge,
} from './agentPromptBuilder';

describe('agentPromptBuilder', () => {
  it('incluye los 4 tonos amigables con instrucción y saludo', () => {
    expect(AGENT_TONE_PRESETS).toHaveLength(4);
    expect(AGENT_TONE_PRESETS.map((t) => t.id)).toEqual([
      'amigable',
      'profesional',
      'vendedor',
      'directo',
    ]);
    for (const preset of AGENT_TONE_PRESETS) {
      expect(preset.instruction.length).toBeGreaterThan(20);
      expect(preset.sampleGreeting.length).toBeGreaterThan(10);
    }
  });

  it('construye manualKnowledge y promptOverrides limpios y genéricos', () => {
    const res = buildFriendlyAgentKnowledge({
      businessName: 'Clínica Sonrisa',
      industry: 'Salud / Clínicas',
      whatYouSell: 'Limpiezas dentales, blanqueamiento y ortodoncia.',
      pricesAndHours: 'Limpieza $45 USD. Lunes a sábado 8am a 6pm.',
      tone: 'amigable',
      escalateRule: 'Si el cliente pide urgencia médica o descuento especial.',
    });

    expect(res.manualKnowledge).toContain('NEGOCIO: Clínica Sonrisa');
    expect(res.manualKnowledge).toContain('INDUSTRIA: Salud / Clínicas');
    expect(res.manualKnowledge).toContain('QUÉ OFRECEMOS:');
    expect(res.manualKnowledge).toContain('PRECIOS Y HORARIOS:');
    expect(res.manualKnowledge).toContain('CUÁNDO PASAR A UN HUMANO:');
    expect(res.promptOverrides).toContain('Cercano y amable');
    expect(res.promptOverrides).toContain('REGLA DE ESCALAMIENTO:');
    expect(res.manualKnowledge).not.toMatch(/Iguana Park|CCSS|Bagaces/i);
  });

  it('omite secciones vacías y aplica el tono seleccionado', () => {
    const res = buildFriendlyAgentKnowledge({
      businessName: 'Ferretería Central',
      industry: 'Ecommerce / Retail',
      whatYouSell: '',
      pricesAndHours: '',
      tone: 'directo',
    });

    expect(res.manualKnowledge).toContain('NEGOCIO: Ferretería Central');
    expect(res.manualKnowledge).not.toContain('QUÉ OFRECEMOS:');
    expect(res.manualKnowledge).not.toContain('PRECIOS Y HORARIOS:');
    expect(res.manualKnowledge).not.toContain('CUÁNDO PASAR A UN HUMANO:');
    expect(res.promptOverrides).toContain('Breve y directo');
    expect(res.promptOverrides).not.toContain('REGLA DE ESCALAMIENTO:');
  });
});
