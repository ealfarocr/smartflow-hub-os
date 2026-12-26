export type ScheduleDayKey = 'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat' | 'sun';

export interface DaySchedule {
  enabled: boolean;
  open: string;  // 'HH:mm'
  close: string; // 'HH:mm'
}

export interface BusinessGuardSchedule {
  enabled: boolean;
  timeZone: string;
  autoTakeoverWhenNoAdvisors?: boolean;
  days: Record<ScheduleDayKey, DaySchedule>;
  holidays: string[]; // 'YYYY-MM-DD'
  afterHoursGoal?: 'close_or_schedule' | 'schedule_only';
}

export interface GuardModeEvaluation {
  isGuardModeActive: boolean;
  isAfterHours: boolean;
  isHoliday: boolean;
  reason: 'disabled' | 'holiday' | 'outside_hours' | 'no_advisors_on_shift' | 'open_hours';
  localDate: string;
  localDayKey: ScheduleDayKey;
  localTimeHHMM: string;
}

const WEEKDAY_MAP: Record<string, ScheduleDayKey> = {
  mon: 'mon',
  tue: 'tue',
  wed: 'wed',
  thu: 'thu',
  fri: 'fri',
  sat: 'sat',
  sun: 'sun',
};

function parseMinutes(hhmm: string | undefined, fallback: number): number {
  if (!hhmm || typeof hhmm !== 'string') return fallback;
  const m = hhmm.trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return fallback;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (!Number.isFinite(h) || !Number.isFinite(min) || h < 0 || h > 23 || min < 0 || min > 59) {
    return fallback;
  }
  return h * 60 + min;
}

function resolveTimeZone(tz?: string): string {
  const candidate = (tz || '').trim() || 'America/Costa_Rica';
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: candidate });
    return candidate;
  } catch {
    return 'America/Costa_Rica';
  }
}

export function getLocalTimeParts(date: Date, timeZone?: string): {
  localDate: string;
  localDayKey: ScheduleDayKey;
  localMinutes: number;
  localTimeHHMM: string;
} {
  const tz = resolveTimeZone(timeZone);
  const dateFmt = new Intl.DateTimeFormat('en-CA', {
    timeZone: tz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  const timeFmt = new Intl.DateTimeFormat('en-US', {
    timeZone: tz,
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });

  const localDate = dateFmt.format(date); // YYYY-MM-DD
  const parts = timeFmt.formatToParts(date);
  const weekdayRaw = (parts.find((p) => p.type === 'weekday')?.value || 'mon').toLowerCase().slice(0, 3);
  let hour = Number(parts.find((p) => p.type === 'hour')?.value || '0');
  const minute = Number(parts.find((p) => p.type === 'minute')?.value || '0');
  if (hour === 24) hour = 0;

  return {
    localDate,
    localDayKey: WEEKDAY_MAP[weekdayRaw] || 'mon',
    localMinutes: hour * 60 + minute,
    localTimeHHMM: `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`,
  };
}

/**
 * Evalúa si el Modo Guardia (noches, sábados tarde, domingos, feriados o sin asesores en turno)
 * debe activarse en este instante para el negocio.
 */
export function evaluateGuardMode(
  schedule: BusinessGuardSchedule | undefined,
  now: Date = new Date(),
  activeWorkingAdvisors = 0,
): GuardModeEvaluation {
  const parts = getLocalTimeParts(now, schedule?.timeZone);

  if (!schedule?.enabled) {
    return {
      isGuardModeActive: false,
      isAfterHours: false,
      isHoliday: false,
      reason: 'disabled',
      localDate: parts.localDate,
      localDayKey: parts.localDayKey,
      localTimeHHMM: parts.localTimeHHMM,
    };
  }

  const holidays = Array.isArray(schedule.holidays)
    ? schedule.holidays.map((h) => String(h || '').trim()).filter(Boolean)
    : [];
  if (holidays.includes(parts.localDate)) {
    return {
      isGuardModeActive: true,
      isAfterHours: true,
      isHoliday: true,
      reason: 'holiday',
      localDate: parts.localDate,
      localDayKey: parts.localDayKey,
      localTimeHHMM: parts.localTimeHHMM,
    };
  }

  const dayCfg = schedule.days?.[parts.localDayKey];
  if (!dayCfg || !dayCfg.enabled) {
    return {
      isGuardModeActive: true,
      isAfterHours: true,
      isHoliday: false,
      reason: 'outside_hours',
      localDate: parts.localDate,
      localDayKey: parts.localDayKey,
      localTimeHHMM: parts.localTimeHHMM,
    };
  }

  const openMin = parseMinutes(dayCfg.open, 8 * 60);
  const closeMin = parseMinutes(dayCfg.close, 18 * 60);
  const isOpenNow = openMin < closeMin
    ? parts.localMinutes >= openMin && parts.localMinutes < closeMin
    : false;

  if (!isOpenNow) {
    return {
      isGuardModeActive: true,
      isAfterHours: true,
      isHoliday: false,
      reason: 'outside_hours',
      localDate: parts.localDate,
      localDayKey: parts.localDayKey,
      localTimeHHMM: parts.localTimeHHMM,
    };
  }

  if (schedule.autoTakeoverWhenNoAdvisors && activeWorkingAdvisors <= 0) {
    return {
      isGuardModeActive: true,
      isAfterHours: false,
      isHoliday: false,
      reason: 'no_advisors_on_shift',
      localDate: parts.localDate,
      localDayKey: parts.localDayKey,
      localTimeHHMM: parts.localTimeHHMM,
    };
  }

  return {
    isGuardModeActive: false,
    isAfterHours: false,
    isHoliday: false,
    reason: 'open_hours',
    localDate: parts.localDate,
    localDayKey: parts.localDayKey,
    localTimeHHMM: parts.localTimeHHMM,
  };
}

export function buildGuardModePromptBlock(
  evaluation: GuardModeEvaluation,
  schedule: BusinessGuardSchedule | undefined,
): string {
  if (!evaluation.isGuardModeActive) return '';
  const reasonLabel = evaluation.reason === 'holiday'
    ? 'hoy es día feriado y el equipo humano no está atendiendo'
    : evaluation.reason === 'no_advisors_on_shift'
      ? 'actualmente no hay asesores humanos en turno'
      : 'el negocio está fuera del horario laboral (noche o fin de semana)';

  const goalInstruction = schedule?.afterHoursGoal === 'schedule_only'
    ? 'Tu objetivo es responder dudas con datos OFICIALES y dejar agendada una cita o seguimiento para el siguiente día hábil.'
    : 'Tu objetivo es resolver dudas con datos OFICIALES, avanzar hacia el cierre (usando link de pago si corresponde y está habilitado) o dejar agendada una cita/seguimiento para el siguiente día hábil.';

  return `\nMODO GUARDIA ACTIVO (${reasonLabel}):
- El cliente te escribe ahora mismo (${evaluation.localDate} ${evaluation.localTimeHHMM}). Atiende al instante, con calidez y eficiencia.
- ${goalInstruction}
- Si el cliente pregunta algo que NO está en tus documentos oficiales, dile que lo dejas anotado para que un asesor le confirme al abrir y usa crm_action "seguimiento".
- NUNCA inventes precios, promociones, envíos gratis ni garantías para cerrar la venta.\n`;
}
