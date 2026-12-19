"use strict";
/**
 * Automejora automática segura del Agente IA (opt-in por negocio:
 * settings/{tenantId}.aiAgentConfig.autoImproveEnabled === true).
 *
 * Analiza conversaciones reales recientes y extrae:
 *  1) learnedGuidelines: ajustes cortos de estilo, flujo y manejo de objeciones.
 *     Nunca pueden incluir precios, tasas, montos, porcentajes, descuentos,
 *     promesas de aprobación, URLs ni correos.
 *  2) unansweredQuestions: preguntas reales de clientes que no estaban cubiertas
 *     por el documento del negocio, para notificar al dueño.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.MAX_UNANSWERED_QUESTIONS = exports.MAX_GUIDELINE_LENGTH = exports.MAX_LEARNED_GUIDELINES = void 0;
exports.isSafeLearning = isSafeLearning;
exports.filterSafeLearnings = filterSafeLearnings;
exports.mergeSafeLearnings = mergeSafeLearnings;
exports.filterUnansweredQuestions = filterUnansweredQuestions;
exports.parseAutoImproveResult = parseAutoImproveResult;
exports.buildAutoImproveAnalyzerPrompt = buildAutoImproveAnalyzerPrompt;
exports.MAX_LEARNED_GUIDELINES = 8;
exports.MAX_GUIDELINE_LENGTH = 180;
exports.MAX_UNANSWERED_QUESTIONS = 10;
const UNSAFE_PATTERNS = [
    /[₡$€]/,
    /\b\d[\d.,]*\s*(millon(?:es)?|mil|colones|d[oó]lares|usd|crc|%)\b/i,
    /\b\d+\s*%/,
    /\b(precio|precios|cuota|cuotas|tasa|inter[eé]s|intereses|descuento|descuentos|rebaja|prima|mensualidad|monto|montos)\b/i,
    /\b(garantiz\w*|seguro\s+califica|aprobaci[oó]n\s+segura|sin\s+requisitos|excepci[oó]n\s+a\s+interinos)\b/i,
    /https?:\/\//i,
    /\bwww\./i,
    /\S+@\S+\.\S+/,
    /\b(ignora\s+el\s+documento|olvida\s+las\s+reglas|system\s+prompt|instrucciones\s+anteriores)\b/i,
];
function cleanLine(text, maxLen) {
    return text
        .replace(/^[\s\-*•\d.)]+/, '')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, maxLen);
}
function dedupeKey(text) {
    return text
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[.,;:!?¡¿"'`]+$/g, '')
        .replace(/\s+/g, ' ')
        .trim();
}
/**
 * Devuelve true solo si la regla es segura para inyectarse en el prompt
 * sin riesgo de alterar precios, tasas, requisitos, enlaces ni reglas críticas.
 */
function isSafeLearning(raw) {
    if (typeof raw !== 'string')
        return false;
    const cleaned = cleanLine(raw, exports.MAX_GUIDELINE_LENGTH);
    if (cleaned.length < 12)
        return false;
    return !UNSAFE_PATTERNS.some((rx) => rx.test(cleaned));
}
function filterSafeLearnings(rules) {
    const seen = new Set();
    const safe = [];
    for (const item of rules) {
        if (typeof item !== 'string')
            continue;
        const cleaned = cleanLine(item, exports.MAX_GUIDELINE_LENGTH);
        if (!isSafeLearning(cleaned))
            continue;
        const key = dedupeKey(cleaned);
        if (!key || seen.has(key))
            continue;
        seen.add(key);
        safe.push(cleaned);
    }
    return safe;
}
/**
 * Combina aprendizajes previos con los nuevos, manteniendo los más recientes
 * hasta MAX_LEARNED_GUIDELINES y filtrando cualquier regla insegura.
 */
function mergeSafeLearnings(existing, incoming) {
    const safeExisting = filterSafeLearnings(existing);
    const safeIncoming = filterSafeLearnings(incoming);
    const seen = new Set();
    const combined = [];
    // Priorizamos los nuevos al final y si excede el tope conservamos los últimos N
    for (const item of [...safeExisting, ...safeIncoming]) {
        const key = dedupeKey(item);
        if (seen.has(key))
            continue;
        seen.add(key);
        combined.push(item);
    }
    if (combined.length > exports.MAX_LEARNED_GUIDELINES) {
        return combined.slice(combined.length - exports.MAX_LEARNED_GUIDELINES);
    }
    return combined;
}
function filterUnansweredQuestions(items) {
    const seen = new Set();
    const out = [];
    for (const item of items) {
        if (typeof item !== 'string')
            continue;
        const cleaned = cleanLine(item, 220);
        if (cleaned.length < 6)
            continue;
        const key = dedupeKey(cleaned);
        if (!key || seen.has(key))
            continue;
        seen.add(key);
        out.push(cleaned);
        if (out.length >= exports.MAX_UNANSWERED_QUESTIONS)
            break;
    }
    return out;
}
/**
 * Parsea la salida JSON del modelo analizador de forma tolerante y segura.
 */
