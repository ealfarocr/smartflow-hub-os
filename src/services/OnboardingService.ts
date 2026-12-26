import { createUserWithEmailAndPassword } from 'firebase/auth';
import { doc, setDoc, serverTimestamp } from 'firebase/firestore';
import { auth, db } from '@/lib/firebase';
import { AIAgentConfig, TenantFeatures, TenantPlan } from '@/types';
import { slugifyTenantId } from '@/utils/slug';
import { getIndustryTemplate } from '@/utils/industryTemplates';
import { createAgentVersionSnapshot } from '@/modules/ai-agent/agentVersioning';

export interface OnboardingData {
  businessName: string;
  tradeName: string; // El subdominio deseado
  email: string;
  password?: string;
  phone: string;
  industry: string;
  selectedFeatures: string[]; // Viene como array de llaves desde el Checkout
  currency?: string;
  initialAgentKnowledge?: string;
  initialPromptOverrides?: string;
  billingSummary?: {
    finalTotal: number;
    packKey?: string | null;
    promoCode?: string | null;
  };
  whatsappConfig?: {
    businessId: string;
    accessToken: string;
  };
}

function buildUniqueTenantId(tradeName: string): string {
  const slug = slugifyTenantId(tradeName);
  if (!slug) return `t-${Date.now()}`;
  if (slug.startsWith('t-')) return slug;
  const suffix = Math.random().toString(36).slice(2, 6);
  return `${slug}-${suffix}`;
}

export const OnboardingService = {
  /**
   * Registra un nuevo negocio y su dueño en un solo paso
   */
  async registerNewBusiness(data: OnboardingData) {
    // 1. Crear el usuario en Auth (si viene con password)
    // Nota: Si ya está logueado con Google, usamos auth.currentUser directamente.
    let user;
    if (data.password) {
      const cred = await createUserWithEmailAndPassword(auth, data.email, data.password);
      user = cred.user;

      // Crear perfil de usuario
      await setDoc(doc(db, 'users', user.uid), {
        id: user.uid,
        name: data.businessName,
        email: data.email,
        isActive: true,
        createdAt: new Date().toISOString()
      });
    } else {
      // Caso Google Login (ya autenticado)
      user = auth.currentUser;
      if (!user) throw new Error('No hay una sesión activa para completar el registro.');
    }

    // 2. Determinar un Tenant ID único sin depender de lecturas anónimas a /tenants
    const tenantId = buildUniqueTenantId(data.tradeName || data.businessName);
    const now = new Date().toISOString();
    const hasWhatsapp = data.selectedFeatures.includes('hasMultiAgent');

    // Convertir array de features a objeto TenantFeatures
    const featuresObj: TenantFeatures = {
      hasCrm: true, // Siempre incluido
      hasTasks: true, // Siempre incluido (Free Hook)
      hasMultiAgent: hasWhatsapp,
      hasMultiAgentPanel: hasWhatsapp || data.selectedFeatures.includes('hasMultiAgentPanel'),
      hasAiAgent: data.selectedFeatures.includes('hasAiAgent'),
      hasQualityAuditor: data.selectedFeatures.includes('hasQualityAuditor'),
      hasPaymentLinks: data.selectedFeatures.includes('hasPaymentLinks'),
      hasQuotes: data.selectedFeatures.includes('hasQuotes'),
      hasCatalog: data.selectedFeatures.includes('hasCatalog'),
      hasAgenda: data.selectedFeatures.includes('hasAgenda'),
      hasPackages: true, // Gratis con CRM Base
      hasIntegrations: hasWhatsapp || data.selectedFeatures.includes('hasIntegrations'),
    };

    await setDoc(doc(db, 'tenants', tenantId), {
      id: tenantId,
      name: data.businessName,
      tradeName: data.tradeName || slugifyTenantId(data.businessName),
      ownerEmail: data.email,
      plan: 'starter' as TenantPlan,
      status: 'active',
      features: featuresObj,
      industry: data.industry,
      createdAt: now,
      createdBy: user.uid,
      ...(data.billingSummary ? { billingSummary: data.billingSummary } : {}),
      whatsappConfig: data.whatsappConfig || null,
    });

    // 3. Crear Membresía Owner ACTIVA directamente
    await setDoc(doc(db, 'memberships', `${user.uid}_${tenantId}`), {
      userId: user.uid,
      name: data.businessName,
      email: data.email,
      tenantId,
      role: 'Owner',
      status: 'active',
      joinedAt: serverTimestamp(),
    });

    // 4. Configuración inicial (Settings) con plantilla de pipeline por industria
    const industryTemplate = getIndustryTemplate(data.industry);
    const initialKnowledge = (data.initialAgentKnowledge || '').trim();
    const initialOverrides = (data.initialPromptOverrides || '').trim();

    let aiAgentConfig: AIAgentConfig | undefined;
    if (initialKnowledge || initialOverrides) {
      const baseAgentConfig: AIAgentConfig = {
        knowledgeFiles: initialKnowledge
          ? [{ name: 'Información del proyecto', url: 'manual', type: 'text/plain', content: initialKnowledge }]
          : [],
        productFiles: [],
        ...(initialOverrides ? { promptOverrides: initialOverrides } : {}),
        defaultBotEnabled: true,
      };
      const initialVersions = createAgentVersionSnapshot(baseAgentConfig, initialKnowledge, {
        createdBy: data.email || user.uid,
        note: 'Configuración inicial del onboarding',
      });
      aiAgentConfig = {
        ...baseAgentConfig,
        configVersions: initialVersions,
      };
    }

    const initialSettings = {
      tenantId,
      company: {
        legalName: data.businessName,
        tradeName: data.businessName,
        email: data.email,
        phone: data.phone,
      },
      commercial: {
        currency: data.currency || industryTemplate.defaultCurrency,
        quoteValidityDays: 15,
        maxDiscountPercent: 10,
        taxRatePercent: 0,
        defaultPaymentTerms: '',
      },
      pipeline: {
        stages: industryTemplate.stages.map((s, idx) => ({
          id: s.id,
          label: s.label,
          order: idx,
          color: s.color,
          isDefault: idx === 0,
          isClosed: s.id === 'venta-realizada' || s.id === 'perdido',
        })),
      },
      features: featuresObj,
      ...(aiAgentConfig ? { aiAgentConfig } : {}),
      onboarding: {
        registeredAt: serverTimestamp(),
        dismissedNotificationIds: [],
        lastNotificationDate: null,
      },
      updatedAt: serverTimestamp(),
    };

    await setDoc(doc(db, 'settings', tenantId), initialSettings, { merge: true });

    return { tenantId, userId: user.uid };
  }
};
