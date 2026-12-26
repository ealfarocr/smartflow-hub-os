export type AgentTone = 'amigable' | 'profesional' | 'vendedor' | 'directo';

export interface AgentTonePreset {
  id: AgentTone;
  emoji: string;
  label: string;
  desc: string;
  instruction: string;
  sampleGreeting: string;
}

export const AGENT_TONE_PRESETS: AgentTonePreset[] = [
  {
    id: 'amigable',
    emoji: '😊',
    label: 'Cercano y amable',
    desc: 'Cálido, claro y natural. Ideal para clínicas, tiendas y restaurantes.',
    instruction: 'Responde con tono cálido, amable y cercano en español claro. Usa frases cortas y fáciles de entender.',
    sampleGreeting: '¡Hola! Qué gusto saludarte 😊 ¿En qué te podemos ayudar hoy?',
  },
  {
    id: 'profesional',
    emoji: '💼',
    label: 'Profesional',
    desc: 'Respetuoso, confiable y ordenado. Ideal para servicios y B2B.',
    instruction: 'Responde con tono profesional, respetuoso y preciso. Mantén claridad en requisitos, tiempos y próximos pasos.',
    sampleGreeting: 'Hola, gracias por comunicarte con nosotros. ¿Cómo podemos asesorarte hoy?',
  },
  {
    id: 'vendedor',
    emoji: '🚀',
    label: 'Enfocado en cierre',
    desc: 'Proactivo y orientado a agendar citas o enviar links de pago.',
    instruction: 'Responde con entusiasmo moderado, resuelve dudas rápido y cierra cada mensaje proponiendo un siguiente paso concreto (agendar cita, cotizar o comprar).',
    sampleGreeting: '¡Hola! Con gusto te ayudo hoy. ¿Qué producto o servicio estás buscando para pasarte la mejor opción?',
  },
  {
    id: 'directo',
    emoji: '⚡',
    label: 'Breve y directo',
    desc: 'Respuestas al grano, sin rodeos. Ideal para alto volumen.',
    instruction: 'Responde de forma breve, directa y al grano en máximo 2 o 3 líneas, sin relleno innecesario.',
    sampleGreeting: 'Hola. ¿Qué necesitas consultar hoy?',
  },
];

export interface BusinessInterviewAnswers {
  businessName: string;
  industry: string;
  whatYouSell: string;
  pricesAndHours: string;
  tone: AgentTone;
  escalateRule?: string;
}

export function buildFriendlyAgentKnowledge(answers: BusinessInterviewAnswers): {
  manualKnowledge: string;
  promptOverrides: string;
} {
  const businessName = (answers.businessName || '').trim() || 'Nuestro negocio';
  const industry = (answers.industry || '').trim() || 'General';
  const whatYouSell = (answers.whatYouSell || '').trim();
  const pricesAndHours = (answers.pricesAndHours || '').trim();
  const escalateRule = (answers.escalateRule || '').trim();

  const preset = AGENT_TONE_PRESETS.find((t) => t.id === answers.tone) ?? AGENT_TONE_PRESETS[0];

  const knowledgeSections: string[] = [
    `NEGOCIO: ${businessName}`,
    `INDUSTRIA: ${industry}`,
  ];

  if (whatYouSell) {
    knowledgeSections.push(`QUÉ OFRECEMOS:\n${whatYouSell}`);
  }
  if (pricesAndHours) {
    knowledgeSections.push(`PRECIOS Y HORARIOS:\n${pricesAndHours}`);
  }
  if (escalateRule) {
    knowledgeSections.push(`CUÁNDO PASAR A UN HUMANO:\n${escalateRule}`);
  }

  const overrideLines: string[] = [
    `TONO DE ATENCIÓN (${preset.label}): ${preset.instruction}`,
    'Nunca inventes precios, descuentos ni disponibilidad que no estén escritos en la información del negocio.',
  ];
  if (escalateRule) {
    overrideLines.push(`REGLA DE ESCALAMIENTO: Pasa la conversación a un asesor humano cuando ocurra: ${escalateRule}`);
  }

  return {
    manualKnowledge: knowledgeSections.join('\n\n'),
    promptOverrides: overrideLines.join('\n'),
  };
}
