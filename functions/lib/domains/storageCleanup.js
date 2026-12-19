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
exports.cleanupOrphanLiveVideos = void 0;
const admin = __importStar(require("firebase-admin"));
const scheduler_1 = require("firebase-functions/v2/scheduler");
const observability_1 = require("../observability");
const LIVE_VIDEO_PREFIX = 'chat-live-video/';
const MAX_AGE_MS = 24 * 60 * 60 * 1000; // 24 horas
/**
 * Limpieza diaria automática de chunks y videos huérfanos en `chat-live-video/`.
 * Un job abandonado al cerrar la app móvil deja chunks en Storage; esta función
 * elimina de forma segura cualquier archivo con >24h de antigüedad.
 */
exports.cleanupOrphanLiveVideos = (0, scheduler_1.onSchedule)({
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
            }
            catch (err) {
                failed++;
                (0, observability_1.logStructured)('WARNING', 'live_video_cleanup_file_error', {
                    fileName: file.name,
                    error: err?.message || String(err),
                });
            }
        }
        (0, observability_1.logStructured)('INFO', 'live_video_cleanup_complete', {
            prefix: LIVE_VIDEO_PREFIX,
            scanned,
            deleted,
            failed,
        });
    }
    catch (err) {
        (0, observability_1.logStructured)('ERROR', 'live_video_cleanup_failed', {
            error: err?.message || String(err),
        });
    }
});
//# sourceMappingURL=storageCleanup.js.map