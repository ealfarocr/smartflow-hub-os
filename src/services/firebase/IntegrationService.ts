import { getFunctions, httpsCallable } from 'firebase/functions';

export interface WhatsAppIntegration {
  id?: string;
  tenantId: string;
  provider: 'whatsapp';
  phoneNumberId: string;
  whatsappBusinessAccountId: string;
  wabaId?: string;
  appSecret?: string;
  verifyToken?: string;
  accessToken?: string;
  hasAccessToken?: boolean;
  hasAppSecret?: boolean;
  isActive: boolean;
  isAiAutomated?: boolean;
  displayPhoneNumber?: string | null;
  verifiedName?: string | null;
  connectionType?: 'api' | 'coexistent';
  coexistenceSync?: Record<string, any> | null;
  createdAt?: any;
  updatedAt?: any;
}

/** WABA ID de un doc de integrations, sin importar cuál de los dos campos tenga. */
export const getWabaId = (
  integration: Pick<WhatsAppIntegration, 'wabaId' | 'whatsappBusinessAccountId'> | null | undefined
): string => {
  if (!integration) return '';
  return integration.wabaId || integration.whatsappBusinessAccountId || '';
};

export interface MetaIntegration {
  id?: string;
  tenantId: string;
  provider: 'facebook' | 'instagram';
  platformId: string;
  accessToken?: string;
  hasAccessToken?: boolean;
  isActive: boolean;
  isAiAutomated?: boolean;
  createdAt?: any;
  updatedAt?: any;
}

export interface TenantIntegrationsStatus {
  whatsapp: WhatsAppIntegration | null;
  facebook: MetaIntegration | null;
  instagram: MetaIntegration | null;
}

const functions = getFunctions();

export const IntegrationService = {
  /**
   * Lee el estado sanitizado de WhatsApp, Facebook e Instagram del negocio
   * vía Cloud Function (sin exponer tokens ni abrir lectura directa de `integrations`).
   */
  getTenantIntegrationsStatus: async (tenantId: string): Promise<TenantIntegrationsStatus> => {
    const fn = httpsCallable<{ tenantId: string }, TenantIntegrationsStatus>(
      functions,
      'getTenantIntegrationsStatus'
    );
    const res = await fn({ tenantId });
    return res.data;
  },

  getWhatsAppConfig: async (tenantId: string): Promise<WhatsAppIntegration | null> => {
    const status = await IntegrationService.getTenantIntegrationsStatus(tenantId);
    return status.whatsapp;
  },

  saveWhatsAppConfig: async (
    tenantId: string,
    data: Omit<WhatsAppIntegration, 'tenantId' | 'provider' | 'id'>
  ) => {
    const fn = httpsCallable<Record<string, any>, { success: boolean }>(
      functions,
      'saveManualWhatsAppConfig'
    );
    const res = await fn({
      tenantId,
      phoneNumberId: data.phoneNumberId,
      wabaId: data.wabaId || data.whatsappBusinessAccountId,
      appSecret: data.appSecret || '',
      verifyToken: data.verifyToken || '',
      accessToken: data.accessToken || '',
      isActive: data.isActive,
      isAiAutomated: data.isAiAutomated,
    });
    return res.data;
  },

  getMetaConfig: async (
    tenantId: string,
    provider: 'facebook' | 'instagram'
  ): Promise<MetaIntegration | null> => {
    const status = await IntegrationService.getTenantIntegrationsStatus(tenantId);
    return provider === 'facebook' ? status.facebook : status.instagram;
  },

  saveMetaConfig: async (
    tenantId: string,
    provider: 'facebook' | 'instagram',
    data: Omit<MetaIntegration, 'tenantId' | 'provider' | 'id'>
  ) => {
    const fn = httpsCallable<Record<string, any>, { success: boolean; id: string }>(
      functions,
      'saveTenantMetaIntegration'
    );
    const res = await fn({
      tenantId,
      provider,
      platformId: data.platformId,
      accessToken: data.accessToken || '',
      isActive: data.isActive,
      isAiAutomated: data.isAiAutomated,
    });
    return res.data.id;
  },

  disconnectWhatsapp: async (
    tenantId: string
  ): Promise<{ success: boolean; disconnectedCount: number; clearedPhoneNumberIds: string[] }> => {
    const fn = httpsCallable<
      { tenantId: string },
      { success: boolean; disconnectedCount: number; clearedPhoneNumberIds: string[] }
    >(functions, 'disconnectTenantWhatsapp');
    const res = await fn({ tenantId });
    return res.data;
  },
};
