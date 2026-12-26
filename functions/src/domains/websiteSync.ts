import * as admin from 'firebase-admin';
import axios from 'axios';
import { onCall, HttpsError } from 'firebase-functions/v2/https';
import { assertTenantMemberOrSuperAdmin } from './aiCopilots';

const MAX_WEBSITE_CHARS = 35_000;

function isPrivateHost(hostname: string): boolean {
  const host = hostname.trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (!host) return true;
  if (host === 'localhost' || host.endsWith('.local') || host.endsWith('.internal')) return true;

  // IPv4 privadas / reservadas
  const ipv4Match = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4Match) {
    const [a, b] = [Number(ipv4Match[1]), Number(ipv4Match[2])];
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 192 && b === 168) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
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
export function validatePublicWebsiteUrl(rawUrl: string): URL {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) {
    throw new Error('Ingresa una URL válida.');
  }
  const withScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  let parsed: URL;
  try {
    parsed = new URL(withScheme);
  } catch {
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

function decodeHtmlEntities(input: string): string {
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
export function extractCleanTextFromHtml(html: string): { title: string; text: string } {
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

export const syncWebsiteKnowledge = onCall({
  maxInstances: 5,
  timeoutSeconds: 30,
}, async (request) => {
  const db = admin.firestore();
  const { tenantId, url } = (request.data || {}) as { tenantId?: string; url?: string };
  if (!tenantId) throw new HttpsError('invalid-argument', 'tenantId requerido.');
  if (!url) throw new HttpsError('invalid-argument', 'url requerida.');

  await assertTenantMemberOrSuperAdmin(db, request.auth, tenantId, true);

  let targetUrl: URL;
  try {
    targetUrl = validatePublicWebsiteUrl(url);
  } catch (err: any) {
    throw new HttpsError('invalid-argument', err?.message || 'URL inválida.');
  }

  let html = '';
  let finalUrl = targetUrl.toString();
  try {
    const res = await axios.get<string>(targetUrl.toString(), {
      timeout: 12_000,
      maxContentLength: 2_000_000,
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
  } catch (err: any) {
    throw new HttpsError(
      'failed-precondition',
      `No se pudo leer la página web: ${err?.message || 'error de conexión'}`
    );
  }

  const extracted = extractCleanTextFromHtml(html);
  if (extracted.text.length < 40) {
    throw new HttpsError(
      'failed-precondition',
      'La página no contiene suficiente texto legible (puede depender de JavaScript). Pega el texto clave manualmente o sube un PDF.'
    );
  }

  return {
    url: finalUrl,
    title: extracted.title || targetUrl.hostname,
    content: extracted.text,
    charCount: extracted.text.length,
    syncedAt: new Date().toISOString(),
  };
});
