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
exports.syncWebsiteKnowledge = void 0;
exports.validatePublicWebsiteUrl = validatePublicWebsiteUrl;
exports.extractCleanTextFromHtml = extractCleanTextFromHtml;
const admin = __importStar(require("firebase-admin"));
const axios_1 = __importDefault(require("axios"));
const https_1 = require("firebase-functions/v2/https");
const aiCopilots_1 = require("./aiCopilots");
const MAX_WEBSITE_CHARS = 35000;
function isPrivateHost(hostname) {
    const host = hostname.trim().toLowerCase().replace(/^\[|\]$/g, '');
    if (!host)
        return true;
    if (host === 'localhost' || host.endsWith('.local') || host.endsWith('.internal'))
        return true;
    // IPv4 privadas / reservadas
    const ipv4Match = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
    if (ipv4Match) {
        const [a, b] = [Number(ipv4Match[1]), Number(ipv4Match[2])];
        if (a === 0 || a === 10 || a === 127)
            return true;
        if (a === 169 && b === 254)
            return true;
        if (a === 192 && b === 168)
            return true;
        if (a === 172 && b >= 16 && b <= 31)
            return true;
    }
    // IPv6 loopback / privadas / link-local
    if (host === '::1' || host.startsWith('fc') || host.startsWith('fd') || host.startsWith('fe80')) {
        return true;
    }
    return false;
}
/**
 * Valida que la URL sea pública (anti-SSRF).
 */
function validatePublicWebsiteUrl(rawUrl) {
    const trimmed = String(rawUrl || '').trim();
    if (!trimmed) {
        throw new Error('Ingresa una URL válida.');
    }
    const withScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    let parsed;
    try {
        parsed = new URL(withScheme);
    }
    catch {
        throw new Error('La URL no tiene un formato válido.');
    }
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        throw new Error('Solo se permiten URLs http:// o https://.');
    }
    if (isPrivateHost(parsed.hostname)) {
        throw new Error('No se permite leer direcciones privadas o locales.');
    }
    return parsed;
}
function decodeHtmlEntities(input) {
    return input
        .replace(/&nbsp;/gi, ' ')
        .replace(/&amp;/gi, '&')
        .replace(/&quot;/gi, '"')
        .replace(/&#39;|&apos;/gi, "'")
        .replace(/&lt;/gi, '<')
        .replace(/&gt;/gi, '>')
        .replace(/&#(\d+);/g, (_, num) => {
        const code = Number(num);
        return Number.isFinite(code) && code > 0 && code < 1114111 ? String.fromCharCode(code) : '';
    });
}
/**
 * Extrae título y texto limpio de una página HTML eliminando scripts, estilos y ruido.
 */
function extractCleanTextFromHtml(html) {
    const raw = String(html || '');
    const titleMatch = raw.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
    const title = titleMatch
        ? decodeHtmlEntities(titleMatch[1]).replace(/\s+/g, ' ').trim().slice(0, 120)
        : '';
    let cleaned = raw
        .replace(/<!--[\s\S]*?-->/g, ' ')
        .replace(/<script[\s\S]*?<\/script>/gi, ' ')
        .replace(/<style[\s\S]*?<\/style>/gi, ' ')
        .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
        .replace(/<svg[\s\S]*?<\/svg>/gi, ' ')
        .replace(/<nav[\s\S]*?<\/nav>/gi, ' ')
        .replace(/<footer[\s\S]*?<\/footer>/gi, ' ')
        .replace(/<\/(p|div|h1|h2|h3|h4|h5|h6|li|tr|br|section|article)>/gi, '\n')
        .replace(/<br\s*\/?>/gi, '\n')
        .replace(/<[^>]+>/g, ' ');
    cleaned = decodeHtmlEntities(cleaned)
        .replace(/[ \t]+/g, ' ')
        .replace(/\n\s*\n+/g, '\n')
        .trim();
    if (cleaned.length > MAX_WEBSITE_CHARS) {
        cleaned = cleaned.slice(0, MAX_WEBSITE_CHARS).trim();
    }
    return { title, text: cleaned };
}
exports.syncWebsiteKnowledge = (0, https_1.onCall)({
    maxInstances: 5,
    timeoutSeconds: 30,
}, async (request) => {
    const db = admin.firestore();
    const { tenantId, url } = (request.data || {});
    if (!tenantId)
        throw new https_1.HttpsError('invalid-argument', 'tenantId requerido.');
    if (!url)
        throw new https_1.HttpsError('invalid-argument', 'url requerida.');
    await (0, aiCopilots_1.assertTenantMemberOrSuperAdmin)(db, request.auth, tenantId, true);
    let targetUrl;
    try {
        targetUrl = validatePublicWebsiteUrl(url);
    }
    catch (err) {
        throw new https_1.HttpsError('invalid-argument', err?.message || 'URL inválida.');
    }
    let html = '';
    let finalUrl = targetUrl.toString();
    try {
        const res = await axios_1.default.get(targetUrl.toString(), {
            timeout: 12000,
            maxContentLength: 2000000,
            maxRedirects: 3,
            responseType: 'text',
            headers: {
                'User-Agent': 'SmartFlowHubBot/1.0 (+https://hub.smartflow-suite.com)',
                Accept: 'text/html,application/xhtml+xml,text/plain;q=0.9',
            },
            beforeRedirect: (options) => {
                const nextHost = options?.hostname || '';
                if (nextHost && isPrivateHost(String(nextHost))) {
                    throw new Error('Redirección hacia dirección privada bloqueada.');
                }
            },
        });
        html = typeof res.data === 'string' ? res.data : String(res.data || '');
        finalUrl = res.request?.res?.responseUrl || finalUrl;
        validatePublicWebsiteUrl(finalUrl);
    }
    catch (err) {
        throw new https_1.HttpsError('failed-precondition', `No se pudo leer la página web: ${err?.message || 'error de conexión'}`);
    }
    const extracted = extractCleanTextFromHtml(html);
    if (extracted.text.length < 40) {
        throw new https_1.HttpsError('failed-precondition', 'La página no contiene suficiente texto legible (puede depender de JavaScript). Pega el texto clave manualmente o sube un PDF.');
    }
    return {
        url: finalUrl,
        title: extracted.title || targetUrl.hostname,
        content: extracted.text,
        charCount: extracted.text.length,
        syncedAt: new Date().toISOString(),
    };
});
//# sourceMappingURL=websiteSync.js.map