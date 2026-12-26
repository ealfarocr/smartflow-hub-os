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
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.applyMarketplaceUpgrade = exports.PROMO_CODES = exports.PACK_CONFIG = exports.TOOL_PRICES_USD = exports.PRICE_CAP_USD = void 0;
exports.buildNormalizedFeatures = buildNormalizedFeatures;
exports.calculateExpectedBillingAmount = calculateExpectedBillingAmount;
exports.isCapturedAmountValid = isCapturedAmountValid;
const admin = __importStar(require("firebase-admin"));
const axios_1 = __importDefault(require("axios"));
const https_1 = require("firebase-functions/v2/https");
const tenantAdminAuth_1 = require("../tenantAdminAuth");
exports.PRICE_CAP_USD = 197;
exports.TOOL_PRICES_USD = {
    hasMultiAgent: 69,
    hasAiAgent: 49,
    hasQualityAuditor: 25,
    hasPaymentLinks: 12,
    hasQuotes: 15,
    hasCatalog: 27,
    hasAgenda: 20,
};
exports.PACK_CONFIG = {
    esencial: {
        label: 'Pack Esencial',
        tools: ['hasMultiAgent', 'hasAiAgent'],
        price: 100,
        originalPrice: 118,
    },
    equipo: {
        label: 'Pack Equipo',
        tools: ['hasMultiAgent', 'hasAiAgent', 'hasMultiAgentPanel', 'hasQuotes'],
        price: 113,
        originalPrice: 133,
    },
    completo: {
        label: 'Stack Completo',
        tools: [
            'hasMultiAgent',
            'hasAiAgent',
            'hasMultiAgentPanel',
            'hasQualityAuditor',
            'hasPaymentLinks',
            'hasQuotes',
            'hasCatalog',
            'hasAgenda',
        ],
        price: 167,
        originalPrice: 197,
    },
};
exports.PROMO_CODES = {
    SMARTFLOW15: 0.15,
};
function buildNormalizedFeatures(selectedFeatures) {
    const set = new Set(Array.isArray(selectedFeatures) ? selectedFeatures : []);
    const hasWhatsapp = set.has('hasMultiAgent');
    return {
        hasCrm: true,
        hasTasks: true,
        hasPackages: true,
        hasMultiAgent: hasWhatsapp,
        hasMultiAgentPanel: hasWhatsapp || set.has('hasMultiAgentPanel'),
        hasAiAgent: set.has('hasAiAgent'),
        hasQualityAuditor: set.has('hasQualityAuditor'),
        hasPaymentLinks: set.has('hasPaymentLinks'),
        hasQuotes: set.has('hasQuotes'),
        hasCatalog: set.has('hasCatalog'),
        hasAgenda: set.has('hasAgenda'),
        hasIntegrations: hasWhatsapp || set.has('hasIntegrations'),
    };
}
function calculateExpectedBillingAmount(input) {
    const { selectedFeatures, packKey, promoCode, ignorePackMode = false } = input;
    const activePack = !ignorePackMode && packKey && exports.PACK_CONFIG[packKey] ? exports.PACK_CONFIG[packKey] : null;
    if (activePack) {
        return {
            rawTotal: activePack.originalPrice,
            cappedTotal: activePack.originalPrice,
            finalTotal: activePack.price,
            isCapped: false,
            appliedPromoCode: null,
            activePack,
        };
    }
    const uniqueTools = Array.from(new Set(Array.isArray(selectedFeatures) ? selectedFeatures : []));
    const rawTotal = uniqueTools.reduce((acc, key) => acc + (exports.TOOL_PRICES_USD[key] ?? 0), 0);
    const isCapped = rawTotal > exports.PRICE_CAP_USD;
    const cappedTotal = isCapped ? exports.PRICE_CAP_USD : rawTotal;
    const normalizedPromo = promoCode?.trim().toUpperCase() || '';
    const promoRate = exports.PROMO_CODES[normalizedPromo] ?? 0;
    if (promoRate > 0 && cappedTotal > 0) {
        const finalTotal = Math.round(cappedTotal * (1 - promoRate));
        return {
            rawTotal,
            cappedTotal,
            finalTotal,
            isCapped,
            appliedPromoCode: normalizedPromo,
            activePack: null,
        };
    }
    return {
        rawTotal,
        cappedTotal,
        finalTotal: cappedTotal,
        isCapped,
        appliedPromoCode: null,
        activePack: null,
    };
}
function isCapturedAmountValid(capturedAmount, expectedUsd) {
    if (!Number.isFinite(expectedUsd) || expectedUsd < 0)
        return false;
    if (expectedUsd === 0)
        return true;
    if (!capturedAmount)
        return false;
    const currency = String(capturedAmount.currency_code || '').toUpperCase();
    const value = Number(capturedAmount.value);
    if (currency !== 'USD' || !Number.isFinite(value))
        return false;
    return value + 0.01 >= expectedUsd;
}
/**
 * Aplica un upgrade de módulos desde /tienda de forma segura en servidor:
 * - Owner/Admin paga vía PayPal y el backend captura + valida monto contra el catálogo canónico.
 * - SuperAdmin puede activar módulos/modo prueba sin orden PayPal.
 * - Actualiza atómicamente `tenants`, `settings`, `tenant_entitlements` y `tenant_onboarding_states`.
 */
