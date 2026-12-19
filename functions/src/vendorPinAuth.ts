// Autorización de setVendorPin — extraída para poder testear el caso de
// bootstrap del primer Owner sin depender de Firestore/emulador (mismo
// patrón que sendMessageAuth.ts). LOOP DE EMERGENCIA 2026-09-09: un tenant
// recién creado tiene todos sus Owners en status:'prepared' — nadie tiene
// una membership 'active' de Owner/Admin todavía, así que la regla normal
// (solo Owner/Admin activo administra accesos) deja al tenant sin forma de
// arrancar: nadie puede llamar setVendorPin para activar al primer Owner,
// ni siquiera el propio Owner (todavía no tiene acceso). El bootstrap de
// SuperAdmin cierra ese círculo, y SOLO ese.

export interface VendorPinAuthInput {
  isSuperAdmin: boolean;
  callerMembership: { status: string; role: string } | null;
  targetMembershipRole: string;
  tenantHasActiveOwner: boolean;
  /**
   * Rescate explícito del SuperAdmin global ("romper el vidrio"): lo pide la
   * UI como una acción aparte y confirmada, nunca como reintento silencioso.
   */
  breakGlass?: boolean;
}

export interface VendorPinAuthResult {
  allowed: boolean;
  /** Por qué camino se autorizó — 'break-glass' es el único que se audita. */
  via?: 'tenant-admin' | 'bootstrap' | 'break-glass';
  reason?: 'no-active-admin';
}

/**
 * Camino normal: el caller tiene una membership activa de Owner/Admin EN
 * ESTE MISMO tenant — la consulta que resuelve `callerMembership` ya está
 * scoped por tenantId (`memberships/{uid}_{tenantId}`), así que una
 * membership activa en OTRO tenant nunca llega acá como no-null (aísla
 * automáticamente el bootstrap de cross-tenant).
 *
 * Camino de bootstrap (SuperAdmin): solo aplica cuando (a) el tenant no
 * tiene NINGÚN Owner activo todavía y (b) la membership objetivo es de rol
 * Owner — nunca para activar un vendedor/Admin común, y se apaga solo (no
 * hace falta revocarlo a mano) apenas exista al menos un Owner activo,
 * incluso para otro Owner distinto.
 */
export function checkVendorPinAuth(input: VendorPinAuthInput): VendorPinAuthResult {
  if (
    input.callerMembership?.status === 'active' &&
    (input.callerMembership.role === 'Owner' || input.callerMembership.role === 'Admin')
  ) {
    return { allowed: true, via: 'tenant-admin' };
  }

  if (input.isSuperAdmin && input.targetMembershipRole === 'Owner' && !input.tenantHasActiveOwner) {
    return { allowed: true, via: 'bootstrap' };
  }

  // Rescate del SuperAdmin (2026-09-30). El bootstrap de arriba se apaga apenas
  // el tenant tiene UN Owner activo, y ahí aparece el bloqueo real reportado en
  // USADITOS: el único Owner activo es justo quien perdió su código, nadie más
  // puede regenerárselo y el SuperAdmin quedaba afuera. Esto no debilita la
  // regla normal: exige SuperAdmin global Y un pedido explícito, sigue atado a
  // UNA membership concreta (el llamador ya resolvió tenantId desde ese mismo
  // doc, así que no hay forma de tocar otro tenant sin nombrarlo), y queda
  // registrado como evento de auditoría.
  if (input.isSuperAdmin && input.breakGlass === true) {
    return { allowed: true, via: 'break-glass' };
  }

  return { allowed: false, reason: 'no-active-admin' };
}

export interface BreakGlassAuditInput {
  tenantId: string;
  membershipId: string;
  targetName?: string | null;
  targetRole?: string | null;
  performedByUid: string;
  performedByEmail?: string | null;
  /** Transición que ejecutó setVendorPin: regenerate / attach / bootstrap. */
  mode?: string | null;
}

/**
 * Evento de auditoría del rescate. Pura a propósito: así un test puede
 * garantizar que NUNCA lleva el código, el hash ni la salt — solo quién,
 * a quién, en qué negocio y cuándo.
 */
export function buildBreakGlassAuditEvent(input: BreakGlassAuditInput): Record<string, unknown> {
  return {
    type: 'VENDOR_PIN_BREAK_GLASS',
    tenantId: input.tenantId,
    membershipId: input.membershipId,
    targetName: input.targetName ?? null,
    targetRole: input.targetRole ?? null,
    performedByUid: input.performedByUid,
    performedByEmail: input.performedByEmail ?? null,
    mode: input.mode ?? null,
  };
}

export interface PinLoginAllowedInput {
  membershipExists: boolean;
  membershipStatus: string | undefined;
  /**
   * uid real de Firebase Auth en la membership. Ausente/null = esta persona
   * nunca completó un acceso todavía.
   */
  membershipUserId?: string | null;
}

export interface PinLoginAllowedResult {
  allowed: boolean;
  reason?: 'no-membership' | 'not-active';
}

