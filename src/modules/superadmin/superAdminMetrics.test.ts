import { describe, expect, it } from 'vitest';
import { TenantRecord } from '@/types';
import { calculateSuperAdminMetrics, estimateTenantMrrUsd } from './superAdminMetrics';

const baseTenant = (overrides: Partial<TenantRecord>): TenantRecord => ({
  id: 't-1',
  name: 'Demo',
  tradeName: 'Demo',
  ownerEmail: 'demo@example.com',
  plan: 'starter',
  status: 'active',
  features: {
    hasCrm: true,
    hasQuotes: false,
    hasPackages: false,
    hasAgenda: false,
    hasIntegrations: false,
  },
  industry: 'servicios',
  createdAt: '2026-01-01T00:00:00.000Z',
  createdBy: 'system',
  ...overrides,
});

describe('superAdminMetrics', () => {
  it('estima MRR por tenant respetando el tope de $197', () => {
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

  it('suma MRR solo de negocios activos y clasifica salud WhatsApp', () => {
    const tenants = [
      baseTenant({
        id: 't-1',
        status: 'active',
        features: { hasCrm: true, hasQuotes: true, hasPackages: false, hasAgenda: false, hasIntegrations: true, hasMultiAgent: true },
      }),
      baseTenant({
        id: 't-2',
        status: 'pending',
        features: { hasCrm: true, hasQuotes: false, hasPackages: false, hasAgenda: false, hasIntegrations: true, hasMultiAgent: true },
      }),
      baseTenant({
        id: 't-3',
        status: 'suspended',
        features: { hasCrm: true, hasQuotes: false, hasPackages: false, hasAgenda: true, hasIntegrations: false },
      }),
    ];

    const metrics = calculateSuperAdminMetrics(
      tenants,
      {
        't-1': { displayPhoneNumber: '+50661139919', phoneNumberId: '1', isActive: true, verifiedName: 'Demo' },
        't-2': { displayPhoneNumber: null, phoneNumberId: '2', isActive: false, verifiedName: null },
        't-3': { displayPhoneNumber: null, phoneNumberId: null, isActive: false, verifiedName: null, error: 'Token inválido' },
      },
      false,
    );

    expect(metrics.totalTenants).toBe(3);
    expect(metrics.activeTenants).toBe(1);
    expect(metrics.pendingTenants).toBe(1);
    expect(metrics.suspendedTenants).toBe(1);
    expect(metrics.estimatedMrrUsd).toBe(84); // 69 (WA) + 15 (Quotes)
    expect(metrics.waConnected).toBe(1);
    expect(metrics.waPending).toBe(1);
    expect(metrics.waError).toBe(1);
  });

  it('marca estados como unknown cuando waLookupFailed es true', () => {
    const metrics = calculateSuperAdminMetrics([baseTenant({ id: 't-1' })], {}, true);
    expect(metrics.waUnknown).toBe(1);
    expect(metrics.waDisconnected).toBe(0);
  });
});
