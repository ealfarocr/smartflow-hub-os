import { TenantFeatures, TenantRecord } from '@/types';
import { WhatsappNumberInfo } from '@/services/firebase/SuperAdminService';
import { CHECKOUT_TOOLS, PRICE_CAP_USD } from '@/modules/auth/checkoutPricing';
import { deriveStatusFromSuperAdminEntry } from '@/utils/whatsappStatus';

export function estimateTenantMrrUsd(features?: Partial<TenantFeatures> | null): number {
  if (!features) return 0;
  let total = 0;
  for (const tool of CHECKOUT_TOOLS) {
    if ((features as Record<string, unknown>)[tool.key] === true) {
      total += tool.price;
    }
  }
  return Math.min(total, PRICE_CAP_USD);
}

export interface SuperAdminMetrics {
  totalTenants: number;
  activeTenants: number;
  pendingTenants: number;
  suspendedTenants: number;
  estimatedMrrUsd: number;
  waConnected: number;
  waPending: number;
  waError: number;
  waDisconnected: number;
  waUnknown: number;
}

export function calculateSuperAdminMetrics(
  tenants: TenantRecord[],
  waNumbers: Record<string, WhatsappNumberInfo>,
  waLookupFailed: boolean,
): SuperAdminMetrics {
  let activeTenants = 0;
  let pendingTenants = 0;
  let suspendedTenants = 0;
  let estimatedMrrUsd = 0;
  let waConnected = 0;
  let waPending = 0;
  let waError = 0;
  let waDisconnected = 0;
  let waUnknown = 0;

  for (const tenant of tenants) {
    if (tenant.status === 'active') {
      activeTenants += 1;
      estimatedMrrUsd += estimateTenantMrrUsd(tenant.features);
    } else if (tenant.status === 'suspended') {
      suspendedTenants += 1;
    } else {
      pendingTenants += 1;
    }

    const waState = deriveStatusFromSuperAdminEntry(waNumbers[tenant.id], waLookupFailed);
    if (waState === 'CONNECTED') waConnected += 1;
    else if (waState === 'PENDING') waPending += 1;
    else if (waState === 'ERROR') waError += 1;
    else if (waState === 'UNKNOWN') waUnknown += 1;
    else waDisconnected += 1;
  }

  return {
    totalTenants: tenants.length,
    activeTenants,
    pendingTenants,
    suspendedTenants,
    estimatedMrrUsd,
    waConnected,
    waPending,
    waError,
    waDisconnected,
    waUnknown,
  };
}
