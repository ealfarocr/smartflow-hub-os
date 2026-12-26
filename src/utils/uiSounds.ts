/**
 * Micro-sonidos finos de interfaz para SmartFlow Hub OS.
 * Sintetizados al vuelo con Web Audio API (0 KB, sin CDNs, compatible con CSP).
 * Diseñados para sonar suaves, cálidos y discretos — estilo hardware moderno.
 */

export const UI_SOUND_MUTED_KEY = 'sf_ui_sound_muted';

export interface UiSoundOptions {
  /** Inyectable para unit tests sin AudioContext real. */
  audioContextFactory?: () => AudioContext | null;
  /** Permite forzar el estado de silencio en tests. */
  muted?: boolean;
}

let sharedCtx: AudioContext | null = null;

function defaultAudioContextFactory(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (sharedCtx && sharedCtx.state !== 'closed') return sharedCtx;
  const Ctx = (window as unknown as { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext }).AudioContext
    || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  sharedCtx = new Ctx();
  return sharedCtx;
}

export function isUiSoundMuted(): boolean {
  try {
    return typeof localStorage !== 'undefined' && localStorage.getItem(UI_SOUND_MUTED_KEY) === '1';
  } catch {
    return false;
  }
}

export function setUiSoundMuted(muted: boolean): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(UI_SOUND_MUTED_KEY, muted ? '1' : '0');
    }
  } catch {
    // ignorar si localStorage no está disponible
  }
}

function getReadyContext(options: UiSoundOptions): AudioContext | null {
  const muted = options.muted ?? isUiSoundMuted();
  if (muted) return null;
  const factory = options.audioContextFactory || defaultAudioContextFactory;
  const ctx = factory();
  if (!ctx) return null;
  if (ctx.state === 'suspended' && typeof ctx.resume === 'function') {
    ctx.resume().catch(() => {});
  }
  return ctx;
}

/**
 * Acorde holográfico de 3 capas al desplegar el Command Deck central (~180ms).
 * Filtro lowpass abriendo 1200Hz -> 3200Hz + cuerpo cálido + quinta cristalina + shimmer aéreo.
 */
export function playMenuOpenSound(options: UiSoundOptions = {}): boolean {
  try {
    const ctx = getReadyContext(options);
    if (!ctx) return false;
    const now = ctx.currentTime;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1200, now);
    if (typeof filter.frequency.exponentialRampToValueAtTime === 'function') {
      filter.frequency.exponentialRampToValueAtTime(3200, now + 0.14);
    }
    filter.connect(ctx.destination);

    // Capa 1: cuerpo cálido (triangle 196Hz)
    const osc1 = ctx.createOscillator();
    const g1 = ctx.createGain();
    osc1.type = 'triangle';
    osc1.frequency.setValueAtTime(196, now);
    g1.gain.setValueAtTime(0.0001, now);
    g1.gain.exponentialRampToValueAtTime(0.026, now + 0.015);
    g1.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
    osc1.connect(g1);
    g1.connect(filter);
    osc1.start(now);
    osc1.stop(now + 0.17);

    // Capa 2: quinta cristalina ascendente (523.25Hz -> 783.99Hz)
    const osc2 = ctx.createOscillator();
    const g2 = ctx.createGain();
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(523.25, now);
    osc2.frequency.exponentialRampToValueAtTime(783.99, now + 0.095);
    g2.gain.setValueAtTime(0.0001, now);
    g2.gain.exponentialRampToValueAtTime(0.055, now + 0.014);
    g2.gain.exponentialRampToValueAtTime(0.0001, now + 0.175);
    osc2.connect(g2);
    g2.connect(filter);
    osc2.start(now);
    osc2.stop(now + 0.185);

    // Capa 3: shimmer aéreo de cristal (1046.5Hz)
    const osc3 = ctx.createOscillator();
    const g3 = ctx.createGain();
    osc3.type = 'sine';
    osc3.frequency.setValueAtTime(1046.5, now + 0.025);
    g3.gain.setValueAtTime(0.0001, now + 0.025);
    g3.gain.exponentialRampToValueAtTime(0.022, now + 0.045);
    g3.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);
    osc3.connect(g3);
    g3.connect(filter);
    osc3.start(now + 0.025);
    osc3.stop(now + 0.19);

    return true;
  } catch {
    return false;
  }
}

/**
 * Impulso warp + timbre de aterrizaje cristalino al lanzar un módulo (~210ms).
 */
