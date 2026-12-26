import { describe, expect, it, vi } from 'vitest';
import {
  PLATFORM_SMTP_DOC_ID,
  isBlockedSmtpHost,
  resolveSenderForSameDomain,
  sendPlatformEmail,
  sendTenantEmail,
  validateSmtpConfigInput,
} from './tenantSmtp';

function createMockDb(docs: Record<string, Record<string, any> | undefined>) {
  return {
    collection: (col: string) => ({
      doc: (id: string) => ({
        get: async () => {
          const data = docs[`${col}/${id}`];
          return {
            exists: Boolean(data),
            data: () => data,
          };
        },
      }),
    }),
  } as any;
}

describe('tenantSmtp', () => {
  describe('isBlockedSmtpHost', () => {
    it('bloquea localhost, IPs privadas y metadata de GCP', () => {
      expect(isBlockedSmtpHost('localhost')).toBe(true);
      expect(isBlockedSmtpHost('127.0.0.1')).toBe(true);
      expect(isBlockedSmtpHost('169.254.169.254')).toBe(true);
      expect(isBlockedSmtpHost('10.0.0.5')).toBe(true);
      expect(isBlockedSmtpHost('172.16.0.10')).toBe(true);
      expect(isBlockedSmtpHost('192.168.1.20')).toBe(true);
      expect(isBlockedSmtpHost('metadata.google.internal')).toBe(true);
      expect(isBlockedSmtpHost('mail.miempresa.com')).toBe(false);
    });
  });

  describe('validateSmtpConfigInput', () => {
    it('acepta un servidor VPS propio con puerto 465 o 587', () => {
      const res = validateSmtpConfigInput(
        {
          host: 'mail.miempresa.com',
          port: 465,
          username: 'ventas@miempresa.com',
          password: 'secret-password',
          fromEmail: 'ventas@miempresa.com',
          fromName: 'Ventas Mi Empresa',
          replyTo: 'soporte@miempresa.com',
        },
        { requirePassword: true }
      );

      expect(res.valid).toBe(true);
      expect(res.value).toEqual({
        host: 'mail.miempresa.com',
        port: 465,
        secure: true,
        username: 'ventas@miempresa.com',
        password: 'secret-password',
        fromEmail: 'ventas@miempresa.com',
        fromName: 'Ventas Mi Empresa',
        replyTo: 'soporte@miempresa.com',
      });
    });

    it('rechaza hosts privados/SSRF y puertos no SMTP', () => {
      const ssrf = validateSmtpConfigInput(
        {
          host: '169.254.169.254',
          port: 587,
          username: 'u',
          password: 'p',
          fromEmail: 'a@b.com',
        },
        { requirePassword: true }
      );
      expect(ssrf.valid).toBe(false);

      const badPort = validateSmtpConfigInput(
        {
          host: 'mail.miempresa.com',
          port: 3306,
          username: 'u',
          password: 'p',
          fromEmail: 'a@b.com',
        },
        { requirePassword: true }
      );
      expect(badPort.valid).toBe(false);
    });

    it('permite omitir password al actualizar si ya existe', () => {
      const res = validateSmtpConfigInput(
        {
          host: 'mail.miempresa.com',
          port: 587,
          secure: false,
          username: 'hola@miempresa.com',
          password: '',
          fromEmail: 'hola@miempresa.com',
        },
        { requirePassword: false }
      );
      expect(res.valid).toBe(true);
      expect(res.value?.secure).toBe(false);
    });
  });

  describe('sendTenantEmail', () => {
    it('usa SMTP propio cuando está habilitado y hay contraseña', async () => {
      const sendMail = vi.fn().mockResolvedValue({ messageId: '<msg-1@vps>' });
      const createTransportFn = vi.fn().mockReturnValue({ sendMail });
      const db = createMockDb({
        'settings/t-1': {
          smtpConfig: {
            enabled: true,
            host: 'mail.cliente.com',
            port: 465,
            secure: true,
            username: 'info@cliente.com',
            fromName: 'Cliente SA',
            fromEmail: 'info@cliente.com',
            replyTo: 'ventas@cliente.com',
          },
        },
        'tenant_secrets/t-1': {
          smtpPassword: 'super-secret-password',
        },
      });

      const res = await sendTenantEmail({
        db,
        tenantId: 't-1',
        to: 'lead@correo.com',
        subject: 'Cita confirmada',
        html: '<p>Hola</p>',
        createTransportFn: createTransportFn as any,
      });

      expect(res).toEqual({ sent: true, provider: 'smtp', messageId: '<msg-1@vps>' });
      expect(createTransportFn).toHaveBeenCalledTimes(1);
      expect(sendMail).toHaveBeenCalledWith(
        expect.objectContaining({
          from: '"Cliente SA" <info@cliente.com>',
          to: 'lead@correo.com',
          replyTo: 'ventas@cliente.com',
          subject: 'Cita confirmada',
        })
      );
    });

    it('hace fallback a SendGrid si el SMTP falla o está deshabilitado', async () => {
      const sendMail = vi.fn().mockRejectedValue(new Error('SMTP timeout'));
      const createTransportFn = vi.fn().mockReturnValue({ sendMail });
      const sendGridSendFn = vi.fn().mockResolvedValue([{}]);
      const db = createMockDb({
        'settings/t-2': {
          smtpConfig: {
            enabled: true,
            host: 'mail.cliente.com',
            port: 587,
            secure: false,
            username: 'info@cliente.com',
            fromEmail: 'info@cliente.com',
          },
        },
        'tenant_secrets/t-2': {
          smtpPassword: 'pw',
        },
      });

      const res = await sendTenantEmail({
        db,
        tenantId: 't-2',
        to: 'lead@correo.com',
        subject: 'Fallback',
        html: '<p>Prueba</p>',
        createTransportFn: createTransportFn as any,
        sendGridSendFn,
      });

      expect(res).toEqual({ sent: true, provider: 'sendgrid', error: 'SMTP timeout' });
      expect(sendGridSendFn).toHaveBeenCalledTimes(1);
    });

    it('devuelve provider none si no hay SMTP ni SendGrid', async () => {
      const prevKey = process.env.SENDGRID_API_KEY;
      delete process.env.SENDGRID_API_KEY;
      try {
        const db = createMockDb({});
        const res = await sendTenantEmail({
          db,
          tenantId: 't-3',
          to: 'lead@correo.com',
          subject: 'Sin proveedor',
          html: '<p>Nada</p>',
        });
        expect(res).toEqual({ sent: false, provider: 'none', error: undefined });
      } finally {
        if (prevKey !== undefined) process.env.SENDGRID_API_KEY = prevKey;
      }
    });
  });

  describe('resolveSenderForSameDomain', () => {
    it('permite alias del mismo dominio y bloquea dominios externos', () => {
      expect(
        resolveSenderForSameDomain('SMARTFLOW HUB OS <soporte@smartflow-suite.com>', 'hola@smartflow-suite.com')
      ).toBe('soporte@smartflow-suite.com');
      expect(
        resolveSenderForSameDomain('contacto@smartflow-suite.com', 'hola@smartflow-suite.com')
      ).toBe('contacto@smartflow-suite.com');
      expect(
        resolveSenderForSameDomain('Atacante <spoof@otrodominio.com>', 'hola@smartflow-suite.com')
      ).toBe('hola@smartflow-suite.com');
    });
  });

  describe('sendPlatformEmail', () => {
    it('envía desde settings/__platform__ usando el alias del mismo dominio', async () => {
      const sendMail = vi.fn().mockResolvedValue({ messageId: '<plat-1@mailcow>' });
      const createTransportFn = vi.fn().mockReturnValue({ sendMail });
      const db = createMockDb({
        [`settings/${PLATFORM_SMTP_DOC_ID}`]: {
          smtpConfig: {
            enabled: true,
            host: 'mail.metamorfosisadsdigital.com',
            port: 465,
            secure: true,
            username: 'hola@smartflow-suite.com',
            fromName: 'SMARTFLOW HUB OS',
            fromEmail: 'hola@smartflow-suite.com',
          },
        },
        [`tenant_secrets/${PLATFORM_SMTP_DOC_ID}`]: {
          smtpPassword: 'vps-secret-password',
        },
      });

      const res = await sendPlatformEmail({
        db,
        to: 'cliente@empresa.com',
        from: 'SMARTFLOW HUB OS <soporte@smartflow-suite.com>',
        subject: 'Respuesta de soporte',
        html: '<p>Te ayudamos</p>',
        createTransportFn: createTransportFn as any,
      });

      expect(res).toEqual({ sent: true, provider: 'platform_smtp', messageId: '<plat-1@mailcow>' });
      expect(sendMail).toHaveBeenCalledWith(
        expect.objectContaining({
          from: '"SMARTFLOW HUB OS" <soporte@smartflow-suite.com>',
          to: 'cliente@empresa.com',
        })
      );
    });

    it('cae a SendGrid si el SMTP de plataforma falla', async () => {
      const sendMail = vi.fn().mockRejectedValue(new Error('Mailcow down'));
      const createTransportFn = vi.fn().mockReturnValue({ sendMail });
      const sendGridSendFn = vi.fn().mockResolvedValue([{}]);
      const db = createMockDb({
        [`settings/${PLATFORM_SMTP_DOC_ID}`]: {
          smtpConfig: {
            enabled: true,
            host: 'mail.metamorfosisadsdigital.com',
            port: 465,
            secure: true,
            username: 'hola@smartflow-suite.com',
            fromEmail: 'hola@smartflow-suite.com',
          },
        },
        [`tenant_secrets/${PLATFORM_SMTP_DOC_ID}`]: {
          smtpPassword: 'pw',
        },
      });

      const res = await sendPlatformEmail({
        db,
        to: 'cliente@empresa.com',
        subject: 'Fallback plataforma',
        html: '<p>Prueba</p>',
        createTransportFn: createTransportFn as any,
        sendGridSendFn,
      });

      expect(res).toEqual({ sent: true, provider: 'sendgrid', error: 'Mailcow down' });
      expect(sendGridSendFn).toHaveBeenCalledTimes(1);
    });
  });
});
