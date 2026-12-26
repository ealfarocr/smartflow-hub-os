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
exports.auditConversationsWithAi = exports.supportCopilot = exports.inboxCopilot = void 0;
exports.parseInboxSuggestJson = parseInboxSuggestJson;
exports.parseInboxSummarizeJson = parseInboxSummarizeJson;
exports.parseSupportCopilotJson = parseSupportCopilotJson;
exports.parseAuditAiJson = parseAuditAiJson;
exports.toTimestampMs = toTimestampMs;
exports.assertTenantMemberOrSuperAdmin = assertTenantMemberOrSuperAdmin;
const admin = __importStar(require("firebase-admin"));
const https_1 = require("firebase-functions/v2/https");
const aiModel_1 = require("../aiModel");
const superAdminOnlyAuth_1 = require("../superAdminOnlyAuth");
function safeJsonParse(raw) {
    try {
        const cleaned = (0, aiModel_1.extractJsonText)(raw);
        const parsed = JSON.parse(cleaned);
        return parsed && typeof parsed === 'object' ? parsed : null;
    }
    catch {
        return null;
    }
}
function parseInboxSuggestJson(raw) {
    const parsed = safeJsonParse(raw);
    if (parsed) {
        return {
            suggestion: typeof parsed.suggestion === 'string' ? parsed.suggestion.trim() : '',
            reasoning: typeof parsed.reasoning === 'string' ? parsed.reasoning.trim() : '',
        };
    }
    return { suggestion: raw.trim().slice(0, 600), reasoning: '' };
}
function parseInboxSummarizeJson(raw) {
    const parsed = safeJsonParse(raw);
    const sentimentRaw = String(parsed?.sentiment || 'neutral').toLowerCase();
    const sentiment = sentimentRaw === 'positive' || sentimentRaw === 'negative' ? sentimentRaw : 'neutral';
    return {
        summary: typeof parsed?.summary === 'string' && parsed.summary.trim()
            ? parsed.summary.trim()
            : 'Sin resumen disponible.',
        intent: typeof parsed?.intent === 'string' ? parsed.intent.trim() : 'Consulta general',
        nextStep: typeof parsed?.nextStep === 'string' ? parsed.nextStep.trim() : 'Responder al cliente',
        sentiment,
    };
}
function parseSupportCopilotJson(raw) {
    const parsed = safeJsonParse(raw);
    if (!parsed) {
        return { reply: raw.trim().slice(0, 600), shouldEscalate: false };
    }
    const route = typeof parsed.suggestedRoute === 'string' && parsed.suggestedRoute.startsWith('/')
        ? parsed.suggestedRoute
        : undefined;
    return {
        reply: typeof parsed.reply === 'string' && parsed.reply.trim()
            ? parsed.reply.trim()
            : '¿En qué parte de SmartFlow te puedo ayudar?',
        ...(route ? { suggestedRoute: route } : {}),
        shouldEscalate: parsed.shouldEscalate === true,
    };
}
function parseAuditAiJson(raw, analyzedCount) {
    const parsed = safeJsonParse(raw);
    if (!parsed) {
        return {
            overallScore: null,
            summary: 'No se pudo procesar el diagnóstico automático.',
            topObjections: [],
            missedOpportunities: [],
            coachingTips: [],
            analyzedCount,
        };
    }
    const scoreRaw = Number(parsed.overallScore);
    const overallScore = Number.isFinite(scoreRaw)
        ? Math.max(0, Math.min(100, Math.round(scoreRaw)))
        : null;
    const topObjections = Array.isArray(parsed.topObjections)
        ? parsed.topObjections.filter((x) => typeof x === 'string' && x.trim()).slice(0, 5)
        : [];
    const missedOpportunities = Array.isArray(parsed.missedOpportunities)
        ? parsed.missedOpportunities
            .filter((x) => x && typeof x.contactName === 'string' && typeof x.reason === 'string')
            .slice(0, 5)
            .map((x) => ({
            contactName: x.contactName.trim().slice(0, 80),
            reason: x.reason.trim().slice(0, 200),
            suggestedFollowUp: typeof x.suggestedFollowUp === 'string' ? x.suggestedFollowUp.trim().slice(0, 200) : '',
        }))
        : [];
    const coachingTips = Array.isArray(parsed.coachingTips)
        ? parsed.coachingTips.filter((x) => typeof x === 'string' && x.trim()).slice(0, 5)
        : [];
    return {
        overallScore,
        summary: typeof parsed.summary === 'string' ? parsed.summary.trim().slice(0, 360) : '',
        topObjections,
        missedOpportunities,
        coachingTips,
        analyzedCount,
    };
}
function toTimestampMs(value) {
    if (value == null)
        return 0;
    if (typeof value?.toMillis === 'function') {
        const ms = Number(value.toMillis());
        return Number.isFinite(ms) ? ms : 0;
    }
    if (typeof value === 'object') {
        const sec = value.seconds ?? value._seconds;
        if (sec != null && Number.isFinite(Number(sec))) {
            return Number(sec) * 1000;
        }
    }
    if (value instanceof Date) {
        const ms = value.getTime();
        return Number.isFinite(ms) ? ms : 0;
    }
    if (typeof value === 'number') {
        return Number.isFinite(value) ? value : 0;
    }
    if (typeof value === 'string') {
        const parsed = Date.parse(value);
        return Number.isFinite(parsed) ? parsed : 0;
    }
    return 0;
}
async function assertTenantMemberOrSuperAdmin(db, auth, tenantId, requireAdmin = false) {
    if (!auth)
        throw new https_1.HttpsError('unauthenticated', 'Usuario no autenticado.');
    try {
        await (0, superAdminOnlyAuth_1.assertSuperAdminCaller)(db, auth);
        return;
    }
    catch {
        // No es SuperAdmin: continuar validando membresía del tenant.
    }
    const memSnap = await db.collection('memberships').doc(`${auth.uid}_${tenantId}`).get();
    if (!memSnap.exists || memSnap.data()?.status !== 'active') {
        throw new https_1.HttpsError('permission-denied', 'No tienes acceso activo a este negocio.');
    }
    if (requireAdmin) {
        const role = memSnap.data()?.role;
        if (role !== 'Owner' && role !== 'Admin') {
            throw new https_1.HttpsError('permission-denied', 'Solo Owner o Admin puede ejecutar la auditoría.');
        }
    }
}
exports.inboxCopilot = (0, https_1.onCall)({
    maxInstances: 10,
    timeoutSeconds: 45,
    secrets: ['OPENAI_API_KEY', 'ANTHROPIC_API_KEY'],
}, async (request) => {
    const db = admin.firestore();
    const { tenantId, conversationId, action } = (request.data || {});
    if (!tenantId || !conversationId || (action !== 'suggest_reply' && action !== 'summarize')) {
        throw new https_1.HttpsError('invalid-argument', 'Parámetros inválidos (tenantId, conversationId, action).');
    }
    await assertTenantMemberOrSuperAdmin(db, request.auth, tenantId);
    const convSnap = await db.collection('conversations').doc(conversationId).get();
    if (!convSnap.exists || convSnap.data()?.tenantId !== tenantId) {
        throw new https_1.HttpsError('not-found', 'Conversación no encontrada en este negocio.');
    }
    const [msgsSnap, settingsSnap] = await Promise.all([
        db.collection('conversations').doc(conversationId).collection('messages')
            .orderBy('timestamp', 'desc').limit(14).get(),
        db.collection('settings').doc(tenantId).get(),
    ]);
    const settingsData = settingsSnap.data() || {};
    const businessName = settingsData.company?.tradeName || settingsData.tradeName || 'el negocio';
    const agentFiles = [
        ...(settingsData.aiAgentConfig?.knowledgeFiles || []),
        ...(settingsData.aiAgentConfig?.productFiles || []),
    ];
    const knowledge = agentFiles
        .filter((f) => f?.content)
        .map((f) => String(f.content))
        .join('\n')
        .slice(0, 4000);
    const history = msgsSnap.docs
        .reverse()
        .map((d) => {
        const m = d.data() || {};
        const who = m.sender === 'advisor' ? 'ASESOR' : 'CLIENTE';
        const extra = m.aiMediaSummary ? ` [Imagen: ${m.aiMediaSummary}]` : '';
        return `${who}: ${String(m.text || '').trim()}${extra}`;
    })
        .filter((l) => l.length > 8)
        .join('\n');
    if (!history) {
        if (action === 'summarize') {
            return { summary: 'Aún no hay mensajes suficientes para resumir.', intent: 'Sin datos', nextStep: 'Saludar al cliente', sentiment: 'neutral', provider: 'none' };
        }
        return { suggestion: `¡Hola! Gracias por escribir a ${businessName}. ¿En qué te podemos ayudar hoy?`, reasoning: 'Saludo inicial.', provider: 'none' };
    }
    const systemPrompt = action === 'suggest_reply'
        ? `Eres un copiloto de ventas para ${businessName}. Redacta UNA sola respuesta breve, natural y lista para enviar por WhatsApp (máximo 3 líneas, sin comillas externas, sin asteriscos dobles). Usa solo la información real del negocio.\n\nINFO DEL NEGOCIO:\n${knowledge || '(sin documento cargado)'}\n\nDevuelve SOLO JSON: {"suggestion":"respuesta lista para enviar","reasoning":"razón breve en 1 frase"}`
        : `Eres un analista comercial de ${businessName}. Resume esta conversación de WhatsApp de forma ejecutiva y clara.\n\nDevuelve SOLO JSON: {"summary":"resumen en 1-2 frases","intent":"qué busca el cliente","nextStep":"siguiente acción concreta para el asesor","sentiment":"positive|neutral|negative"}`;
    const modelRes = await (0, aiModel_1.callAgentModel)(systemPrompt, `CONVERSACIÓN:\n${history}`);
    if (!modelRes?.text) {
        throw new https_1.HttpsError('unavailable', 'El servicio de IA no respondió. Intenta en unos segundos.');
    }
    if (action === 'suggest_reply') {
        return { ...parseInboxSuggestJson(modelRes.text), provider: modelRes.provider };
    }
    return { ...parseInboxSummarizeJson(modelRes.text), provider: modelRes.provider };
});
exports.supportCopilot = (0, https_1.onCall)({
    maxInstances: 10,
    timeoutSeconds: 45,
    secrets: ['OPENAI_API_KEY', 'ANTHROPIC_API_KEY'],
}, async (request) => {
    if (!request.auth)
        throw new https_1.HttpsError('unauthenticated', 'Usuario no autenticado.');
    const { message, history = [], businessName } = (request.data || {});
    if (!message || typeof message !== 'string' || !message.trim()) {
        throw new https_1.HttpsError('invalid-argument', 'message requerido.');
    }
    const cleanHistory = Array.isArray(history)
        ? history.slice(-8).map((h) => `${h.role === 'user' ? 'USUARIO' : 'SOPORTE'}: ${String(h.content || '').slice(0, 300)}`).join('\n')
        : '';
    const systemPrompt = `Eres el Asistente Oficial de Soporte de SmartFlow Hub OS ayudando al negocio "${businessName || 'tu negocio'}".
Responde en español claro, amable y muy fácil de entender (máximo 3 líneas).

CONOCIMIENTO OFICIAL Y ACTUALIZADO:
- CRM Base, Tareas, Paquetes Comerciales y usuarios ilimitados: GRATIS para siempre (/crm, /tareas, /paquetes).
- WhatsApp Coexistente oficial ($69/mes): se conecta con Meta Embedded Signup (sin código QR de WhatsApp Web) en /integraciones. Aprobación Meta 24–72 h hábiles.
- Agente IA 24/7 ($49/mes): se configura en pantalla dividida en /ai-agent (selector de tono + asistente rápido + simulador en vivo).
- Auditor IA ($25/mes): evalúa conversaciones reales y detecta objeciones en /auditoria.
- Links de Pago ($12/mes): cobros con tarjeta o PayPal en /pagos.
- Cotizaciones PDF ($15/mes): propuestas con logo en /cotizaciones.
- Catálogo ($27/mes): productos y precios en /catalogo.
- Agenda Inteligente ($20/mes): citas y recordatorios en /agenda.
- Tope máximo garantizado: $197/mes con todos los módulos.
- Acceso de vendedores con código PIN: se gestiona en /usuarios.

Si el usuario pregunta por un módulo específico, incluye su ruta en "suggestedRoute" (solo rutas válidas de la lista anterior).
Si reporta un error grave, cobro o pide hablar con un humano, pon "shouldEscalate": true.

Responde SOLO JSON válido:
{"reply":"respuesta clara","suggestedRoute":null,"shouldEscalate":false}`;
    const userTurn = cleanHistory ? `HISTORIAL:\n${cleanHistory}\n\nPREGUNTA ACTUAL: ${message.trim().slice(0, 600)}` : message.trim().slice(0, 600);
    const modelRes = await (0, aiModel_1.callAgentModel)(systemPrompt, userTurn);
    if (!modelRes?.text) {
        throw new https_1.HttpsError('unavailable', 'No se pudo conectar con soporte IA en este momento.');
    }
    return { ...parseSupportCopilotJson(modelRes.text), provider: modelRes.provider };
});
exports.auditConversationsWithAi = (0, https_1.onCall)({
    maxInstances: 10,
    timeoutSeconds: 60,
    secrets: ['OPENAI_API_KEY', 'ANTHROPIC_API_KEY'],
}, async (request) => {
    const db = admin.firestore();
    const { tenantId } = (request.data || {});
    if (!tenantId)
        throw new https_1.HttpsError('invalid-argument', 'tenantId requerido.');
    await assertTenantMemberOrSuperAdmin(db, request.auth, tenantId, true);
    const convsSnap = await db.collection('conversations')
        .where('tenantId', '==', tenantId)
        .limit(30)
        .get();
    const sortedConvs = convsSnap.docs
        .map((d) => ({ id: d.id, data: d.data() || {} }))
        .sort((a, b) => {
        const aMs = toTimestampMs(a.data.lastMessageDate ?? a.data.updatedAt);
        const bMs = toTimestampMs(b.data.lastMessageDate ?? b.data.updatedAt);
        return bMs - aMs;
    })
        .slice(0, 12);
    const transcripts = [];
    for (const c of sortedConvs) {
        const msgsSnap = await db.collection('conversations').doc(c.id).collection('messages')
            .orderBy('timestamp', 'desc').limit(10).get();
        let hasAdvisorReply = false;
        const lines = msgsSnap.docs
            .reverse()
            .map((m) => {
            const md = m.data() || {};
            if (md.sender === 'advisor')
                hasAdvisorReply = true;
            const who = md.sender === 'advisor' ? 'ASESOR/BOT' : 'CLIENTE';
            return `  ${who}: ${String(md.text || '').trim().slice(0, 260)}`;
        })
            .filter((l) => l.length > 10);
        if (lines.length >= 1) {
            if (!hasAdvisorReply) {
                lines.push('  [SIN RESPUESTA DEL ASESOR/BOT]');
            }
            transcripts.push(`--- ${String(c.data.contactName || 'Cliente')} ---\n${lines.join('\n')}`);
        }
    }
    if (transcripts.length === 0) {
        return {
            overallScore: null,
            summary: 'Aún no hay conversaciones suficientes con mensajes para auditar.',
            topObjections: [],
            missedOpportunities: [],
            coachingTips: ['Conecta tu WhatsApp y atiende tus primeros chats para activar el diagnóstico IA.'],
            analyzedCount: 0,
            provider: 'none',
        };
    }
    const systemPrompt = `Eres un Director Comercial experto en auditoría de ventas por WhatsApp.
Analiza las conversaciones reales y devuelve SOLO un objeto JSON válido:
{
  "overallScore": 0-100,
  "summary": "diagnóstico ejecutivo en 1-2 frases",
  "topObjections": ["objeción frecuente 1", "objeción frecuente 2"],
  "missedOpportunities": [{"contactName":"Nombre","reason":"por qué se enfrió","suggestedFollowUp":"mensaje concreto de rescate"}],
  "coachingTips": ["consejo accionable 1", "consejo accionable 2"]
}`;
    const modelRes = await (0, aiModel_1.callAgentModel)(systemPrompt, transcripts.join('\n\n'));
    if (!modelRes?.text) {
        throw new https_1.HttpsError('unavailable', 'No se pudo completar la auditoría IA.');
    }
    return {
        ...parseAuditAiJson(modelRes.text, transcripts.length),
        provider: modelRes.provider,
    };
});
//# sourceMappingURL=aiCopilots.js.map