export function playModuleLaunchSound(options: UiSoundOptions = {}): boolean {
  try {
    const ctx = getReadyContext(options);
    if (!ctx) return false;
    const now = ctx.currentTime;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1000, now);
    if (typeof filter.frequency.exponentialRampToValueAtTime === 'function') {
      filter.frequency.exponentialRampToValueAtTime(2800, now + 0.13);
    }
    filter.connect(ctx.destination);

    // Barrido warp ascendente (280Hz -> 640Hz)
    const osc1 = ctx.createOscillator();
    const g1 = ctx.createGain();
    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(280, now);
    osc1.frequency.exponentialRampToValueAtTime(640, now + 0.13);
    g1.gain.setValueAtTime(0.0001, now);
    g1.gain.exponentialRampToValueAtTime(0.045, now + 0.015);
    g1.gain.exponentialRampToValueAtTime(0.0001, now + 0.19);
    osc1.connect(g1);
    g1.connect(filter);
    osc1.start(now);
    osc1.stop(now + 0.2);

    // Timbre cristalino de aterrizaje (880Hz)
    const osc2 = ctx.createOscillator();
    const g2 = ctx.createGain();
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(880, now + 0.04);
    g2.gain.setValueAtTime(0.0001, now + 0.04);
    g2.gain.exponentialRampToValueAtTime(0.032, now + 0.06);
    g2.gain.exponentialRampToValueAtTime(0.0001, now + 0.21);
    osc2.connect(g2);
    g2.connect(filter);
    osc2.start(now + 0.04);
    osc2.stop(now + 0.22);

    return true;
  } catch {
    return false;
  }
}

/**
 * Micro-clic cristalino al elegir una opción dentro del popup (~65ms).
 */
export function playMenuSelectSound(options: UiSoundOptions = {}): boolean {
  try {
    const ctx = getReadyContext(options);
    if (!ctx) return false;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(783.99, now);
    osc.frequency.exponentialRampToValueAtTime(1046.5, now + 0.045);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(0.045, now + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.075);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.08);
    return true;
  } catch {
    return false;
  }
}

/**
 * Caída sedosa y mínima al cerrar un popup (~55ms).
 */
export function playMenuCloseSound(options: UiSoundOptions = {}): boolean {
  try {
    const ctx = getReadyContext(options);
    if (!ctx) return false;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(440, now);
    osc.frequency.exponentialRampToValueAtTime(310, now + 0.055);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(0.03, now + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.065);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.07);
    return true;
  } catch {
    return false;
  }
}

/**
 * Acorde cristalino aireado al abrir paneles mayores (Copiloto Maestro, Auditoría, Ctrl+K, modales).
 * Dos notas ascendentes suaves (440Hz -> 659.25Hz) + armónico 880Hz (~130ms, ganancia baja).
 */
export function playPanelOpenSound(options: UiSoundOptions = {}): boolean {
  try {
    const ctx = getReadyContext(options);
    if (!ctx) return false;
    const now = ctx.currentTime;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(2400, now);
    filter.connect(ctx.destination);

    // Nota base ascendente (A4 -> E5)
    const osc1 = ctx.createOscillator();
    const g1 = ctx.createGain();
    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(440, now);
    osc1.frequency.exponentialRampToValueAtTime(659.25, now + 0.09);
    g1.gain.setValueAtTime(0.0001, now);
    g1.gain.exponentialRampToValueAtTime(0.05, now + 0.015);
    g1.gain.exponentialRampToValueAtTime(0.0001, now + 0.135);
    osc1.connect(g1);
    g1.connect(filter);
    osc1.start(now);
    osc1.stop(now + 0.145);

    // Shimmer sutil (A5 = 880Hz)
    const osc2 = ctx.createOscillator();
    const g2 = ctx.createGain();
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(880, now + 0.02);
    g2.gain.setValueAtTime(0.0001, now + 0.02);
    g2.gain.exponentialRampToValueAtTime(0.022, now + 0.036);
    g2.gain.exponentialRampToValueAtTime(0.0001, now + 0.145);
    osc2.connect(g2);
    g2.connect(filter);
    osc2.start(now + 0.02);
    osc2.stop(now + 0.155);

    return true;
  } catch {
    return false;
  }
}

/**
 * Pulso armónico cálido para acciones completadas / navegación rápida (~110ms).
 * Transición D5 (587.33Hz) -> A5 (880Hz).
 */
export function playSuccessPulseSound(options: UiSoundOptions = {}): boolean {
  try {
    const ctx = getReadyContext(options);
    if (!ctx) return false;
    const now = ctx.currentTime;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(2200, now);
    filter.connect(ctx.destination);

    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(587.33, now);
    osc.frequency.exponentialRampToValueAtTime(880, now + 0.065);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(0.04, now + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.115);
    osc.connect(g);
    g.connect(filter);
    osc.start(now);
    osc.stop(now + 0.125);

    return true;
  } catch {
    return false;
  }
}

let lastHoverTickAt = 0;

/**
 * Micro-tic sutil de cristal al recorrer enlaces editoriales (~35ms, ganancia 0.014).
 * Incluye cooldown interno de 75ms en producción (omitido cuando se inyecta factory en tests).
 */
export function playHoverTickSound(options: UiSoundOptions = {}): boolean {
  try {
    if (!options.audioContextFactory) {
      const ts = typeof performance !== 'undefined' ? performance.now() : Date.now();
      if (ts - lastHoverTickAt < 75) return false;
      lastHoverTickAt = ts;
    }
    const ctx = getReadyContext(options);
    if (!ctx) return false;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(980, now);
    osc.frequency.exponentialRampToValueAtTime(1180, now + 0.028);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(0.014, now + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.036);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.042);

    return true;
  } catch {
    return false;
  }
}
