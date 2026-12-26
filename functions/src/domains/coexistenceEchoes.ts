export interface NormalizedEchoMessage {
  wamid: string;
  customerWaId: string;
  phoneE164: string;
  text: string;
  type: 'text' | 'image' | 'audio' | 'document' | 'video' | 'sticker';
  timestampMs: number;
}

export function extractEchoMessageContent(echo: Record<string, any>): {
  text: string;
  type: NormalizedEchoMessage['type'];
} {
  const rawType = String(echo?.type || 'text').toLowerCase();

  if (rawType === 'text') {
    const body = typeof echo?.text?.body === 'string' ? echo.text.body.trim() : '';
    return { text: body || '[Mensaje enviado desde WhatsApp]', type: 'text' };
  }
  if (rawType === 'image') {
    const caption = typeof echo?.image?.caption === 'string' ? echo.image.caption.trim() : '';
    return { text: caption || '[Imagen enviada desde WhatsApp]', type: 'image' };
  }
  if (rawType === 'audio') {
    return { text: '[Audio enviado desde WhatsApp]', type: 'audio' };
  }
  if (rawType === 'video') {
    const caption = typeof echo?.video?.caption === 'string' ? echo.video.caption.trim() : '';
    return { text: caption || '[Video enviado desde WhatsApp]', type: 'video' };
  }
  if (rawType === 'document') {
    const filename = typeof echo?.document?.filename === 'string' ? echo.document.filename.trim() : 'archivo';
    return { text: `[Documento enviado desde WhatsApp: ${filename}]`, type: 'document' };
  }
  if (rawType === 'sticker') {
    return { text: '[Sticker enviado desde WhatsApp]', type: 'sticker' };
  }
  return { text: '[Mensaje enviado desde WhatsApp]', type: 'text' };
}

/**
 * Normaliza los eventos `smb_message_echoes` de WhatsApp Coexistente enviados por Meta
 * cuando el negocio responde manualmente desde la app de WhatsApp Business o WhatsApp Web.
 */
export function parseSmbMessageEchoes(change: Record<string, any> | null | undefined): NormalizedEchoMessage[] {
  if (!change || change.field !== 'smb_message_echoes') return [];
  const echoes = change.value?.message_echoes;
  if (!Array.isArray(echoes)) return [];

  const result: NormalizedEchoMessage[] = [];
  for (const echo of echoes) {
    const wamid = typeof echo?.id === 'string' ? echo.id.trim() : '';
    const rawTo = typeof echo?.to === 'string' ? echo.to.replace(/[^\d]/g, '') : '';
    if (!wamid || !rawTo) continue;

    const { text, type } = extractEchoMessageContent(echo);
    const tsSec = Number(echo?.timestamp);
    const timestampMs = Number.isFinite(tsSec) && tsSec > 0 ? tsSec * 1000 : Date.now();

    result.push({
      wamid,
      customerWaId: rawTo,
      phoneE164: `+${rawTo}`,
      text,
      type,
      timestampMs,
    });
  }
  return result;
}
