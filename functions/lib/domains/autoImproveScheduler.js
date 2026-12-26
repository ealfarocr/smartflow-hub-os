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
exports.nightlyAutoImproveBot = void 0;
const admin = __importStar(require("firebase-admin"));
const scheduler_1 = require("firebase-functions/v2/scheduler");
const aiAutoImprove_1 = require("../aiAutoImprove");
const aiModel_1 = require("../aiModel");
const aiCopilots_1 = require("./aiCopilots");
const humanPlaybook_1 = require("./humanPlaybook");
/**
 * CLOUD FUNCTION: nightlyAutoImproveBot
 * Corre cada madrugada (03:00 hora Costa Rica) para los negocios con
 * settings/{tenantId}.aiAgentConfig.autoImproveEnabled === true.
 */
exports.nightlyAutoImproveBot = (0, scheduler_1.onSchedule)({
    schedule: 'every day 03:00',
    timeZone: 'America/Costa_Rica',
    secrets: ['OPENAI_API_KEY', 'ANTHROPIC_API_KEY'],
    memory: '512MiB',
    timeoutSeconds: 300,
}, async () => {
    const db = admin.firestore();
    const sinceMs = Date.now() - 24 * 60 * 60 * 1000;
    const dateKey = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Costa_Rica' });
    const settingsSnap = await db.collection('settings').get();
    const enabledDocs = settingsSnap.docs.filter((d) => d.data()?.aiAgentConfig?.autoImproveEnabled === true);
    console.log(`[AutoImprove] Tenants habilitados: ${enabledDocs.length}`);
    for (const sDoc of enabledDocs) {
        const tenantId = sDoc.id;
        const settingsData = sDoc.data() || {};
        const agentConfig = settingsData.aiAgentConfig || {};
        const businessName = settingsData.tradeName || settingsData.companyName || tenantId;
        const strictMode = agentConfig.strictMode === true;
        try {
            const convsSnap = await db.collection('conversations')
                .where('tenantId', '==', tenantId)
                .limit(120)
                .get();
            const recentConvs = convsSnap.docs
                .map((d) => ({ id: d.id, data: d.data() }))
                .filter(({ data }) => {
                if (data.status === 'archived')
                    return false;
                const tsMs = (0, aiCopilots_1.toTimestampMs)(data.lastMessageDate ?? data.updatedAt);
                return tsMs >= sinceMs;
            })
                .sort((a, b) => {
                const aMs = (0, aiCopilots_1.toTimestampMs)(a.data.lastMessageDate ?? a.data.updatedAt);
                const bMs = (0, aiCopilots_1.toTimestampMs)(b.data.lastMessageDate ?? b.data.updatedAt);
                return bMs - aMs;
            })
                .slice(0, 20);
            if (recentConvs.length === 0) {
                console.log(`[AutoImprove] ${tenantId}: sin conversaciones en las últimas 24h.`);
                continue;
            }
            const transcripts = [];
            const humanTranscripts = [];
            for (const conv of recentConvs) {
                const msgsSnap = await db.collection('conversations').doc(conv.id)
                    .collection('messages')
                    .orderBy('timestamp', 'desc')
                    .limit(14)
                    .get();
                const rawDocs = msgsSnap.docs.reverse().map((m) => m.data() || {});
                const messages = rawDocs
                    .map((md) => ({
                    sender: (md.sender === 'advisor' ? 'advisor' : 'lead'),
                    text: String(md.text || '').trim().slice(0, 400),
                }))
                    .filter((m) => m.text.length > 0);
                if (messages.length >= 2) {
                    transcripts.push({
                        conversationId: conv.id,
                        contactName: String(conv.data.contactName || 'Cliente'),
                        messages,
                    });
                    if (rawDocs.some((md) => (0, humanPlaybook_1.isHumanAdvisorMessage)(md)) && humanTranscripts.length < 10) {
                        const humanLines = rawDocs
                            .map((md) => {
                            const who = (0, humanPlaybook_1.isHumanAdvisorMessage)(md)
                                ? 'ASESOR HUMANO'
                                : (md.sender === 'advisor' ? 'BOT' : 'CLIENTE');
                            const txt = String(md.text || '').trim().slice(0, 300);
                            return txt ? `  ${who}: ${txt}` : '';
                        })
                            .filter(Boolean);
                        if (humanLines.length >= 2) {
                            humanTranscripts.push(`--- ${String(conv.data.contactName || 'Cliente')} ---\n${humanLines.join('\n')}`);
                        }
                    }
                }
            }
            if (transcripts.length === 0) {
                console.log(`[AutoImprove] ${tenantId}: sin chats con >= 2 mensajes en 24h.`);
                continue;
            }
            const allFiles = [...(agentConfig.knowledgeFiles || []), ...(agentConfig.productFiles || [])];
            const customPromptForAnalyzer = typeof agentConfig.customSystemPrompt === 'string'
                ? agentConfig.customSystemPrompt.trim()
                : '';
            const knowledgeExcerpt = customPromptForAnalyzer
                || allFiles
                    .filter((f) => f?.content)
                    .map((f) => `=== ${f.name} ===\n${f.content}`)
                    .join('\n\n');
            const currentLearnings = (0, aiAutoImprove_1.filterSafeLearnings)(Array.isArray(agentConfig.learnedGuidelines) ? agentConfig.learnedGuidelines : []);
            const prompt = (0, aiAutoImprove_1.buildAutoImproveAnalyzerPrompt)({
                businessName,
                strictMode,
                knowledgeExcerpt,
                currentLearnings,
                transcripts,
            });
            const modelRes = await (0, aiModel_1.callAgentModel)(prompt, 'Analiza las conversaciones y devuelve el JSON solicitado.');
            if (!modelRes) {
                console.warn(`[AutoImprove] ${tenantId}: sin respuesta del modelo.`);
                continue;
            }
            const result = (0, aiAutoImprove_1.parseAutoImproveResult)(modelRes.text);
            const mergedLearnings = (0, aiAutoImprove_1.mergeSafeLearnings)(currentLearnings, result.learnings);
            const existingUnanswered = Array.isArray(agentConfig.unansweredQuestions)
                ? agentConfig.unansweredQuestions
                : [];
            let mergedUnanswered = (0, aiAutoImprove_1.filterUnansweredQuestions)([
                ...result.unansweredQuestions,
                ...existingUnanswered,
            ]);
            const existingPlaybook = Array.isArray(agentConfig.playbookEntries)
                ? agentConfig.playbookEntries
                : [];
            let mergedPlaybook = existingPlaybook;
            let playbookAdded = 0;
            if (humanTranscripts.length > 0) {
                try {
                    const pbPrompt = (0, humanPlaybook_1.buildHumanPlaybookPrompt)({
                        businessName,
                        transcripts: humanTranscripts,
                        existingObjections: existingPlaybook.map((e) => e.objection),
                    });
                    const pbRes = await (0, aiModel_1.callAgentModel)(pbPrompt, 'Extrae respuestas ganadoras humanas y preguntas sin cubrir.', process.env, { maxTokens: 800, temperature: 0.3, timeoutMs: 25000 });
                    if (pbRes?.text) {
                        const pbParsed = (0, humanPlaybook_1.parseHumanPlaybookJson)(pbRes.text);
                        mergedPlaybook = (0, humanPlaybook_1.mergePendingPlaybookEntries)(existingPlaybook, pbParsed.entries);
                        playbookAdded = mergedPlaybook.length - existingPlaybook.length;
                        mergedUnanswered = (0, aiAutoImprove_1.filterUnansweredQuestions)([
                            ...pbParsed.unansweredQuestions,
                            ...mergedUnanswered,
                        ]);
                    }
                }
                catch (pbErr) {
                    console.warn(`[AutoImprove] Playbook humano en ${tenantId}:`, pbErr?.message || pbErr);
                }
            }
            const nowIso = new Date().toISOString();
            await db.collection('settings').doc(tenantId).update({
                'aiAgentConfig.learnedGuidelines': mergedLearnings,
                'aiAgentConfig.lastAutoImproveAt': nowIso,
                'aiAgentConfig.unansweredQuestions': mergedUnanswered,
                ...(playbookAdded > 0 ? { 'aiAgentConfig.playbookEntries': mergedPlaybook } : {}),
            });
            await db.collection('settings').doc(tenantId)
                .collection('auto_improve_runs').doc(dateKey)
                .set({
                dateKey,
                conversationsAnalyzed: transcripts.length,
                newLearnings: result.learnings,
                activeLearningsCount: mergedLearnings.length,
                unansweredQuestions: result.unansweredQuestions,
                summary: result.summary,
                provider: modelRes.provider,
                createdAt: admin.firestore.FieldValue.serverTimestamp(),
            }, { merge: true });
            if (result.unansweredQuestions.length > 0 || result.learnings.length > 0) {
                const parts = [];
                if (result.learnings.length > 0) {
                    parts.push(`Aprendió ${result.learnings.length} ajuste(s) de tono/flujo.`);
                }
                if (result.unansweredQuestions.length > 0) {
                    parts.push(`Preguntas sin respuesta en tu documento: ${result.unansweredQuestions.slice(0, 4).join(' | ')}`);
                }
                await db.collection('notifications').add({
                    tenantId,
                    type: 'ai_auto_improve',
                    title: 'Automejora nocturna del Agente IA',
                    body: parts.join(' '),
                    link: '/ai-agent',
                    read: false,
                    createdAt: admin.firestore.FieldValue.serverTimestamp(),
                }).catch((e) => console.warn('[AutoImprove] Error creando notificación:', e.message));
            }
            console.log(`[AutoImprove] ${tenantId}: ${transcripts.length} chats analizados, +${result.learnings.length} aprendizajes, ${result.unansweredQuestions.length} preguntas sin respuesta.`);
        }
        catch (err) {
            console.error(`[AutoImprove] Error en tenant ${tenantId}:`, err?.message || err);
        }
    }
    console.log('[AutoImprove] Ejecución nocturna completada.');
});
//# sourceMappingURL=autoImproveScheduler.js.map