import { describe, it, expect, vi, beforeEach } from 'vitest';
import axios from 'axios';
import { extractJsonText, callAgentModel, parseAgentJsonReply } from './aiModel';

vi.mock('axios');
const post = vi.mocked(axios.post);

describe('extractJsonText', () => {
  it('extrae el JSON de bloques con ``` o texto extra', () => {
    expect(extractJsonText('```json\n{"reply":"hola"}\n```')).toBe('{"reply":"hola"}');
    expect(extractJsonText('Claro: {"reply":"x","crm_action":null} fin')).toBe('{"reply":"x","crm_action":null}');
  });
  it('si no hay JSON devuelve el texto', () => {
    expect(extractJsonText('hola')).toBe('hola');
  });
});

describe('callAgentModel', () => {
  beforeEach(() => { post.mockReset(); });

  it('usa Claude cuando hay ANTHROPIC_API_KEY', async () => {
    post.mockResolvedValueOnce({ data: { content: [{ type: 'text', text: '{"reply":"ok"}' }] } });
    const r = await callAgentModel('sys', 'hola', { ANTHROPIC_API_KEY: 'a', OPENAI_API_KEY: 'o' });
    expect(r).toEqual({ text: '{"reply":"ok"}', provider: 'claude' });
    expect(String(post.mock.calls[0][0])).toContain('anthropic.com');
  });

  it('cae a OpenAI si Claude falla', async () => {
    post.mockRejectedValueOnce(new Error('boom'));
    post.mockResolvedValueOnce({ data: { choices: [{ message: { content: '{"reply":"fb"}' } }] } });
    const r = await callAgentModel('sys', 'hola', { ANTHROPIC_API_KEY: 'a', OPENAI_API_KEY: 'o' });
    expect(r).toEqual({ text: '{"reply":"fb"}', provider: 'openai' });
  });

  it('usa OpenAI directo sin key de Anthropic', async () => {
    post.mockResolvedValueOnce({ data: { choices: [{ message: { content: '{"reply":"o"}' } }] } });
    const r = await callAgentModel('sys', 'hola', { OPENAI_API_KEY: 'o' });
    expect(r?.provider).toBe('openai');
  });

  it('devuelve null si no hay ningún proveedor', async () => {
    expect(await callAgentModel('sys', 'hola', {})).toBeNull();
  });
});

describe('parseAgentJsonReply', () => {
  it('recupera reply limpio con saltos de línea reales aunque el JSON venga truncado al final', () => {
    const truncated = '{"reply":"¡Hola, Mily! 👋\\n\\nPara conocer si podemos ayudarte.\\n\\n¿Actualmente sos funcionario activo de la CCSS?","crm_action":null,"prequalified":false,"visit_date":null,"visit_time":null,"media_url":null,"media_';
    const parsed = parseAgentJsonReply(truncated);
    expect(parsed.reply).toBe('¡Hola, Mily! 👋\n\nPara conocer si podemos ayudarte.\n\n¿Actualmente sos funcionario activo de la CCSS?');
    expect(parsed.reply).not.toContain('{"reply"');
    expect(parsed.reply).not.toContain('crm_action');
    expect(parsed.prequalified).toBe(false);
    expect(parsed.crm_action).toBeNull();
  });

  it('nunca filtra JSON crudo si reply tampoco se pudo cerrar', () => {
    const broken = '{"reply":"texto cortado sin cerrar comilla';
    const parsed = parseAgentJsonReply(broken);
    expect(parsed.reply).toBe('');
  });
});
