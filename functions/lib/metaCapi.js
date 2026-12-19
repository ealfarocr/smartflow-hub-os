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
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveMetaCapiConfig = resolveMetaCapiConfig;
exports.sha256NormalizedPhone = sha256NormalizedPhone;
exports.buildMetaCapiPayload = buildMetaCapiPayload;
exports.sendMetaCapiEvent = sendMetaCapiEvent;
const crypto = __importStar(require("crypto"));
const axios_1 = __importDefault(require("axios"));
/**
 * H11: Resuelve el token de Meta CAPI priorizando el almacén privado
 * `tenant_secrets/{tenantId}.metaCapiAccessToken` (solo Admin SDK) y usando
 * el campo legacy en `settings.metaCapi.accessToken` únicamente como respaldo
 * temporal durante la migración.
 */
function resolveMetaCapiConfig(settingsMetaCapi, secretToken) {
    if (!settingsMetaCapi)
        return undefined;
    const privateToken = typeof secretToken === 'string' ? secretToken.trim() : '';
    const legacyToken = typeof settingsMetaCapi.accessToken === 'string' ? settingsMetaCapi.accessToken.trim() : '';
    const effectiveToken = privateToken || legacyToken;
    return {
        ...settingsMetaCapi,
        accessToken: effectiveToken || undefined,
    };
}
function sha256NormalizedPhone(phone) {
    if (!phone)
        return null;
    const digits = phone.replace(/\D/g, '');
    if (digits.length < 7)
        return null;
    return crypto.createHash('sha256').update(digits).digest('hex');
}
/**
 * Construye el payload oficial de Meta Conversions API (CAPI) para Click-to-WhatsApp
 * (Business Messaging) o fallback por teléfono hasheado (SHA-256).
 */
function buildMetaCapiPayload(input, config) {
    const eventTime = input.eventTimeUnix ?? Math.floor(Date.now() / 1000);
    const eventId = `smartflow_${input.eventName.toLowerCase()}_${input.leadId}`;
    const hasCtwa = Boolean(input.ctwaClid && input.ctwaClid.trim());
    const effectivePageId = (input.pageId || config.pageId || '').trim();
    const hashedPhone = sha256NormalizedPhone(input.phone);
    const userData = {};
    if (hasCtwa) {
        userData.ctwa_clid = input.ctwaClid.trim();
        if (effectivePageId)
            userData.page_id = effectivePageId;
    }
    if (hashedPhone) {
        userData.ph = [hashedPhone];
    }
    const customData = {
        lead_event_source: 'SmartFlow Hub OS',
    };
    if (input.adId)
        customData.ad_id = input.adId;
    if (input.adHeadline)
        customData.ad_headline = input.adHeadline;
    if (input.eventName === 'Purchase') {
        customData.currency = (input.currency || 'CRC').toUpperCase();
        customData.value = typeof input.value === 'number' && input.value > 0 ? input.value : 1;
    }
    const eventObj = {
        event_name: input.eventName,
        event_time: eventTime,
        event_id: eventId,
        action_source: hasCtwa ? 'business_messaging' : 'system_generated',
        ...(hasCtwa ? { messaging_channel: 'whatsapp' } : {}),
        user_data: userData,
        custom_data: customData,
    };
    const payload = {
        data: [eventObj],
    };
    if (config.testEventCode && config.testEventCode.trim()) {
        payload.test_event_code = config.testEventCode.trim();
    }
    return payload;
}
/**
 * Envía un evento a Meta Conversions API v21.0.
 * Nunca lanza excepción — devuelve { ok: false, error } si falla.
 */
async function sendMetaCapiEvent(config, input) {
    const eventId = `smartflow_${input.eventName.toLowerCase()}_${input.leadId}`;
    if (!config?.enabled || !config.datasetId || !config.accessToken) {
        return { ok: false, eventId, error: 'meta_capi_not_configured' };
    }
    const payload = buildMetaCapiPayload(input, config);
    const url = `https://graph.facebook.com/v21.0/${encodeURIComponent(config.datasetId.trim())}/events`;
    try {
        const res = await axios_1.default.post(url, payload, {
            params: { access_token: config.accessToken.trim() },
            headers: { 'Content-Type': 'application/json' },
            timeout: 10000,
        });
        return {
            ok: true,
            eventId,
            eventsReceived: res.data?.events_received,
            fbtraceId: res.data?.fbtrace_id,
        };
    }
    catch (err) {
        const apiErr = err?.response?.data?.error?.message || err?.message || 'unknown_error';
        return { ok: false, eventId, error: String(apiErr) };
    }
}
//# sourceMappingURL=metaCapi.js.map