/**
 * LOOP — reutilización de teléfonos corporativos: loginWithPin nunca
 * chequeaba el estado real de la membership, solo que el hash del PIN
 * coincidiera contra vendor_credentials. Un vendedor desactivado
 * (status:'suspended') podía seguir sacando un customToken válido mientras
 * su PIN siguiera siendo el mismo — la desactivación bloqueaba acciones
 * puntuales después (sendWhatsappMessage, claimConversation, etc. ya exigen
 * status==='active'), pero nunca el login en sí. Esta es la única pieza que
 * realmente le corta el acceso desde la puerta.
 *
 * FIX 2026-09-09 — el chequeo anterior exigía status==='active' a secas, y
 * eso rompía el PRIMER acceso de todo vendedor nuevo: setVendorPin deja la
 * membership en 'pending' a propósito (con el email interno), porque es el
 * primer signInWithCustomToken el que dispara acceptTenantInvite y la
 * activa. Con la regla vieja ese primer login se denegaba y la membership
 * nunca llegaba a 'active' — nadie nuevo podía entrar nunca.
 *
 * 'pending' se acepta SOLO mientras la membership no tenga userId, o sea
 * mientras nadie la haya activado nunca. Desactivar NO produce ese estado
 * (setMembershipActive escribe 'suspended' y conserva el userId), así que
 * esto no reabre el agujero que cerró el chequeo original.
 */
export function checkPinLoginAllowed(input: PinLoginAllowedInput): PinLoginAllowedResult {
  if (!input.membershipExists) return { allowed: false, reason: 'no-membership' };
  if (input.membershipStatus === 'active') return { allowed: true };
  if (input.membershipStatus === 'pending' && !input.membershipUserId) return { allowed: true };
  return { allowed: false, reason: 'not-active' };
}

// ═══════════════════════════════════════════════════════════════════════
// H10 — GUARD DE SEGURIDAD DEL OBJETIVO EN setVendorPin
// Cierra las dos vías críticas de toma de cuenta (Loop 07 / Loop 08A):
//  - Nunca emitir/enganchar PIN sobre una cuenta SuperAdmin (ni siquiera
//    vía breakGlass).
//  - Un Admin jamás puede emitir/regenerar PIN sobre un Owner.
//  - Si la membership ya tiene un userId en Firebase Auth, solo se permite
//    enganchar/regenerar PIN si esa cuenta es una cuenta técnica de ESTE
//    mismo negocio (`vendedor.*@{tenantId}.usuarios.smartflow.internal`),
//    o si opera SuperAdmin con breakGlass explícito sobre una cuenta técnica
//    no-SuperAdmin. Nunca sobre cuentas humanas externas (Google/email real).
// ═══════════════════════════════════════════════════════════════════════

export function isTechnicalVendorEmail(email: string | null | undefined, tenantId?: string): boolean {
  if (!email || typeof email !== 'string') return false;
  const normalized = email.trim().toLowerCase();
  if (!normalized.endsWith('.usuarios.smartflow.internal')) return false;
  if (!normalized.startsWith('vendedor.')) return false;
  if (tenantId) {
    const expectedSuffix = `@${tenantId.trim().toLowerCase()}.usuarios.smartflow.internal`;
    return normalized.endsWith(expectedSuffix);
  }
  return true;
}

export interface VendorPinTargetSafetyInput {
  isSuperAdminCaller: boolean;
  callerRole: string | null | undefined;
  targetRole: string | null | undefined;
  isTargetSuperAdmin: boolean;
  targetUserId: string | null | undefined;
  targetAuthEmail: string | null | undefined;
  tenantId: string;
  breakGlass?: boolean;
}

export interface VendorPinTargetSafetyResult {
  allowed: boolean;
  reason?: 'target-is-superadmin' | 'admin-cannot-target-owner' | 'target-is-not-technical-account';
}

export function checkVendorPinTargetSafety(input: VendorPinTargetSafetyInput): VendorPinTargetSafetyResult {
  // 1. Jamás emitir PIN sobre una cuenta SuperAdmin bajo ninguna circunstancia.
  if (input.isTargetSuperAdmin) {
    return { allowed: false, reason: 'target-is-superadmin' };
  }

  // 2. Un Admin no puede emitir ni regenerar PIN de un Owner.
  if (!input.isSuperAdminCaller && input.callerRole === 'Admin' && input.targetRole === 'Owner') {
    return { allowed: false, reason: 'admin-cannot-target-owner' };
  }

  // 3. Si la membership ya está vinculada a una cuenta de Firebase Auth,
  //    verificar que sea una cuenta técnica de vendedor de ESTE negocio.
  //    (Excepción controlada: SuperAdmin + breakGlass sobre cuentas técnicas
  //    de otro tenant clonado, nunca sobre cuentas humanas reales).
  if (input.targetUserId) {
    const isTechnicalForTenant = isTechnicalVendorEmail(input.targetAuthEmail, input.tenantId);
    const isAnyTechnical = isTechnicalVendorEmail(input.targetAuthEmail);
    if (!isTechnicalForTenant) {
      if (input.isSuperAdminCaller && input.breakGlass === true && isAnyTechnical) {
        return { allowed: true };
      }
      return { allowed: false, reason: 'target-is-not-technical-account' };
    }
  }

  return { allowed: true };
}
