import * as crypto from 'crypto';
import * as admin from 'firebase-admin';
import type { AgentToolDefinition, AgentToolExecutor } from '../aiModel';

export const AGENT_TOOL_DEFINITIONS: AgentToolDefinition[] = [
  {
    name: 'buscar_catalogo',
    description: 'Busca productos o servicios reales en el catálogo del negocio para dar precios y detalles exactos.',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Palabra clave del producto o servicio a buscar.' },
      },
      required: ['query'],
    },
  },
  {
    name: 'consultar_agenda',
    description: 'Consulta los espacios ocupados en la agenda del negocio para una fecha específica (YYYY-MM-DD).',
    inputSchema: {
      type: 'object',
      properties: {
        date: { type: 'string', description: 'Fecha en formato YYYY-MM-DD.' },
      },
      required: ['date'],
    },
  },
  {
    name: 'crear_link_pago',
    description: 'Genera un enlace de pago seguro solo cuando el cliente confirma que desea pagar y el negocio tiene Links de Pago activo.',
    inputSchema: {
      type: 'object',
      properties: {
        concept: { type: 'string', description: 'Concepto o producto a cobrar.' },
        amount: { type: 'number', description: 'Monto exacto mayor a 0.' },
        currency: { type: 'string', description: 'Código ISO de moneda (ej. USD, CRC, MXN).' },
      },
      required: ['concept', 'amount', 'currency'],
    },
  },
  {
    name: 'escalar_a_humano',
    description: 'Desactiva el bot en esta conversación y avisa a un asesor humano cuando el cliente lo solicita o el caso requiere atención personalizada.',
    inputSchema: {
      type: 'object',
      properties: {
        reason: { type: 'string', description: 'Motivo breve del escalamiento.' },
      },
      required: ['reason'],
    },
  },
];

export type TenantPaymentMethod = 'paypal' | 'sinpe' | 'bank';

export interface TenantBankAccount {
  id?: string;
  bankName?: string;
  accountNumber: string;
  owner?: string;
  currency?: string;
}

export interface TenantPaymentConfig {
  paypalEmail?: string;
  sinpePhone?: string;
  sinpeOwner?: string;
  sinpeId?: string;
  bankAccounts?: TenantBankAccount[];
  tradeName?: string;
  companyName?: string;
  logoUrl?: string;
  branding?: { logoUrl?: string };
  company?: { phone?: string };
  whatsappPhone?: string;
  features?: { hasPaymentLinks?: boolean };
}

export interface CreateAiPaymentLinkParams {
  db: admin.firestore.Firestore;
  tenantId: string;
  conversationId: string;
  contactName: string;
  concept: string;
  amount: number;
  currency: string;
  source: 'bot_tool' | 'bot_autopilot';
  settingsData?: TenantPaymentConfig;
}

export interface CreateAiPaymentLinkResult {
  ok: boolean;
  id?: string;
  url?: string;
  concept?: string;
  amount?: number;
  currency?: string;
  enabledMethods?: TenantPaymentMethod[];
  error?: string;
}

export interface TenantToolExecutorContext {
  db: admin.firestore.Firestore;
  tenantId: string;
  conversationId: string;
  contactName: string;
  features: { hasPaymentLinks?: boolean };
  paypalEmail?: string;
  settingsData?: TenantPaymentConfig;
  timeZone?: string;
}

