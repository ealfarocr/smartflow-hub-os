import * as crypto from 'crypto';
import axios from 'axios';

export interface MetaCapiConfig {
  enabled?: boolean;
  adAccountId?: string;
  datasetId?: string;
  accessToken?: string;
  pageId?: string;
  testEventCode?: string;
}

/**
 * H11: Resuelve el token de Meta CAPI priorizando el almacén privado
 * `tenant_secrets/{tenantId}.metaCapiAccessToken` (solo Admin SDK) y usando
 * el campo legacy en `settings.metaCapi.accessToken` únicamente como respaldo
 * temporal durante la migración.
 */
export function resolveMetaCapiConfig(
  settingsMetaCapi: MetaCapiConfig | undefined,
  secretToken: string | null | undefined
): MetaCapiConfig | undefined {
  if (!settingsMetaCapi) return undefined;
  const privateToken = typeof secretToken === 'string' ? secretToken.trim() : '';
  const legacyToken = typeof settingsMetaCapi.accessToken === 'string' ? settingsMetaCapi.accessToken.trim() : '';
  const effectiveToken = privateToken || legacyToken;
  return {
    ...settingsMetaCapi,
    accessToken: effectiveToken || undefined,
  };
}

export interface MetaCapiEventInput {
  eventName: 'LeadSubmitted' | 'Purchase';
  leadId: string;
  phone?: string;
  ctwaClid?: string | null;
  pageId?: string | null;
  adId?: string | null;
  adHeadline?: string | null;
  value?: number;
  currency?: string;
  eventTimeUnix?: number;
}

export function sha256NormalizedPhone(phone?: string): string | null {
  if (!phone) return null;
  const digits = phone.replace(/\D/g, '');
  if (digits.length < 7) return null;
  return crypto.createHash('sha256').update(digits).digest('hex');
}

/**
 * Construye el payload oficial de Meta Conversions API (CAPI) para Click-to-WhatsApp
 * (Business Messaging) o fallback por teléfono hasheado (SHA-256).
 */
export function buildMetaCapiPayload(
  input: MetaCapiEventInput,
  config: Pick<MetaCapiConfig, 'pageId' | 'testEventCode'>
): Record<string, any> {
  const eventTime = input.eventTimeUnix ?? Math.floor(Date.now() / 1000);
  const eventId = `smartflow_${input.eventName.toLowerCase()}_${input.leadId}`;
  const hasCtwa = Boolean(input.ctwaClid && input.ctwaClid.trim());
  const effectivePageId = (input.pageId || config.pageId || '').trim();
  const hashedPhone = sha256NormalizedPhone(input.phone);

  const userData: Record<string, any> = {};
  if (hasCtwa) {
    userData.ctwa_clid = input.ctwaClid!.trim();
    if (effectivePageId) userData.page_id = effectivePageId;
  }
  if (hashedPhone) {
    userData.ph = [hashedPhone];
  }

  const customData: Record<string, any> = {
    lead_event_source: 'SmartFlow Hub OS',
  };
  if (input.adId) customData.ad_id = input.adId;
  if (input.adHeadline) customData.ad_headline = input.adHeadline;
  if (input.eventName === 'Purchase') {
    customData.currency = (input.currency || 'CRC').toUpperCase();
    customData.value = typeof input.value === 'number' && input.value > 0 ? input.value : 1;
  }

  const eventObj: Record<string, any> = {
    event_name: input.eventName,
    event_time: eventTime,
    event_id: eventId,
    action_source: hasCtwa ? 'business_messaging' : 'system_generated',
    ...(hasCtwa ? { messaging_channel: 'whatsapp' } : {}),
    user_data: userData,
    custom_data: customData,
  };

  const payload: Record<string, any> = {
    data: [eventObj],
  };
  if (config.testEventCode && config.testEventCode.trim()) {
    payload.test_event_code = config.testEventCode.trim();
  }
  return payload;
}

export interface MetaCapiSendResult {
  ok: boolean;
  eventId: string;
  eventsReceived?: number;
  fbtraceId?: string;
  error?: string;
}

/**
 * Envía un evento a Meta Conversions API v21.0.
 * Nunca lanza excepción — devuelve { ok: false, error } si falla.
 */
export async function sendMetaCapiEvent(
  config: MetaCapiConfig,
  input: MetaCapiEventInput
): Promise<MetaCapiSendResult> {
  const eventId = `smartflow_${input.eventName.toLowerCase()}_${input.leadId}`;
  if (!config?.enabled || !config.datasetId || !config.accessToken) {
    return { ok: false, eventId, error: 'meta_capi_not_configured' };
  }

  const payload = buildMetaCapiPayload(input, config);
  const url = `https://graph.facebook.com/v21.0/${encodeURIComponent(config.datasetId.trim())}/events`;

  try {
    const res = await axios.post(url, payload, {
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
  } catch (err: any) {
    const apiErr = err?.response?.data?.error?.message || err?.message || 'unknown_error';
    return { ok: false, eventId, error: String(apiErr) };
  }
}
