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
Object.defineProperty(exports, "__esModule", { value: true });
exports.superAdminCopilot = exports.updateTenantPlanAndFeatures = exports.PRICE_CAP_USD = exports.TOOL_PRICES_USD = exports.ALLOWED_FEATURE_KEYS = exports.ALLOWED_PLANS = void 0;
exports.validateTenantUpdatePayload = validateTenantUpdatePayload;
exports.estimateTenantMrrUsd = estimateTenantMrrUsd;
exports.buildSuperAdminSnapshot = buildSuperAdminSnapshot;
const admin = __importStar(require("firebase-admin"));
const https_1 = require("firebase-functions/v2/https");
const aiModel_1 = require("../aiModel");
const superAdminOnlyAuth_1 = require("../superAdminOnlyAuth");
exports.ALLOWED_PLANS = ['starter', 'pro', 'enterprise'];
exports.ALLOWED_FEATURE_KEYS = [
    'hasCrm',
    'hasQuotes',
    'hasPackages',
    'hasAgenda',
    'hasIntegrations',
    'hasAiAgent',
    'hasMultiAgent',
    'hasMultiAgentPanel',
    'hasQualityAuditor',
    'hasPaymentLinks',
    'hasCatalog',
    'hasTasks',
];
exports.TOOL_PRICES_USD = {
    hasMultiAgent: 69,
    hasAiAgent: 49,
    hasQualityAuditor: 25,
    hasPaymentLinks: 12,
    hasQuotes: 15,
    hasCatalog: 27,
    hasAgenda: 20,
};
exports.PRICE_CAP_USD = 197;
function validateTenantUpdatePayload(raw) {
    if (!raw || typeof raw !== 'object') {
        throw new https_1.HttpsError('invalid-argument', 'Datos de actualización inválidos.');
    }
    const tenantId = typeof raw.tenantId === 'string' ? raw.tenantId.trim() : '';
    if (!tenantId || tenantId.length > 120 || tenantId.includes('/')) {
        throw new https_1.HttpsError('invalid-argument', 'tenantId inválido.');
    }
    const plan = String(raw.plan || '').trim();
    if (!exports.ALLOWED_PLANS.includes(plan)) {
        throw new https_1.HttpsError('invalid-argument', 'plan inválido. Usa starter, pro o enterprise.');
    }
    if (!raw.features || typeof raw.features !== 'object' || Array.isArray(raw.features)) {
        throw new https_1.HttpsError('invalid-argument', 'features debe ser un objeto booleano.');
    }
    const features = {};
    for (const key of exports.ALLOWED_FEATURE_KEYS) {
        if (key in raw.features) {
            features[key] = Boolean(raw.features[key]);
        }
    }
    let branding;
    if (raw.branding && typeof raw.branding === 'object' && !Array.isArray(raw.branding)) {
        const b = {};
        if (typeof raw.branding.primaryColor === 'string')
            b.primaryColor = raw.branding.primaryColor.trim().slice(0, 32);
        if (typeof raw.branding.secondaryColor === 'string')
            b.secondaryColor = raw.branding.secondaryColor.trim().slice(0, 32);
        if (typeof raw.branding.accentColor === 'string')
            b.accentColor = raw.branding.accentColor.trim().slice(0, 32);
        if (typeof raw.branding.logoUrl === 'string')
            b.logoUrl = raw.branding.logoUrl.trim().slice(0, 500);
        if (Object.keys(b).length > 0)
            branding = b;
    }
    return { tenantId, plan, features, branding };
}
function estimateTenantMrrUsd(features) {
    if (!features)
        return 0;
    let total = 0;
    for (const [key, price] of Object.entries(exports.TOOL_PRICES_USD)) {
        if (features[key] === true) {
            total += price;
        }
    }
    return Math.min(total, exports.PRICE_CAP_USD);
}
function formatAuditTimestamp(value) {
    if (!value)
        return null;
    if (typeof value === 'string')
        return value;
    if (typeof value.toDate === 'function') {
        try {
            return value.toDate().toISOString();
        }
        catch {
            return null;
        }
    }
    if (typeof value.seconds === 'number') {
        return new Date(value.seconds * 1000).toISOString();
    }
    return null;
}
function buildSuperAdminSnapshot(tenants, integrations, auditEvents) {
    const waByTenant = new Map();
    for (const integ of integrations) {
        const tid = integ.tenantId;
        if (!tid)
            continue;
        const isConnected = integ.isActive === true && Boolean(integ.phoneNumberId);
        const current = waByTenant.get(tid);
        if (isConnected) {
            waByTenant.set(tid, { connected: true, inactive: false });
        }
        else if (!current?.connected) {
            waByTenant.set(tid, { connected: false, inactive: true });
        }
    }
    let activeTenants = 0;
    let pendingTenants = 0;
    let suspendedTenants = 0;
    let estimatedMrrUsd = 0;
    let waConnected = 0;
    let waInactive = 0;
    let waMissing = 0;
    const withoutWhatsapp = [];
    const tenantsBrief = tenants.map((t) => {
        const status = t.status || (t.active === true ? 'active' : 'pending');
        const name = t.name || t.tradeName || t.id;
        const plan = t.plan || 'starter';
        const mrr = estimateTenantMrrUsd(t.features);
        if (status === 'active') {
            activeTenants += 1;
            estimatedMrrUsd += mrr;
        }
        else if (status === 'suspended') {
            suspendedTenants += 1;
        }
        else {
            pendingTenants += 1;
        }
        const wa = waByTenant.get(t.id);
        if (wa?.connected) {
            waConnected += 1;
        }
        else if (wa?.inactive) {
            waInactive += 1;
            withoutWhatsapp.push(`${name} (inactivo)`);
        }
        else {
            waMissing += 1;
            withoutWhatsapp.push(`${name} (sin conectar)`);
        }
        const activeToolsCount = t.features
            ? Object.values(t.features).filter((v) => v === true).length
            : 0;
        return {
            id: t.id,
            name,
            plan,
            status,
            waConnected: Boolean(wa?.connected),
            activeToolsCount,
            estimatedMrrUsd: status === 'active' ? mrr : 0,
        };
    });
    const recentAlerts = auditEvents.slice(0, 10).map((ev) => ({
        action: String(ev.action || 'evento'),
        actorEmail: ev.actorEmail ?? null,
        tenantId: ev.tenantId ?? null,
        createdAt: formatAuditTimestamp(ev.createdAt),
    }));
    return {
        totalTenants: tenants.length,
        activeTenants,
        pendingTenants,
        suspendedTenants,
        estimatedMrrUsd,
        whatsappSummary: {
            connected: waConnected,
            inactive: waInactive,
            missing: waMissing,
            withoutWhatsapp: withoutWhatsapp.slice(0, 20),
        },
        tenantsBrief: tenantsBrief.slice(0, 40),
        recentAlerts,
    };
}
exports.updateTenantPlanAndFeatures = (0, https_1.onCall)({ memory: '256MiB', timeoutSeconds: 30 }, async (request) => {
    const db = admin.firestore();
    await (0, superAdminOnlyAuth_1.assertSuperAdminCaller)(db, request.auth);
    const { tenantId, plan, features, branding } = validateTenantUpdatePayload(request.data);
    const tenantRef = db.collection('tenants').doc(tenantId);
    const tenantSnap = await tenantRef.get();
    if (!tenantSnap.exists) {
        throw new https_1.HttpsError('not-found', `No se encontró el negocio ${tenantId}.`);
    }
    const nowIso = new Date().toISOString();
    const activeToolsCount = Object.values(features).filter(Boolean).length;
    await Promise.all([
        tenantRef.set({
            plan,
            features,
            ...(branding ? { branding } : {}),
            updatedAt: nowIso,
        }, { merge: true }),
        db.collection('settings').doc(tenantId).set({
            features,
            ...(branding ? { branding } : {}),
            updatedAt: nowIso,
        }, { merge: true }),
        db.collection('tenant_entitlements').doc(tenantId).set({
            plan,
            features,
            updatedAt: admin.firestore.FieldValue.serverTimestamp(),
        }, { merge: true }),
        db.collection('security_audit').add({
            action: 'superadmin_tenant_update',
            actorUid: request.auth.uid,
            actorEmail: request.auth.token?.email || null,
            tenantId,
            plan,
            activeToolsCount,
            createdAt: admin.firestore.FieldValue.serverTimestamp(),
        }),
    ]);
    return { success: true, tenantId, plan, features };
});
exports.superAdminCopilot = (0, https_1.onCall)({
    memory: '256MiB',
    timeoutSeconds: 60,
    secrets: ['OPENAI_API_KEY', 'ANTHROPIC_API_KEY'],
}, async (request) => {
    const db = admin.firestore();
    await (0, superAdminOnlyAuth_1.assertSuperAdminCaller)(db, request.auth);
    const question = typeof request.data?.question === 'string' ? request.data.question.trim() : '';
    if (question.length < 2 || question.length > 600) {
        throw new https_1.HttpsError('invalid-argument', 'Escribe una pregunta entre 2 y 600 caracteres.');
    }
    const rawHistory = Array.isArray(request.data?.history) ? request.data.history.slice(-6) : [];
    const historyLines = rawHistory
        .filter((m) => m && typeof m.content === 'string' && (m.role === 'user' || m.role === 'assistant'))
        .map((m) => `${m.role === 'user' ? 'Eduardo' : 'Copiloto'}: ${m.content.slice(0, 400)}`)
        .join('\n');
    const [tenantsSnap, waSnap, auditSnap] = await Promise.all([
        db.collection('tenants').limit(150).get(),
        db.collection('integrations').where('provider', '==', 'whatsapp').limit(150).get(),
        db.collection('security_audit').orderBy('createdAt', 'desc').limit(15).get().catch(() => null),
    ]);
    const tenants = tenantsSnap.docs.map((d) => ({
        id: d.id,
        ...d.data(),
    }));
    const integrations = waSnap.docs.map((d) => d.data());
    const auditEvents = auditSnap
        ? auditSnap.docs.map((d) => d.data())
        : [];
    const snapshot = buildSuperAdminSnapshot(tenants, integrations, auditEvents);
    const systemPrompt = `Eres el Copiloto Maestro de SmartFlow Hub OS, asistente operativo ejecutivo exclusivo del fundador (Eduardo).
Responde en español claro, directo y accionable usando ÚNICAMENTE los datos reales del snapshot operativo provisto.
Reglas:
- NO inventes cifras ni negocios que no estén en el snapshot.
- Usa viñetas breves y negritas moderadas para facilitar lectura rápida.
- Si mencionas MRR, aclara que es "MRR estimado según módulos pagos activos (tope $197/negocio)".
- Nunca expongas tokens, claves ni credenciales.
- Si no hay suficientes datos para responder algo, dilo con honestidad.`;
    const userText = `SNAPSHOT OPERATIVO ACTUAL:
${JSON.stringify(snapshot)}

${historyLines ? `HISTORIAL RECIENTE:\n${historyLines}\n\n` : ''}PREGUNTA DE EDUARDO:
${question}`;
    const result = await (0, aiModel_1.callAgentModel)(systemPrompt, userText, process.env, {
        maxTokens: 900,
        jsonMode: false,
        temperature: 0.35,
        timeoutMs: 35000,
    });
    if (!result?.text) {
        throw new https_1.HttpsError('unavailable', 'El Copiloto IA no está disponible en este momento.');
    }
    return {
        answer: result.text,
        provider: result.provider,
        snapshotSummary: {
            totalTenants: snapshot.totalTenants,
            activeTenants: snapshot.activeTenants,
            estimatedMrrUsd: snapshot.estimatedMrrUsd,
            waConnected: snapshot.whatsappSummary.connected,
        },
    };
});
//# sourceMappingURL=superAdminHub.js.map