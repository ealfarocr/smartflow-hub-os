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
exports.saveTenantMetaIntegration = exports.getTenantIntegrationsStatus = void 0;
exports.sanitizeIntegrationForClient = sanitizeIntegrationForClient;
const admin = __importStar(require("firebase-admin"));
const https_1 = require("firebase-functions/v2/https");
const aiCopilots_1 = require("./aiCopilots");
const tenantAdminAuth_1 = require("../tenantAdminAuth");
/**
 * Sanitiza un documento de `integrations` para el navegador.
 * NUNCA expone accessToken, appSecret ni verifyToken.
 */
function sanitizeIntegrationForClient(id, data) {
    if (!data)
        return null;
    const provider = data.provider;
    if (provider !== 'whatsapp' && provider !== 'facebook' && provider !== 'instagram') {
        return null;
    }
    return {
        id,
        tenantId: String(data.tenantId || ''),
        provider,
        isActive: data.isActive === true,
        isAiAutomated: data.isAiAutomated !== false,
        ...(provider === 'whatsapp'
            ? {
                phoneNumberId: typeof data.phoneNumberId === 'string' ? data.phoneNumberId : '',
                wabaId: typeof data.wabaId === 'string' ? data.wabaId : '',
                whatsappBusinessAccountId: typeof data.whatsappBusinessAccountId === 'string'
                    ? data.whatsappBusinessAccountId
                    : typeof data.wabaId === 'string'
                        ? data.wabaId
                        : '',
                displayPhoneNumber: data.displayPhoneNumber ?? null,
                verifiedName: data.verifiedName ?? null,
                connectionType: data.connectionType === 'coexistent' ? 'coexistent' : 'api',
                coexistenceSync: data.coexistenceSync ?? null,
            }
            : {
                platformId: typeof data.platformId === 'string' ? data.platformId : '',
            }),
        hasAccessToken: Boolean(typeof data.accessToken === 'string' && data.accessToken.trim()),
        hasAppSecret: Boolean(typeof data.appSecret === 'string' && data.appSecret.trim()),
        connectedAt: data.connectedAt ?? null,
        updatedAt: data.updatedAt ?? null,
    };
}
function pickPreferredDoc(docs) {
    if (docs.length === 0)
        return null;
    const preferred = docs.find((d) => d.data?.isActive === true) || docs[0];
    return sanitizeIntegrationForClient(preferred.id, preferred.data);
}
/**
 * Devuelve el estado sanitizado de WhatsApp, Facebook e Instagram del negocio
 * sin abrir lectura directa de `integrations` al cliente en firestore.rules.
 */
exports.getTenantIntegrationsStatus = (0, https_1.onCall)({ maxInstances: 10, timeoutSeconds: 30 }, async (request) => {
    const db = admin.firestore();
    const tenantId = String(request.data?.tenantId || '').trim();
    if (!tenantId) {
        throw new https_1.HttpsError('invalid-argument', 'Falta el identificador del negocio (tenantId).');
    }
    await (0, aiCopilots_1.assertTenantMemberOrSuperAdmin)(db, request.auth, tenantId);
    const snap = await db.collection('integrations').where('tenantId', '==', tenantId).get();
    const grouped = {
        whatsapp: [],
        facebook: [],
        instagram: [],
    };
    for (const docSnap of snap.docs) {
        const data = docSnap.data();
        const provider = data?.provider;
        if (provider === 'whatsapp' || provider === 'facebook' || provider === 'instagram') {
            const key = provider;
            grouped[key].push({ id: docSnap.id, data });
        }
    }
    return {
        whatsapp: pickPreferredDoc(grouped.whatsapp),
        facebook: pickPreferredDoc(grouped.facebook),
        instagram: pickPreferredDoc(grouped.instagram),
    };
});
/**
 * Guarda o actualiza la integración de Facebook Messenger o Instagram Direct
 * vía Admin SDK (Owner/Admin activo del tenant o SuperAdmin).
 */
exports.saveTenantMetaIntegration = (0, https_1.onCall)({ maxInstances: 10, timeoutSeconds: 30 }, async (request) => {
    if (!request.auth) {
        throw new https_1.HttpsError('unauthenticated', 'Usuario no autenticado.');
    }
    const db = admin.firestore();
    const tenantId = String(request.data?.tenantId || '').trim();
    const provider = request.data?.provider;
    const platformId = typeof request.data?.platformId === 'string' ? request.data.platformId.trim() : '';
    const accessToken = typeof request.data?.accessToken === 'string' ? request.data.accessToken.trim() : '';
    const isActive = request.data?.isActive !== false;
    const isAiAutomated = request.data?.isAiAutomated !== false;
    if (!tenantId) {
        throw new https_1.HttpsError('invalid-argument', 'Falta el identificador del negocio (tenantId).');
    }
    if (provider !== 'facebook' && provider !== 'instagram') {
        throw new https_1.HttpsError('invalid-argument', 'Proveedor inválido. Solo se admite facebook o instagram.');
    }
    if (!platformId) {
        throw new https_1.HttpsError('invalid-argument', 'El ID de página/cuenta es obligatorio.');
    }
    const [userSnap, tenantSnap, memSnap] = await Promise.all([
        db.collection('users').doc(request.auth.uid).get(),
        db.collection('tenants').doc(tenantId).get(),
        db.collection('memberships').doc(`${request.auth.uid}_${tenantId}`).get(),
    ]);
    if (!tenantSnap.exists) {
        throw new https_1.HttpsError('not-found', 'El negocio indicado no existe.');
    }
    const isSuperAdmin = userSnap.exists && userSnap.data()?.isSuperAdmin === true;
    const memData = memSnap.exists ? memSnap.data() : null;
    const auth = (0, tenantAdminAuth_1.checkTenantAdminAuth)({
        isSuperAdmin,
        callerMembership: memData ? { status: String(memData.status || ''), role: String(memData.role || '') } : null,
    });
    if (!auth.allowed) {
        throw new https_1.HttpsError('permission-denied', 'Solo Owner o Admin del negocio pueden configurar integraciones.');
    }
    const existingSnap = await db
        .collection('integrations')
        .where('tenantId', '==', tenantId)
        .where('provider', '==', provider)
        .limit(1)
        .get();
    const existingToken = !existingSnap.empty ? String(existingSnap.docs[0].data()?.accessToken || '').trim() : '';
    const tokenToSave = accessToken || existingToken;
    if (!tokenToSave) {
        throw new https_1.HttpsError('invalid-argument', 'El Access Token es obligatorio la primera vez.');
    }
    const payload = {
        tenantId,
        provider,
        platformId,
        accessToken: tokenToSave,
        isActive,
        isAiAutomated,
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
        ...(existingSnap.empty ? { createdAt: admin.firestore.FieldValue.serverTimestamp() } : {}),
    };
    if (existingSnap.empty) {
        const ref = db.collection('integrations').doc();
        await ref.set(payload);
        return { success: true, id: ref.id };
    }
    await existingSnap.docs[0].ref.set(payload, { merge: true });
    return { success: true, id: existingSnap.docs[0].id };
});
//# sourceMappingURL=tenantIntegrations.js.map