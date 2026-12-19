import * as crypto from 'crypto';

export type LogSeverity = 'INFO' | 'WARNING' | 'ERROR';

const SENSITIVE_KEYS = /token|secret|apikey|api_key|password|authorization|phone|waid|from|to|text|body|message/i;

/**
 * Genera un correlationId corto y único por solicitud/evento de webhook
 * para rastrear de punta a punta en Cloud Logging sin exponer PII.
 */
export function createCorrelationId(prefix = 'sfh'): string {
  return `${prefix}_${Date.now().toString(36)}_${crypto.randomBytes(4).toString('hex')}`;
}

/**
 * Redacta claves sensibles o PII de un objeto antes de emitir logs estructurados.
 */
export function redactLogPayload(payload: Record<string, unknown>): Record<string, unknown> {
  const safe: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(payload)) {
    if (SENSITIVE_KEYS.test(k)) {
      if (typeof v === 'string' && v.length > 0) {
        safe[k] = `[REDACTED:${v.length}]`;
      } else {
        safe[k] = '[REDACTED]';
      }
    } else if (v && typeof v === 'object' && !Array.isArray(v)) {
      safe[k] = redactLogPayload(v as Record<string, unknown>);
    } else {
      safe[k] = v;
    }
  }
  return safe;
}

/**
 * Emite un log JSON estructurado compatible con Google Cloud Logging.
 */
export function logStructured(
  severity: LogSeverity,
  event: string,
  fields: Record<string, unknown> = {}
): void {
  const entry = {
    severity,
    event,
    ts: new Date().toISOString(),
    ...redactLogPayload(fields),
  };
  const line = JSON.stringify(entry);
  if (severity === 'ERROR') {
    console.error(line);
  } else if (severity === 'WARNING') {
    console.warn(line);
  } else {
    console.log(line);
  }
}