export function normalizeAgendaDate(
  raw: unknown,
  timeZone = 'America/Costa_Rica'
): { iso: string; localDate: string } | null {
  if (raw == null) return null;

  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) return null;
    if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
      return { iso: trimmed, localDate: trimmed };
    }
    const parsed = new Date(trimmed);
    if (Number.isNaN(parsed.getTime())) return null;
    return {
      iso: parsed.toISOString(),
      localDate: new Intl.DateTimeFormat('en-CA', { timeZone }).format(parsed),
    };
  }

  let dateObj: Date | null = null;
  if (raw instanceof Date) {
    dateObj = raw;
  } else if (typeof (raw as any)?.toDate === 'function') {
    const candidate = (raw as any).toDate();
    if (candidate instanceof Date) dateObj = candidate;
  } else if (typeof raw === 'object') {
    const sec = (raw as any)?.seconds ?? (raw as any)?._seconds;
    if (typeof sec === 'number' && Number.isFinite(sec)) {
      dateObj = new Date(sec * 1000);
    }
  }

  if (!dateObj || Number.isNaN(dateObj.getTime())) return null;
  return {
    iso: dateObj.toISOString(),
    localDate: new Intl.DateTimeFormat('en-CA', { timeZone }).format(dateObj),
  };
}

export async function createAiPaymentLink(
  params: CreateAiPaymentLinkParams
): Promise<CreateAiPaymentLinkResult> {
  const concept = String(params.concept || '').trim().slice(0, 120);
  const amount = Number(params.amount);
  const currency = String(params.currency || 'USD').trim().toUpperCase().slice(0, 5);
  if (!concept || !Number.isFinite(amount) || amount <= 0) {
    return { ok: false, error: 'Concepto y monto mayor a 0 son obligatorios.' };
  }

  let settings: TenantPaymentConfig = params.settingsData || {};
  if (!params.settingsData) {
    const settingsSnap = await params.db.collection('settings').doc(params.tenantId).get();
    settings = (settingsSnap.exists ? settingsSnap.data() : {}) || {};
  }

  const paypalEmail = String(settings.paypalEmail || '').trim();
  const sinpePhone = String(settings.sinpePhone || '').trim();
  const sinpeOwner = String(settings.sinpeOwner || '').trim();
  const sinpeId = String(settings.sinpeId || '').trim();
  const bankAccounts = Array.isArray(settings.bankAccounts)
    ? settings.bankAccounts.filter((a) => String(a?.accountNumber || '').trim().length > 0)
    : [];

  const enabledMethods: TenantPaymentMethod[] = [];
  if (paypalEmail) enabledMethods.push('paypal');
  if (sinpePhone) enabledMethods.push('sinpe');
  if (bankAccounts.length > 0) enabledMethods.push('bank');

  if (enabledMethods.length === 0) {
    return {
      ok: false,
      error: 'El negocio aún no tiene métodos de pago configurados (SINPE, transferencia o PayPal).',
    };
  }

  const businessName = String(settings.tradeName || settings.companyName || 'Comercio').trim();
  const businessLogo = String(settings.branding?.logoUrl || settings.logoUrl || '').trim();
  const whatsappPhone = String(settings.company?.phone || settings.whatsappPhone || '').trim();
  const customer = params.contactName || 'Cliente WhatsApp';
  const linkId = crypto.randomUUID();
  const serverNow = admin.firestore.FieldValue.serverTimestamp();

  const batch = params.db.batch();
  batch.set(params.db.collection('payment_requests').doc(linkId), {
    id: linkId,
    tenantId: params.tenantId,
    customer,
    concept,
    amount,
    currency,
    status: 'pending',
    paypalEmail,
    enabledMethods,
    createdAt: serverNow,
    source: params.source,
    conversationId: params.conversationId,
  });

  // Snapshot público sanitizado: /pay/{id} lee únicamente public_payment_links/{id}.
  // Nunca incluir paypalEmail en el documento público.
  batch.set(params.db.collection('public_payment_links').doc(linkId), {
    id: linkId,
    tenantId: params.tenantId,
    businessName,
    businessLogo,
    whatsappPhone,
    customer,
    concept,
    amount,
    currency,
    status: 'pending',
    enabledMethods,
    ...(sinpePhone ? { sinpePhone, sinpeOwner, sinpeId } : {}),
    ...(bankAccounts.length > 0 ? { bankAccounts } : {}),
    createdAt: serverNow,
  });

  await batch.commit();

  return {
    ok: true,
    id: linkId,
    url: `https://hub.smartflow-suite.com/pay/${linkId}`,
    concept,
    amount,
    currency,
    enabledMethods,
  };
}

