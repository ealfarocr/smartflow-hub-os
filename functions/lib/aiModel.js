"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.OPENAI_FALLBACK_MODEL = exports.CLAUDE_AGENT_MODEL = void 0;
exports.extractJsonText = extractJsonText;
exports.callAgentModel = callAgentModel;
const axios_1 = __importDefault(require("axios"));
/**
 * Modelo del Agente IA (WhatsApp/Meta) — global para todos los negocios.
 * Principal: Claude Sonnet 5.5 (si existe ANTHROPIC_API_KEY). Respaldo automático:
 * OpenAI gpt-4o-mini (si Claude falla o no hay key de Anthropic), para que el bot
 * nunca se quede mudo. Ambos devuelven el MISMO contrato: un texto con el JSON de salida.
 */
exports.CLAUDE_AGENT_MODEL = 'claude-sonnet-5-5';
exports.OPENAI_FALLBACK_MODEL = 'gpt-4o-mini';
/** Claude no tiene response_format JSON: se extrae el objeto { ... } aunque venga con ``` o texto extra. */
function extractJsonText(raw) {
    const t = (raw || '').trim();
    const start = t.indexOf('{');
    const end = t.lastIndexOf('}');
    if (start === -1 || end === -1 || end <= start)
        return t;
    return t.slice(start, end + 1);
}
async function callClaude(systemPrompt, userText, apiKey) {
    const res = await axios_1.default.post('https://api.anthropic.com/v1/messages', {
        model: exports.CLAUDE_AGENT_MODEL,
        max_tokens: 700,
        system: systemPrompt,
        messages: [{ role: 'user', content: userText }],
    }, {
        headers: { 'x-api-key': apiKey, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
        timeout: 25000,
    });
    const blocks = res.data?.content || [];
    const text = blocks.filter((b) => b?.type === 'text').map((b) => b.text).join('');
    return text ? extractJsonText(text) : null;
}
async function callOpenAI(systemPrompt, userText, apiKey) {
    const res = await axios_1.default.post('https://api.openai.com/v1/chat/completions', {
        model: exports.OPENAI_FALLBACK_MODEL,
        messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userText },
        ],
        response_format: { type: 'json_object' },
        max_tokens: 350,
        temperature: 0.55,
    }, { headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' }, timeout: 25000 });
    return res.data?.choices?.[0]?.message?.content || null;
}
async function callAgentModel(systemPrompt, userText, env = process.env) {
    // trim: un secreto pegado con espacio/salto de línea final provoca 401.
    const anthropicKey = env.ANTHROPIC_API_KEY?.trim();
    const openaiKey = env.OPENAI_API_KEY?.trim();
    if (anthropicKey) {
        try {
            const text = await callClaude(systemPrompt, userText, anthropicKey);
            if (text)
                return { text, provider: 'claude' };
            console.warn('[AI Model] Claude no devolvió texto; usando respaldo OpenAI.');
        }
        catch (e) {
            // Diagnóstico sin exponer la clave: estado, tipo/mensaje de error de Anthropic, forma de la key.
            const apiErr = e?.response?.data?.error;
            console.warn('[AI Model] Claude falló; usando respaldo OpenAI:', e?.response?.status || e?.message, apiErr?.type || '', apiErr?.message || '', `key_len=${anthropicKey.length} key_prefix_ok=${anthropicKey.startsWith('sk-ant-')} key_has_ws=${/\s/.test(anthropicKey)}`);
        }
    }
    if (!openaiKey) {
        console.warn('[AI Model] Sin proveedor disponible (falta OPENAI_API_KEY).');
        return null;
    }
    try {
        const text = await callOpenAI(systemPrompt, userText, openaiKey);
        return text ? { text, provider: 'openai' } : null;
    }
    catch (e) {
        console.error('[AI Model] OpenAI falló:', e?.response?.status || e?.message);
        return null;
    }
}
//# sourceMappingURL=aiModel.js.map