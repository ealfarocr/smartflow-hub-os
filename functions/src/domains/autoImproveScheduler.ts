import * as admin from 'firebase-admin';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import {
  buildAutoImproveAnalyzerPrompt,
  filterSafeLearnings,
  mergeSafeLearnings,
  parseAutoImproveResult,
  ConversationTranscript,
} from '../aiAutoImprove';
import { callAgentModel } from '../aiModel';

/**
 * CLOUD FUNCTION: nightlyAutoImproveBot
 * Corre cada madrugada (03:00 hora Costa Rica) para los negocios con
 * settings/{tenantId}.aiAgentConfig.autoImproveEnabled === true.
 */
export const nightlyAutoImproveBot = onSchedule({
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
          if (data.status === 'archived') return false;
          const lm = data.lastMessageDate;
          const tsMs = lm?.toMillis ? lm.toMillis() : (lm ? new Date(lm).getTime() : 0);
          return tsMs >= sinceMs;
        })
        .sort((a, b) => {
          const aMs = a.data.lastMessageDate?.toMillis ? a.data.lastMessageDate.toMillis() : 0;
          const bMs = b.data.lastMessageDate?.toMillis ? b.data.lastMessageDate.toMillis() : 0;
          return bMs - aMs;
        })
        .slice(0, 20);

      if (recentConvs.length === 0) {
        console.log(`[AutoImprove] ${tenantId}: sin conversaciones en las últimas 24h.`);
        continue;
      }

      const transcripts: ConversationTranscript[] = [];
      for (const conv of recentConvs) {
        const msgsSnap = await db.collection('conversations').doc(conv.id)
          .collection('messages')
          .orderBy('timestamp', 'desc')
          .limit(14)
          .get();
        const messages = msgsSnap.docs
          .reverse()
          .map((m) => {
            const md = m.data();
            return {
              sender: (md.sender === 'advisor' ? 'advisor' : 'lead') as 'lead' | 'advisor',
              text: String(md.text || '').trim().slice(0, 400),
            };
          })
          .filter((m) => m.text.length > 0);
        if (messages.length >= 2) {
          transcripts.push({
            conversationId: conv.id,
            contactName: String(conv.data.contactName || 'Cliente'),
            messages,
          });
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
          .filter((f: any) => f?.content)
          .map((f: any) => `=== ${f.name} ===\n${f.content}`)
          .join('\n\n');

      const currentLearnings = filterSafeLearnings(
        Array.isArray(agentConfig.learnedGuidelines) ? agentConfig.learnedGuidelines : []
      );

      const prompt = buildAutoImproveAnalyzerPrompt({
        businessName,
        strictMode,
        knowledgeExcerpt,
        currentLearnings,
        transcripts,
      });

      const modelRes = await callAgentModel(
        prompt,
        'Analiza las conversaciones y devuelve el JSON solicitado.'
      );
      if (!modelRes) {
        console.warn(`[AutoImprove] ${tenantId}: sin respuesta del modelo.`);
        continue;
      }

      const result = parseAutoImproveResult(modelRes.text);
      const mergedLearnings = mergeSafeLearnings(currentLearnings, result.learnings);
      const nowIso = new Date().toISOString();

      await db.collection('settings').doc(tenantId).update({
        'aiAgentConfig.learnedGuidelines': mergedLearnings,
        'aiAgentConfig.lastAutoImproveAt': nowIso,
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
        const parts: string[] = [];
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
        }).catch((e: any) => console.warn('[AutoImprove] Error creando notificación:', e.message));
      }

      console.log(`[AutoImprove] ${tenantId}: ${transcripts.length} chats analizados, +${result.learnings.length} aprendizajes, ${result.unansweredQuestions.length} preguntas sin respuesta.`);
    } catch (err: any) {
      console.error(`[AutoImprove] Error en tenant ${tenantId}:`, err?.message || err);
    }
  }

  console.log('[AutoImprove] Ejecución nocturna completada.');
});
