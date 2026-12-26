export const PRICE_CAP_USD = 197;

export interface CheckoutTool {
  id: string;
  key: string;
  emoji: string;
  label: string;
  desc: string;
  price: number;
}

export interface PackConfig {
  label: string;
  tools: string[];
  price: number;
  originalPrice: number;
}

export const CHECKOUT_TOOLS: CheckoutTool[] = [
  {
    id: 't2',
    key: 'hasMultiAgent',
    emoji: '💬',
    label: 'WhatsApp Coexistente',
    desc: 'CRM profesional multi-agente con conexión oficial de WhatsApp API y 300 créditos de reactivación.',
    price: 69,
  },
  {
    id: 't3',
    key: 'hasAiAgent',
    emoji: '🤖',
    label: 'Agente IA 24/7',
    desc: 'IA que responde, califica y agenda citas automáticamente en el chat.',
    price: 49,
  },
  {
    id: 't4',
    key: 'hasQualityAuditor',
    emoji: '🛡️',
    label: 'Auditor IA',
    desc: 'Audita chats, evalúa asesores y detecta cierres perdidos con IA.',
    price: 25,
  },
  {
    id: 't5',
    key: 'hasPaymentLinks',
    emoji: '💳',
    label: 'Links de Pago',
    desc: 'Genera enlaces de pago y cobro seguro por WhatsApp con tarjeta o PayPal.',
    price: 12,
  },
  {
    id: 't6',
    key: 'hasQuotes',
    emoji: '📄',
    label: 'Cotizaciones PDF',
    desc: 'Genera cotizaciones y propuestas PDF profesionales en segundos.',
    price: 15,
  },
  {
    id: 't7',
    key: 'hasCatalog',
    emoji: '📁',
    label: 'Catálogo',
    desc: 'Organiza productos, servicios y precios para tus cotizaciones.',
    price: 27,
  },
  {
    id: 't9',
    key: 'hasAgenda',
    emoji: '🗓️',
    label: 'Agenda Inteligente',
    desc: 'Calendario para agendar citas con recordatorios y confirmación automática.',
    price: 20,
  },
];

export const PACK_CONFIG: Record<string, PackConfig> = {
  esencial: {
    label: 'Pack Esencial',
    tools: ['hasMultiAgent', 'hasAiAgent'],
    price: 100,
    originalPrice: 118,
  },
  equipo: {
    label: 'Pack Equipo',
    tools: ['hasMultiAgent', 'hasAiAgent', 'hasMultiAgentPanel', 'hasQuotes'],
    price: 113,
    originalPrice: 133,
  },
  completo: {
    label: 'Stack Completo',
    tools: [
      'hasMultiAgent',
      'hasAiAgent',
      'hasMultiAgentPanel',
      'hasQualityAuditor',
      'hasPaymentLinks',
      'hasQuotes',
      'hasCatalog',
      'hasAgenda',
    ],
    price: 167,
    originalPrice: 197,
  },
};

export const PROMO_CODES: Record<string, number> = {
  SMARTFLOW15: 0.15,
};

const VALID_TOOL_KEYS = new Set<string>([
  ...CHECKOUT_TOOLS.map((t) => t.key),
  'hasMultiAgentPanel',
]);

export function parseToolsParam(raw: string | null): string[] {
  if (!raw) return [];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const part of raw.split(',')) {
    const key = part.trim();
    if (!key || !VALID_TOOL_KEYS.has(key) || seen.has(key)) continue;
    seen.add(key);
    result.push(key);
  }
  return result;
}

export interface CalculateCheckoutTotalInput {
  selectedTools: string[];
  packKey?: string | null;
  promoCode?: string | null;
  ignorePackMode?: boolean;
}

export interface CalculateCheckoutTotalResult {
  rawTotal: number;
  cappedTotal: number;
  isCapped: boolean;
  discountPercent: number;
  discountAmount: number;
  finalTotal: number;
  appliedPromoCode: string | null;
  activePack: PackConfig | null;
}

export function calculateCheckoutTotal(
  input: CalculateCheckoutTotalInput
): CalculateCheckoutTotalResult {
  const { selectedTools, packKey, promoCode, ignorePackMode = false } = input;
  const activePack =
    !ignorePackMode && packKey && PACK_CONFIG[packKey] ? PACK_CONFIG[packKey] : null;

  if (activePack) {
    return {
      rawTotal: activePack.originalPrice,
      cappedTotal: activePack.originalPrice,
      isCapped: false,
      discountPercent: 15,
      discountAmount: activePack.originalPrice - activePack.price,
      finalTotal: activePack.price,
      appliedPromoCode: null,
      activePack,
    };
  }

  const uniqueTools = Array.from(new Set(selectedTools));
  const rawTotal = uniqueTools.reduce((acc, key) => {
    const tool = CHECKOUT_TOOLS.find((t) => t.key === key);
    return acc + (tool?.price ?? 0);
  }, 0);

  const isCapped = rawTotal > PRICE_CAP_USD;
  const cappedTotal = isCapped ? PRICE_CAP_USD : rawTotal;

  const normalizedPromo = promoCode?.trim().toUpperCase() || '';
  const promoRate = PROMO_CODES[normalizedPromo] ?? 0;

  if (promoRate > 0 && cappedTotal > 0) {
    const finalTotal = Math.round(cappedTotal * (1 - promoRate));
    return {
      rawTotal,
      cappedTotal,
      isCapped,
      discountPercent: Math.round(promoRate * 100),
      discountAmount: cappedTotal - finalTotal,
      finalTotal,
      appliedPromoCode: normalizedPromo,
      activePack: null,
    };
  }

  return {
    rawTotal,
    cappedTotal,
    isCapped,
    discountPercent: 0,
    discountAmount: 0,
    finalTotal: cappedTotal,
    appliedPromoCode: null,
    activePack: null,
  };
}
