"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.META_GRAPH_VERSION = void 0;
exports.metaGraphUrl = metaGraphUrl;
exports.META_GRAPH_VERSION = 'v22.0';
function metaGraphUrl(path) {
    return `https://graph.facebook.com/${exports.META_GRAPH_VERSION}/${path.replace(/^\/+/, '')}`;
}
//# sourceMappingURL=metaGraph.js.map