export function createTenantToolExecutor(ctx: TenantToolExecutorContext): AgentToolExecutor {
  return async (name: string, input: Record<string, any>): Promise<Record<string, any>> => {
    if (name === 'buscar_catalogo') {
      const q = String(input?.query || '').trim().toLowerCase();
      const snap = await ctx.db
        .collection('catalog')
        .where('tenantId', '==', ctx.tenantId)
        .limit(30)
        .get();
      const items = snap.docs
        .map((d) => d.data() || {})
        .filter((item) => {
          if (!q) return true;
          const haystack = `${item.name || ''} ${item.description || ''} ${item.category || ''}`.toLowerCase();
          return haystack.includes(q);
        })
        .slice(0, 5)
        .map((item) => ({
          name: String(item.name || ''),
          price: item.price ?? null,
          currency: String(item.currency || 'USD'),
          description: String(item.description || '').slice(0, 180),
        }));
      return { items, totalFound: items.length };
    }

    if (name === 'consultar_agenda') {
      const dateStr = String(input?.date || '').trim().slice(0, 10);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
        return { error: 'Formato de fecha inválido. Usa YYYY-MM-DD.' };
      }
      const timeZone = ctx.timeZone || 'America/Costa_Rica';
      const snap = await ctx.db
        .collection('agenda_items')
        .where('tenantId', '==', ctx.tenantId)
        .limit(100)
        .get();
      const busySlots = snap.docs
        .map((d) => d.data() || {})
        .filter((ev) => !['cancelled', 'canceled'].includes(String(ev.status || '').toLowerCase()))
        .map((ev) => ({ ev, parsed: normalizeAgendaDate(ev.date, timeZone) }))
        .filter(({ parsed }) => parsed?.localDate === dateStr)
        .map(({ ev, parsed }) => ({
          title: String(ev.title || 'Cita'),
          date: parsed!.iso,
          time: String(ev.time || ''),
        }));
      return { date: dateStr, busySlots, count: busySlots.length };
    }

    if (name === 'crear_link_pago') {
      if (!ctx.features?.hasPaymentLinks) {
        return { error: 'El módulo de Links de Pago no está activo en este negocio.' };
      }
      const mergedSettings: TenantPaymentConfig = {
        paypalEmail: ctx.paypalEmail || '',
        ...(ctx.settingsData || {}),
      };
      const res = await createAiPaymentLink({
        db: ctx.db,
        tenantId: ctx.tenantId,
        conversationId: ctx.conversationId,
        contactName: ctx.contactName,
        concept: String(input?.concept || ''),
        amount: Number(input?.amount),
        currency: String(input?.currency || 'USD'),
        source: 'bot_tool',
        settingsData: mergedSettings,
      });
      if (!res.ok) {
        return { error: res.error || 'No se pudo generar el link de pago.' };
      }
      return {
        url: res.url,
        concept: res.concept,
        amount: res.amount,
        currency: res.currency,
        enabledMethods: res.enabledMethods,
      };
    }

    if (name === 'escalar_a_humano') {
      const reason = String(input?.reason || 'Solicitud de atención humana').trim().slice(0, 220);
      await ctx.db.collection('conversations').doc(ctx.conversationId).update({
        botEnabled: false,
      });
      await ctx.db.collection('notifications').add({
        tenantId: ctx.tenantId,
        type: 'ai_escalation',
        title: 'Conversación escalada a asesor',
        body: `${ctx.contactName || 'Cliente'}: ${reason}`,
        link: '/conversaciones',
        conversationId: ctx.conversationId,
        read: false,
        createdAt: admin.firestore.FieldValue.serverTimestamp(),
      });
      return { escalated: true, reason };
    }

    return { error: `Herramienta desconocida: ${name}` };
  };
}
