"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.parseSmbAppStateSync = parseSmbAppStateSync;
exports.parseCoexistenceHistory = parseCoexistenceHistory;
exports.requestCoexistenceInitialSync = requestCoexistenceInitialSync;
const axios_1 = __importDefault(require("axios"));
function extractDigits(raw) {
    return typeof raw === 'string' ? raw.replace(/[^\d]/g, '') : '';
}
function parseTimestampMs(raw) {
    const tsSec = Number(raw);
    return Number.isFinite(tsSec) && tsSec > 0 ? tsSec * 1000 : Date.now();
}
function extractHistoryMessageContent(msg, fromMe) {
    const rawType = String(msg?.type || 'text').toLowerCase();
    const originLabel = fromMe ? 'enviado desde WhatsApp' : 'recibido por WhatsApp';
    if (rawType === 'text') {
        const body = typeof msg?.text?.body === 'string' ? msg.text.body.trim() : '';
        return { text: body || `[Mensaje ${originLabel}]`, type: 'text' };
    }
    if (rawType === 'image') {
        const caption = typeof msg?.image?.caption === 'string' ? msg.image.caption.trim() : '';
        return { text: caption || `[Imagen ${originLabel}]`, type: 'image' };
    }
    if (rawType === 'audio') {
        return { text: `[Audio ${originLabel}]`, type: 'audio' };
    }
    if (rawType === 'video') {
        const caption = typeof msg?.video?.caption === 'string' ? msg.video.caption.trim() : '';
        return { text: caption || `[Video ${originLabel}]`, type: 'video' };
    }
    if (rawType === 'document') {
        const filename = typeof msg?.document?.filename === 'string' ? msg.document.filename.trim() : 'archivo';
        return { text: `[Documento ${originLabel}: ${filename}]`, type: 'document' };
    }
    if (rawType === 'sticker') {
        return { text: `[Sticker ${originLabel}]`, type: 'sticker' };
    }
    return { text: `[Mensaje ${originLabel}]`, type: 'text' };
}
function mapHistoryStatus(rawStatus, fromMe) {
    if (!fromMe)
        return 'received';
    const normalized = String(rawStatus || '').toLowerCase();
    if (normalized === 'read')
        return 'read';
    if (normalized === 'delivered')
        return 'delivered';
    return 'sent';
}
/**
 * Normaliza los eventos `smb_app_state_sync` de WhatsApp Coexistente enviados por Meta
 * cuando se sincronizan contactos desde la app de WhatsApp Business.
 */
function parseSmbAppStateSync(change) {
    if (!change || change.field !== 'smb_app_state_sync')
        return [];
    const items = change.value?.state_sync;
    if (!Array.isArray(items))
        return [];
    const result = [];
    for (const item of items) {
        if (String(item?.type || '').toLowerCase() !== 'contact')
            continue;
        const rawAction = String(item?.action || '').toLowerCase();
        const action = rawAction === 'remove' ? 'remove' : 'add';
        const phoneRaw = extractDigits(item?.contact?.phone_number);
        if (phoneRaw.length < 7)
            continue;
        const fullName = (typeof item?.contact?.full_name === 'string' ? item.contact.full_name.trim() : '') ||
            (typeof item?.contact?.first_name === 'string' ? item.contact.first_name.trim() : '');
        result.push({
            action,
            phoneRaw,
            phoneE164: `+${phoneRaw}`,
            fullName,
            timestampMs: parseTimestampMs(item?.metadata?.timestamp),
        });
    }
    return result;
}
/**
 * Normaliza los eventos `history` de WhatsApp Coexistente enviados por Meta
 * durante la importación inicial de chats 1:1 (hasta 6 meses).
 */
