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
exports.enterTenant = void 0;
const admin = __importStar(require("firebase-admin"));
const firestore_1 = require("firebase-admin/firestore");
const https_1 = require("firebase-functions/v2/https");
/**
 * S6: Entrada auditada de SuperAdmin a un negocio (impersonación con bitácora).
 */
exports.enterTenant = (0, https_1.onCall)({ maxInstances: 10 }, async (request) => {
    if (!request.auth) {
        throw new https_1.HttpsError('unauthenticated', 'Usuario no autenticado');
    }
    const { tenantId } = (request.data || {});
    if (!tenantId || typeof tenantId !== 'string') {
        throw new https_1.HttpsError('invalid-argument', 'Falta tenantId');
    }
    const db = admin.firestore();
    const callerUid = request.auth.uid;
    const callerUserSnap = await db.collection('users').doc(callerUid).get();
    const isSuperAdmin = callerUserSnap.exists && callerUserSnap.data()?.isSuperAdmin === true;
    if (!isSuperAdmin) {
        throw new https_1.HttpsError('permission-denied', 'Solo SuperAdmin puede ingresar a otro negocio.');
    }
    const tenantSnap = await db.collection('tenants').doc(tenantId).get();
    if (!tenantSnap.exists) {
        throw new https_1.HttpsError('not-found', 'El negocio no existe.');
    }
    const tenantName = String(tenantSnap.data()?.name || tenantId);
    await db.collection('security_audit').add({
        type: 'SUPERADMIN_ENTER_TENANT',
        tenantId,
        tenantName,
        performedByUid: callerUid,
        performedByEmail: request.auth.token.email ?? null,
        createdAt: firestore_1.FieldValue.serverTimestamp(),
    });
    return { ok: true, tenantId, tenantName };
});
//# sourceMappingURL=superAdminAudit.js.map