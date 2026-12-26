import { describe, it, expect } from 'vitest';
import {
  buildStrictAgentPrompt,
  buildGenericStrictAgentPrompt,
  resolveStrictAgentPrompt,
  IGUANA_PARK_TENANT_ID,
} from './strictAgentPrompt';

describe('buildStrictAgentPrompt', () => {
  const p = buildStrictAgentPrompt({
    businessName: 'Iguana Park', clientNameContext: 'Nombre del contacto: DESCONOCIDO',
    knowledgeContext: 'DOC_CCSS_X', history: 'CLIENTE: hola', today: 'lunes',
  });
  it('incluye el documento como única fuente y el filtro de interinos', () => {
    expect(p).toContain('DOC_CCSS_X');
    expect(p).toMatch(/ÚNICA fuente/);
    expect(p).toMatch(/INTERINO/);
    expect(p).toMatch(/PROHIBIDO dar descuentos/);
  });
  it('responde primero y filtra de forma sutil; tasa sin porcentaje salvo que pregunten', () => {
    expect(p).toMatch(/RESPONDE PRIMERO/);
    expect(p).toMatch(/ÚNICAMENTE si el cliente pregunta específicamente por la tasa/);
  });
  it('usa ubicación del documento y explica convenio + refundición', () => {
    expect(p).toMatch(/Bagaces, Guanacaste/);
    expect(p).toMatch(/CONVENIO Y REFUNDICIÓN/);
    expect(p).toMatch(/NUNCA juntes dos preguntas/);
  });
  it('envía enlace SUGEF directo, exige imágenes nítidas y limita la regla de audio', () => {
    expect(p).toMatch(/nítidas y legibles/);
    expect(p).toMatch(/INCLUYE directamente el enlace/);
    expect(p).toMatch(/SOLO si el mensaje del cliente es literalmente/);
  });
  it('lista de documentos en filas con emoji', () => {
    expect(p).toMatch(/FORMATO DE LA LISTA DE DOCUMENTOS/);
    expect(p).toContain('📄 Orden patronal');
    expect(p).toContain('🪪');
  });
  it('usa trámite (no expediente) y ofrece correo para documentos', () => {
    expect(p).not.toMatch(/expediente/i);
    expect(p).toMatch(/correo/);
  });
  it('no permite visitas ni ventas automáticas', () => {
    expect(p).toMatch(/Nunca uses "visita" ni "venta"/);
  });
});

describe('buildGenericStrictAgentPrompt y resolveStrictAgentPrompt', () => {
  it('el perfil genérico NO contiene reglas de CCSS, Iguana Park, Bagaces ni SUGEF', () => {
    const p = buildGenericStrictAgentPrompt({
      businessName: 'Clínica Sonrisa',
      clientNameContext: 'Nombre del contacto: Ana',
      knowledgeContext: 'Limpieza dental $45 USD',
      history: 'CLIENTE: precio?',
      today: 'martes',
      promptOverrides: 'Tono cercano y cálido.',
    });
    expect(p).toContain('Clínica Sonrisa');
    expect(p).toContain('Limpieza dental $45 USD');
    expect(p).toContain('Tono cercano y cálido.');
    expect(p).not.toMatch(/CCSS|Guanacaste|Bagaces|Iguana Park|SUGEF/i);
  });

  it('resolveStrictAgentPrompt enruta Iguana Park al perfil CCSS y otros negocios al genérico', () => {
    const iguana = resolveStrictAgentPrompt({
      tenantId: IGUANA_PARK_TENANT_ID,
      businessName: 'Iguana Park',
      clientNameContext: 'Desconocido',
      knowledgeContext: 'DOC',
      history: 'CLIENTE: hola',
      today: 'martes',
    });
    expect(iguana).toMatch(/CCSS/);

    const other = resolveStrictAgentPrompt({
      tenantId: 'clinica-demo-123',
      businessName: 'Clínica Demo',
      clientNameContext: 'Ana',
      knowledgeContext: 'DOC_CLINICA',
      history: 'CLIENTE: hola',
      today: 'martes',
    });
    expect(other).not.toMatch(/CCSS|Guanacaste|Bagaces|SUGEF/i);
    expect(other).toContain('DOC_CLINICA');
  });
});
