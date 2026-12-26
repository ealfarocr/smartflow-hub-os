import axios from 'axios';
import { CLAUDE_AGENT_MODEL, OPENAI_FALLBACK_MODEL } from '../aiModel';

const MAX_TRANSCRIPT_LENGTH = 1000;
const MAX_SUMMARY_LENGTH = 280;
const MAX_IMAGE_BYTES = 4 * 1024 * 1024; // 4 MB

function cleanText(raw: string, maxLen: number): string {
  return raw.replace(/\s+/g, ' ').trim().slice(0, maxLen);
}

function extFromMime(mimeType: string): string {
  const m = mimeType.toLowerCase();
  if (m.includes('ogg')) return 'ogg';
  if (m.includes('mp4') || m.includes('m4a')) return 'm4a';
  if (m.includes('mpeg') || m.includes('mp3')) return 'mp3';
  if (m.includes('wav')) return 'wav';
  if (m.includes('webm')) return 'webm';
  if (m.includes('aac')) return 'aac';
  return 'ogg';
}

function normalizeImageMime(mimeType: string): 'image/jpeg' | 'image/png' | 'image/webp' | 'image/gif' {
  const m = (mimeType || '').toLowerCase().split(';')[0].trim();
  if (m === 'image/png') return 'image/png';
  if (m === 'image/webp') return 'image/webp';
  if (m === 'image/gif') return 'image/gif';
  return 'image/jpeg';
}

async function callOpenAiTranscription(
  buffer: Buffer,
  mimeType: string,
  model: string,
  apiKey: string
): Promise<string | null> {
  const cleanMime = (mimeType || 'audio/ogg').split(';')[0].trim();
  const ext = extFromMime(cleanMime);
  const FormDataCtor = (globalThis as any).FormData;
  const BlobCtor = (globalThis as any).Blob;
  if (!FormDataCtor || !BlobCtor || typeof (globalThis as any).fetch !== 'function') {
    return null;
  }

  const form = new FormDataCtor();
  const blob = new BlobCtor([new Uint8Array(buffer)], { type: cleanMime });
  form.append('file', blob, `audio.${ext}`);
  form.append('model', model);
  form.append('language', 'es');

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20_000);
  try {
    const res = await (globalThis as any).fetch('https://api.openai.com/v1/audio/transcriptions', {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}` },
      body: form,
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    const data = await res.json();
    const text = typeof data?.text === 'string' ? cleanText(data.text, MAX_TRANSCRIPT_LENGTH) : '';
    return text || null;
  } finally {
    clearTimeout(timer);
  }
}

export async function transcribeInboundAudio(
  buffer: Buffer,
  mimeType: string,
  env: { OPENAI_API_KEY?: string } = process.env
): Promise<string | null> {
  const openaiKey = env.OPENAI_API_KEY?.trim();
  if (!openaiKey || !buffer || buffer.length === 0) return null;

  try {
    const primary = await callOpenAiTranscription(buffer, mimeType, 'gpt-4o-mini-transcribe', openaiKey);
    if (primary) return primary;
  } catch (err: any) {
    console.warn('[mediaUnderstanding] gpt-4o-mini-transcribe falló, intentando whisper-1:', err?.message || err);
  }

  try {
    return await callOpenAiTranscription(buffer, mimeType, 'whisper-1', openaiKey);
  } catch (err: any) {
    console.warn('[mediaUnderstanding] whisper-1 falló:', err?.message || err);
    return null;
  }
}

export async function describeInboundImage(
  buffer: Buffer,
  mimeType: string,
  caption?: string,
  env: { ANTHROPIC_API_KEY?: string; OPENAI_API_KEY?: string } = process.env
): Promise<string | null> {
  if (!buffer || buffer.length === 0 || buffer.length > MAX_IMAGE_BYTES) return null;

  const mediaType = normalizeImageMime(mimeType);
  const base64Data = buffer.toString('base64');
  const instruction =
    'Resume brevemente esta imagen en español (máximo 2 líneas). ' +
    'Si es un comprobante de pago o transferencia, extrae banco, monto y referencia si son visibles. ' +
    'Si es un producto, captura o documento, describe qué muestra.' +
    (caption?.trim() ? ` El cliente escribió: "${caption.trim().slice(0, 160)}".` : '');

  const anthropicKey = env.ANTHROPIC_API_KEY?.trim();
  if (anthropicKey) {
    try {
      const res = await axios.post(
        'https://api.anthropic.com/v1/messages',
        {
          model: CLAUDE_AGENT_MODEL,
          max_tokens: 220,
          messages: [
            {
              role: 'user',
              content: [
                {
                  type: 'image',
                  source: { type: 'base64', media_type: mediaType, data: base64Data },
                },
                { type: 'text', text: instruction },
              ],
            },
          ],
        },
        {
          headers: {
            'x-api-key': anthropicKey,
            'anthropic-version': '2023-06-01',
            'content-type': 'application/json',
          },
          timeout: 20_000,
        }
      );
      const blocks: any[] = res.data?.content || [];
      const text = blocks
        .filter((b) => b?.type === 'text')
        .map((b) => b.text)
        .join(' ');
      if (text.trim()) return cleanText(text, MAX_SUMMARY_LENGTH);
    } catch (err: any) {
      console.warn('[mediaUnderstanding] Claude vision falló, intentando OpenAI:', err?.response?.status || err?.message);
    }
  }

  const openaiKey = env.OPENAI_API_KEY?.trim();
  if (!openaiKey) return null;

  try {
    const res = await axios.post(
      'https://api.openai.com/v1/chat/completions',
      {
        model: OPENAI_FALLBACK_MODEL,
        max_tokens: 220,
        messages: [
          {
            role: 'user',
            content: [
              { type: 'text', text: instruction },
              {
                type: 'image_url',
                image_url: { url: `data:${mediaType};base64,${base64Data}` },
              },
            ],
          },
        ],
      },
      {
        headers: {
          Authorization: `Bearer ${openaiKey}`,
          'Content-Type': 'application/json',
        },
        timeout: 20_000,
      }
    );
    const text = res.data?.choices?.[0]?.message?.content;
    return typeof text === 'string' && text.trim() ? cleanText(text, MAX_SUMMARY_LENGTH) : null;
  } catch (err: any) {
    console.warn('[mediaUnderstanding] OpenAI vision falló:', err?.response?.status || err?.message);
    return null;
  }
}
