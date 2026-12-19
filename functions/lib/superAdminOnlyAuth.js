"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.assertSuperAdminCaller = assertSuperAdminCaller;
const https_1 = require("firebase-functions/v2/https");
async function assertSuperAdminCaller(db, auth, message = 'Solo el SuperAdmin puede usar esta función.') {
    if (!auth?.uid) {
        throw new https_1.HttpsError('unauthenticated', 'Usuario no autenticado');
    }
    const snap = await db.collection('users').doc(auth.uid).get();
    if (!snap.exists || snap.data()?.isSuperAdmin !== true) {
        throw new https_1.HttpsError('permission-denied', message);
    }
}
//# sourceMappingURL=superAdminOnlyAuth.js.map