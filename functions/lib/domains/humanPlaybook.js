"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.runHumanPlaybookExtraction = void 0;
exports.isHumanAdvisorMessage = isHumanAdvisorMessage;
exports.buildHumanPlaybookPrompt = buildHumanPlaybookPrompt;
exports.parseHumanPlaybookJson = parseHumanPlaybookJson;
exports.mergePendingPlaybookEntries = mergePendingPlaybookEntries;
exports.formatApprovedPlaybookBlock = formatApprovedPlaybookBlock;
const crypto = __importStar(require("crypto"));
const admin = __importStar(require("firebase-admin"));
const https_1 = require("firebase-functions/v2/https");
const aiModel_1 = require("../aiModel");
const aiAutoImprove_1 = require("../aiAutoImprove");
const aiCopilots_1 = require("./aiCopilots");
const MAX_PLAYBOOK_ENTRIES = 25;
/**
 * Distingue un mensaje escrito por un ASESOR HUMANO real de una respuesta enviada por la IA.
 */
function isHumanAdvisorMessage(msg) {
    if (!msg || msg.sender !== 'advisor')
        return false;
    if (String(msg.externalId || '').startsWith('ai.'))
        return false;
    return String(msg.text || '').trim().length > 0;
}
function normKey(s) {
    return String(s || '')
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9]+/g, ' ')
        .trim();
}
function buildHumanPlaybookPrompt(opts) {
    const existingBlock = opts.existingObjections.length > 0
        ? `\nOBJECIONES YA REGISTRADAS (no las repitas):\n${opts.existingObjections.map((o) => `- ${o}`).join('\n')}\n`
        : '';
    return `Eres un Director de Ventas analizando conversaciones REALES atendidas por asesores HUMANOS de ${opts.businessName}.
Tu objetivo es extraer las mejores respuestas de cierre y manejo de objeciones que dieron los asesores humanos, para proponérselas al dueño antes de enseñárselas al Agente IA.

REGLAS:
- Extrae hasta 5 pares {objection, winningReply, context} donde el cliente tuvo una duda/objeción y el ASESOR HUMANO respondió bien.
- NO incluyas promesas de descuentos no estándar ni datos confidenciales (correos, teléfonos personales).
- En unansweredQuestions lista hasta 5 preguntas reales de clientes que no quedaron bien respondidas o parecen faltar en los documentos.
${existingBlock}
CONVERSACIONES:
${opts.transcripts.join('\n\n')}

RESPONDE SOLO JSON VÁLIDO:
{"entries":[{"objection":"qué dijo/preguntó el cliente","winningReply":"cómo respondió bien el asesor humano","context":"breve nota de por qué funcionó"}],"unansweredQuestions":["pregunta sin cubrir"]}`;
}
function parseHumanPlaybookJson(raw) {
    try {
        const parsed = JSON.parse((0, aiModel_1.extractJsonText)(raw));
        const entries = Array.isArray(parsed?.entries)
            ? parsed.entries
                .filter((e) => e && typeof e.objection === 'string' && typeof e.winningReply === 'string')
                .map((e) => ({
                objection: e.objection.trim().slice(0, 220),
                winningReply: e.winningReply.trim().slice(0, 420),
                context: typeof e.context === 'string' ? e.context.trim().slice(0, 180) : '',
            }))
                .filter((e) => e.objection.length >= 6 && e.winningReply.length >= 10)
                .slice(0, 5)
            : [];
        const unansweredQuestions = Array.isArray(parsed?.unansweredQuestions)
            ? (0, aiAutoImprove_1.filterUnansweredQuestions)(parsed.unansweredQuestions)
            : [];
        return { entries, unansweredQuestions };
    }
    catch {
        return { entries: [], unansweredQuestions: [] };
    }
}
/**
 * Combina entradas nuevas (siempre en status 'pending') sin duplicar ni pisar
 * jamás entradas ya aprobadas o descartadas por el dueño.
 */
function mergePendingPlaybookEntries(existing, incoming, nowIso = new Date().toISOString()) {
    const safeExisting = Array.isArray(existing) ? [...existing] : [];
    const seenKeys = new Set(safeExisting.map((e) => normKey(e.objection)));
    for (const item of incoming) {
        const key = normKey(item.objection);
        if (!key || seenKeys.has(key))
            continue;
        seenKeys.add(key);
        safeExisting.push({
            id: `pb_${crypto.randomBytes(4).toString('hex')}`,
            objection: item.objection.trim().slice(0, 220),
            winningReply: item.winningReply.trim().slice(0, 420),
            ...(item.context ? { context: item.context.trim().slice(0, 180) } : {}),
            ...(item.sourceContact ? { sourceContact: item.sourceContact.trim().slice(0, 80) } : {}),
            extractedAt: nowIso,
            status: 'pending',
        });
    }
    if (safeExisting.length > MAX_PLAYBOOK_ENTRIES) {
        // Priorizar siempre las aprobadas y las más recientes
        const approved = safeExisting.filter((e) => e.status === 'approved');
        const rest = safeExisting.filter((e) => e.status !== 'approved').slice(-Math.max(0, MAX_PLAYBOOK_ENTRIES - approved.length));
        return [...approved, ...rest].slice(0, MAX_PLAYBOOK_ENTRIES);
    }
    return safeExisting;
}
/**
 * Formatea SOLO las entradas aprobadas por el dueño para inyectarlas en el prompt del Agente IA.
 */
