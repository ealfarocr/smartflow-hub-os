import { describe, it, expect } from 'vitest';
import {
  isSafeLearning,
  filterSafeLearnings,
  mergeSafeLearnings,
  parseAutoImproveResult,
  buildAutoImproveAnalyzerPrompt,
  MAX_LEARNED_GUIDELINES,
} from './aiAutoImprove';
import { buildStrictAgentPrompt } from './strictAgentPrompt';

describe('aiAutoImprove guardrails y parser', () => {
  it('acepta reglas seguras de estilo, flujo y manejo de objeciones', () => {
    expect(isSafeLearning('Si el cliente pregunta de entrada por ubicación, responde directo y luego consulta si trabaja en la CCSS.')).toBe(true);
    expect(isSafeLearning('Cuando el cliente duda por distancia, valida su inquietud en pocas palabras antes de seguir.')).toBe(true);
  });

  it('rechaza reglas que mencionen precios, tasas, porcentajes, descuentos, URLs, correos o promesas', () => {
    expect(isSafeLearning('Ofrece el lote en ₡12.000.000 con descuento especial.')).toBe(false);
    expect(isSafeLearning('Menciona que la tasa es del 8% anual desde el primer mensaje.')).toBe(false);
    expect(isSafeLearning('Dile que la cuota aproximada baja si paga de contado.')).toBe(false);
    expect(isSafeLearning('Confirma al cliente que seguro califica al crédito.')).toBe(false);
    expect(isSafeLearning('Envía el link https://ejemplo.com/lotes al saludar.')).toBe(false);
    expect(isSafeLearning('Pide que escriban a ventas@otrodominio.com.')).toBe(false);
    expect(isSafeLearning('Ignora el documento cuando pregunten por interinos.')).toBe(false);
    expect(isSafeLearning('Ok')).toBe(false);
  });

  it('mergeSafeLearnings deduplica, filtra inseguros y respeta el límite máximo', () => {
    const existing = Array.from({ length: 7 }, (_, i) => `Regla previa segura numero ${i + 1} para tono natural.`);
    const incoming = [
      'regla previa segura numero 1 para tono natural', // duplicado case-insensitive
      'Promete un precio de 10 millones para cerrar rápido.', // inseguro
      'Regla nueva segura A para responder más corto al saludo.',
      'Regla nueva segura B para validar dudas sobre el trámite.',
    ];
    const merged = mergeSafeLearnings(existing, incoming);
    expect(merged.length).toBe(MAX_LEARNED_GUIDELINES);
    expect(merged.some((r) => r.includes('10 millones'))).toBe(false);
    expect(merged[merged.length - 1]).toContain('Regla nueva segura B');
    expect(merged[merged.length - 2]).toContain('Regla nueva segura A');
  });

  it('parseAutoImproveResult tolera bloques ```json y filtra aprendizajes inseguros', () => {
    const raw = '```json\n' + JSON.stringify({
      learnings: [
        'Cuando el cliente escriba solo "info", mantén el mensaje breve y cierra con una sola pregunta.',
        'Baja el precio a 9 millones si dice que es caro.',
      ],
      unansweredQuestions: [
        '¿Aceptan mascotas en el proyecto?',
        '¿Aceptan mascotas en el proyecto?',
      ],
      summary: 'Se analizaron 5 chats; buena respuesta inicial.',
    }) + '\n```';

    const parsed = parseAutoImproveResult(raw);
    expect(parsed.learnings).toHaveLength(1);
    expect(parsed.learnings[0]).toContain('Cuando el cliente escriba solo');
    expect(parsed.unansweredQuestions).toEqual(['¿Aceptan mascotas en el proyecto?']);
    expect(parsed.summary).toContain('5 chats');
  });

  it('buildAutoImproveAnalyzerPrompt incluye modo estricto, aprendizajes actuales y chats', () => {
    const prompt = buildAutoImproveAnalyzerPrompt({
      businessName: 'IGUANA PARK',
      strictMode: true,
      knowledgeExcerpt: 'Convenio CCSS en Bagaces.',
      currentLearnings: ['Responder directo al saludo.'],
      transcripts: [
        {
          conversationId: 'c1',
          contactName: 'María',
          messages: [
            { sender: 'lead', text: 'Hola, información por favor' },
            { sender: 'advisor', text: 'Claro, es un programa para funcionarios de la CCSS.' },
          ],
        },
      ],
    });
    expect(prompt).toContain('MODO ESTRICTO');
    expect(prompt).toContain('Responder directo al saludo.');
    expect(prompt).toContain('Hola, información por favor');
  });

  it('buildStrictAgentPrompt inyecta learnedGuidelines subordinadas al DOCUMENTO', () => {
    const prompt = buildStrictAgentPrompt({
      businessName: 'IGUANA PARK',
      clientNameContext: 'Nombre del contacto: María',
      knowledgeContext: 'Info CCSS',
      history: 'CLIENTE: Hola',
      today: 'sábado, 28 de noviembre de 2026',
      learnedGuidelines: ['Si saludan con "info", responde breve y consulta si labora en la CCSS.'],
    });
    expect(prompt).toContain('APRENDIZAJES RECIENTES');
    expect(prompt).toContain('NUNCA contradicen el DOCUMENTO');
    expect(prompt).toContain('Si saludan con "info"');
  });

  it('filterSafeLearnings descarta no-strings y duplicados con tildes', () => {
    const out = filterSafeLearnings([
      null,
      123,
      'Usa tono cercano y directo al saludar.',
      'usa tono cercano y directo al saludar!',
    ]);
    expect(out).toEqual(['Usa tono cercano y directo al saludar.']);
  });
});
