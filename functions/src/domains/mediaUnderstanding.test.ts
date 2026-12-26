import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import axios from 'axios';
import { transcribeInboundAudio, describeInboundImage } from './mediaUnderstanding';

vi.mock('axios');
const mockedAxios = axios as unknown as { post: ReturnType<typeof vi.fn> };

describe('mediaUnderstanding', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it('transcribe audio usando gpt-4o-mini-transcribe', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ text: 'Hola, quiero agendar una limpieza dental mañana.' }),
    });
    globalThis.fetch = fetchMock as any;

    const result = await transcribeInboundAudio(
      Buffer.from('fake-audio'),
      'audio/ogg; codecs=opus',
      { OPENAI_API_KEY: 'sk-test' }
    );
    expect(result).toBe('Hola, quiero agendar una limpieza dental mañana.');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('cae a whisper-1 cuando gpt-4o-mini-transcribe falla', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({ ok: false, status: 500 })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ text: 'Transcripción de respaldo.' }),
      });
    globalThis.fetch = fetchMock as any;

    const result = await transcribeInboundAudio(Buffer.from('audio'), 'audio/mpeg', {
      OPENAI_API_KEY: 'sk-test',
    });
    expect(result).toBe('Transcripción de respaldo.');
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('devuelve null sin lanzar si falta OPENAI_API_KEY', async () => {
    const result = await transcribeInboundAudio(Buffer.from('audio'), 'audio/ogg', {});
    expect(result).toBeNull();
  });

  it('describe imagen con Claude Vision primero', async () => {
    mockedAxios.post.mockResolvedValueOnce({
      data: { content: [{ type: 'text', text: 'Comprobante SINPE por ₡25.000, ref 123456.' }] },
    });

    const result = await describeInboundImage(
      Buffer.from('fake-image'),
      'image/jpeg',
      'Adjunto el pago',
      { ANTHROPIC_API_KEY: 'sk-ant-test', OPENAI_API_KEY: 'sk-openai' }
    );
    expect(result).toBe('Comprobante SINPE por ₡25.000, ref 123456.');
    expect(String(mockedAxios.post.mock.calls[0][0])).toContain('anthropic.com');
  });

  it('cae a OpenAI Vision si Claude falla', async () => {
    mockedAxios.post
      .mockRejectedValueOnce(new Error('timeout'))
      .mockResolvedValueOnce({
        data: { choices: [{ message: { content: 'Foto de un par de tenis azules.' } }] },
      });

    const result = await describeInboundImage(
      Buffer.from('fake-image'),
      'image/png',
      '',
      { ANTHROPIC_API_KEY: 'sk-ant-test', OPENAI_API_KEY: 'sk-openai' }
    );
    expect(result).toBe('Foto de un par de tenis azules.');
    expect(String(mockedAxios.post.mock.calls[1][0])).toContain('openai.com');
  });

  it('ignora imágenes mayores a 4MB', async () => {
    const big = Buffer.alloc(4 * 1024 * 1024 + 10);
    const result = await describeInboundImage(big, 'image/jpeg', '', { OPENAI_API_KEY: 'sk-test' });
    expect(result).toBeNull();
    expect(mockedAxios.post).not.toHaveBeenCalled();
  });
});
