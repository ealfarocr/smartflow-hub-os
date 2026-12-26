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
exports.AGENT_TOOL_DEFINITIONS = void 0;
exports.createTenantToolExecutor = createTenantToolExecutor;
const crypto = __importStar(require("crypto"));
const admin = __importStar(require("firebase-admin"));
exports.AGENT_TOOL_DEFINITIONS = [
    {
        name: 'buscar_catalogo',
        description: 'Busca productos o servicios reales en el catálogo del negocio para dar precios y detalles exactos.',
        inputSchema: {
            type: 'object',
            properties: {
                query: { type: 'string', description: 'Palabra clave del producto o servicio a buscar.' },
            },
            required: ['query'],
        },
    },
    {
        name: 'consultar_agenda',
        description: 'Consulta los espacios ocupados en la agenda del negocio para una fecha específica (YYYY-MM-DD).',
        inputSchema: {
            type: 'object',
            properties: {
                date: { type: 'string', description: 'Fecha en formato YYYY-MM-DD.' },
            },
            required: ['date'],
        },
    },
    {
        name: 'crear_link_pago',
        description: 'Genera un enlace de pago seguro solo cuando el cliente confirma que desea pagar y el negocio tiene Links de Pago activo.',
        inputSchema: {
            type: 'object',
            properties: {
                concept: { type: 'string', description: 'Concepto o producto a cobrar.' },
                amount: { type: 'number', description: 'Monto exacto mayor a 0.' },
                currency: { type: 'string', description: 'Código ISO de moneda (ej. USD, CRC, MXN).' },
            },
            required: ['concept', 'amount', 'currency'],
        },
    },
    {
        name: 'escalar_a_humano',
        description: 'Desactiva el bot en esta conversación y avisa a un asesor humano cuando el cliente lo solicita o el caso requiere atención personalizada.',
        inputSchema: {
            type: 'object',
            properties: {
                reason: { type: 'string', description: 'Motivo breve del escalamiento.' },
            },
            required: ['reason'],
        },
    },
];
function createTenantToolExecutor(ctx) {
    return async (name, input) => {
        if (name === 'buscar_catalogo') {
            const q = String(input?.query || '').trim().toLowerCase();
            const snap = await ctx.db
                .collection('catalog')
                .where('tenantId', '==', ctx.tenantId)
                .limit(30)
                .get();
            const items = snap.docs
                .map((d) => d.data() || {})
                .filter((item) => {
                if (!q)
                    return true;
                const haystack = `${item.name || ''} ${item.description || ''} ${item.category || ''}`.toLowerCase();
                return haystack.includes(q);
            })
                .slice(0, 5)
                .map((item) => ({
                name: String(item.name || ''),
                price: item.price ?? null,
                currency: String(item.currency || 'USD'),
                description: String(item.description || '').slice(0, 180),
            }));
            return { items, totalFound: items.length };
        }
        if (name === 'consultar_agenda') {
            const dateStr = String(input?.date || '').trim().slice(0, 10);
            if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
                return { error: 'Formato de fecha inválido. Usa YYYY-MM-DD.' };
            }
            const snap = await ctx.db
                .collection('agenda')
                .where('tenantId', '==', ctx.tenantId)
                .limit(50)
                .get();
            const busySlots = snap.docs
                .map((d) => d.data() || {})
                .filter((ev) => String(ev.date || '').startsWith(dateStr))
                .map((ev) => ({
                title: String(ev.title || 'Cita'),
                date: String(ev.date || ''),
            }));
            return { date: dateStr, busySlots, count: busySlots.length };
        }
        if (name === 'crear_link_pago') {
            if (!ctx.features?.hasPaymentLinks) {
                return { error: 'El módulo de Links de Pago no está activo en este negocio.' };
            }
            const concept = String(input?.concept || '').trim().slice(0, 120);
            const amount = Number(input?.amount);
            const currency = String(input?.currency || 'USD').trim().toUpperCase().slice(0, 5);
            if (!concept || !Number.isFinite(amount) || amount <= 0) {
                return { error: 'Concepto y monto mayor a 0 son obligatorios.' };
            }
            const linkId = crypto.randomBytes(6).toString('hex');
            await ctx.db.collection('payment_requests').doc(linkId).set({
                tenantId: ctx.tenantId,
                customer: ctx.contactName || 'Cliente WhatsApp',
                concept,
                amount,
                currency,
                status: 'pending',
                paypalEmail: ctx.paypalEmail || '',
                createdAt: admin.firestore.FieldValue.serverTimestamp(),
                source: 'bot_tool',
                conversationId: ctx.conversationId,
            });
            return {
                url: `https://hub.smartflow-suite.com/pay/${linkId}`,
                concept,
                amount,
                currency,
            };
        }
        if (name === 'escalar_a_humano') {
            const reason = String(input?.reason || 'Solicitud de atención humana').trim().slice(0, 220);
            await ctx.db.collection('conversations').doc(ctx.conversationId).update({
                botEnabled: false,
            });
            await ctx.db.collection('notifications').add({
                tenantId: ctx.tenantId,
                type: 'ai_escalation',
                title: 'Conversación escalada a asesor',
                body: `${ctx.contactName || 'Cliente'}: ${reason}`,
                link: '/conversaciones',
                conversationId: ctx.conversationId,
                read: false,
                createdAt: admin.firestore.FieldValue.serverTimestamp(),
            });
            return { escalated: true, reason };
        }
        return { error: `Herramienta desconocida: ${name}` };
    };
}
//# sourceMappingURL=agentTools.js.map