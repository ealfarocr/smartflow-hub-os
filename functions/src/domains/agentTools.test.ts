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

  const makeDocRef = (colName: string, id: string) => ({
    __col: colName,
    __id: id,
    get: async () => {
      const data = collections[colName]?.[id];
      return { exists: !!data, id, data: () => data };
    },
    set: async (data: any) => { setDocs.push({ col: colName, id, data }); },
    update: async (data: any) => { updated.push({ col: colName, id, data }); },
  });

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
      doc: (id: string) => makeDocRef(colName, id),
      add: async (data: any) => {
        added.push({ col: colName, data });
        return { id: 'notif-1' };
      },
    }),
    batch: () => {
      const ops: { col: string; id: string; data: any }[] = [];
      return {
        set: (ref: any, data: any) => { ops.push({ col: ref.__col, id: ref.__id, data }); },
        commit: async () => {
          setDocs.push(...ops);
        },
      };
    },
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

  it('consultar_agenda consulta agenda_items con Timestamp, ISO, YYYY-MM-DD y excluye canceladas', async () => {
    const { db } = makeFakeDb({
      agenda_items: {
        a1: { tenantId: 't1', title: 'Cita Timestamp', date: { toDate: () => new Date('2026-12-28T16:00:00Z') }, time: '10:00' },
        a2: { tenantId: 't1', title: 'Cita ISO', date: '2026-12-28T20:00:00Z', time: '14:00' },
        a3: { tenantId: 't1', title: 'Cita Simple', date: '2026-12-28' },
        a4: { tenantId: 't1', title: 'Cita Cancelada', date: '2026-12-28T18:00:00Z', status: 'cancelled' },
        a5: { tenantId: 't1', title: 'Cita Otro Día', date: '2026-12-29T15:00:00Z' },
        a6: { tenantId: 't2', title: 'Cita Ajena', date: '2026-12-28T15:00:00Z' },
      },
    });
    const exec = createTenantToolExecutor({
      db, tenantId: 't1', conversationId: 'conv-1', contactName: 'Ana', features: {},
    });
    const res = await exec('consultar_agenda', { date: '2026-12-28' });
    expect(res.count).toBe(3);
    expect(res.busySlots.map((s: any) => s.title)).toEqual(['Cita Timestamp', 'Cita ISO', 'Cita Simple']);
  });

  it('crear_link_pago exige hasPaymentLinks, métodos configurados y escribe ambas colecciones sin filtrar paypalEmail', async () => {
    const { db, setDocs } = makeFakeDb({});
    const execNoFeat = createTenantToolExecutor({
      db, tenantId: 't1', conversationId: 'conv-1', contactName: 'Ana', features: { hasPaymentLinks: false },
    });
    expect((await execNoFeat('crear_link_pago', { concept: 'Cita', amount: 45, currency: 'USD' })).error).toBeTruthy();
    expect(setDocs).toHaveLength(0);

    const execNoMethods = createTenantToolExecutor({
      db, tenantId: 't1', conversationId: 'conv-1', contactName: 'Ana', features: { hasPaymentLinks: true }, settingsData: {},
    });
    expect((await execNoMethods('crear_link_pago', { concept: 'Cita', amount: 45, currency: 'USD' })).error).toContain('métodos de pago');
    expect(setDocs).toHaveLength(0);

    const execWithFeat = createTenantToolExecutor({
      db,
      tenantId: 't1',
      conversationId: 'conv-1',
      contactName: 'Ana',
      features: { hasPaymentLinks: true },
      settingsData: {
        tradeName: 'Clínica Norte',
        branding: { logoUrl: 'https://cdn.test/logo.png' },
        company: { phone: '+50688887777' },
        paypalEmail: 'cobros@clinica.test',
        sinpePhone: '8888-7777',
        sinpeOwner: 'Clínica Norte SA',
        sinpeId: '3-101-123456',
        bankAccounts: [
          { id: 'b1', bankName: 'BAC', accountNumber: 'CR05010200001234567890', owner: 'Clínica Norte SA' },
          { id: 'b2', bankName: 'Vacía', accountNumber: '   ', owner: '' },
        ],
      },
    });
    const created = await execWithFeat('crear_link_pago', { concept: 'Limpieza', amount: 45, currency: 'USD' });
    expect(String(created.url)).toMatch(/^https:\/\/hub\.smartflow-suite\.com\/pay\//);
    expect(created.enabledMethods).toEqual(['paypal', 'sinpe', 'bank']);
    expect(setDocs).toHaveLength(2);

    const privateDoc = setDocs.find((d) => d.col === 'payment_requests');
    const publicDoc = setDocs.find((d) => d.col === 'public_payment_links');
    expect(privateDoc).toBeTruthy();
    expect(publicDoc).toBeTruthy();
    expect(privateDoc!.id).toBe(publicDoc!.id);
    expect(privateDoc!.data.paypalEmail).toBe('cobros@clinica.test');
    expect(publicDoc!.data.paypalEmail).toBeUndefined();
    expect(publicDoc!.data.businessName).toBe('Clínica Norte');
    expect(publicDoc!.data.businessLogo).toBe('https://cdn.test/logo.png');
    expect(publicDoc!.data.sinpePhone).toBe('8888-7777');
    expect(publicDoc!.data.bankAccounts).toHaveLength(1);
    expect(publicDoc!.data.enabledMethods).toEqual(['paypal', 'sinpe', 'bank']);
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
