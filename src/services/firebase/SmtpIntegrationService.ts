import { doc, getDoc } from 'firebase/firestore';
import { getFunctions, httpsCallable } from 'firebase/functions';
import { db } from '@/lib/firebase';

export interface TenantSmtpConfig {
  enabled: boolean;
  host: string;
  port: number;
  secure: boolean;
  username: string;
  fromName: string;
  fromEmail: string;
  replyTo?: string;
  hasPassword?: boolean;
  verifiedAt?: any;
  lastTestAt?: any;
  lastTestTo?: string;
}

export interface SaveTenantSmtpPayload {
  tenantId: string;
  host: string;
  port: number;
  secure: boolean;
  username: string;
  password: string;
  fromName: string;
  fromEmail: string;
  replyTo?: string;
}

const functions = getFunctions();

export const SmtpIntegrationService = {
  getSmtpConfig: async (tenantId: string): Promise<TenantSmtpConfig | null> => {
    const snap = await getDoc(doc(db, 'settings', tenantId));
    if (!snap.exists()) return null;
    const cfg = snap.data()?.smtpConfig;
    return cfg ? (cfg as TenantSmtpConfig) : null;
  },

  saveSmtpConfig: async (payload: SaveTenantSmtpPayload) => {
    const fn = httpsCallable<SaveTenantSmtpPayload, { success: boolean; host: string; port: number; fromEmail: string }>(
      functions,
      'saveTenantSmtpConfig'
    );
    const res = await fn(payload);
    return res.data;
  },

  testSmtpConfig: async (tenantId: string, to?: string) => {
    const fn = httpsCallable<{ tenantId: string; to?: string }, { success: boolean; to: string; messageId: string | null }>(
      functions,
      'testTenantSmtpConfig'
    );
    const res = await fn({ tenantId, to });
    return res.data;
  },

  disconnectSmtpConfig: async (tenantId: string) => {
    const fn = httpsCallable<{ tenantId: string }, { success: boolean }>(
      functions,
      'disconnectTenantSmtpConfig'
    );
    const res = await fn({ tenantId });
    return res.data;
  },

  getPlatformSmtpConfig: async (): Promise<TenantSmtpConfig | null> => {
    const snap = await getDoc(doc(db, 'settings', '__platform__'));
    if (!snap.exists()) return null;
    const cfg = snap.data()?.smtpConfig;
    return cfg ? (cfg as TenantSmtpConfig) : null;
  },

  savePlatformSmtpConfig: async (payload: Omit<SaveTenantSmtpPayload, 'tenantId'>) => {
    const fn = httpsCallable<
      Omit<SaveTenantSmtpPayload, 'tenantId'>,
      { success: boolean; host: string; port: number; fromEmail: string }
    >(functions, 'savePlatformSmtpConfig');
    const res = await fn(payload);
    return res.data;
  },

  testPlatformSmtpConfig: async (to?: string, from?: string) => {
    const fn = httpsCallable<
      { to?: string; from?: string },
      { success: boolean; to: string; messageId: string | null }
    >(functions, 'testPlatformSmtpConfig');
    const res = await fn({ to, from });
    return res.data;
  },

  disconnectPlatformSmtpConfig: async () => {
    const fn = httpsCallable<Record<string, never>, { success: boolean }>(
      functions,
      'disconnectPlatformSmtpConfig'
    );
    const res = await fn({});
    return res.data;
  },
};
