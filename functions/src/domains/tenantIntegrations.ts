import * as admin from 'firebase-admin';
import { onCall, HttpsError } from 'firebase-functions/v2/https';
import { assertTenantMemberOrSuperAdmin } from './aiCopilots';
import { checkTenantAdminAuth } from '../tenantAdminAuth';

export interface ClientSafeIntegration {
  id: string;
  tenantId: string;
  provider: 'whatsapp' | 'facebook' | 'instagram';
  isActive: boolean;
  isAiAutomated: boolean;
  phoneNumberId?: string;
  wabaId?: string;
  whatsappBusinessAccountId?: string;
  displayPhoneNumber?: string | null;
  verifiedName?: string | null;
  connectionType?: 'api' | 'coexistent';
  platformId?: string;
  hasAccessToken: boolean;
  hasAppSecret: boolean;
  coexistenceSync?: Record<string, any> | null;
  connectedAt?: any;
  updatedAt?: any;
}

/**
 * Sanitiza un documento de `integrations` para el navegador.
 * NUNCA expone accessToken, appSecret ni verifyToken.
 */
export function sanitizeIntegrationForClient(
  id: string,
  data: Record<string, any> | null | undefined
): ClientSafeIntegration | null {
  if (!data) return null;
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
          whatsappBusinessAccountId:
            typeof data.whatsappBusinessAccountId === 'string'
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

function pickPreferredDoc(
  docs: Array<{ id: string; data: Record<string, any> }>
): ClientSafeIntegration | null {
  if (docs.length === 0) return null;
  const preferred = docs.find((d) => d.data?.isActive === true) || docs[0];
  return sanitizeIntegrationForClient(preferred.id, preferred.data);
}

/**
 * Devuelve el estado sanitizado de WhatsApp, Facebook e Instagram del negocio
 * sin abrir lectura directa de `integrations` al cliente en firestore.rules.
 */
export const getTenantIntegrationsStatus = onCall(
  { maxInstances: 10, timeoutSeconds: 30 },
  async (request) => {
    const db = admin.firestore();
    const tenantId = String(request.data?.tenantId || '').trim();
    if (!tenantId) {
      throw new HttpsError('invalid-argument', 'Falta el identificador del negocio (tenantId).');
    }

    await assertTenantMemberOrSuperAdmin(db as any, request.auth, tenantId);

    const snap = await db.collection('integrations').where('tenantId', '==', tenantId).get();
    const grouped: Record<'whatsapp' | 'facebook' | 'instagram', Array<{ id: string; data: Record<string, any> }>> = {
      whatsapp: [],
      facebook: [],
      instagram: [],
    };

    for (const docSnap of snap.docs) {
      const data = docSnap.data();
      const provider = data?.provider;
      if (provider === 'whatsapp' || provider === 'facebook' || provider === 'instagram') {
        const key: 'whatsapp' | 'facebook' | 'instagram' = provider;
        grouped[key].push({ id: docSnap.id, data });
      }
    }

    return {
      whatsapp: pickPreferredDoc(grouped.whatsapp),
      facebook: pickPreferredDoc(grouped.facebook),
      instagram: pickPreferredDoc(grouped.instagram),
    };
  }
);

/**
 * Guarda o actualiza la integración de Facebook Messenger o Instagram Direct
 * vía Admin SDK (Owner/Admin activo del tenant o SuperAdmin).
 */
export const saveTenantMetaIntegration = onCall(
  { maxInstances: 10, timeoutSeconds: 30 },
  async (request) => {
    if (!request.auth) {
      throw new HttpsError('unauthenticated', 'Usuario no autenticado.');
    }

    const db = admin.firestore();
    const tenantId = String(request.data?.tenantId || '').trim();
    const provider = request.data?.provider;
    const platformId = typeof request.data?.platformId === 'string' ? request.data.platformId.trim() : '';
    const accessToken = typeof request.data?.accessToken === 'string' ? request.data.accessToken.trim() : '';
    const isActive = request.data?.isActive !== false;
    const isAiAutomated = request.data?.isAiAutomated !== false;

    if (!tenantId) {
      throw new HttpsError('invalid-argument', 'Falta el identificador del negocio (tenantId).');
    }
    if (provider !== 'facebook' && provider !== 'instagram') {
      throw new HttpsError('invalid-argument', 'Proveedor inválido. Solo se admite facebook o instagram.');
    }
    if (!platformId) {
      throw new HttpsError('invalid-argument', 'El ID de página/cuenta es obligatorio.');
    }

    const [userSnap, tenantSnap, memSnap] = await Promise.all([
      db.collection('users').doc(request.auth.uid).get(),
      db.collection('tenants').doc(tenantId).get(),
      db.collection('memberships').doc(`${request.auth.uid}_${tenantId}`).get(),
    ]);
    if (!tenantSnap.exists) {
      throw new HttpsError('not-found', 'El negocio indicado no existe.');
    }

    const isSuperAdmin = userSnap.exists && userSnap.data()?.isSuperAdmin === true;
    const memData = memSnap.exists ? memSnap.data() : null;
    const auth = checkTenantAdminAuth({
      isSuperAdmin,
      callerMembership: memData ? { status: String(memData.status || ''), role: String(memData.role || '') } : null,
    });
    if (!auth.allowed) {
      throw new HttpsError('permission-denied', 'Solo Owner o Admin del negocio pueden configurar integraciones.');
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
      throw new HttpsError('invalid-argument', 'El Access Token es obligatorio la primera vez.');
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
  }
);

/**
 * Determina si un lock de `whatsapp_phone_locks` pertenece al negocio que está
 * desconectando WhatsApp y, por lo tanto, puede liberarse de forma segura.
 */
export function shouldReleasePhoneLock(
  lockData: { tenantId?: string; isActive?: boolean } | null | undefined,
  tenantId: string
): boolean {
  return Boolean(lockData && lockData.tenantId === tenantId);
}

/**
 * Desconecta la integración de WhatsApp de un negocio y libera el lock del
 * número (`whatsapp_phone_locks`) para dejarlo libre (ej. para Coexistencia).
 * Nunca borra conversaciones, mensajes ni clientes del CRM.
 */
export const disconnectTenantWhatsapp = onCall(
  { maxInstances: 10, timeoutSeconds: 30 },
  async (request) => {
    if (!request.auth) {
      throw new HttpsError('unauthenticated', 'Usuario no autenticado.');
    }

    const db = admin.firestore();
    const tenantId = String(request.data?.tenantId || '').trim();
    if (!tenantId) {
      throw new HttpsError('invalid-argument', 'Falta el identificador del negocio (tenantId).');
    }

    const [userSnap, tenantSnap, memSnap] = await Promise.all([
      db.collection('users').doc(request.auth.uid).get(),
      db.collection('tenants').doc(tenantId).get(),
      db.collection('memberships').doc(`${request.auth.uid}_${tenantId}`).get(),
    ]);
    if (!tenantSnap.exists) {
      throw new HttpsError('not-found', 'El negocio indicado no existe.');
    }

    const isSuperAdmin = userSnap.exists && userSnap.data()?.isSuperAdmin === true;
    const memData = memSnap.exists ? memSnap.data() : null;
    const auth = checkTenantAdminAuth({
      isSuperAdmin,
      callerMembership: memData ? { status: String(memData.status || ''), role: String(memData.role || '') } : null,
    });
    if (!auth.allowed) {
      throw new HttpsError('permission-denied', 'Solo Owner o Admin del negocio pueden desconectar WhatsApp.');
    }

    const snap = await db
      .collection('integrations')
      .where('tenantId', '==', tenantId)
      .where('provider', '==', 'whatsapp')
      .get();

    if (snap.empty) {
      return { success: true, disconnectedCount: 0, clearedPhoneNumberIds: [] };
    }

    const clearedPhoneNumberIds = Array.from(
      new Set(
        snap.docs
          .map((d) => String(d.data()?.phoneNumberId || '').trim())
          .filter(Boolean)
      )
    );

    await db.runTransaction(async (tx) => {
      const lockRefs = clearedPhoneNumberIds.map((pid) =>
        db.collection('whatsapp_phone_locks').doc(pid)
      );
      const lockSnaps = lockRefs.length > 0 ? await Promise.all(lockRefs.map((ref) => tx.get(ref))) : [];

      for (let i = 0; i < lockSnaps.length; i++) {
        const lockSnap = lockSnaps[i];
        if (lockSnap.exists && shouldReleasePhoneLock(lockSnap.data(), tenantId)) {
          tx.delete(lockRefs[i]);
        }
      }

      for (const docSnap of snap.docs) {
        tx.delete(docSnap.ref);
      }
    });

    return {
      success: true,
      disconnectedCount: snap.size,
      clearedPhoneNumberIds,
    };
  }
);