exports.applyMarketplaceUpgrade = (0, https_1.onCall)({ maxInstances: 10, timeoutSeconds: 30 }, async (request) => {
    if (!request.auth) {
        throw new https_1.HttpsError('unauthenticated', 'Usuario no autenticado.');
    }
    const db = admin.firestore();
    const tenantId = String(request.data?.tenantId || '').trim();
    const selectedFeaturesRaw = Array.isArray(request.data?.selectedFeatures)
        ? request.data.selectedFeatures.filter((k) => typeof k === 'string')
        : [];
    const orderId = typeof request.data?.orderId === 'string' ? request.data.orderId.trim() : '';
    if (!tenantId) {
        throw new https_1.HttpsError('invalid-argument', 'Falta el identificador del negocio (tenantId).');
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
        throw new https_1.HttpsError('permission-denied', 'Solo Owner o Admin pueden actualizar los módulos del negocio.');
    }
    const featuresObj = buildNormalizedFeatures(selectedFeaturesRaw);
    const billing = calculateExpectedBillingAmount({ selectedFeatures: selectedFeaturesRaw });
    const expectedTotal = billing.finalTotal;
    if (!isSuperAdmin && expectedTotal > 0) {
        if (!orderId || !/^[A-Z0-9_-]{6,40}$/i.test(orderId)) {
            throw new https_1.HttpsError('invalid-argument', 'Se requiere un orderId de PayPal válido.');
        }
        const orderRef = db.collection('paypal_orders').doc(orderId);
        const existingOrderSnap = await orderRef.get();
        let capturedAmount = null;
        if (existingOrderSnap.exists) {
            const existingData = existingOrderSnap.data() || {};
            if (existingData.tenantId && existingData.tenantId !== tenantId) {
                throw new https_1.HttpsError('permission-denied', 'Esta orden de PayPal ya fue usada en otro negocio.');
            }
            if (existingData.status !== 'COMPLETED') {
                throw new https_1.HttpsError('failed-precondition', 'La orden de PayPal aún no está completada.');
            }
            capturedAmount = existingData.amount ?? null;
        }
        else {
            const clientId = process.env.PAYPAL_CLIENT_ID;
            const clientSecret = process.env.PAYPAL_CLIENT_SECRET;
            if (!clientId || !clientSecret) {
                throw new https_1.HttpsError('internal', 'PayPal no está configurado en el servidor.');
            }
            const tokenRes = await axios_1.default.post('https://api-m.paypal.com/v1/oauth2/token', 'grant_type=client_credentials', {
                auth: { username: clientId, password: clientSecret },
                headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
                timeout: 15000,
            });
            const accessToken = tokenRes.data.access_token;
            const captureRes = await axios_1.default.post(`https://api-m.paypal.com/v2/checkout/orders/${orderId}/capture`, {}, {
                headers: {
                    Authorization: `Bearer ${accessToken}`,
                    'Content-Type': 'application/json',
                },
                timeout: 15000,
            });
            const order = captureRes.data;
            if (order.status !== 'COMPLETED') {
                throw new https_1.HttpsError('failed-precondition', `Pago no completado: ${order.status}`);
            }
            capturedAmount = order.purchase_units?.[0]?.payments?.captures?.[0]?.amount ?? null;
            await orderRef.set({
                orderId,
                status: order.status,
                amount: capturedAmount,
                expectedTotal,
                selectedFeatures: selectedFeaturesRaw,
                payer: order.payer ?? null,
                capturedAt: admin.firestore.FieldValue.serverTimestamp(),
                tenantId,
                requestedBy: request.auth.uid,
                purpose: 'marketplace_upgrade',
            });
        }
        if (!isCapturedAmountValid(capturedAmount, expectedTotal)) {
            throw new https_1.HttpsError('failed-precondition', `El monto pagado no coincide con el plan seleccionado (esperado: $${expectedTotal} USD).`);
        }
    }
    const renewalDate = expectedTotal > 0
        ? new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString()
        : null;
    const batch = db.batch();
    batch.set(db.collection('tenants').doc(tenantId), {
        features: featuresObj,
        status: 'active',
        suspended: false,
        ...(renewalDate ? { renewalDate } : {}),
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
    }, { merge: true });
    batch.set(db.collection('settings').doc(tenantId), {
        features: featuresObj,
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
    }, { merge: true });
    batch.set(db.collection('tenant_entitlements').doc(tenantId), {
        tenantId,
        features: featuresObj,
        status: 'active',
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
    }, { merge: true });
    if (renewalDate) {
        batch.set(db.collection('tenant_onboarding_states').doc(tenantId), {
            tenantId,
            renewalDate,
            renewalReminderSent: false,
            suspended: false,
            updatedAt: admin.firestore.FieldValue.serverTimestamp(),
        }, { merge: true });
    }
    await batch.commit();
    return {
        success: true,
        features: featuresObj,
        expectedTotal,
    };
});
//# sourceMappingURL=billingPricing.js.map