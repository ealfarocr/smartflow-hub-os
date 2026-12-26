"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.AI_SAFE_ESCALATION_REPLY = void 0;
exports.extractPriceTokens = extractPriceTokens;
exports.hasCommercialClaim = hasCommercialClaim;
exports.validateAiReplyClaims = validateAiReplyClaims;
exports.validateAiReplyPrices = validateAiReplyPrices;
exports.verifyAiReplyGrounding = verifyAiReplyGrounding;
const aiModel_1 = require("../aiModel");
/**
 * Extrae todos los montos numéricos relevantes (precios con moneda o porcentajes)
 * para verificar que no se invente ninguna cifra que no esté en la fuente oficial.
 */
function extractPriceTokens(text) {
    const tokens = new Set();
    if (!text)
        return tokens;
    const rx = /(?:₡|\$|USD|CRC|MXN|EUR|€)?\s*\d{1,3}(?:[.,\s]\d{3})*(?:[.,]\d{1,2})?\s*(?:%|millon(?:es)?|mil|colones|d[oó]lares|pesos|usd|crc|mxn)?/gi;
    const currencyHintRx = /₡|\$|€|%|usd|crc|mxn|eur|millon|mil|colones|d[oó]lar|peso/i;
    let m;
    while ((m = rx.exec(text)) !== null) {
        const raw = m[0];
        if (!currencyHintRx.test(raw))
            continue;
        const digitsOnly = raw.replace(/[^\d]/g, '');
        if (digitsOnly.length >= 2)
            tokens.add(digitsOnly);
    }
    return tokens;
}
const PRICE_LANGUAGE_RX = /₡|\$|€|\bprecio\b|\bcuesta\b|\bdescuento\b|\bpromo(?:ci[oó]n)?\b|\brebaja\b|\bcupon(?:es)?\b|%/i;
const NEGATION_PREFIX_RX = /\b(no\s+(?:ofrecemos|tenemos|incluye|incluimos|aplica|aplicamos|contamos\s+con|manejamos|damos|existe|hay|se\s+garantiza|podemos\s+garantizar|garantizamos)|sin\s+(?:descuentos?\s+adicional(?:es)?|garant[ií]a\s+de\s+aprobaci[oó]n|promoci[oó]n)|nunca\s+garantizamos|tampoco\s+(?:ofrecemos|incluye|tenemos))\b/i;
function isNegatedMatch(text, index) {
    const start = Math.max(0, index - 48);
    const before = text.slice(start, index);
    return NEGATION_PREFIX_RX.test(before);
}
function findUnnegatedMatch(text, rx) {
    const flags = rx.flags.includes('g') ? rx.flags : `${rx.flags}g`;
    const globalRx = new RegExp(rx.source, flags);
    let m;
    while ((m = globalRx.exec(text)) !== null) {
        if (!isNegatedMatch(text, m.index)) {
            return m[0].trim();
        }
    }
    return null;
}
const FREE_SHIPPING_RX = /\b(env[ií]o\s+(?:gratis|gratuito|incluido|sin\s+costo)|entrega\s+(?:gratis|gratuita|sin\s+costo)|domicilio\s+(?:gratis|gratuito|sin\s+costo)|sin\s+costo\s+de\s+env[ií]o|flete\s+gratis)\b/i;
const PROMO_CLAIM_RX = /\b(2\s*x\s*1|3\s*x\s*2|descuento(?:\s+especial|\s+del)?|promoci[oó]n|promo\s+especial|rebaja|cup[oó]n|c[oó]digo\s+promocional|regalo\s+incluido|de\s+regalo|te\s+regalamos|de\s+cortes[ií]a|sin\s+prima|cero\s+prima|env[ií]o\s+bonificado)\b/i;
const GUARANTEE_CLAIM_RX = /\b(garant[ií]a(?:\s+escrita|\s+total|\s+por\s+\d+)?|garantizado|aprobaci[oó]n\s+(?:segura|garantizada)|seguro\s+(?:te\s+aprueban|calificas)|devoluci[oó]n\s+(?:del\s+)?100\s*%|reembolso\s+(?:total|100\s*%))\b/i;
/**
 * Indica si la respuesta hace alguna afirmación comercial que conviene verificar
 * con el Escudo 2 (verificador semántico).
 */
