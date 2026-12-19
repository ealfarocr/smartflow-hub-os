import { describe, it, expect } from 'vitest';
import { buildMetaCapiPayload, resolveMetaCapiConfig, sha256NormalizedPhone } from './metaCapi';

describe('metaCapi payload builder', () => {
  it('normaliza y hashea teléfono en SHA-256 de 64 hex chars', () => {
    const h1 = sha256NormalizedPhone('+506 8888-7777');
    const h2 = sha256NormalizedPhone('50688887777');
    expect(h1).toBeTruthy();
    expect(h1).toHaveLength(64);
    expect(h1).toBe(h2);
    expect(sha256NormalizedPhone('123')).toBeNull();
  });

  it('construye evento LeadSubmitted de business_messaging con ctwa_clid y page_id', () => {
    const payload = buildMetaCapiPayload(
      {
        eventName: 'LeadSubmitted',
        leadId: 'lead123',
        phone: '50688887777',
        ctwaClid: 'ARAbc12345',
        adId: '120210000001',
        adHeadline: 'CCSS Lotes Guanacaste',
        eventTimeUnix: 1700000000,
      },
      { pageId: '450284314823556' }
    );

    expect(payload.data).toHaveLength(1);
    const ev = payload.data[0];
    expect(ev.event_name).toBe('LeadSubmitted');
    expect(ev.event_id).toBe('smartflow_leadsubmitted_lead123');
    expect(ev.action_source).toBe('business_messaging');
    expect(ev.messaging_channel).toBe('whatsapp');
    expect(ev.user_data.ctwa_clid).toBe('ARAbc12345');
    expect(ev.user_data.page_id).toBe('450284314823556');
    expect(ev.user_data.ph).toHaveLength(1);
    expect(ev.custom_data.ad_id).toBe('120210000001');
    expect(ev.custom_data.ad_headline).toBe('CCSS Lotes Guanacaste');
  });

  it('usa action_source system_generated y currency/value en Purchase sin ctwa_clid', () => {
    const payload = buildMetaCapiPayload(
      {
        eventName: 'Purchase',
        leadId: 'lead999',
        phone: '+50670001111',
        currency: 'USD',
        value: 15000,
      },
      { testEventCode: 'TEST1234' }
    );

    const ev = payload.data[0];
    expect(ev.action_source).toBe('system_generated');
    expect(ev.messaging_channel).toBeUndefined();
    expect(ev.custom_data.currency).toBe('USD');
    expect(ev.custom_data.value).toBe(15000);
    expect(payload.test_event_code).toBe('TEST1234');
  });

  it('H11: resolveMetaCapiConfig prioriza tenant_secrets sobre settings legacy', () => {
    const res = resolveMetaCapiConfig(
      { enabled: true, datasetId: 'ds1', accessToken: 'legacy-token' },
      'private-secret-token'
    );
    expect(res?.accessToken).toBe('private-secret-token');

    const fallback = resolveMetaCapiConfig(
      { enabled: true, datasetId: 'ds1', accessToken: 'legacy-token' },
      null
    );
    expect(fallback?.accessToken).toBe('legacy-token');

    expect(resolveMetaCapiConfig(undefined, 'private-secret-token')).toBeUndefined();
  });
});
