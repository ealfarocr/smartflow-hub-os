import * as admin from 'firebase-admin';
import { onCall, HttpsError } from 'firebase-functions/v2/https';
import sgMail from '@sendgrid/mail';
import nodemailer from 'nodemailer';
import { checkTenantAdminAuth } from '../tenantAdminAuth';
import { assertSuperAdminCaller } from '../superAdminOnlyAuth';

export const ALLOWED_SMTP_PORTS = [465, 587, 2525, 25] as const;
export const PLATFORM_SMTP_DOC_ID = '__platform__';

export interface SmtpConfigInput {
  host: string;
  port: number;
  secure: boolean;
  username: string;
  password: string;
  fromEmail: string;
  fromName: string;
  replyTo: string;
}

export interface SmtpValidationResult {
  valid: boolean;
  error?: string;
  value?: SmtpConfigInput;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const HOSTNAME_RE = /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i;
const IPV4_RE = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/;

/**
 * Bloquea direcciones locales/privadas/metadata para evitar SSRF al configurar
 * servidores SMTP externos (VPS propio, Mailcow, CyberPanel, cPanel, etc.).
 */
export function isBlockedSmtpHost(rawHost: string): boolean {
  const host = rawHost.trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (!host) return true;
  if (
    host === 'localhost' ||
    host === 'metadata.google.internal' ||
    host === '::1' ||
    host === '0.0.0.0' ||
    host.endsWith('.internal') ||
    host.endsWith('.local') ||
    host.endsWith('.localhost')
  ) {
    return true;
  }

  const ipv4 = host.match(IPV4_RE);
  if (ipv4) {
    const octets = ipv4.slice(1).map((n) => Number(n));
    if (octets.some((o) => o < 0 || o > 255)) return true;
    const [a, b] = octets;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    return false;
  }

  if (host.includes(':')) {
    // Bloquea IPv6 privadas / link-local / loopback por seguridad.
    if (host.startsWith('fc') || host.startsWith('fd') || host.startsWith('fe80') || host.startsWith('::')) {
      return true;
    }
  }

  return false;
}

export function validateSmtpConfigInput(
  raw: Record<string, any> | null | undefined,
  opts: { requirePassword: boolean }
): SmtpValidationResult {
  const data = raw || {};
  const host = typeof data.host === 'string' ? data.host.trim().toLowerCase() : '';
  if (!host || /\s/.test(host) || host.includes('://') || host.includes('/')) {
    return { valid: false, error: 'El servidor SMTP debe ser un dominio o IP válida (ej. mail.tudominio.com).' };
  }
  if (isBlockedSmtpHost(host)) {
    return { valid: false, error: 'Ese servidor SMTP no está permitido (dirección privada o interna).' };
  }
  if (!IPV4_RE.test(host) && !HOSTNAME_RE.test(host)) {
    return { valid: false, error: 'Formato de servidor SMTP inválido (ej. mail.tudominio.com).' };
  }

  const port = Number(data.port);
  if (!Number.isInteger(port) || !(ALLOWED_SMTP_PORTS as readonly number[]).includes(port)) {
    return { valid: false, error: 'Puerto SMTP no permitido. Usa 465 (SSL/TLS), 587 (STARTTLS), 2525 o 25.' };
  }

  const secure = typeof data.secure === 'boolean' ? data.secure : port === 465;
  const username = typeof data.username === 'string' ? data.username.trim() : '';
  if (!username) {
    return { valid: false, error: 'El usuario SMTP es obligatorio.' };
  }

  const password = typeof data.password === 'string' ? data.password : '';
  if (opts.requirePassword && !password.trim()) {
    return { valid: false, error: 'La contraseña SMTP es obligatoria.' };
  }

  const fromEmail = typeof data.fromEmail === 'string' ? data.fromEmail.trim().toLowerCase() : '';
  if (!fromEmail || !EMAIL_RE.test(fromEmail)) {
    return { valid: false, error: 'El correo remitente (From) no es válido.' };
  }

  const fromName = typeof data.fromName === 'string'
    ? data.fromName.replace(/[\r\n"]/g, ' ').trim().slice(0, 80)
    : '';

  const replyTo = typeof data.replyTo === 'string' ? data.replyTo.trim().toLowerCase() : '';
  if (replyTo && !EMAIL_RE.test(replyTo)) {
    return { valid: false, error: 'El correo de respuesta (Reply-To) no es válido.' };
  }

  return {
    valid: true,
    value: {
      host,
      port,
      secure,
      username,
      password,
      fromEmail,
      fromName: fromName || fromEmail,
      replyTo,
    },
  };
}

function formatFromHeader(fromName: string, fromEmail: string): string {
  const safeName = fromName.replace(/[\r\n"]/g, ' ').trim();
  return safeName && safeName !== fromEmail ? `"${safeName}" <${fromEmail}>` : fromEmail;
}

/**
 * Permite usar alias del mismo dominio (ej. soporte@smartflow-suite.com o
 * contacto@smartflow-suite.com) cuando la cuenta SMTP principal es
 * hola@smartflow-suite.com, rechazando dominios externos no autorizados.
 */
export function resolveSenderForSameDomain(
  requestedFrom: string | undefined,
  configuredFromEmail: string
): string {
  const baseEmail = configuredFromEmail.trim().toLowerCase();
  if (!requestedFrom || typeof requestedFrom !== 'string') return baseEmail;

  const angleMatch = requestedFrom.match(/<([^>]+)>/);
  const candidate = (angleMatch ? angleMatch[1] : requestedFrom).trim().toLowerCase();
  if (!EMAIL_RE.test(candidate)) return baseEmail;

  const baseDomain = baseEmail.split('@')[1];
  const candidateDomain = candidate.split('@')[1];
  if (!baseDomain || baseDomain !== candidateDomain) return baseEmail;

  return candidate;
}

export interface SendTenantEmailAttachment {
  content: string; // base64
  filename: string;
  type?: string;
}

export interface SendTenantEmailResult {
  sent: boolean;
  provider: 'smtp' | 'platform_smtp' | 'sendgrid' | 'none';
  messageId?: string;
  error?: string;
}

export async function sendPlatformEmail(opts: {
  db: FirebaseFirestore.Firestore;
  to: string;
  subject: string;
  html: string;
  text?: string;
  from?: string;
  replyTo?: string;
  attachments?: SendTenantEmailAttachment[];
  fallbackToSendGrid?: boolean;
  sendGridFromFallback?: string;
  createTransportFn?: typeof nodemailer.createTransport;
  sendGridSendFn?: (msg: Record<string, any>) => Promise<any>;
}): Promise<SendTenantEmailResult> {
  const {
    db,
    to,
    subject,
    html,
    text,
    from,
    replyTo,
    attachments,
    fallbackToSendGrid = true,
    sendGridFromFallback = 'SMARTFLOW HUB OS <hola@smartflow-suite.com>',
    createTransportFn = nodemailer.createTransport,
  } = opts;

  let smtpError: string | undefined;

  try {
    const [settingsSnap, secretSnap] = await Promise.all([
      db.collection('settings').doc(PLATFORM_SMTP_DOC_ID).get(),
      db.collection('tenant_secrets').doc(PLATFORM_SMTP_DOC_ID).get(),
    ]);
    const smtpConfig = settingsSnap.exists ? settingsSnap.data()?.smtpConfig : null;
    const smtpPassword = secretSnap.exists ? String(secretSnap.data()?.smtpPassword || '') : '';

    if (smtpConfig?.enabled === true && smtpConfig?.host && smtpConfig?.username && smtpConfig?.fromEmail && smtpPassword) {
      const resolvedFromEmail = resolveSenderForSameDomain(from, String(smtpConfig.fromEmail));
      const transporter = createTransportFn({
        host: String(smtpConfig.host),
        port: Number(smtpConfig.port) || 465,
        secure: typeof smtpConfig.secure === 'boolean' ? smtpConfig.secure : Number(smtpConfig.port) === 465,
        auth: {
          user: String(smtpConfig.username),
          pass: smtpPassword,
        },
        connectionTimeout: 10000,
        greetingTimeout: 10000,
        socketTimeout: 15000,
      } as any);

      const info = await transporter.sendMail({
        from: formatFromHeader(String(smtpConfig.fromName || 'SMARTFLOW HUB OS'), resolvedFromEmail),
        to,
        replyTo: replyTo || (smtpConfig.replyTo ? String(smtpConfig.replyTo) : undefined),
        subject,
        html,
        text: text || html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim(),
        attachments: attachments?.map((a) => ({
          filename: a.filename,
          content: a.content,
          encoding: 'base64',
          contentType: a.type || 'application/octet-stream',
        })),
      });

      return { sent: true, provider: 'platform_smtp', messageId: info?.messageId };
    }
  } catch (err: any) {
    smtpError = err?.message || 'Error enviando por SMTP de plataforma';
    console.warn('[platformSmtp] Falló envío SMTP de plataforma:', smtpError);
  }

  if (fallbackToSendGrid) {
    const sgKey = (process.env.SENDGRID_API_KEY || '').trim();
    if (sgKey || opts.sendGridSendFn) {
      try {
        const msg: Record<string, any> = {
          to,
          from: sendGridFromFallback,
          subject,
          html,
          text: text || html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim(),
          attachments: attachments?.length
            ? attachments.map((a) => ({
                content: a.content,
                filename: a.filename,
                type: a.type || 'application/octet-stream',
                disposition: 'attachment',
              }))
            : undefined,
        };
        if (opts.sendGridSendFn) {
          await opts.sendGridSendFn(msg);
        } else {
          sgMail.setApiKey(sgKey);
          await sgMail.send(msg as any);
        }
        return { sent: true, provider: 'sendgrid', error: smtpError };
      } catch (err: any) {
        const sgError = err?.message || 'Error enviando por SendGrid';
        console.warn('[platformSmtp] Falló respaldo SendGrid:', sgError);
        return { sent: false, provider: 'none', error: smtpError || sgError };
      }
    }
  }

  return { sent: false, provider: 'none', error: smtpError };
}

export async function sendTenantEmail(opts: {
  db: FirebaseFirestore.Firestore;
  tenantId: string;
  to: string;
  subject: string;
  html: string;
  text?: string;
  attachments?: SendTenantEmailAttachment[];
  fallbackToSendGrid?: boolean;
  sendGridFromFallback?: string;
  createTransportFn?: typeof nodemailer.createTransport;
  sendGridSendFn?: (msg: Record<string, any>) => Promise<any>;
}): Promise<SendTenantEmailResult> {
  const {
    db,
    tenantId,
    to,
    subject,
    html,
    text,
    attachments,
    fallbackToSendGrid = true,
    sendGridFromFallback = 'noreply@smartflow-suite.com',
    createTransportFn = nodemailer.createTransport,
  } = opts;

  let smtpError: string | undefined;

  try {
    const [settingsSnap, secretSnap] = await Promise.all([
      db.collection('settings').doc(tenantId).get(),
      db.collection('tenant_secrets').doc(tenantId).get(),
    ]);
    const smtpConfig = settingsSnap.exists ? settingsSnap.data()?.smtpConfig : null;
    const smtpPassword = secretSnap.exists ? String(secretSnap.data()?.smtpPassword || '') : '';

    if (smtpConfig?.enabled === true && smtpConfig?.host && smtpConfig?.username && smtpConfig?.fromEmail && smtpPassword) {
      const transporter = createTransportFn({
        host: String(smtpConfig.host),
        port: Number(smtpConfig.port) || 465,
        secure: typeof smtpConfig.secure === 'boolean' ? smtpConfig.secure : Number(smtpConfig.port) === 465,
        auth: {
          user: String(smtpConfig.username),
          pass: smtpPassword,
        },
        connectionTimeout: 10000,
        greetingTimeout: 10000,
        socketTimeout: 15000,
      } as any);

      const info = await transporter.sendMail({
        from: formatFromHeader(String(smtpConfig.fromName || ''), String(smtpConfig.fromEmail)),
        to,
        replyTo: smtpConfig.replyTo ? String(smtpConfig.replyTo) : undefined,
        subject,
        html,
        text: text || html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim(),
        attachments: attachments?.map((a) => ({
          filename: a.filename,
          content: a.content,
          encoding: 'base64',
          contentType: a.type || 'application/octet-stream',
        })),
      });

      return { sent: true, provider: 'smtp', messageId: info?.messageId };
    }
  } catch (err: any) {
    smtpError = err?.message || 'Error enviando por SMTP';
    console.warn(`[tenantSmtp] Falló envío SMTP para tenant ${tenantId}:`, smtpError);
  }

  // Respaldo intermedio: SMTP de plataforma (VPS Mailcow de SmartFlow Hub).
  if (tenantId !== PLATFORM_SMTP_DOC_ID) {
    const platformRes = await sendPlatformEmail({
      db,
      to,
      subject,
      html,
      text,
      attachments,
      fallbackToSendGrid: false,
      createTransportFn,
    });
    if (platformRes.sent) {
      return { ...platformRes, error: smtpError };
    }
  }

  if (fallbackToSendGrid) {
    const sgKey = (process.env.SENDGRID_API_KEY || '').trim();
    if (sgKey || opts.sendGridSendFn) {
      try {
        const msg: Record<string, any> = {
          to,
          from: sendGridFromFallback,
          subject,
          html,
          text: text || html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim(),
          attachments: attachments?.length
            ? attachments.map((a) => ({
                content: a.content,
                filename: a.filename,
                type: a.type || 'application/octet-stream',
                disposition: 'attachment',
              }))
            : undefined,
        };
        if (opts.sendGridSendFn) {
          await opts.sendGridSendFn(msg);
        } else {
          sgMail.setApiKey(sgKey);
          await sgMail.send(msg as any);
        }
        return { sent: true, provider: 'sendgrid', error: smtpError };
      } catch (err: any) {
        const sgError = err?.message || 'Error enviando por SendGrid';
        console.warn(`[tenantSmtp] Falló respaldo SendGrid para tenant ${tenantId}:`, sgError);
        return { sent: false, provider: 'none', error: smtpError || sgError };
      }
    }
  }

  return { sent: false, provider: 'none', error: smtpError };
}

async function assertSmtpTenantAdmin(
  db: FirebaseFirestore.Firestore,
  uid: string,
  tenantId: string
): Promise<void> {
  if (!tenantId || typeof tenantId !== 'string') {
    throw new HttpsError('invalid-argument', 'Falta el identificador del negocio (tenantId).');
  }

  const [userSnap, tenantSnap, membershipSnap] = await Promise.all([
    db.collection('users').doc(uid).get(),
    db.collection('tenants').doc(tenantId).get(),
    db.collection('memberships').doc(`${uid}_${tenantId}`).get(),
  ]);

  if (!tenantSnap.exists) {
    throw new HttpsError('not-found', 'El negocio indicado no existe.');
  }

  const isSuperAdmin = userSnap.exists && userSnap.data()?.isSuperAdmin === true;
  const memData = membershipSnap.exists ? membershipSnap.data() : null;
  const auth = checkTenantAdminAuth({
    isSuperAdmin,
    callerMembership: memData ? { status: String(memData.status || ''), role: String(memData.role || '') } : null,
  });

  if (!auth.allowed) {
    throw new HttpsError('permission-denied', 'Solo Owner o Admin del negocio pueden configurar el correo corporativo.');
  }
}

export const saveTenantSmtpConfig = onCall({
  maxInstances: 10,
  timeoutSeconds: 30,
}, async (request) => {
  if (!request.auth) {
    throw new HttpsError('unauthenticated', 'Usuario no autenticado.');
  }

  const db = admin.firestore();
  const tenantId = String(request.data?.tenantId || '').trim();
  await assertSmtpTenantAdmin(db, request.auth.uid, tenantId);

  const secretRef = db.collection('tenant_secrets').doc(tenantId);
  const existingSecretSnap = await secretRef.get();
  const existingPassword = existingSecretSnap.exists ? String(existingSecretSnap.data()?.smtpPassword || '') : '';

  const validation = validateSmtpConfigInput(request.data, {
    requirePassword: !existingPassword,
  });
  if (!validation.valid || !validation.value) {
    throw new HttpsError('invalid-argument', validation.error || 'Configuración SMTP inválida.');
  }

  const cfg = validation.value;
  const passwordToUse = cfg.password.trim() ? cfg.password : existingPassword;

  // Verificar conexión y autenticación real contra el servidor SMTP antes de guardar.
  const transporter = nodemailer.createTransport({
    host: cfg.host,
    port: cfg.port,
    secure: cfg.secure,
    auth: {
      user: cfg.username,
      pass: passwordToUse,
    },
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 15000,
  });

  try {
    await transporter.verify();
  } catch (err: any) {
    const rawMsg = err?.response || err?.message || 'No se pudo autenticar contra el servidor SMTP.';
    throw new HttpsError(
      'failed-precondition',
      `Falló la conexión SMTP (${cfg.host}:${cfg.port}): ${String(rawMsg).slice(0, 220)}`
    );
  }

  const safeConfig = {
    enabled: true,
    host: cfg.host,
    port: cfg.port,
    secure: cfg.secure,
    username: cfg.username,
    fromName: cfg.fromName,
    fromEmail: cfg.fromEmail,
    replyTo: cfg.replyTo,
    hasPassword: true,
    verifiedAt: admin.firestore.FieldValue.serverTimestamp(),
    updatedAt: admin.firestore.FieldValue.serverTimestamp(),
  };

  await Promise.all([
    secretRef.set({
      smtpPassword: passwordToUse,
      updatedAt: admin.firestore.FieldValue.serverTimestamp(),
    }, { merge: true }),
    db.collection('settings').doc(tenantId).set({
      smtpConfig: safeConfig,
    }, { merge: true }),
  ]);

  return {
    success: true,
    host: cfg.host,
    port: cfg.port,
    fromEmail: cfg.fromEmail,
  };
});

export const testTenantSmtpConfig = onCall({
  maxInstances: 10,
  timeoutSeconds: 30,
}, async (request) => {
  if (!request.auth) {
    throw new HttpsError('unauthenticated', 'Usuario no autenticado.');
  }

  const db = admin.firestore();
  const tenantId = String(request.data?.tenantId || '').trim();
  await assertSmtpTenantAdmin(db, request.auth.uid, tenantId);

  const settingsSnap = await db.collection('settings').doc(tenantId).get();
  const smtpConfig = settingsSnap.exists ? settingsSnap.data()?.smtpConfig : null;
  if (!smtpConfig?.enabled) {
    throw new HttpsError('failed-precondition', 'Primero guarda y verifica tu servidor SMTP.');
  }

  const requestedTo = typeof request.data?.to === 'string' ? request.data.to.trim().toLowerCase() : '';
  const targetEmail = requestedTo || String(request.auth.token?.email || smtpConfig.fromEmail || '').trim().toLowerCase();
  if (!targetEmail || !EMAIL_RE.test(targetEmail)) {
    throw new HttpsError('invalid-argument', 'Indicá un correo destino válido para la prueba.');
  }

  const result = await sendTenantEmail({
    db,
    tenantId,
    to: targetEmail,
    subject: 'Prueba de correo corporativo — SmartFlow Hub OS',
    html: `<div style="font-family:Arial,sans-serif;max-width:520px;margin:0 auto;padding:24px;border:1px solid #e2e8f0;border-radius:16px;">
  <h2 style="margin:0 0 12px;color:#0f172a;">¡Conexión SMTP verificada!</h2>
  <p style="margin:0 0 12px;color:#334155;font-size:14px;">Este correo fue enviado correctamente desde tu servidor SMTP corporativo (<strong>${smtpConfig.host}:${smtpConfig.port}</strong>) conectado a SmartFlow Hub OS.</p>
  <p style="margin:0;color:#64748b;font-size:12px;">Remitente configurado: ${smtpConfig.fromName} &lt;${smtpConfig.fromEmail}&gt;</p>
</div>`,
    fallbackToSendGrid: false,
  });

  if (!result.sent || result.provider !== 'smtp') {
    throw new HttpsError('failed-precondition', result.error || 'No se pudo enviar el correo de prueba por SMTP.');
  }

  await db.collection('settings').doc(tenantId).set({
    smtpConfig: {
      lastTestAt: admin.firestore.FieldValue.serverTimestamp(),
      lastTestTo: targetEmail,
    },
  }, { merge: true });

  return {
    success: true,
    to: targetEmail,
    messageId: result.messageId || null,
  };
});

export const disconnectTenantSmtpConfig = onCall({
  maxInstances: 10,
  timeoutSeconds: 30,
}, async (request) => {
  if (!request.auth) {
    throw new HttpsError('unauthenticated', 'Usuario no autenticado.');
  }

  const db = admin.firestore();
  const tenantId = String(request.data?.tenantId || '').trim();
  await assertSmtpTenantAdmin(db, request.auth.uid, tenantId);

  await Promise.all([
    db.collection('tenant_secrets').doc(tenantId).set({
      smtpPassword: admin.firestore.FieldValue.delete(),
      updatedAt: admin.firestore.FieldValue.serverTimestamp(),
    }, { merge: true }),
    db.collection('settings').doc(tenantId).set({
      smtpConfig: {
        enabled: false,
        hasPassword: false,
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
      },
    }, { merge: true }),
  ]);

  return { success: true };
});

export const savePlatformSmtpConfig = onCall({
  maxInstances: 10,
  timeoutSeconds: 30,
}, async (request) => {
  const db = admin.firestore();
  await assertSuperAdminCaller(
    db as any,
    request.auth,
    'Solo el SuperAdmin puede configurar el correo corporativo de SmartFlow Hub.'
  );

  const secretRef = db.collection('tenant_secrets').doc(PLATFORM_SMTP_DOC_ID);
  const existingSecretSnap = await secretRef.get();
  const existingPassword = existingSecretSnap.exists ? String(existingSecretSnap.data()?.smtpPassword || '') : '';

  const validation = validateSmtpConfigInput(request.data, {
    requirePassword: !existingPassword,
  });
  if (!validation.valid || !validation.value) {
    throw new HttpsError('invalid-argument', validation.error || 'Configuración SMTP inválida.');
  }

  const cfg = validation.value;
  const passwordToUse = cfg.password.trim() ? cfg.password : existingPassword;

  const transporter = nodemailer.createTransport({
    host: cfg.host,
    port: cfg.port,
    secure: cfg.secure,
    auth: {
      user: cfg.username,
      pass: passwordToUse,
    },
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 15000,
  });

  try {
    await transporter.verify();
  } catch (err: any) {
    const rawMsg = err?.response || err?.message || 'No se pudo autenticar contra el servidor SMTP.';
    throw new HttpsError(
      'failed-precondition',
      `Falló la conexión SMTP (${cfg.host}:${cfg.port}): ${String(rawMsg).slice(0, 220)}`
    );
  }

  const safeConfig = {
    enabled: true,
    host: cfg.host,
    port: cfg.port,
    secure: cfg.secure,
    username: cfg.username,
    fromName: cfg.fromName || 'SMARTFLOW HUB OS',
    fromEmail: cfg.fromEmail,
    replyTo: cfg.replyTo,
    hasPassword: true,
    verifiedAt: admin.firestore.FieldValue.serverTimestamp(),
    updatedAt: admin.firestore.FieldValue.serverTimestamp(),
  };

  await Promise.all([
    secretRef.set({
      smtpPassword: passwordToUse,
      updatedAt: admin.firestore.FieldValue.serverTimestamp(),
    }, { merge: true }),
    db.collection('settings').doc(PLATFORM_SMTP_DOC_ID).set({
      smtpConfig: safeConfig,
    }, { merge: true }),
  ]);

  return {
    success: true,
    host: cfg.host,
    port: cfg.port,
    fromEmail: cfg.fromEmail,
  };
});

export const testPlatformSmtpConfig = onCall({
  maxInstances: 10,
  timeoutSeconds: 30,
}, async (request) => {
  const db = admin.firestore();
  await assertSuperAdminCaller(
    db as any,
    request.auth,
    'Solo el SuperAdmin puede probar el correo corporativo de SmartFlow Hub.'
  );

  const settingsSnap = await db.collection('settings').doc(PLATFORM_SMTP_DOC_ID).get();
  const smtpConfig = settingsSnap.exists ? settingsSnap.data()?.smtpConfig : null;
  if (!smtpConfig?.enabled) {
    throw new HttpsError('failed-precondition', 'Primero guarda y verifica el servidor SMTP de SmartFlow Hub.');
  }

  const requestedTo = typeof request.data?.to === 'string' ? request.data.to.trim().toLowerCase() : '';
  const targetEmail = requestedTo || String(request.auth?.token?.email || smtpConfig.fromEmail || '').trim().toLowerCase();
  if (!targetEmail || !EMAIL_RE.test(targetEmail)) {
    throw new HttpsError('invalid-argument', 'Indicá un correo destino válido para la prueba.');
  }

  const requestedFrom = typeof request.data?.from === 'string' ? request.data.from.trim() : undefined;
  const result = await sendPlatformEmail({
    db,
    to: targetEmail,
    from: requestedFrom,
    subject: 'Prueba SMTP VPS Mailcow — SmartFlow Hub OS',
    html: `<div style="font-family:Arial,sans-serif;max-width:520px;margin:0 auto;padding:24px;border:1px solid #e2e8f0;border-radius:16px;">
  <h2 style="margin:0 0 12px;color:#0f172a;">¡VPS Mailcow conectado!</h2>
  <p style="margin:0 0 12px;color:#334155;font-size:14px;">Este correo salió desde <strong>${smtpConfig.host}:${smtpConfig.port}</strong> conectado como correo oficial de SmartFlow Hub OS.</p>
  <p style="margin:0;color:#64748b;font-size:12px;">Remitente usado: ${resolveSenderForSameDomain(requestedFrom, String(smtpConfig.fromEmail))}</p>
</div>`,
    fallbackToSendGrid: false,
  });

  if (!result.sent || result.provider !== 'platform_smtp') {
    throw new HttpsError('failed-precondition', result.error || 'No se pudo enviar el correo de prueba por SMTP de plataforma.');
  }

  await db.collection('settings').doc(PLATFORM_SMTP_DOC_ID).set({
    smtpConfig: {
      lastTestAt: admin.firestore.FieldValue.serverTimestamp(),
      lastTestTo: targetEmail,
    },
  }, { merge: true });

  return {
    success: true,
    to: targetEmail,
    messageId: result.messageId || null,
  };
});

export const disconnectPlatformSmtpConfig = onCall({
  maxInstances: 10,
  timeoutSeconds: 30,
}, async (request) => {
  const db = admin.firestore();
  await assertSuperAdminCaller(
    db as any,
    request.auth,
    'Solo el SuperAdmin puede desconectar el correo corporativo de SmartFlow Hub.'
  );

  await Promise.all([
    db.collection('tenant_secrets').doc(PLATFORM_SMTP_DOC_ID).set({
      smtpPassword: admin.firestore.FieldValue.delete(),
      updatedAt: admin.firestore.FieldValue.serverTimestamp(),
    }, { merge: true }),
    db.collection('settings').doc(PLATFORM_SMTP_DOC_ID).set({
      smtpConfig: {
        enabled: false,
        hasPassword: false,
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
      },
    }, { merge: true }),
  ]);

  return { success: true };
});