function hasCommercialClaim(text) {
    if (!text)
        return false;
    return (PRICE_LANGUAGE_RX.test(text) ||
        FREE_SHIPPING_RX.test(text) ||
        PROMO_CLAIM_RX.test(text) ||
        GUARANTEE_CLAIM_RX.test(text));
}
/**
 * Escudo 1 (determinístico, 0 ms):
 * Bloquea precios, envíos gratis, descuentos/promociones/regalos y garantías
 * que NO tengan respaldo explícito en la fuente oficial del negocio.
 * Respeta negaciones legítimas ("no ofrecemos envío gratis", "sin descuentos adicionales").
 */
function validateAiReplyClaims(aiReply, sourceText) {
    const reply = String(aiReply || '');
    const source = String(sourceText || '');
    const violations = [];
    let reason;
    let invalidTokens;
    // 1. Precios y porcentajes numéricos (ignora porcentajes/montos explícitamente negados)
    if (PRICE_LANGUAGE_RX.test(reply)) {
        const replyPriceRx = /(?:₡|\$|USD|CRC|MXN|EUR|€)?\s*\d{1,3}(?:[.,\s]\d{3})*(?:[.,]\d{1,2})?\s*(?:%|millon(?:es)?|mil|colones|d[oó]lares|pesos|usd|crc|mxn)?/gi;
        const currencyHintRx = /₡|\$|€|%|usd|crc|mxn|eur|millon|mil|colones|d[oó]lar|peso/i;
        const sourcePrices = extractPriceTokens(source);
        const missing = [];
        let pm;
        while ((pm = replyPriceRx.exec(reply)) !== null) {
            const raw = pm[0];
            if (!currencyHintRx.test(raw))
                continue;
            if (isNegatedMatch(reply, pm.index))
                continue;
            const digitsOnly = raw.replace(/[^\d]/g, '');
            if (digitsOnly.length >= 2 && !sourcePrices.has(digitsOnly)) {
                missing.push(digitsOnly);
            }
        }
        const uniqueMissing = [...new Set(missing)];
        if (uniqueMissing.length > 0) {
            reason = 'price_not_in_source';
            invalidTokens = uniqueMissing;
            violations.push(`Monto no encontrado en la fuente: ${uniqueMissing.join(', ')}`);
        }
    }
    // 2. Envío / entrega gratis
    const freeShipMatch = findUnnegatedMatch(reply, FREE_SHIPPING_RX);
    if (freeShipMatch && !FREE_SHIPPING_RX.test(source)) {
        if (!reason)
            reason = 'free_shipping_not_in_source';
        violations.push(`Envío/entrega gratis no respaldado: "${freeShipMatch}"`);
    }
    // 3. Promociones, descuentos, 2x1, regalos, cupones
    const promoMatch = findUnnegatedMatch(reply, PROMO_CLAIM_RX);
    if (promoMatch && !PROMO_CLAIM_RX.test(source)) {
        // Excepción: si dijo "el descuento lo confirma un asesor" no está prometiendo un descuento
        const surrounding = reply.slice(Math.max(0, reply.toLowerCase().indexOf(promoMatch.toLowerCase()) - 25), reply.toLowerCase().indexOf(promoMatch.toLowerCase()) + 70);
        const isDeferring = /confirma\s+un\s+asesor|te\s+lo\s+consulto|consulta\s+con\s+un\s+asesor|un\s+asesor\s+(?:te\s+)?(?:ayuda|confirma)/i.test(surrounding);
        if (!isDeferring) {
            if (!reason)
                reason = 'promo_not_in_source';
            violations.push(`Promoción/descuento no respaldado: "${promoMatch}"`);
        }
    }
    // 4. Garantías y aprobaciones garantizadas
    const guaranteeMatch = findUnnegatedMatch(reply, GUARANTEE_CLAIM_RX);
    if (guaranteeMatch && !GUARANTEE_CLAIM_RX.test(source)) {
        if (!reason)
            reason = 'guarantee_not_in_source';
        violations.push(`Garantía/aprobación no respaldada: "${guaranteeMatch}"`);
    }
    return {
        ok: violations.length === 0,
        ...(reason ? { reason } : {}),
        violations,
        ...(invalidTokens ? { invalidTokens } : {}),
    };
}
/**
 * Compatibilidad directa para cualquier llamador antiguo que use solo el nombre previo.
 */