function formatApprovedPlaybookBlock(entries) {
    const approved = Array.isArray(entries) ? entries.filter((e) => e && e.status === 'approved') : [];
    if (approved.length === 0)
        return '';
    const lines = approved
        .slice(0, 12)
        .map((e) => `- Cuando el cliente dice/pregunta: "${e.objection}" → Respuesta guía: "${e.winningReply}"`);
    return `\nPLAYBOOK APROBADO DE TUS MEJORES ASESORES HUMANOS (úsalas como referencia de tono y cierre; NUNCA contradicen los precios ni políticas de la fuente oficial):\n${lines.join('\n')}\n`;
}
exports.runHumanPlaybookExtraction = (0, https_1.onCall)({
    maxInstances: 5,
    timeoutSeconds: 90,
    secrets: ['OPENAI_API_KEY', 'ANTHROPIC_API_KEY'],
}, async (request) => {
    const db = admin.firestore();
    const { tenantId } = (request.data || {});
    if (!tenantId)
        throw new https_1.HttpsError('invalid-argument', 'tenantId requerido.');
    await (0, aiCopilots_1.assertTenantMemberOrSuperAdmin)(db, request.auth, tenantId, true);
    const [settingsSnap, convsSnap] = await Promise.all([
        db.collection('settings').doc(tenantId).get(),
        db.collection('conversations').where('tenantId', '==', tenantId).limit(40).get(),
    ]);
    const settingsData = settingsSnap.data() || {};
    const agentConfig = settingsData.aiAgentConfig || {};
    const businessName = settingsData.tradeName || settingsData.companyName || 'el negocio';
    const existingEntries = Array.isArray(agentConfig.playbookEntries)
        ? agentConfig.playbookEntries
        : [];
    const existingUnanswered = Array.isArray(agentConfig.unansweredQuestions)
        ? agentConfig.unansweredQuestions
        : [];
    const sortedConvs = convsSnap.docs
        .map((d) => ({ id: d.id, data: d.data() || {} }))
        .sort((a, b) => (0, aiCopilots_1.toTimestampMs)(b.data.lastMessageDate ?? b.data.updatedAt) - (0, aiCopilots_1.toTimestampMs)(a.data.lastMessageDate ?? a.data.updatedAt))
        .slice(0, 20);
    const transcripts = [];
    for (const conv of sortedConvs) {
        const msgsSnap = await db.collection('conversations').doc(conv.id).collection('messages')
            .orderBy('timestamp', 'desc').limit(14).get();
        const docsReversed = msgsSnap.docs.reverse().map((m) => m.data() || {});
        const hasHuman = docsReversed.some((m) => isHumanAdvisorMessage(m));
        if (!hasHuman)
            continue;
        const lines = docsReversed
            .map((md) => {
            const who = isHumanAdvisorMessage(md)
                ? 'ASESOR HUMANO'
                : (md.sender === 'advisor' ? 'BOT' : 'CLIENTE');
            const text = String(md.text || '').trim().slice(0, 300);
            return text ? `  ${who}: ${text}` : '';
        })
            .filter(Boolean);
        if (lines.length >= 2) {
            transcripts.push(`--- ${String(conv.data.contactName || 'Cliente')} ---\n${lines.join('\n')}`);
        }
        if (transcripts.length >= 10)
            break;
    }
    if (transcripts.length === 0) {
        return {
            addedCount: 0,
            playbookEntries: existingEntries,
            unansweredQuestions: existingUnanswered,
            message: 'Aún no hay conversaciones recientes respondidas por asesores humanos para aprender.',
        };
    }
    const prompt = buildHumanPlaybookPrompt({
        businessName,
        transcripts,
        existingObjections: existingEntries.map((e) => e.objection),
    });
    const modelRes = await (0, aiModel_1.callAgentModel)(prompt, 'Extrae las mejores respuestas humanas y preguntas sin cubrir.', process.env, {
        maxTokens: 900,
        temperature: 0.3,
        timeoutMs: 30000,
    });
    if (!modelRes?.text) {
        throw new https_1.HttpsError('unavailable', 'No se pudo analizar las conversaciones en este momento.');
    }
    const parsed = parseHumanPlaybookJson(modelRes.text);
    const mergedEntries = mergePendingPlaybookEntries(existingEntries, parsed.entries);
    const addedCount = mergedEntries.length - existingEntries.length;
    const mergedUnanswered = (0, aiAutoImprove_1.filterUnansweredQuestions)([...parsed.unansweredQuestions, ...existingUnanswered]);
    await db.collection('settings').doc(tenantId).set({
        aiAgentConfig: {
            playbookEntries: mergedEntries,
            unansweredQuestions: mergedUnanswered,
        },
    }, { merge: true });
    return {
        addedCount,
        playbookEntries: mergedEntries,
        unansweredQuestions: mergedUnanswered,
        message: addedCount > 0
            ? `Se encontraron ${addedCount} nueva(s) respuesta(s) ganadora(s) para tu aprobación.`
            : 'No se encontraron nuevas respuestas distintas a las ya registradas.',
    };
});
//# sourceMappingURL=humanPlaybook.js.map