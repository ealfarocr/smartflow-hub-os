import { describe, it, expect } from 'vitest';
import {
  formatDayDividerLabel,
  formatFriendlySendError,
  getAvatarGradient,
  getContactInitials,
  isSameCalendarDay,
} from './inboxUiHelpers';

describe('getContactInitials', () => {
  it('extrae iniciales de nombres simples, compuestos y casos borde', () => {
    expect(getContactInitials('Negocios en Linea')).toBe('NE');
    expect(getContactInitials('Aida')).toBe('AI');
    expect(getContactInitials('.')).toBe('?');
    expect(getContactInitials('')).toBe('?');
    expect(getContactInitials(null)).toBe('?');
    expect(getContactInitials('  Elizabeht Zepeda ')).toBe('EZ');
  });
});

describe('getAvatarGradient', () => {
  it('es determinista y devuelve clases de gradiente Tailwind', () => {
    const a = getAvatarGradient('Negocios en Linea');
    const b = getAvatarGradient('Negocios en Linea');
    expect(a).toBe(b);
    expect(a).toContain('from-');
    expect(a).toContain('to-');
    expect(a).toContain('text-white');
  });
});

describe('isSameCalendarDay y formatDayDividerLabel', () => {
  it('detecta el mismo día calendario de forma segura', () => {
    expect(isSameCalendarDay('2026-12-26T08:00:00', '2026-12-26T23:30:00')).toBe(true);
    expect(isSameCalendarDay('2026-12-25T23:59:00', '2026-12-26T00:01:00')).toBe(false);
    expect(isSameCalendarDay(null, '2026-12-26T00:01:00')).toBe(false);
    expect(isSameCalendarDay('fecha-invalida', '2026-12-26T00:01:00')).toBe(false);
  });

  it('formatea Hoy, Ayer y fechas anteriores en español', () => {
    const now = new Date('2026-12-26T12:00:00');
    expect(formatDayDividerLabel('2026-12-26T08:15:00', now)).toBe('Hoy');
    expect(formatDayDividerLabel('2026-12-25T19:40:00', now)).toBe('Ayer');
    expect(formatDayDividerLabel('2026-11-30T11:18:00', now).toLowerCase()).toContain('30 nov');
    expect(formatDayDividerLabel('invalida', now)).toBe('');
  });
});

describe('formatFriendlySendError', () => {
  it('traduce el error crudo de Meta y preserva mensajes en español', () => {
    expect(formatFriendlySendError('An unknown error has occurred.')).toBe(
      'Meta rechazó el envío — revisá la cuenta o conexión'
    );
    expect(formatFriendlySendError('OAuthException code: 1')).toBe(
      'Meta rechazó el envío — revisá la cuenta o conexión'
    );
    expect(formatFriendlySendError('Número no válido para WhatsApp')).toBe(
      'Número no válido para WhatsApp'
    );
    expect(formatFriendlySendError('')).toBe('');
  });
});
