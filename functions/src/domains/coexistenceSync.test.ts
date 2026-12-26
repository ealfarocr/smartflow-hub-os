import { describe, expect, it, vi } from 'vitest';
import {
  parseCoexistenceHistory,
  parseSmbAppStateSync,
  requestCoexistenceInitialSync,
} from './coexistenceSync';

describe('coexistenceSync', () => {
  describe('parseSmbAppStateSync', () => {
    it('ignora otros campos del webhook', () => {
      expect(parseSmbAppStateSync({ field: 'messages', value: {} })).toEqual([]);
      expect(parseSmbAppStateSync(null)).toEqual([]);
    });

    it('normaliza eventos add y remove y filtra entradas inválidas', () => {
      const change = {
        field: 'smb_app_state_sync',
        value: {
          state_sync: [
            {
              type: 'contact',
              action: 'add',
              contact: {
                full_name: 'Ana Pérez',
                first_name: 'Ana',
                phone_number: '+506 8888-7777',
              },
              metadata: { timestamp: '1775627842' },
            },
            {
              type: 'contact',
              action: 'remove',
              contact: {
                phone_number: '+506 7229 2718',
              },
              metadata: { timestamp: '1775627900' },
            },
            {
              type: 'other',
              action: 'add',
              contact: { phone_number: '+506 8888 0000' },
            },
            {
              type: 'contact',
              action: 'add',
              contact: { phone_number: '123' },
            },
          ],
        },
      };

      expect(parseSmbAppStateSync(change)).toEqual([
        {
          action: 'add',
          phoneRaw: '50688887777',
          phoneE164: '+50688887777',
          fullName: 'Ana Pérez',
          timestampMs: 1775627842000,
        },
        {
          action: 'remove',
          phoneRaw: '50672292718',
          phoneE164: '+50672292718',
          fullName: '',
          timestampMs: 1775627900000,
        },
      ]);
    });
  });

  describe('parseCoexistenceHistory', () => {
    it('parsea mensajes 1:1 en orden cronológico, detecta from_me y omite grupos', () => {
      const change = {
        field: 'history',
        value: {
          messaging_product: 'whatsapp',
          metadata: {
            display_phone_number: '50672292718',
            phone_number_id: '1354454937743475',
          },
          history: [
            {
              metadata: { phase: 1, chunk_order: 2, progress: 75 },
              threads: [
                {
                  id: '120363012345678901@g.us',
                  messages: [
                    {
                      id: 'wamid.group',
                      from: '50688881111',
                      timestamp: '1775627800',
                      type: 'text',
                      text: { body: 'Ignorar grupo' },
                    },
                  ],
                },
                {
                  id: '50688889999',
                  messages: [
                    {
                      from: '50672292718',
                      history_context: { from_me: true, status: 'read' },
                      id: 'wamid.out',
                      timestamp: '1775627842',
                      type: 'text',
                      text: { body: 'Con gusto le ayudamos' },
                    },
                    {
                      from: '50688889999',
                      history_context: { status: 'pending' },
                      id: 'wamid.in',
                      timestamp: '1775627825',
                      type: 'image',
                      image: { caption: 'Foto del producto' },
                    },
                    {
                      from: '50688889999',
                      id: 'wamid.doc',
                      timestamp: '1775627830',
                      type: 'document',
                      document: { filename: 'cotizacion.pdf' },
                    },
                  ],
                },
              ],
            },
          ],
        },
      };

      const parsed = parseCoexistenceHistory(change);
      expect(parsed.phase).toBe(1);
      expect(parsed.chunkOrder).toBe(2);
      expect(parsed.progress).toBe(75);
      expect(parsed.errors).toEqual([]);
      expect(parsed.messages).toEqual([
        {
          wamid: 'wamid.in',
          customerWaId: '50688889999',
          phoneE164: '+50688889999',
          fromMe: false,
          text: 'Foto del producto',
          type: 'image',
          status: 'received',
          timestampMs: 1775627825000,
        },
        {
          wamid: 'wamid.doc',
          customerWaId: '50688889999',
          phoneE164: '+50688889999',
          fromMe: false,
          text: '[Documento recibido por WhatsApp: cotizacion.pdf]',
          type: 'document',
          status: 'received',
          timestampMs: 1775627830000,
        },
        {
          wamid: 'wamid.out',
          customerWaId: '50688889999',
          phoneE164: '+50688889999',
          fromMe: true,
          text: 'Con gusto le ayudamos',
          type: 'text',
          status: 'read',
          timestampMs: 1775627842000,
        },
      ]);
    });

    it('captura errores de rechazo de historial (ej. 2593109)', () => {
      const change = {
        field: 'history',
        value: {
          history: [
            {
              metadata: { phase: 0, chunk_order: 1, progress: 100 },
              errors: [
                {
                  code: 2593109,
                  title: 'History sharing declined',
                  message: 'The user declined to share chat history.',
                },
              ],
            },
          ],
        },
      };

      const parsed = parseCoexistenceHistory(change);
      expect(parsed.progress).toBe(100);
      expect(parsed.messages).toEqual([]);
      expect(parsed.errors).toEqual([
        {
          code: 2593109,
          title: 'History sharing declined',
          message: 'The user declined to share chat history.',
        },
      ]);
    });
  });

  describe('requestCoexistenceInitialSync', () => {
    it('solicita smb_app_state_sync e history con Bearer token y captura request_id', async () => {
      const httpPost = vi
        .fn()
        .mockResolvedValueOnce({ data: { request_id: 'req-contacts-1' } })
        .mockResolvedValueOnce({ data: { request_id: 'req-history-1' } });

      const result = await requestCoexistenceInitialSync({
        phoneNumberId: '1354454937743475',
        accessToken: 'tok-abc',
        httpPost,
      });

      expect(httpPost).toHaveBeenCalledTimes(2);
      expect(httpPost).toHaveBeenNthCalledWith(
        1,
        'https://graph.facebook.com/v25.0/1354454937743475/smb_app_data',
        { messaging_product: 'whatsapp', sync_type: 'smb_app_state_sync' },
        {
          headers: { Authorization: 'Bearer tok-abc', 'Content-Type': 'application/json' },
          timeout: 10000,
        }
      );
      expect(httpPost).toHaveBeenNthCalledWith(
        2,
        'https://graph.facebook.com/v25.0/1354454937743475/smb_app_data',
        { messaging_product: 'whatsapp', sync_type: 'history' },
        {
          headers: { Authorization: 'Bearer tok-abc', 'Content-Type': 'application/json' },
          timeout: 10000,
        }
      );
      expect(result).toEqual({
        contacts: { requested: true, requestId: 'req-contacts-1', error: null },
        history: { requested: true, requestId: 'req-history-1', error: null },
      });
    });

    it('tolera fallos parciales sin lanzar excepciones', async () => {
      const httpPost = vi
        .fn()
        .mockRejectedValueOnce({ response: { data: { error: { message: 'Contacts failed' } } } })
        .mockResolvedValueOnce({ data: { request_id: 'req-history-2' } });

      const result = await requestCoexistenceInitialSync({
        phoneNumberId: '1354454937743475',
        accessToken: 'tok-abc',
        httpPost,
      });

      expect(result).toEqual({
        contacts: { requested: false, requestId: null, error: 'Contacts failed' },
        history: { requested: true, requestId: 'req-history-2', error: null },
      });
    });
  });
});
