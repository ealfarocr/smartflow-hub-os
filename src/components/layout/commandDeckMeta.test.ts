import { describe, expect, it } from 'vitest';
import { getModuleMeta, getPillarMeta, MODULE_HUD_META, PILLAR_HUD_META } from './commandDeckMeta';

describe('commandDeckMeta', () => {
  it('devuelve metadata completa para todos los pilares del cockpit', () => {
    const keys = ['hubMaestro', 'atender', 'vender', 'agente', 'resultados', 'ajustes'];
    for (const key of keys) {
      expect(PILLAR_HUD_META[key]).toBeDefined();
      const meta = getPillarMeta(key);
      expect(meta.code.length).toBeGreaterThan(2);
      expect(meta.tagline.length).toBeGreaterThan(5);
      expect(meta.accentFrom).toMatch(/^#/);
      expect(meta.accentTo).toMatch(/^#/);
      expect(meta.glowColor.length).toBeGreaterThan(5);
    }
  });

  it('devuelve descripciones y acentos para todas las rutas registradas', () => {
    const expectedRoutes = [
      '/dashboard',
      '/super-admin',
      '/super-admin/agente-global',
      '/super-admin/tools',
      '/super-admin/marketing',
      '/admin-mail',
      '/academia',
      '/partners',
      '/tareas',
      '/conversaciones',
      '/multi-agent',
      '/agenda',
      '/crm',
      '/cotizaciones',
      '/catalogo',
      '/paquetes',
      '/pagos',
      '/ai-agent',
      '/auditoria',
      '/usuarios',
      '/configuracion',
      '/integraciones',
      '/tienda',
      '/suscripcion',
    ];
    for (const href of expectedRoutes) {
      expect(MODULE_HUD_META[href]).toBeDefined();
      const meta = getModuleMeta(href);
      expect(meta.description.length).toBeGreaterThan(5);
      expect(meta.accent).toMatch(/^#/);
    }
  });

  it('devuelve fallbacks seguros para pilares y rutas desconocidas', () => {
    const unknownPillar = getPillarMeta('pilar-inexistente');
    expect(unknownPillar.code).toBe('SYS-00');
    expect(unknownPillar.tagline.length).toBeGreaterThan(0);

    const unknownModule = getModuleMeta('/ruta-inexistente');
    expect(unknownModule.description.length).toBeGreaterThan(0);
    expect(unknownModule.accent).toMatch(/^#/);
  });
});
