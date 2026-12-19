import * as admin from 'firebase-admin';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { logStructured } from '../observability';

const LIVE_VIDEO_PREFIX = 'chat-live-video/';
const MAX_AGE_MS = 24 * 60 * 60 * 1000; // 24 horas

/**
 * Limpieza diaria automática de chunks y videos huérfanos en `chat-live-video/`.
 * Un job abandonado al cerrar la app móvil deja chunks en Storage; esta función
 * elimina de forma segura cualquier archivo con >24h de antigüedad.
 */
export const cleanupOrphanLiveVideos = onSchedule({
  schedule: 'every day 04:00',
  timeZone: 'America/Costa_Rica',
  memory: '256MiB',
  timeoutSeconds: 180,
}, async () => {
  const bucket = admin.storage().bucket();
  const cutoffMs = Date.now() - MAX_AGE_MS;
  let scanned = 0;
  let deleted = 0;
  let failed = 0;

  try {
    const [files] = await bucket.getFiles({ prefix: LIVE_VIDEO_PREFIX, maxResults: 500 });
    scanned = files.length;

    for (const file of files) {
      try {
        const createdRaw = file.metadata?.timeCreated;
        const createdMs = createdRaw ? new Date(createdRaw).getTime() : 0;
        if (createdMs > 0 && createdMs < cutoffMs) {
          await file.delete({ ignoreNotFound: true });
          deleted++;
        }
      } catch (err: any) {
        failed++;
        logStructured('WARNING', 'live_video_cleanup_file_error', {
          fileName: file.name,
          error: err?.message || String(err),
        });
      }
    }

    logStructured('INFO', 'live_video_cleanup_complete', {
      prefix: LIVE_VIDEO_PREFIX,
      scanned,
      deleted,
      failed,
    });
  } catch (err: any) {
    logStructured('ERROR', 'live_video_cleanup_failed', {
      error: err?.message || String(err),
    });
  }
});
