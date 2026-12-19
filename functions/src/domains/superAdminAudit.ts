import * as admin from 'firebase-admin';
import { FieldValue } from 'firebase-admin/firestore';
import { onCall, HttpsError } from 'firebase-functions/v2/https';

/**
 * S6: Entrada auditada de SuperAdmin a un negocio (impersonación con bitácora).
 */
export const enterTenant = onCall({ maxInstances: 10 }, async (request) => {
  if (!request.auth) {
    throw new HttpsError('unauthenticated', 'Usuario no autenticado');
  }
  const { tenantId } = (request.data || {}) as { tenantId?: string };
  if (!tenantId || typeof tenantId !== 'string') {
    throw new HttpsError('invalid-argument', 'Falta tenantId');
  }

  const db = admin.firestore();
  const callerUid = request.auth.uid;
  const callerUserSnap = await db.collection('users').doc(callerUid).get();
  const isSuperAdmin = callerUserSnap.exists && callerUserSnap.data()?.isSuperAdmin === true;
  if (!isSuperAdmin) {
    throw new HttpsError('permission-denied', 'Solo SuperAdmin puede ingresar a otro negocio.');
  }

  const tenantSnap = await db.collection('tenants').doc(tenantId).get();
  if (!tenantSnap.exists) {
    throw new HttpsError('not-found', 'El negocio no existe.');
  }
  const tenantName = String(tenantSnap.data()?.name || tenantId);

  await db.collection('security_audit').add({
    type: 'SUPERADMIN_ENTER_TENANT',
    tenantId,
    tenantName,
    performedByUid: callerUid,
    performedByEmail: request.auth.token.email ?? null,
    createdAt: FieldValue.serverTimestamp(),
  });

  return { ok: true, tenantId, tenantName };
});
