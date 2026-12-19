import * as admin from 'firebase-admin';
import { onDocumentUpdated } from 'firebase-functions/v2/firestore';
import { sendMetaCapiEvent, resolveMetaCapiConfig, MetaCapiConfig } from '../metaCapi';

/**
 * CLOUD FUNCTION: onLeadStageUpdatedMetaCapi
 * Cuando un asesor/admin mueve un lead a "Venta Realizada" en el CRM, envía
 * automáticamente el evento `Purchase` a Meta Conversions API (si el negocio
 * tiene metaCapi habilitado) usando el token privado de `tenant_secrets/{tenantId}`.
 */
export const onLeadStageUpdatedMetaCapi = onDocumentUpdated('leads/{leadId}', async (event) => {
  const before = event.data?.before?.data();
  const after = event.data?.after?.data();
  if (!before || !after) return;

  const prevStage = String(before.stage || '').toLowerCase();
  const nextStage = String(after.stage || '').toLowerCase();
  if (prevStage === nextStage) return;
  if (!/venta\s*realizada|vendido|ganado/i.test(nextStage)) return;
  if (after.capiPurchaseSentAt) return;

  const tenantId = after.tenantId;
  if (!tenantId) return;

  const db = admin.firestore();
  const [settingsSnap, secretSnap] = await Promise.all([
    db.collection('settings').doc(tenantId).get(),
    db.collection('tenant_secrets').doc(tenantId).get().catch(() => null),
  ]);
  const settingsData = settingsSnap.data() || {};
  const capiConfig: MetaCapiConfig | undefined = resolveMetaCapiConfig(
    settingsData.metaCapi,
    secretSnap?.exists ? secretSnap.data()?.metaCapiAccessToken : null
  );
  if (!capiConfig?.enabled || !capiConfig.datasetId || !capiConfig.accessToken) return;

  const attr = after.adAttribution || {};
  const currency = settingsData.commercial?.currency || 'CRC';
  const capiRes = await sendMetaCapiEvent(capiConfig, {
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
  }).catch(() => {});

  if (capiRes.ok) {
    await event.data!.after.ref.update({ capiPurchaseSentAt: new Date().toISOString() }).catch(() => {});
    console.log(`[Meta CAPI] Purchase enviado para lead ${event.params.leadId}`);
  } else {
    console.warn(`[Meta CAPI] Error enviando Purchase para ${event.params.leadId}:`, capiRes.error);
  }
});
