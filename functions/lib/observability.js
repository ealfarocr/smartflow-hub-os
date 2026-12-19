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
exports.createCorrelationId = createCorrelationId;
exports.redactLogPayload = redactLogPayload;
exports.logStructured = logStructured;
const crypto = __importStar(require("crypto"));
const SENSITIVE_KEYS = /token|secret|apikey|api_key|password|authorization|phone|waid|from|to|text|body|message/i;
/**
 * Genera un correlationId corto y único por solicitud/evento de webhook
 * para rastrear de punta a punta en Cloud Logging sin exponer PII.
 */
function createCorrelationId(prefix = 'sfh') {
    return `${prefix}_${Date.now().toString(36)}_${crypto.randomBytes(4).toString('hex')}`;
}
/**
 * Redacta claves sensibles o PII de un objeto antes de emitir logs estructurados.
 */
function redactLogPayload(payload) {
    const safe = {};
    for (const [k, v] of Object.entries(payload)) {
        if (SENSITIVE_KEYS.test(k)) {
            if (typeof v === 'string' && v.length > 0) {
                safe[k] = `[REDACTED:${v.length}]`;
            }
            else {
                safe[k] = '[REDACTED]';
            }
        }
        else if (v && typeof v === 'object' && !Array.isArray(v)) {
            safe[k] = redactLogPayload(v);
        }
        else {
            safe[k] = v;
        }
    }
    return safe;
}
/**
 * Emite un log JSON estructurado compatible con Google Cloud Logging.
 */
function logStructured(severity, event, fields = {}) {
    const entry = {
        severity,
        event,
        ts: new Date().toISOString(),
        ...redactLogPayload(fields),
    };
    const line = JSON.stringify(entry);
    if (severity === 'ERROR') {
        console.error(line);
    }
    else if (severity === 'WARNING') {
        console.warn(line);
    }
    else {
        console.log(line);
    }
}
//# sourceMappingURL=observability.js.map