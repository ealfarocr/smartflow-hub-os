declare global {
  interface Window {
    FB?: any;
    fbAsyncInit?: () => void;
  }
}

let sdkPromise: Promise<void> | null = null;

/**
 * Valida que el origen del postMessage sea realmente de Facebook.
 * Previene ataques por dominios que terminen con 'facebook.com'.
 */
export const isValidFacebookOrigin = (origin: string): boolean => {
  try {
    const hostname = new URL(origin).hostname;
    return hostname === 'facebook.com' || hostname.endsWith('.facebook.com');
  } catch {
    return false;
  }
};

export type EmbeddedSignupConnectionType = 'api' | 'coexistent';

export interface EmbeddedSignupExtras {
  setup: Record<string, never>;
  featureType?: 'whatsapp_business_app_onboarding';
  sessionInfoVersion: '3';
}

export function buildEmbeddedSignupExtras(
  connectionType: EmbeddedSignupConnectionType
): EmbeddedSignupExtras {
  if (connectionType === 'coexistent') {
    return {
      setup: {},
      featureType: 'whatsapp_business_app_onboarding',
      sessionInfoVersion: '3',
    };
  }
  return {
    setup: {},
    sessionInfoVersion: '3',
  };
}

export interface ParsedEmbeddedSignupSession {
  wabaId: string;
  phoneNumberId: string;
  resolvedConnectionType: EmbeddedSignupConnectionType;
}

export function parseEmbeddedSignupMessage(
  rawData: unknown,
  fallbackConnectionType: EmbeddedSignupConnectionType
): ParsedEmbeddedSignupSession | null {
  let data: any = null;
  if (typeof rawData === 'string') {
    try {
      data = JSON.parse(rawData);
    } catch {
      return null;
    }
  } else if (rawData && typeof rawData === 'object') {
    data = rawData;
  } else {
    return null;
  }

  if (
    data?.type !== 'WA_EMBEDDED_SIGNUP' ||
    !data?.data?.waba_id ||
    !data?.data?.phone_number_id
  ) {
    return null;
  }

  let resolvedConnectionType: EmbeddedSignupConnectionType = fallbackConnectionType;
  if (data.event === 'FINISH_WHATSAPP_BUSINESS_APP_ONBOARDING') {
    resolvedConnectionType = 'coexistent';
  } else if (data.event === 'FINISH') {
    resolvedConnectionType = 'api';
  }

  return {
    wabaId: String(data.data.waba_id),
    phoneNumberId: String(data.data.phone_number_id),
    resolvedConnectionType,
  };
}

/**
 * Carga el SDK de JavaScript de Facebook una sola vez y lo inicializa con el
 * App ID de SmartFlow Hub Connect. Llamadas repetidas devuelven la misma promesa.
 */
export function loadFacebookSdk(): Promise<void> {
  if (sdkPromise) return sdkPromise;

  sdkPromise = new Promise((resolve, reject) => {
    if (typeof window === 'undefined') {
      sdkPromise = null;
      reject(new Error('loadFacebookSdk solo puede ejecutarse en el navegador'));
      return;
    }

    if (window.FB) {
      resolve();
      return;
    }

    window.fbAsyncInit = () => {
      window.FB!.init({
        appId: import.meta.env.VITE_META_APP_ID,
        version: 'v25.0', // v17.0 está deprecada por Meta (causaba "Identificador de aplicación no válido"); v25.0 confirmada funcionando en la herramienta de prueba de Meta
        xfbml: false,
      });
      resolve();
    };

    if (document.getElementById('facebook-jssdk')) return;

    const script = document.createElement('script');
    script.id = 'facebook-jssdk';
    script.src = 'https://connect.facebook.net/es_LA/sdk.js';
    script.async = true;
    script.defer = true;
    script.onerror = () => {
      script.remove();
      sdkPromise = null;
      reject(new Error('No se pudo cargar el SDK de Facebook'));
    };
    document.body.appendChild(script);
  });

  return sdkPromise;
}

export interface EmbeddedSignupResult {
  code: string;
  wabaId: string;
  phoneNumberId: string;
  resolvedConnectionType: EmbeddedSignupConnectionType;
}

/**
 * Abre el popup de Embedded Signup de Meta y resuelve con el código de
 * autorización más la cuenta de WhatsApp (waba_id) y el número (phone_number_id)
 * que Meta manda por postMessage mientras el popup sigue abierto.
 */
export function launchWhatsappEmbeddedSignup(
  connectionType: EmbeddedSignupConnectionType
): Promise<EmbeddedSignupResult> {
  return new Promise((resolve, reject) => {
    let sessionData: ParsedEmbeddedSignupSession | null = null;

    const handleMessage = (event: MessageEvent) => {
      if (!isValidFacebookOrigin(event.origin)) return;
      const parsed = parseEmbeddedSignupMessage(event.data, connectionType);
      if (parsed) {
        sessionData = parsed;
      }
    };

    window.addEventListener('message', handleMessage);

    if (!window.FB) {
      window.removeEventListener('message', handleMessage);
      reject(new Error('El SDK de Facebook no está cargado. Llamá a loadFacebookSdk() primero.'));
      return;
    }

    window.FB.login(
      (response: any) => {
        window.removeEventListener('message', handleMessage);

        const code = response?.authResponse?.code;
        if (!code) {
          reject(new Error('Cancelaste la conexión o Meta no devolvió un código de autorización'));
          return;
        }
        if (!sessionData?.wabaId || !sessionData?.phoneNumberId) {
          reject(new Error('Meta no devolvió la cuenta de WhatsApp o el número seleccionado'));
          return;
        }
        resolve({
          code,
          wabaId: sessionData.wabaId,
          phoneNumberId: sessionData.phoneNumberId,
          resolvedConnectionType: sessionData.resolvedConnectionType,
        });
      },
      {
        config_id: import.meta.env.VITE_WHATSAPP_CONFIG_ID,
        response_type: 'code',
        override_default_response_type: true,
        extras: buildEmbeddedSignupExtras(connectionType),
      }
    );
  });
}
