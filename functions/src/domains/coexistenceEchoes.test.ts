import { describe, expect, it } from 'vitest';
import { parseSmbMessageEchoes } from './coexistenceEchoes';

describe('parseSmbMessageEchoes', () => {
  it('ignora otros campos del webhook que no sean smb_message_echoes', () => {
    expect(parseSmbMessageEchoes({ field: 'messages', value: { message_echoes: [{ id: '1', to: '50661139919' }] } })).toEqual([]);
    expect(parseSmbMessageEchoes({ field: 'statuses', value: {} })).toEqual([]);
    expect(parseSmbMessageEchoes(null)).toEqual([]);
  });

  it('parsea texto, imagen con caption, audio y documento desde celular/WhatsApp Web', () => {
    const echoes = parseSmbMessageEchoes({
      field: 'smb_message_echoes',
      value: {
        message_echoes: [
          {
            id: 'wamid.text1',
            to: '50661139919',
            type: 'text',
            timestamp: '1760000000',
            text: { body: 'Hola, te atiendo yo directo' },
          },
          {
            id: 'wamid.img1',
            to: '+506 8888-7777',
            type: 'image',
            image: { caption: 'Aquí está la foto' },
          },
          {
            id: 'wamid.aud1',
            to: '50661139919',
            type: 'audio',
          },
          {
            id: 'wamid.doc1',
            to: '50661139919',
            type: 'document',
            document: { filename: 'presupuesto.pdf' },
          },
        ],
      },
    });

    expect(echoes).toHaveLength(4);
    expect(echoes[0]).toMatchObject({
      wamid: 'wamid.text1',
      customerWaId: '50661139919',
      phoneE164: '+50661139919',
      text: 'Hola, te atiendo yo directo',
      type: 'text',
      timestampMs: 1760000000 * 1000,
    });
    expect(echoes[1]).toMatchObject({
      customerWaId: '50688887777',
      phoneE164: '+50688887777',
      text: 'Aquí está la foto',
      type: 'image',
    });
    expect(echoes[2].text).toBe('[Audio enviado desde WhatsApp]');
    expect(echoes[3].text).toBe('[Documento enviado desde WhatsApp: presupuesto.pdf]');
  });

  it('omite elementos inválidos sin id o sin destinatario', () => {
    const echoes = parseSmbMessageEchoes({
      field: 'smb_message_echoes',
      value: {
        message_echoes: [
          { id: '', to: '50661139919', type: 'text', text: { body: 'sin id' } },
          { id: 'wamid.noto', to: '', type: 'text', text: { body: 'sin to' } },
          { id: 'wamid.ok', to: '50661139919', type: 'text', text: { body: 'válido' } },
        ],
      },
    });
    expect(echoes).toHaveLength(1);
    expect(echoes[0].wamid).toBe('wamid.ok');
  });
});
