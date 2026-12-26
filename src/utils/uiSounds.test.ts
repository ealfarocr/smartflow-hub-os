import { describe, expect, it, vi } from 'vitest';
import {
  playHoverTickSound,
  playMenuCloseSound,
  playMenuOpenSound,
  playMenuSelectSound,
  playModuleLaunchSound,
  playPanelOpenSound,
  playSuccessPulseSound,
} from './uiSounds';

function createMockAudioContext() {
  const start = vi.fn();
  const stop = vi.fn();
  const connect = vi.fn();
  const setValueAtTime = vi.fn();
  const exponentialRampToValueAtTime = vi.fn();

  const ctx = {
    state: 'running',
    currentTime: 0,
    destination: {},
    resume: vi.fn().mockResolvedValue(undefined),
    createOscillator: vi.fn(() => ({
      type: 'sine',
      frequency: { setValueAtTime, exponentialRampToValueAtTime },
      connect,
      start,
      stop,
    })),
    createGain: vi.fn(() => ({
      gain: { setValueAtTime, exponentialRampToValueAtTime },
      connect,
    })),
    createBiquadFilter: vi.fn(() => ({
      type: 'lowpass',
      frequency: { setValueAtTime, exponentialRampToValueAtTime },
      connect,
    })),
  } as unknown as AudioContext;

  return { ctx, start, stop };
}

describe('uiSounds', () => {
  it('reproduce acorde holográfico de apertura con tres capas armónicas', () => {
    const { ctx, start } = createMockAudioContext();
    expect(playMenuOpenSound({ audioContextFactory: () => ctx, muted: false })).toBe(true);
    expect(start).toHaveBeenCalledTimes(3);
  });

  it('reproduce impulso warp al lanzar un módulo y respeta modo silencio', () => {
    const { ctx, start } = createMockAudioContext();
    expect(playModuleLaunchSound({ audioContextFactory: () => ctx, muted: false })).toBe(true);
    expect(start).toHaveBeenCalledTimes(2);
    expect(playModuleLaunchSound({ audioContextFactory: () => ctx, muted: true })).toBe(false);
    expect(playModuleLaunchSound({ audioContextFactory: () => null, muted: false })).toBe(false);
  });

  it('reproduce micro-clic de selección y caída de cierre', () => {
    const { ctx, start } = createMockAudioContext();
    expect(playMenuSelectSound({ audioContextFactory: () => ctx, muted: false })).toBe(true);
    expect(playMenuCloseSound({ audioContextFactory: () => ctx, muted: false })).toBe(true);
    expect(start).toHaveBeenCalledTimes(2);
  });

  it('respeta modo silenciado y ausencia de AudioContext sin lanzar errores', () => {
    const { ctx, start } = createMockAudioContext();
    expect(playMenuOpenSound({ audioContextFactory: () => ctx, muted: true })).toBe(false);
    expect(playMenuSelectSound({ audioContextFactory: () => ctx, muted: true })).toBe(false);
    expect(playMenuCloseSound({ audioContextFactory: () => ctx, muted: true })).toBe(false);
    expect(start).not.toHaveBeenCalled();

    expect(playMenuOpenSound({ audioContextFactory: () => null, muted: false })).toBe(false);
  });

  it('reproduce acorde cristalino de panel y pulso de éxito', () => {
    const { ctx, start } = createMockAudioContext();
    expect(playPanelOpenSound({ audioContextFactory: () => ctx, muted: false })).toBe(true);
    expect(playSuccessPulseSound({ audioContextFactory: () => ctx, muted: false })).toBe(true);
    expect(start).toHaveBeenCalledTimes(3);

    expect(playPanelOpenSound({ audioContextFactory: () => ctx, muted: true })).toBe(false);
    expect(playSuccessPulseSound({ audioContextFactory: () => ctx, muted: true })).toBe(false);
  });

  it('reproduce micro-tic sutil al recorrer enlaces y respeta silencio', () => {
    const { ctx, start } = createMockAudioContext();
    expect(playHoverTickSound({ audioContextFactory: () => ctx, muted: false })).toBe(true);
    expect(start).toHaveBeenCalledTimes(1);

    expect(playHoverTickSound({ audioContextFactory: () => ctx, muted: true })).toBe(false);
    expect(playHoverTickSound({ audioContextFactory: () => null, muted: false })).toBe(false);
  });
});