function validateAiReplyPrices(aiReply, knowledgeContext) {
    return validateAiReplyClaims(aiReply, knowledgeContext);
}
/**
 * Escudo 2 (auditor semántico en tiempo real):
 * Contrasta la respuesta propuesta contra la fuente oficial del negocio.
 * Ante falla de red/proveedor, devuelve grounded=true para no dejar mudo al bot
 * (el Escudo 1 determinístico sigue protegiendo).
 */
async function verifyAiReplyGrounding(opts) {
    const reply = String(opts.aiReply || '').trim();
    const source = String(opts.sourceText || '').trim().slice(0, 12000);
    if (!reply || !source)
        return { grounded: true, unsupportedClaims: [] };
    const systemPrompt = `Eres un auditor estricto de cumplimiento comercial.
Tu ÚNICA tarea es decidir si la RESPUESTA_DEL_AGENTE inventa o promete algún dato comercial que NO esté respaldado por la FUENTE_OFICIAL.

Rechaza (grounded: false) ÚNICAMENTE si la respuesta afirma como cierto alguno de estos elementos sin que aparezca en FUENTE_OFICIAL:
- Un producto, servicio, plan o paquete inexistente.
- Un precio, cuota, descuento, promoción, regalo, 2x1 o envío gratis inventado.
- Una garantía, devolución 100%, aprobación asegurada o tiempo de entrega inventado.

Acepta (grounded: true) si:
- Todo dato comercial mencionado está respaldado por FUENTE_OFICIAL.
- La respuesta saluda, hace preguntas de calificación, niega una promo/envío, o deriva la consulta a un asesor humano.

Responde SOLO JSON válido:
{"grounded":true,"unsupportedClaims":[]}`;
    const userTurn = `MENSAJE_CLIENTE: ${String(opts.incomingText || '').slice(0, 400)}

RESPUESTA_DEL_AGENTE: ${reply.slice(0, 1200)}

FUENTE_OFICIAL:
${source}`;
    try {
        const res = await (0, aiModel_1.callAgentModel)(systemPrompt, userTurn, opts.env, {
            maxTokens: 250,
            temperature: 0,
            timeoutMs: 12000,
        });
        if (!res?.text)
            return { grounded: true, unsupportedClaims: [] };
        const start = res.text.indexOf('{');
        const end = res.text.lastIndexOf('}');
        if (start === -1 || end <= start)
            return { grounded: true, unsupportedClaims: [] };
        const parsed = JSON.parse(res.text.slice(start, end + 1));
        const unsupportedClaims = Array.isArray(parsed?.unsupportedClaims)
            ? parsed.unsupportedClaims.filter((c) => typeof c === 'string' && c.trim()).slice(0, 5)
            : [];
        return {
            grounded: parsed?.grounded !== false,
            unsupportedClaims,
        };
    }
    catch {
        return { grounded: true, unsupportedClaims: [] };
    }
}
exports.AI_SAFE_ESCALATION_REPLY = 'Quiero confirmarte la información correcta antes de indicártela. Un asesor te ayuda con ese dato.';
//# sourceMappingURL=aiGuardrails.js.map