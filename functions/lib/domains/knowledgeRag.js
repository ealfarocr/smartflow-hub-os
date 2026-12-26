"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.chunkKnowledgeDocument = chunkKnowledgeDocument;
exports.buildCatalogKnowledgeText = buildCatalogKnowledgeText;
exports.collectOfficialKnowledgeSources = collectOfficialKnowledgeSources;
exports.buildFullOfficialSourceText = buildFullOfficialSourceText;
exports.retrieveRelevantKnowledge = retrieveRelevantKnowledge;
const SPANISH_STOPWORDS = new Set([
    'el', 'la', 'los', 'las', 'un', 'una', 'unos', 'unas', 'de', 'del', 'al', 'en',
    'con', 'sin', 'por', 'para', 'que', 'qué', 'como', 'cómo', 'cual', 'cuál', 'es',
    'son', 'fue', 'ser', 'esta', 'está', 'están', 'este', 'esto', 'ese', 'esa',
    'sus', 'tus', 'mis', 'nos', 'les', 'me', 'te', 'se', 'si', 'sí', 'no', 'ya',
    'pero', 'más', 'mas', 'muy', 'bien', 'mal', 'hay', 'tienen', 'tiene', 'tener',
    'quiero', 'hola', 'buenas', 'tardes', 'dias', 'días', 'noches', 'favor', 'gracias',
    'puedo', 'puede', 'pueden', 'donde', 'dónde', 'cuando', 'cuándo', 'cuanto', 'cuánto',
    'hacer', 'sobre', 'entre', 'hasta', 'desde', 'todo', 'toda', 'todos', 'todas',
]);
function normalizeText(text) {
    return String(text || '')
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '');
}
function tokenizeQuery(text) {
    const norm = normalizeText(text);
    const raw = norm.match(/[a-z0-9]{2,}/g) || [];
    const unique = new Set();
    for (const t of raw) {
        if (!SPANISH_STOPWORDS.has(t)) {
            unique.add(t);
        }
    }
    return [...unique];
}
/**
 * Divide un documento grande en fragmentos con traslape para no cortar
 * listas de precios ni párrafos clave a mitad de camino.
 */
function chunkKnowledgeDocument(sourceName, text, chunkSize = 900, overlap = 140) {
    const clean = String(text || '').trim();
    if (!clean)
        return [];
    if (clean.length <= chunkSize) {
        return [{ sourceName, text: clean, index: 0 }];
    }
    const chunks = [];
    let start = 0;
    let index = 0;
    const safeOverlap = Math.min(overlap, Math.floor(chunkSize / 3));
    while (start < clean.length) {
        let end = Math.min(start + chunkSize, clean.length);
        if (end < clean.length) {
            // Buscar un corte limpio (salto de línea o punto) cerca del borde
            const windowStart = Math.max(start + Math.floor(chunkSize * 0.6), start);
            const slice = clean.slice(windowStart, end);
            const lastNewline = slice.lastIndexOf('\n');
            const lastPeriod = slice.lastIndexOf('. ');
            const bestBreak = Math.max(lastNewline, lastPeriod);
            if (bestBreak > 0) {
                end = windowStart + bestBreak + 1;
            }
        }
        const piece = clean.slice(start, end).trim();
        if (piece) {
            chunks.push({ sourceName, text: piece, index });
            index++;
        }
        if (end >= clean.length)
            break;
        start = Math.max(start + 1, end - safeOverlap);
    }
    return chunks;
}
/**
 * Convierte ítems de la colección `catalog` en un bloque de texto oficial.
 */
function buildCatalogKnowledgeText(items) {
    if (!Array.isArray(items) || items.length === 0)
        return '';
    const lines = [];
    for (const item of items) {
        if (!item || item.active === false)
            continue;
        const name = String(item.name || '').trim();
        if (!name)
            continue;
        const price = item.price != null && item.price !== '' ? `${item.price} ${String(item.currency || 'USD').toUpperCase()}` : 'Consultar precio';
        const category = item.category ? ` [${String(item.category).trim()}]` : '';
        const desc = item.description ? ` — ${String(item.description).replace(/\s+/g, ' ').trim().slice(0, 240)}` : '';
        lines.push(`- ${name}${category}: ${price}${desc}`);
    }
    if (lines.length === 0)
        return '';
    return lines.join('\n');
}
/**
 * Construye la lista unificada de fuentes oficiales del negocio
 * (archivos de conocimiento, productos, páginas web sincronizadas y catálogo).
 */
