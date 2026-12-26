import { describe, it, expect, vi, beforeEach } from 'vitest';
import axios from 'axios';
import { callAgentModelWithTools } from '../aiModel';
import { AGENT_TOOL_DEFINITIONS, createTenantToolExecutor } from './agentTools';

vi.mock('axios');
const mockedAxios = axios as unknown as { post: ReturnType<typeof vi.fn> };

function makeFakeDb(collections: Record<string, Record<string, any>>) {
  const added: { col: string; data: any }[] = [];
  const updated: { col: string; id: string; data: any }[] = [];
  const setDocs: { col: string; id: string; data: any }[] = [];

  const db = {
    collection: (colName: string) => ({
      where: (field: string, _op: string, value: any) => {
        const docs = Object.entries(collections[colName] || {})
          .filter(([, v]) => v[field] === value)
          .map(([id, v]) => ({ id, data: () => v }));
        return {
          limit: () => ({
            get: async () => ({ docs, empty: docs.length === 0 }),
          }),
        };
      },
      doc: (id: string) => ({
        set: async (data: any) => { setDocs.push({ col: colName, id, data }); },
        update: async (data: any) => { updated.push({ col: colName, id, data }); },
      }),
      add: async (data: any) => {
        added.push({ col: colName, data });
        return { id: 'notif-1' };
      },
    }),
  } as any;

  return { db, added, updated, setDocs };
}

describe('agentTools & callAgentModelWithTools', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('buscar_catalogo filtra ítems reales por tenant y query', async () => {
    const { db } = makeFakeDb({
      catalog: {
        c1: { tenantId: 't1', name: 'Limpieza Dental', price: 45, currency: 'USD', description: 'Completa' },
        c2: { tenantId: 't1', name: 'Ortodoncia', price: 1200, currency: 'USD', description: 'Brackets' },
        c3: { tenantId: 't2', name: 'Limpieza Ajena', price: 99, currency: 'USD', description: 'Otro negocio' },
      },
    });
    const exec = createTenantToolExecutor({
      db, tenantId: 't1', conversationId: 'conv-1', contactName: 'Ana', features: {},
    });
    const res = await exec('buscar_catalogo', { query: 'limpieza' });
    expect(res.totalFound).toBe(1);
    expect(res.items[0].name).toBe('Limpieza Dental');
    expect(res.items[0].price).toBe(45);
  });

  it('consultar_agenda devuelve espacios ocupados de la fecha exacta', async () => {
    const { db } = makeFakeDb({
      agenda: {
        a1: { tenantId: 't1', title: 'Cita Ana', date: '2026-12-28T10:00:00Z' },
        a2: { tenantId: 't1', title: 'Cita Luis', date: '2026-12-29T15:00:00Z' },
      },
    });
    const exec = createTenantToolExecutor({
      db, tenantId: 't1', conversationId: 'conv-1', contactName: 'Ana', features: {},
    });
    const res = await exec('consultar_agenda', { date: '2026-12-28' });
    expect(res.count).toBe(1);
    expect(res.busySlots[0].title).toBe('Cita Ana');
  });

  it('crear_link_pago exige hasPaymentLinks y monto > 0', async () => {
    const { db, setDocs } = makeFakeDb({});
    const execNoFeat = createTenantToolExecutor({
      db, tenantId: 't1', conversationId: 'conv-1', contactName: 'Ana', features: { hasPaymentLinks: false },
    });
    expect((await execNoFeat('crear_link_pago', { concept: 'Cita', amount: 45, currency: 'USD' })).error).toBeTruthy();
    expect(setDocs).toHaveLength(0);

    const execWithFeat = createTenantToolExecutor({
      db, tenantId: 't1', conversationId: 'conv-1', contactName: 'Ana', features: { hasPaymentLinks: true },
    });
    const created = await execWithFeat('crear_link_pago', { concept: 'Limpieza', amount: 45, currency: 'USD' });
    expect(String(created.url)).toMatch(/^https:\/\/hub\.smartflow-suite\.com\/pay\//);
    expect(setDocs).toHaveLength(1);
  });

  it('escalar_a_humano apaga botEnabled y crea notificación', async () => {
    const { db, updated, added } = makeFakeDb({});
    const exec = createTenantToolExecutor({
      db, tenantId: 't1', conversationId: 'conv-1', contactName: 'Ana', features: {},
    });
    const res = await exec('escalar_a_humano', { reason: 'Pide hablar con asesor' });
    expect(res.escalated).toBe(true);
    expect(updated[0]).toEqual({ col: 'conversations', id: 'conv-1', data: { botEnabled: false } });
    expect(added[0].col).toBe('notifications');
  });

  it('callAgentModelWithTools ejecuta el loop tool_use -> tool_result en Claude', async () => {
    const toolExec = vi.fn().mockResolvedValue({ items: [{ name: 'Limpieza', price: 45, currency: 'USD' }] });
    mockedAxios.post
      .mockResolvedValueOnce({
        data: {
          content: [{ type: 'tool_use', id: 'tu_1', name: 'buscar_catalogo', input: { query: 'limpieza' } }],
        },
      })
      .mockResolvedValueOnce({
        data: {
          content: [{ type: 'text', text: '{"reply":"La limpieza cuesta $45 USD.","crm_action":null}' }],
        },
      });

    const res = await callAgentModelWithTools({
      systemPrompt: 'sys',
      userText: '¿cuánto vale la limpieza?',
      tools: AGENT_TOOL_DEFINITIONS,
      executeTool: toolExec,
      env: { ANTHROPIC_API_KEY: 'sk-ant-test' },
    });

    expect(toolExec).toHaveBeenCalledWith('buscar_catalogo', { query: 'limpieza' });
    expect(res?.provider).toBe('claude');
    expect(res?.toolsUsed).toEqual(['buscar_catalogo']);
    expect(res?.text).toContain('La limpieza cuesta $45 USD.');
  });
});
