import { describe, it, expect } from 'vitest';
import { primaryActionMeta, accessStateLabel, hasResolvedAccess, hasDirectEmailAccess } from './accessActions';

describe('La acción principal se muestra en lenguaje de negocio', () => {
  it('todas las claves del backend tienen una etiqueta clara', () => {
    const keys = ['generate', 'copy', 'reactivate', 'reactivate-and-generate', 'review'] as const;
    keys.forEach((k) => {
      const meta = primaryActionMeta(k);
      expect(meta.label.length).toBeGreaterThan(0);
      expect(meta.hint.length).toBeGreaterThan(0);
    });
  });

  it('el estado muerto reportado ahora ofrece "Generar acceso"', () => {
    expect(primaryActionMeta('generate').label).toBe('Generar acceso');
  });

  it('al suspendido sin acceso se le ofrece reactivar Y generar en un solo paso', () => {
    expect(primaryActionMeta('reactivate-and-generate').label).toBe('Reactivar y generar acceso');
  });

  it('una clave desconocida del backend no rompe la UI: cae en "Revisar ficha"', () => {
    // @ts-expect-error — a propósito: simula un backend más nuevo que la UI
    expect(primaryActionMeta('algo-que-no-existe-todavia').label).toBe('Revisar ficha');
  });
});

describe('Los estados se nombran sin jerga técnica', () => {
  const cases: [string, string][] = [
    ['no-access', 'Sin acceso'],
    ['pending-first-login', 'Acceso listo, sin usar'],
    ['active-with-access', 'Acceso activo'],
    ['active-without-access', 'Activo, sin acceso'],
    ['suspended', 'Desactivado'],
  ];

  cases.forEach(([state, label]) => {
    it(`${state} -> "${label}"`, () => {
      expect(accessStateLabel(state)).toBe(label);
    });
  });

  it('ninguna etiqueta filtra términos internos (membership, PIN hash, credential, prepared, draft)', () => {
    const all = [...cases.map(([s]) => accessStateLabel(s)), accessStateLabel(undefined)];
    all.forEach((label) => {
      expect(label.toLowerCase()).not.toMatch(/membership|credential|hash|prepared|draft|pending/);
    });
  });

  it('un estado desconocido se muestra como "Por revisar", nunca vacío', () => {
    expect(accessStateLabel(undefined)).toBe('Por revisar');
    expect(accessStateLabel('lo-que-sea')).toBe('Por revisar');
  });
});

describe('Mientras el estado real no llegó, la fila no ofrece acciones de acceso', () => {
  it('undefined no cuenta como resuelto', () => {
    expect(hasResolvedAccess(undefined)).toBe(false);
  });

  it('una entrada del backend sí cuenta como resuelta', () => {
    expect(hasResolvedAccess({
      state: 'active-with-access',
      primaryAction: 'copy',
      canRegenerate: true,
      hasPinAccess: true,
      loginHandle: 'eduardopruebas',
    })).toBe(true);
  });
});

describe('Usuarios activos con correo real (sin PIN)', () => {
  it('detecta acceso directo por correo solo cuando está activo, tiene userId y correo real', () => {
    expect(hasDirectEmailAccess({
      status: 'active',
      userId: 'uid-owner',
      email: 'owner@negocio.com',
    })).toBe(true);

    expect(hasDirectEmailAccess({
      status: 'active',
      userId: 'uid-vendor',
      email: 'vendedor.m1@t-1.usuarios.smartflow.internal',
    })).toBe(false);

    expect(hasDirectEmailAccess({
      status: 'active',
      userId: 'uid-no-email',
      email: '   ',
    })).toBe(false);

    expect(hasDirectEmailAccess({
      status: 'active',
      userId: null,
      email: 'owner@negocio.com',
    })).toBe(false);

    for (const status of ['pending', 'draft', 'prepared', 'suspended'] as const) {
      expect(hasDirectEmailAccess({
        status,
        userId: 'uid-1',
        email: 'owner@negocio.com',
      })).toBe(false);
    }
  });

  it('muestra "Acceso activo (Correo)" o "Acceso activo (Google)" para active-without-access con correo real', () => {
    expect(accessStateLabel('active-without-access', { hasDirectEmail: true }))
      .toBe('Acceso activo (Correo)');
    expect(accessStateLabel('active-without-access', { hasDirectEmail: true, authProvider: 'google.com' }))
      .toBe('Acceso activo (Google)');
    expect(accessStateLabel('active-without-access', { hasDirectEmail: false }))
      .toBe('Activo, sin acceso');
  });

  it('ofrece "Agregar PIN" neutral para usuarios con correo real y mantiene "Generar acceso" primario sin él', () => {
    const directMeta = primaryActionMeta('generate', { hasDirectEmail: true });
    expect(directMeta.label).toBe('Agregar PIN');
    expect(directMeta.tone).toBe('neutral');

    const vendorMeta = primaryActionMeta('generate', { hasDirectEmail: false });
    expect(vendorMeta.label).toBe('Generar acceso');
    expect(vendorMeta.tone).toBe('primary');
  });
});