function collectOfficialKnowledgeSources(opts) {
    const cfg = opts.agentConfig || {};
    const sources = [];
    for (const f of [...(cfg.knowledgeFiles || []), ...(cfg.productFiles || [])]) {
        const content = typeof f?.content === 'string' ? f.content.trim() : '';
        if (content) {
            sources.push({ name: String(f?.name || 'Documento'), content });
        }
    }
    for (const ws of cfg.websiteSources || []) {
        const content = typeof ws?.content === 'string' ? ws.content.trim() : '';
        if (content) {
            const label = ws?.title ? `WEB: ${ws.title}` : `WEB: ${ws?.url || 'Sitio oficial'}`;
            sources.push({ name: label, content });
        }
    }
    const catalogText = buildCatalogKnowledgeText(opts.catalogItems || []);
    if (catalogText) {
        sources.push({ name: 'CATÁLOGO OFICIAL DEL NEGOCIO', content: catalogText });
    }
    return sources;
}
/**
 * Texto completo concatenado (para validación determinística de precios/promos/envíos
 * y para Prueba de Fuego). Sin truncado agresivo que provoque falsos positivos.
 */
function buildFullOfficialSourceText(sources, maxTotalChars = 120000) {
    const combined = sources
        .filter((s) => s.content.trim().length > 0)
        .map((s) => `=== ${s.name} ===\n${s.content.trim()}`)
        .join('\n\n');
    return combined.length > maxTotalChars ? combined.slice(0, maxTotalChars) : combined;
}
/**
 * RAG ligero sin recortes ciegos:
 * - Si todas las fuentes caben en maxChars (default 14,000), las incluye completas.
 * - Si superan maxChars, fragmenta todo y selecciona los bloques más relevantes
 *   para la consulta actual + historial reciente, respetando el orden lógico.
 */
function retrieveRelevantKnowledge(opts) {
    const maxChars = opts.maxChars ?? 14000;
    const nonEmpty = opts.sources.filter((s) => s.content && s.content.trim().length > 0);
    const full = nonEmpty.map((s) => `=== ${s.name} ===\n${s.content.trim()}`).join('\n\n');
    const totalSourceChars = full.length;
    if (totalSourceChars === 0) {
        return { context: '', totalSourceChars: 0, chunksUsed: 0, truncated: false };
    }
    if (totalSourceChars <= maxChars) {
        return { context: full, totalSourceChars, chunksUsed: nonEmpty.length, truncated: false };
    }
    const allChunks = [];
    for (const s of nonEmpty) {
        allChunks.push(...chunkKnowledgeDocument(s.name, s.content, 900, 140));
    }
    const queryTokens = tokenizeQuery(opts.query);
    const historyTokens = tokenizeQuery((opts.recentHistory || '').slice(-600));
    const queryNumbers = (String(opts.query || '').match(/\d{2,}/g) || []);
    const scored = allChunks.map((chunk, globalIdx) => {
        const normText = normalizeText(chunk.text);
        const normSource = normalizeText(chunk.sourceName);
        let score = 0;
        // Prioridad fuerte a la pregunta actual
        for (const tok of queryTokens) {
            if (normText.includes(tok)) {
                score += 5;
            }
            if (normSource.includes(tok)) {
                score += 3;
            }
        }
        // Números/códigos/precios exactos
        for (const num of queryNumbers) {
            if (normText.includes(num))
                score += 6;
        }
        // Contexto del historial reciente
        for (const tok of historyTokens) {
            if (normText.includes(tok))
                score += 1.5;
        }
        // Pequeño bonus al primer bloque de cada fuente (identidad/resumen/precios base)
        if (chunk.index === 0)
            score += 2.5;
        // Bonus ligero si es el catálogo oficial
        if (normSource.includes('catalogo oficial'))
            score += 2;
        return { chunk, globalIdx, score };
    });
    scored.sort((a, b) => (b.score - a.score) || (a.globalIdx - b.globalIdx));
    const selected = [];
    let usedChars = 0;
    for (const item of scored) {
        const formattedLen = item.chunk.sourceName.length + item.chunk.text.length + 14;
        if (selected.length > 0 && usedChars + formattedLen > maxChars)
            continue;
        if (selected.length === 0 && formattedLen > maxChars) {
            selected.push({
                ...item,
                chunk: { ...item.chunk, text: item.chunk.text.slice(0, maxChars - 40) },
            });
            usedChars = maxChars;
            break;
        }
        selected.push(item);
        usedChars += formattedLen;
        if (usedChars >= maxChars)
            break;
    }
    // Reordenar por fuente y posición original para lectura coherente
    selected.sort((a, b) => a.globalIdx - b.globalIdx);
    const context = selected
        .map((s) => `=== ${s.chunk.sourceName} ===\n${s.chunk.text}`)
        .join('\n\n');
    return {
        context,
        totalSourceChars,
        chunksUsed: selected.length,
        truncated: true,
    };
}
//# sourceMappingURL=knowledgeRag.js.map