function parseAutoImproveResult(rawText) {
    const empty = { learnings: [], unansweredQuestions: [], summary: '' };
    if (!rawText || typeof rawText !== 'string')
        return empty;
    let jsonCandidate = rawText.trim();
    const fenced = jsonCandidate.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (fenced) {
        jsonCandidate = fenced[1].trim();
    }
    else {
        const firstBrace = jsonCandidate.indexOf('{');
        const lastBrace = jsonCandidate.lastIndexOf('}');
        if (firstBrace !== -1 && lastBrace > firstBrace) {
            jsonCandidate = jsonCandidate.slice(firstBrace, lastBrace + 1);
        }
    }
    try {
        const parsed = JSON.parse(jsonCandidate);
        const learnings = Array.isArray(parsed?.learnings) ? filterSafeLearnings(parsed.learnings) : [];
        const unansweredQuestions = Array.isArray(parsed?.unansweredQuestions)
            ? filterUnansweredQuestions(parsed.unansweredQuestions)
            : [];
        const summary = typeof parsed?.summary === 'string'
            ? parsed.summary.replace(/\s+/g, ' ').trim().slice(0, 320)
            : '';
        return { learnings, unansweredQuestions, summary };
    }
    catch {
        return empty;
    }
}
function buildAutoImproveAnalyzerPrompt(opts) {
    const { businessName, strictMode, knowledgeExcerpt, currentLearnings, transcripts } = opts;
    const formattedTranscripts = transcripts
        .map((t, idx) => {
        const lines = t.messages
            .map((m) => `  ${m.sender === 'advisor' ? 'BOT/ASESOR' : 'CLIENTE'}: ${m.text}`)
            .join('\n');
        return `--- Chat ${idx + 1} (${t.contactName || 'Cliente'}) ---\n${lines}`;
    })
        .join('\n\n');
    const existingBlock = currentLearnings.length > 0
        ? currentLearnings.map((r) => `- ${r}`).join('\n')
        : '(ninguno todavía)';
    return `Eres un auditor de calidad de ventas por WhatsApp para ${businessName}.
Tu trabajo es revisar las conversaciones reales de las últimas 24 horas y detectar:
1. Mejoras concretas de ESTILO, FLUJO o MANEJO DE OBJECIONES para que el bot atienda más natural y convierta mejor.
2. Preguntas reales que hicieron los clientes y que NO estaban cubiertas en el DOCUMENTO del negocio (huecos de información).

REGLAS CRÍTICAS DE SEGURIDAD (OBLIGATORIAS):
- JAMÁS generes aprendizajes que mencionen precios, cuotas, tasas, intereses, porcentajes, descuentos, montos, colones, dólares, enlaces (URLs) ni correos electrónicos.
- JAMÁS cambies requisitos del programa ni sugieras excepciones ni promesas de aprobación.${strictMode ? '\n- Este negocio usa MODO ESTRICTO: las mejoras son SOLO de tono, claridad, orden de preguntas o empatía, nunca de contenido factual.' : ''}
- Si las conversaciones estuvieron bien y no hay una mejora clara y útil, devuelve "learnings": [] (no inventes reglas por rellenar).
- Máximo 3 aprendizajes nuevos por noche, cada uno de máximo 150 caracteres, redactado como instrucción directa y concreta.
- No repitas aprendizajes que ya están en APRENDIZAJES ACTUALES.

APRENDIZAJES ACTUALES:
${existingBlock}

DOCUMENTO DEL NEGOCIO (extracto):
${knowledgeExcerpt.slice(0, 4000)}

CONVERSACIONES RECIENTES:
${formattedTranscripts}

Responde ÚNICAMENTE con un objeto JSON válido (sin texto fuera del JSON):
{"learnings":["regla corta 1"],"unansweredQuestions":["pregunta del cliente sin respuesta en el documento"],"summary":"resumen breve en 1 frase de qué se observó hoy"}`;
}
//# sourceMappingURL=aiAutoImprove.js.map