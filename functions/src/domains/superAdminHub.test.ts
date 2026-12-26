import { describe, expect, it } from 'vitest';
import {
  buildSuperAdminSnapshot,
  estimateTenantMrrUsd,
  validateTenantUpdatePayload,
} from './superAdminHub';

describe('superAdminHub', () => {
  describe('validateTenantUpdatePayload', () => {
    it('acepta payload válido y filtra claves desconocidas en features', () => {
      const res = validateTenantUpdatePayload({
        tenantId: 't-123',
        plan: 'pro',
        features: {
          hasCrm: true,
          hasAiAgent: 1,
          hasQuotes: false,
          claveDesconocida: true,
        },
        branding: {
          primaryColor: '#1877F2',
          logoUrl: 'https://example.com/logo.png',
        },
      });

      expect(res).toEqual({
        tenantId: 't-123',
        plan: 'pro',
        features: {
          hasCrm: true,
          hasAiAgent: true,
          hasQuotes: false,
        },
        branding: {
          primaryColor: '#1877F2',
          logoUrl: 'https://example.com/logo.png',
        },
      });
    });

    it('rechaza tenantId vacío o con barras', () => {
      expect(() =>
        validateTenantUpdatePayload({ tenantId: '', plan: 'starter', features: {} }),
      ).toThrow();
      expect(() =>
        validateTenantUpdatePayload({ tenantId: 'a/b', plan: 'starter', features: {} }),
      ).toThrow();
    });

    it('rechaza plan inválido', () => {
      expect(() =>
        validateTenantUpdatePayload({ tenantId: 't-1', plan: 'platinum', features: {} }),
      ).toThrow();
    });
  });

  describe('estimateTenantMrrUsd', () => {
    it('suma herramientas pagas y respeta tope de $197', () => {
      expect(estimateTenantMrrUsd({ hasMultiAgent: true, hasAiAgent: true })).toBe(118);
      expect(
        estimateTenantMrrUsd({
          hasMultiAgent: true,
          hasAiAgent: true,
          hasQualityAuditor: true,
          hasPaymentLinks: true,
          hasQuotes: true,
          hasCatalog: true,
          hasAgenda: true,
        }),
      ).toBe(197);
    });
  });

  describe('buildSuperAdminSnapshot', () => {
    it('calcula conteos de estado, MRR de activos, salud WA y alertas sanitizadas', () => {
      const snapshot = buildSuperAdminSnapshot(
        [
          {
            id: 't-1',
            name: 'Clínica Sol',
            plan: 'pro',
            status: 'active',
            features: { hasCrm: true, hasMultiAgent: true, hasAiAgent: true },
          },
          {
            id: 't-2',
            name: 'Boutique Luna',
            plan: 'starter',
            status: 'pending',
            features: { hasCrm: true, hasMultiAgent: true },
          },
          {
            id: 't-3',
            name: 'Taller Norte',
            plan: 'starter',
            status: 'suspended',
            features: { hasCrm: true, hasQuotes: true },
          },
        ],
        [
          { tenantId: 't-1', provider: 'whatsapp', isActive: true, phoneNumberId: '12345' },
          { tenantId: 't-2', provider: 'whatsapp', isActive: false, phoneNumberId: '67890' },
        ],
        [
          {
            action: 'superadmin_tenant_update',
            actorEmail: 'admin@smartflow.com',
            tenantId: 't-1',
            createdAt: '2026-12-24T12:00:00.000Z',
          },
        ],
      );

      expect(snapshot.totalTenants).toBe(3);
      expect(snapshot.activeTenants).toBe(1);
      expect(snapshot.pendingTenants).toBe(1);
      expect(snapshot.suspendedTenants).toBe(1);
      expect(snapshot.estimatedMrrUsd).toBe(118);
      expect(snapshot.whatsappSummary.connected).toBe(1);
      expect(snapshot.whatsappSummary.inactive).toBe(1);
      expect(snapshot.whatsappSummary.missing).toBe(1);
      expect(snapshot.whatsappSummary.withoutWhatsapp).toEqual([
        'Boutique Luna (inactivo)',
        'Taller Norte (sin conectar)',
      ]);
      expect(snapshot.recentAlerts).toHaveLength(1);
      expect(snapshot.recentAlerts[0].action).toBe('superadmin_tenant_update');
    });
  });
});
