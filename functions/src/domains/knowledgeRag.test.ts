import { describe, it, expect } from 'vitest';
import {
  chunkKnowledgeDocument,
  buildCatalogKnowledgeText,
  collectOfficialKnowledgeSources,
  retrieveRelevantKnowledge,
} from './knowledgeRag';

describe('knowledgeRag', () => {
  it('trocea documentos largos con traslape', () => {
    const longText = Array.from({ length: 40 }, (_, i) => `Párrafo número ${i + 1} con detalles del servicio.`).join('\n');
    const chunks = chunkKnowledgeDocument('Lista.pdf', longText, 500, 100);
    expect(chunks.length).toBeGreaterThan(2);
    expect(chunks[0].sourceName).toBe('Lista.pdf');
  });

  it('recupera el fragmento exacto que responde al final de un documento gigante', () => {
    const filler = Array.from({ length: 300 }, (_, i) => `Información general sección ${i} de relleno corporativo sobre historia y valores.`).join('\n');
    const tailSecret = 'PRODUCTO ESPECIAL: Panel Solar Bifacial 650W código SB-650 precio $289 USD con entrega en bodega central.';
    const result = retrieveRelevantKnowledge({
      query: 'Cuánto cuesta el Panel Solar Bifacial 650W SB-650?',
      sources: [{ name: 'Catalogo_Grande.pdf', content: `${filler}\n\n${tailSecret}` }],
      maxChars: 3500,
    });
    expect(result.truncated).toBe(true);
    expect(result.context).toContain('SB-650');
    expect(result.context).toContain('$289 USD');
  });

  it('devuelve todo sin truncar cuando cabe en maxChars', () => {
    const result = retrieveRelevantKnowledge({
      query: 'precio',
      sources: [{ name: 'Info', content: 'Limpieza $45 USD.' }],
      maxChars: 14000,
    });
    expect(result.truncated).toBe(false);
    expect(result.context).toContain('Limpieza $45 USD.');
  });

  it('combina archivos, web sincronizada y catálogo oficial', () => {
    const catalog = buildCatalogKnowledgeText([
      { name: 'Ortodoncia', price: 900, currency: 'USD', category: 'Dental', active: true },
      { name: 'Inactivo', price: 10, active: false },
    ]);
    expect(catalog).toContain('Ortodoncia');
    expect(catalog).not.toContain('Inactivo');

    const sources = collectOfficialKnowledgeSources({
      agentConfig: {
        knowledgeFiles: [{ name: 'Manual', content: 'Horario L-V 8-6' }],
        websiteSources: [{ url: 'https://ejemplo.com', title: 'Inicio', content: 'Bienvenidos' }],
      },
      catalogItems: [{ name: 'Ortodoncia', price: 900, currency: 'USD', active: true }],
    });
    expect(sources).toHaveLength(3);
  });
});
