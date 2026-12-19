import { Lead, Conversation } from '@/types';

export interface ScoreBreakdown {
  hasData: boolean;
  total: number;
  speedScore: number;
  conversionScore: number;
  activityScore: number;
  paymentScore: number | null;
  suggestions: string[];
}

export const SmartFlowScoreService = {
  calculateScore(leads: Lead[], conversations: Conversation[]): ScoreBreakdown {
    const hasConvs = conversations.length > 0;
    const hasLeads = leads.length > 0;

    // Q1: Con cero datos no se inventa un score (antes devolvía ~49 por
    // speedScore=100 y paymentScore=85 hardcodeado).
    if (!hasConvs && !hasLeads) {
      return {
        hasData: false,
        total: 0,
        speedScore: 0,
        conversionScore: 0,
        activityScore: 0,
        paymentScore: null,
        suggestions: [
          'SIN DATOS aún: conecta tu WhatsApp o crea tu primer lead para comenzar a medir el desempeño real.',
        ],
      };
    }

    // 1. VELOCIDAD DE RESPUESTA (solo si hay conversaciones)
    const unreadWeight = conversations.reduce((acc, c) => acc + (c.unreadCount > 0 ? 1 : 0), 0);
    const speedScore = hasConvs ? Math.max(0, 100 - (unreadWeight / conversations.length) * 100) : 0;

    // 2. CONVERSIÓN / IMPULSO (solo si hay leads)
    const movedLeads = leads.filter(l => l.stage !== 'Nuevo').length;
    const conversionScore = hasLeads ? (movedLeads / leads.length) * 100 : 0;

    // 3. ACTIVIDAD 24H (solo si hay leads)
    const now = Date.now();
    const activeLeads = leads.filter(l => {
      const lastAct = new Date(l.lastActivity).getTime();
      return !Number.isNaN(lastAct) && (now - lastAct) < (24 * 60 * 60 * 1000);
    }).length;
    const activityScore = hasLeads ? (activeLeads / leads.length) * 100 : 0;

    // Ponderación dinámica únicamente sobre métricas con datos reales (sin placeholder 85)
    let weightedSum = 0;
    let totalWeight = 0;
    if (hasConvs) {
      weightedSum += speedScore * 0.45;
      totalWeight += 0.45;
    }
    if (hasLeads) {
      weightedSum += conversionScore * 0.35 + activityScore * 0.20;
      totalWeight += 0.55;
    }
    const total = totalWeight > 0 ? Math.round(weightedSum / totalWeight) : 0;

    const suggestions: string[] = [];
    if (hasConvs && speedScore < 80) suggestions.push(`Tienes ${unreadWeight} mensajes esperando respuesta.`);
    if (hasLeads && conversionScore < 50) suggestions.push('Mueve tus leads nuevos a "Seguimiento" para mejorar tu conversión.');
    if (hasLeads && activityScore < 50) suggestions.push('Hay leads enfriándose sin actividad en 24h. Haz follow-up hoy.');
    if (total >= 90) suggestions.push('¡Excelente ritmo! Tu operación comercial está en nivel óptimo.');
    if (suggestions.length === 0) suggestions.push('Operación estable. Mantén tus tiempos de respuesta y seguimiento al día.');

    return {
      hasData: true,
      total,
      speedScore: Math.round(speedScore),
      conversionScore: Math.round(conversionScore),
      activityScore: Math.round(activityScore),
      paymentScore: null,
      suggestions,
    };
  },
};
