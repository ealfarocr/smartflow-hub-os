import { describe, expect, it } from 'vitest';
import {
  buildEmbeddedSignupExtras,
  isValidFacebookOrigin,
  parseEmbeddedSignupMessage,
} from './facebookSdk';

describe('facebookSdk helpers', () => {
  describe('buildEmbeddedSignupExtras', () => {
    it('configura featureType whatsapp_business_app_onboarding para coexistencia', () => {
      expect(buildEmbeddedSignupExtras('coexistent')).toEqual({
        setup: {},
        featureType: 'whatsapp_business_app_onboarding',
        sessionInfoVersion: '3',
      });
    });

    it('omite featureType para modo API estándar', () => {
      const extras = buildEmbeddedSignupExtras('api');
      expect(extras).toEqual({
        setup: {},
        sessionInfoVersion: '3',
      });
      expect('featureType' in extras).toBe(false);
    });
  });

  describe('parseEmbeddedSignupMessage', () => {
    it('detecta FINISH_WHATSAPP_BUSINESS_APP_ONBOARDING como coexistent', () => {
      const payload = JSON.stringify({
        type: 'WA_EMBEDDED_SIGNUP',
        event: 'FINISH_WHATSAPP_BUSINESS_APP_ONBOARDING',
        data: {
          waba_id: '123456',
          phone_number_id: '987654',
        },
      });

      expect(parseEmbeddedSignupMessage(payload, 'api')).toEqual({
        wabaId: '123456',
        phoneNumberId: '987654',
        resolvedConnectionType: 'coexistent',
      });
    });

    it('detecta FINISH como api', () => {
      const payload = JSON.stringify({
        type: 'WA_EMBEDDED_SIGNUP',
        event: 'FINISH',
        data: {
          waba_id: '123456',
          phone_number_id: '987654',
        },
      });

      expect(parseEmbeddedSignupMessage(payload, 'coexistent')).toEqual({
        wabaId: '123456',
        phoneNumberId: '987654',
        resolvedConnectionType: 'api',
      });
    });

    it('devuelve null para JSON inválido o mensajes de otro tipo', () => {
      expect(parseEmbeddedSignupMessage('no-es-json', 'coexistent')).toBeNull();
      expect(
        parseEmbeddedSignupMessage(
          JSON.stringify({ type: 'OTHER_EVENT', data: { waba_id: '1', phone_number_id: '2' } }),
          'coexistent'
        )
      ).toBeNull();
    });
  });

  describe('isValidFacebookOrigin', () => {
    it('acepta dominios oficiales de facebook.com', () => {
      expect(isValidFacebookOrigin('https://www.facebook.com')).toBe(true);
      expect(isValidFacebookOrigin('https://facebook.com')).toBe(true);
    });

    it('rechaza dominios suplantados', () => {
      expect(isValidFacebookOrigin('https://evilfacebook.com')).toBe(false);
      expect(isValidFacebookOrigin('https://facebook.com.evil.com')).toBe(false);
    });
  });
});
