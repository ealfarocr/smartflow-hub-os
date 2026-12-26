import { format, isToday, isYesterday } from 'date-fns';
import { es } from 'date-fns/locale';

const AVATAR_GRADIENTS = [
  'from-sky-400 to-blue-600 text-white',
  'from-emerald-400 to-teal-600 text-white',
  'from-violet-400 to-indigo-600 text-white',
  'from-amber-400 to-orange-500 text-white',
  'from-rose-400 to-pink-600 text-white',
  'from-cyan-400 to-sky-600 text-white',
  'from-indigo-400 to-blue-600 text-white',
  'from-teal-400 to-emerald-600 text-white',
] as const;

/**
 * Extrae 1 o 2 iniciales en mayúsculas de un nombre de contacto.
 * Si el nombre está vacío o solo tiene signos (ej. "."), devuelve "?".
 */
export function getContactInitials(name?: string | null): string {
  if (!name) return '?';
  const words = name
    .trim()
    .split(/\s+/)
    .map(w => w.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, ''))
    .filter(w => /[\p{L}\p{N}]/u.test(w));

  if (words.length === 0) return '?';
  if (words.length === 1) {
    return words[0].slice(0, 2).toUpperCase();
  }
  return `${words[0][0]}${words[1][0]}`.toUpperCase();
}

/**
 * Devuelve un gradiente Tailwind luminoso y determinista según la semilla
 * (nombre, teléfono o ID de conversación).
 */
export function getAvatarGradient(seed?: string | null): string {
  const input = (seed || 'smartflow').trim().toLowerCase();
  let hash = 0;
  for (let i = 0; i < input.length; i++) {
    hash = (hash * 31 + input.charCodeAt(i)) >>> 0;
  }
  return AVATAR_GRADIENTS[hash % AVATAR_GRADIENTS.length];
}

/**
 * Comprueba si dos timestamps ISO caen en el mismo día calendario local.
 */
export function isSameCalendarDay(isoA?: string | null, isoB?: string | null): boolean {
  if (!isoA || !isoB) return false;
  const a = new Date(isoA);
  const b = new Date(isoB);
  if (Number.isNaN(a.getTime()) || Number.isNaN(b.getTime())) return false;
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

/**
 * Etiqueta para el separador flotante de día entre mensajes del chat.
 */
export function formatDayDividerLabel(iso: string, now?: Date): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';

  if (now) {
    const ref = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const target = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
    const diffDays = Math.round((ref - target) / 86_400_000);
    if (diffDays === 0) return 'Hoy';
    if (diffDays === 1) return 'Ayer';
    return format(d, 'd MMM', { locale: es });
  }

  if (isToday(d)) return 'Hoy';
  if (isYesterday(d)) return 'Ayer';
  return format(d, 'd MMM', { locale: es });
}

/**
 * Traduce errores crudos conocidos de Meta a mensajes accionables en español.
 */
export function formatFriendlySendError(raw?: string | null): string {
  if (!raw) return '';
  if (/an unknown error has occurred|oauthexception|\bcode[:\s]*1\b/i.test(raw)) {
    return 'Meta rechazó el envío — revisá la cuenta o conexión';
  }
  return raw;
}