function parseCoexistenceHistory(change) {
    const empty = {
        phase: null,
        chunkOrder: null,
        progress: null,
        errors: [],
        messages: [],
    };
    if (!change || change.field !== 'history')
        return empty;
    const chunks = change.value?.history;
    if (!Array.isArray(chunks))
        return empty;
    const businessPhoneDigits = extractDigits(change.value?.metadata?.display_phone_number);
    let phase = null;
    let chunkOrder = null;
    let progress = null;
    const errors = [];
    const messages = [];
    for (const chunk of chunks) {
        if (chunk?.metadata) {
            if (typeof chunk.metadata.phase === 'number')
                phase = chunk.metadata.phase;
            if (typeof chunk.metadata.chunk_order === 'number')
                chunkOrder = chunk.metadata.chunk_order;
            if (typeof chunk.metadata.progress === 'number')
                progress = chunk.metadata.progress;
        }
        if (Array.isArray(chunk?.errors)) {
            for (const err of chunk.errors) {
                errors.push({
                    code: typeof err?.code === 'number' ? err.code : null,
                    title: typeof err?.title === 'string' ? err.title : '',
                    message: typeof err?.message === 'string' ? err.message : '',
                });
            }
        }
        const threads = Array.isArray(chunk?.threads) ? chunk.threads : [];
        for (const thread of threads) {
            const rawThreadId = typeof thread?.id === 'string' ? thread.id.trim() : '';
            // Ignorar chats grupales
            if (!rawThreadId || rawThreadId.includes('@g.us') || rawThreadId.includes('-'))
                continue;
            const customerWaId = extractDigits(rawThreadId);
            if (customerWaId.length < 7)
                continue;
            const threadMessages = Array.isArray(thread?.messages) ? thread.messages : [];
            for (const msg of threadMessages) {
                const wamid = typeof msg?.id === 'string' ? msg.id.trim() : '';
                if (!wamid)
                    continue;
                const msgFromDigits = extractDigits(msg?.from);
                const fromMe = msg?.history_context?.from_me === true ||
                    (businessPhoneDigits.length >= 7 && msgFromDigits === businessPhoneDigits);
                const { text, type } = extractHistoryMessageContent(msg, fromMe);
                const status = mapHistoryStatus(msg?.history_context?.status, fromMe);
                const timestampMs = parseTimestampMs(msg?.timestamp);
                messages.push({
                    wamid,
                    customerWaId,
                    phoneE164: `+${customerWaId}`,
                    fromMe,
                    text,
                    type,
                    status,
                    timestampMs,
                });
            }
        }
    }
    messages.sort((a, b) => a.timestampMs - b.timestampMs);
    return { phase, chunkOrder, progress, errors, messages };
}
/**
 * Solicita a Meta la sincronización única de contactos e historial de chats
 * que exige WhatsApp Coexistente dentro de las primeras 24 h tras el onboarding.
 * Nunca lanza excepción: reporta el resultado de cada llamada por separado.
 */
async function requestCoexistenceInitialSync(opts) {
    const { phoneNumberId, accessToken, graphVersion = 'v25.0' } = opts;
    const httpPost = opts.httpPost || axios_1.default.post;
    const endpoint = `https://graph.facebook.com/${graphVersion}/${phoneNumberId}/smb_app_data`;
    const config = {
        headers: {
            Authorization: `Bearer ${accessToken}`,
            'Content-Type': 'application/json',
        },
        timeout: 10000,
    };
    const triggerSync = async (syncType) => {
        try {
            const res = await httpPost(endpoint, { messaging_product: 'whatsapp', sync_type: syncType }, config);
            const requestId = typeof res?.data?.request_id === 'string' ? res.data.request_id : null;
            return { requested: true, requestId, error: null };
        }
        catch (err) {
            const metaMessage = err?.response?.data?.error?.message || err?.message || 'Error desconocido';
            return { requested: false, requestId: null, error: String(metaMessage) };
        }
    };
    const contacts = await triggerSync('smb_app_state_sync');
    const history = await triggerSync('history');
    return { contacts, history };
}
//# sourceMappingURL=coexistenceSync.js.map