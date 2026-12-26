import { describe, expect, it } from 'vitest';
import { sanitizeIntegrationForClient, shouldReleasePhoneLock } from './tenantIntegrations';

describe('tenantIntegrations', () => {
  it('elimina accessToken, appSecret y verifyToken de WhatsApp', () => {
    const safe = sanitizeIntegrationForClient('int-1', {
      tenantId: 't-1',
      provider: 'whatsapp',
      isActive: true,
      isAiAutomated: false,
      phoneNumberId: '123456',
      wabaId: '987654',
      displayPhoneNumber: '+506 7229 2718',
      verifiedName: 'Usaditos',
      connectionType: 'coexistent',
      accessToken: 'EAAG_SECRET_TOKEN',
      appSecret: 'SUPER_SECRET',
      verifyToken: 'VERIFY_123',
    });

    expect(safe).toMatchObject({
      id: 'int-1',
      tenantId: 't-1',
      provider: 'whatsapp',
      isActive: true,
      isAiAutomated: false,
      phoneNumberId: '123456',
      wabaId: '987654',
      whatsappBusinessAccountId: '987654',
      displayPhoneNumber: '+506 7229 2718',
      verifiedName: 'Usaditos',
      connectionType: 'coexistent',
      hasAccessToken: true,
      hasAppSecret: true,
    });
    expect(safe && 'accessToken' in safe).toBe(false);
    expect(safe && 'appSecret' in safe).toBe(false);
    expect(safe && 'verifyToken' in safe).toBe(false);
  });

  it('sanitiza integraciones de Facebook e Instagram', () => {
    const fb = sanitizeIntegrationForClient('int-fb', {
      tenantId: 't-2',
      provider: 'facebook',
      platformId: '999888',
      isActive: true,
      accessToken: 'PAGE_SECRET',
    });
    expect(fb).toMatchObject({
      id: 'int-fb',
      provider: 'facebook',
      platformId: '999888',
      hasAccessToken: true,
      hasAppSecret: false,
    });
    expect(fb && 'accessToken' in fb).toBe(false);
  });

  it('devuelve null para proveedores desconocidos o vacíos', () => {
    expect(sanitizeIntegrationForClient('x', { provider: 'unknown' })).toBeNull();
    expect(sanitizeIntegrationForClient('x', null)).toBeNull();
  });

  it('shouldReleasePhoneLock solo libera locks pertenecientes al mismo tenant', () => {
    expect(shouldReleasePhoneLock({ tenantId: 't-1', isActive: true }, 't-1')).toBe(true);
    expect(shouldReleasePhoneLock({ tenantId: 't-2', isActive: true }, 't-1')).toBe(false);
    expect(shouldReleasePhoneLock(null, 't-1')).toBe(false);
    expect(shouldReleasePhoneLock(undefined, 't-1')).toBe(false);
  });
});
