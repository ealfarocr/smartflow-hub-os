import { describe, it, expect } from 'vitest';
import {
  evaluateGuardMode,
  buildGuardModePromptBlock,
  BusinessGuardSchedule,
} from './businessSchedule';

const BASE_SCHEDULE: BusinessGuardSchedule = {
  enabled: true,
  timeZone: 'America/Costa_Rica', // UTC-6
  autoTakeoverWhenNoAdvisors: true,
  holidays: ['2026-12-25'],
  afterHoursGoal: 'close_or_schedule',
  days: {
    mon: { enabled: true, open: '08:00', close: '18:00' },
    tue: { enabled: true, open: '08:00', close: '18:00' },
    wed: { enabled: true, open: '08:00', close: '18:00' },
    thu: { enabled: true, open: '08:00', close: '18:00' },
    fri: { enabled: true, open: '08:00', close: '18:00' },
    sat: { enabled: true, open: '08:00', close: '13:00' },
    sun: { enabled: false, open: '08:00', close: '12:00' },
  },
};

describe('businessSchedule', () => {
  it('apagado si enabled=false', () => {
    const res = evaluateGuardMode({ ...BASE_SCHEDULE, enabled: false }, new Date('2026-12-27T16:00:00Z'), 0);
    expect(res.isGuardModeActive).toBe(false);
    expect(res.reason).toBe('disabled');
  });

  it('activa en día feriado aunque sea horario hábil', () => {
    // 2026-12-25 10:00 CR = 16:00 UTC
    const res = evaluateGuardMode(BASE_SCHEDULE, new Date('2026-12-25T16:00:00Z'), 2);
    expect(res.isGuardModeActive).toBe(true);
    expect(res.isHoliday).toBe(true);
    expect(res.reason).toBe('holiday');
  });

  it('activa sábado después de la 1pm', () => {
    // Sábado 2026-12-26 14:30 CR = 20:30 UTC
    const res = evaluateGuardMode(BASE_SCHEDULE, new Date('2026-12-26T20:30:00Z'), 2);
    expect(res.isGuardModeActive).toBe(true);
    expect(res.reason).toBe('outside_hours');
  });

  it('activa domingo todo el día', () => {
    // Domingo 2026-12-27 10:00 CR = 16:00 UTC
    const res = evaluateGuardMode(BASE_SCHEDULE, new Date('2026-12-27T16:00:00Z'), 2);
    expect(res.isGuardModeActive).toBe(true);
    expect(res.reason).toBe('outside_hours');
  });

  it('no activa en lunes laboral si hay asesores trabajando', () => {
    // Lunes 2026-12-28 10:00 CR = 16:00 UTC
    const res = evaluateGuardMode(BASE_SCHEDULE, new Date('2026-12-28T16:00:00Z'), 1);
    expect(res.isGuardModeActive).toBe(false);
    expect(res.reason).toBe('open_hours');
  });

  it('activa en lunes laboral si 0 asesores están en turno y autoTakeoverWhenNoAdvisors=true', () => {
    const res = evaluateGuardMode(BASE_SCHEDULE, new Date('2026-12-28T16:00:00Z'), 0);
    expect(res.isGuardModeActive).toBe(true);
    expect(res.reason).toBe('no_advisors_on_shift');
  });

  it('genera bloque de prompt en modo guardia', () => {
    const ev = evaluateGuardMode(BASE_SCHEDULE, new Date('2026-12-27T16:00:00Z'), 0);
    const block = buildGuardModePromptBlock(ev, BASE_SCHEDULE);
    expect(block).toContain('MODO GUARDIA ACTIVO');
    expect(block).toContain('NUNCA inventes precios');
  });
});
