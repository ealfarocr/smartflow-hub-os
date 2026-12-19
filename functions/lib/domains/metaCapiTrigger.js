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
exports.onLeadStageUpdatedMetaCapi = void 0;
const admin = __importStar(require("firebase-admin"));
const firestore_1 = require("firebase-functions/v2/firestore");
const metaCapi_1 = require("../metaCapi");
/**
 * CLOUD FUNCTION: onLeadStageUpdatedMetaCapi
 * Cuando un asesor/admin mueve un lead a "Venta Realizada" en el CRM, envía
 * automáticamente el evento `Purchase` a Meta Conversions API (si el negocio
 * tiene metaCapi habilitado) usando el token privado de `tenant_secrets/{tenantId}`.
 */
exports.onLeadStageUpdatedMetaCapi = (0, firestore_1.onDocumentUpdated)('leads/{leadId}', async (event) => {
    const before = event.data?.before?.data();
    const after = event.data?.after?.data();
    if (!before || !after)
        return;
    const prevStage = String(before.stage || '').toLowerCase();
    const nextStage = String(after.stage || '').toLowerCase();
    if (prevStage === nextStage)
        return;
    if (!/venta\s*realizada|vendido|ganado/i.test(nextStage))
        return;
    if (after.capiPurchaseSentAt)
        return;
    const tenantId = after.tenantId;
    if (!tenantId)
        return;
    const db = admin.firestore();
    const [settingsSnap, secretSnap] = await Promise.all([
        db.collection('settings').doc(tenantId).get(),
        db.collection('tenant_secrets').doc(tenantId).get().catch(() => null),
    ]);
    const settingsData = settingsSnap.data() || {};
    const capiConfig = (0, metaCapi_1.resolveMetaCapiConfig)(settingsData.metaCapi, secretSnap?.exists ? secretSnap.data()?.metaCapiAccessToken : null);
    if (!capiConfig?.enabled || !capiConfig.datasetId || !capiConfig.accessToken)
        return;
    const attr = after.adAttribution || {};
    const currency = settingsData.commercial?.currency || 'CRC';
    const capiRes = await (0, metaCapi_1.sendMetaCapiEvent)(capiConfig, {
        eventName: 'Purchase',
        leadId: event.params.leadId,
        phone: after.phone,
        ctwaClid: attr.ctwaClid || null,
        adId: attr.sourceId || null,
        adHeadline: attr.headline || null,
        currency,
        value: 1,
    });
    await db.collection('meta_capi_events').add({
        tenantId,
        leadId: event.params.leadId,
        eventName: 'Purchase',
        eventId: capiRes.eventId,
        ok: capiRes.ok,
        fbtraceId: capiRes.fbtraceId || null,
        error: capiRes.error || null,
        adId: attr.sourceId || null,
        adHeadline: attr.headline || null,
        hasCtwaClid: Boolean(attr.ctwaClid),
        createdAt: admin.firestore.FieldValue.serverTimestamp(),
    }).catch(() => { });
    if (capiRes.ok) {
        await event.data.after.ref.update({ capiPurchaseSentAt: new Date().toISOString() }).catch(() => { });
        console.log(`[Meta CAPI] Purchase enviado para lead ${event.params.leadId}`);
    }
    else {
        console.warn(`[Meta CAPI] Error enviando Purchase para ${event.params.leadId}:`, capiRes.error);
    }
});
//# sourceMappingURL=metaCapiTrigger.js.map