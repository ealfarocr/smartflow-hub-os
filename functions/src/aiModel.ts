import axios from 'axios';

/**
 * Modelo del Agente IA (WhatsApp/Meta) — global para todos los negocios.
 * Principal: Claude Sonnet 5.5 (si existe ANTHROPIC_API_KEY). Respaldo automático:
 * OpenAI gpt-4o-mini (si Claude falla o no hay key de Anthropic), para que el bot
 * nunca se quede mudo. Ambos devuelven el MISMO contrato: un texto con el JSON de salida.
 */
export const CLAUDE_AGENT_MODEL = 'claude-sonnet-5-5';
export const OPENAI_FALLBACK_MODEL = 'gpt-4o-mini';

/** Claude no tiene response_format JSON: se extrae el objeto { ... } aunque venga con ``` o texto extra. */
export function extractJsonText(raw: string): string {
  const t = (raw || '').trim();
  const start = t.indexOf('{');
  const end = t.lastIndexOf('}');
  if (start === -1 || end === -1 || end <= start) return t;
  return t.slice(start, end + 1);
}

export interface ParsedAgentReply {
  reply: string;
  crm_action: string | null;
  prequalified: boolean;
  visit_date: string | null;
  visit_time: string | null;
  media_url: string | null;
  media_type: string | null;
}

/**
 * Parsea la salida JSON del modelo de forma segura y resiliente ante truncamientos.
 * Garantiza que NUNCA se filtre JSON crudo ({"reply":..., "crm_action":...}) al cliente.
 */
export function parseAgentJsonReply(raw: string): ParsedAgentReply {
  const empty: ParsedAgentReply = {
    reply: '',
    crm_action: null,
    prequalified: false,
    visit_date: null,
    visit_time: null,
    media_url: null,
    media_type: null,
  };
  if (!raw || typeof raw !== 'string') return empty;

  const cleaned = extractJsonText(raw);
  try {
    const parsed = JSON.parse(cleaned);
    if (parsed && typeof parsed === 'object') {
      return {
        reply: typeof parsed.reply === 'string' ? parsed.reply.trim() : '',
        crm_action: typeof parsed.crm_action === 'string' ? parsed.crm_action : null,
        prequalified: parsed.prequalified === true,
        visit_date: typeof parsed.visit_date === 'string' ? parsed.visit_date : null,
        visit_time: typeof parsed.visit_time === 'string' ? parsed.visit_time : null,
        media_url: typeof parsed.media_url === 'string' ? parsed.media_url : null,
        media_type: typeof parsed.media_type === 'string' ? parsed.media_type : null,
      };
    }
  } catch {
    // Fallback resiliente si el JSON vino truncado por max_tokens o mal cerrado:
    // intentamos extraer el valor de "reply" y decodificar sus secuencias de escape.
    const replyMatch = raw.match(/"reply"\s*:\s*"((?:\\.|[^"\\])*)"/);
    let extractedReply = '';
    if (replyMatch) {
      try {
        extractedReply = JSON.parse(`"${replyMatch[1]}"`).trim();
      } catch {
        extractedReply = replyMatch[1]
          .replace(/\\n/g, '\n')
          .replace(/\\"/g, '"')
          .replace(/\\\\/g, '\\')
          .trim();
      }
    } else if (!/^\s*\{[\s\S]*"(?:reply|crm_action|prequalified)"\s*:/.test(raw)) {
      // Si realmente era texto plano (no JSON), lo usamos tal cual
      extractedReply = raw.trim();
    }

    const crmMatch = raw.match(/"crm_action"\s*:\s*"([^"]+)"/);
    const preqMatch = raw.match(/"prequalified"\s*:\s*(true|false)/);
    return {
      reply: extractedReply,
      crm_action: crmMatch ? crmMatch[1] : null,
      prequalified: preqMatch ? preqMatch[1] === 'true' : false,
      visit_date: null,
      visit_time: null,
      media_url: null,
      media_type: null,
    };
  }
  return empty;
}

async function callClaude(systemPrompt: string, userText: string, apiKey: string): Promise<string | null> {
  const res = await axios.post(
    'https://api.anthropic.com/v1/messages',
    {
      model: CLAUDE_AGENT_MODEL,
      max_tokens: 1000,
      system: systemPrompt,
      messages: [{ role: 'user', content: userText }],
    },
    {
      headers: { 'x-api-key': apiKey, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
      timeout: 25_000,
    },
  );
  const blocks: any[] = res.data?.content || [];
  const text = blocks.filter((b) => b?.type === 'text').map((b) => b.text).join('');
  return text ? extractJsonText(text) : null;
}

async function callOpenAI(systemPrompt: string, userText: string, apiKey: string): Promise<string | null> {
  const res = await axios.post(
    'https://api.openai.com/v1/chat/completions',
    {
      model: OPENAI_FALLBACK_MODEL,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userText },
      ],
      response_format: { type: 'json_object' },
      max_tokens: 1000,
      temperature: 0.55,
    },
    { headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' }, timeout: 25_000 },
  );
  return res.data?.choices?.[0]?.message?.content || null;
}

export async function callAgentModel(
  systemPrompt: string,
  userText: string,
  env: { ANTHROPIC_API_KEY?: string; OPENAI_API_KEY?: string } = process.env,
): Promise<{ text: string; provider: 'claude' | 'openai' } | null> {
  // trim: un secreto pegado con espacio/salto de línea final provoca 401.
  const anthropicKey = env.ANTHROPIC_API_KEY?.trim();
  const openaiKey = env.OPENAI_API_KEY?.trim();
  if (anthropicKey) {
    try {
      const text = await callClaude(systemPrompt, userText, anthropicKey);
      if (text) return { text, provider: 'claude' };
      console.warn('[AI Model] Claude no devolvió texto; usando respaldo OpenAI.');
    } catch (e: any) {
      // Diagnóstico sin exponer la clave: estado, tipo/mensaje de error de Anthropic, forma de la key.
      const apiErr = e?.response?.data?.error;
      console.warn('[AI Model] Claude falló; usando respaldo OpenAI:', e?.response?.status || e?.message, apiErr?.type || '', apiErr?.message || '',
        `key_len=${anthropicKey.length} key_prefix_ok=${anthropicKey.startsWith('sk-ant-')} key_has_ws=${/\s/.test(anthropicKey)}`);
    }
  }
  if (!openaiKey) {
    console.warn('[AI Model] Sin proveedor disponible (falta OPENAI_API_KEY).');
    return null;
  }
  try {
    const text = await callOpenAI(systemPrompt, userText, openaiKey);
    return text ? { text, provider: 'openai' } : null;
  } catch (e: any) {
    console.error('[AI Model] OpenAI falló:', e?.response?.status || e?.message);
    return null;
  }
}
