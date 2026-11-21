import { describe, it, expect, vi } from 'vitest';
import {
  checkMembershipAuth,
  checkConversationTenantMatch,
  checkConversationSendAccess,
  buildMetaErrorDetail,
} from './sendMessageAuth';

describe('checkMembershipAuth — fix outbound SuperAdmin (LOOP)', () => {
  it('1. SuperAdmin sin membership activa -> ALLOW', () => {
    const result = checkMembershipAuth({ isSuperAdmin: true, membership: null });
    expect(result.allowed).toBe(true);
  });

  it('2. Usuario normal sin membership -> DENY', () => {
    const result = checkMembershipAuth({ isSuperAdmin: false, membership: null });
    expect(result.allowed).toBe(false);
    expect(result.reason).toBe('no-active-membership');
  });

  it('2b. Usuario normal con membership pero status no activa -> DENY', () => {
    const result = checkMembershipAuth({ isSuperAdmin: false, membership: { status: 'prepared', role: 'Owner' } });
    expect(result.allowed).toBe(false);
    expect(result.reason).toBe('no-active-membership');
  });

  it('3. Usuario normal con membership activa y rol permitido -> ALLOW', () => {
    const result = checkMembershipAuth({ isSuperAdmin: false, membership: { status: 'active', role: 'Asesor Comercial' } });
    expect(result.allowed).toBe(true);
  });

  it('4. Rol Solo lectura -> DENY', () => {
    const result = checkMembershipAuth({ isSuperAdmin: false, membership: { status: 'active', role: 'Solo lectura' } });
    expect(result.allowed).toBe(false);
    expect(result.reason).toBe('read-only-role');
  });

  it('SuperAdmin con membership Solo lectura igual entra por el bypass (rol no importa para SuperAdmin)', () => {
    const result = checkMembershipAuth({ isSuperAdmin: true, membership: { status: 'active', role: 'Solo lectura' } });
    expect(result.allowed).toBe(true);
  });
});

describe('checkConversationTenantMatch — guard cross-tenant (se preserva, aplica también a SuperAdmin)', () => {
  it('5. Tenant de la conversación coincide con el solicitado -> true', () => {
    expect(checkConversationTenantMatch('t-usaditos', 't-usaditos')).toBe(true);
  });

  it('7. Conversation tenant mismatch -> false (usuario normal)', () => {
    expect(checkConversationTenantMatch('t-otro-negocio', 't-usaditos')).toBe(false);
  });

  it('6. SuperAdmin cross-tenant -> DENY (checkMembershipAuth permite por bypass, pero checkConversationTenantMatch igual bloquea — este checkpoint no distingue SuperAdmin, aplica a todos igual)', () => {
    const membershipStep = checkMembershipAuth({ isSuperAdmin: true, membership: null });
    expect(membershipStep.allowed).toBe(true); // pasa el checkpoint 1 (bypass)
    const tenantStep = checkConversationTenantMatch('t-otro-negocio', 't-usaditos');
    expect(tenantStep).toBe(false); // pero el checkpoint 2 lo bloquea igual
  });
});

describe('buildMetaErrorDetail — P0 USADITOS 2026-09-14: subcode ausente no debe crashear la persistencia', () => {
  it('Meta manda error_subcode -> se preserva tal cual', () => {
    const detail = buildMetaErrorDetail(400, { type: 'OAuthException', code: 190, error_subcode: 463, fbtrace_id: 'abc123' });
    expect(detail).toEqual({ httpStatus: 400, type: 'OAuthException', code: 190, subcode: 463, fbtraceId: 'abc123' });
  });

  it('reproduce el caso real de hoy: OAuthException code:1 sin error_subcode -> subcode:null, nunca undefined', () => {
    const detail = buildMetaErrorDetail(500, { type: 'OAuthException', code: 1, fbtrace_id: 'Aosj6mgEU-FaB_PJA5SycIU' });
    expect(detail.subcode).toBe(null);
    expect(detail.subcode).not.toBe(undefined);
    expect(detail).toEqual({ httpStatus: 500, type: 'OAuthException', code: 1, subcode: null, fbtraceId: 'Aosj6mgEU-FaB_PJA5SycIU' });
  });

  it('bodyData.error viene undefined (respuesta HTTP sin cuerpo de error parseable) -> todos los campos quedan null, nunca undefined', () => {
    const detail = buildMetaErrorDetail(500, undefined);
    expect(Object.values(detail)).not.toContain(undefined);
    expect(detail).toEqual({ httpStatus: 500, type: null, code: null, subcode: null, fbtraceId: null });
  });

  it('ningún campo del resultado es undefined bajo ninguna combinación — es justamente lo que Firestore rechaza', () => {
    const cases = [
      { type: 'X', code: 1 },
      { code: 1, error_subcode: 2 },
      {},
    ];
    for (const c of cases) {
      const detail = buildMetaErrorDetail(500, c);
      for (const v of Object.values(detail)) {
        expect(v).not.toBe(undefined);
      }
    }
  });
});

// 8. Integration tenant mismatch -> DENY: no existe una función pura separada
// para este caso porque no hace falta — sendWhatsappMessage (index.ts, paso 3)
// obtiene la integración con `.where('tenantId', '==', tenantId)`, por lo que
// es estructuralmente imposible que integrationSnapshot.docs[0] pertenezca a
// un tenant distinto al solicitado. Verificado por lectura de código, no por
// test unitario (no hay lógica de decisión que testear, es una propiedad de
// la query de Firestore).

describe('checkConversationSendAccess — ownership policy (CORRECTION 04)', () => {
  it('E. Advisor A + conversación Advisor B -> DENIED (not-assigned-advisor)', () => {
    const res = checkConversationSendAccess({
      isSuperAdmin: false,
      role: 'Asesor Comercial',
      conversationAdvisorId: 'advisor-B',
      uid: 'advisor-A',
    });
    expect(res.allowed).toBe(false);
    expect(res.reason).toBe('not-assigned-advisor');
  });

  it('F. Técnico A + conversación ajena -> DENIED (not-assigned-advisor)', () => {
    const res = checkConversationSendAccess({
      isSuperAdmin: false,
      role: 'Técnico',
      conversationAdvisorId: 'advisor-B',
      uid: 'tecnico-A',
    });
    expect(res.allowed).toBe(false);
    expect(res.reason).toBe('not-assigned-advisor');
  });

  it('G. Advisor asignado -> ALLOWED', () => {
    const res = checkConversationSendAccess({
      isSuperAdmin: false,
      role: 'Asesor Comercial',
      conversationAdvisorId: 'advisor-A',
      uid: 'advisor-A',
    });
    expect(res.allowed).toBe(true);
  });

  it('H. Técnico asignado -> ALLOWED', () => {
    const res = checkConversationSendAccess({
      isSuperAdmin: false,
      role: 'Técnico',
      conversationAdvisorId: 'tecnico-A',
      uid: 'tecnico-A',
    });
    expect(res.allowed).toBe(true);
  });

  it('I. Owner mismo tenant -> ALLOWED (incluso con otro asesor asignado)', () => {
    const res = checkConversationSendAccess({
      isSuperAdmin: false,
      role: 'Owner',
      conversationAdvisorId: 'advisor-B',
      uid: 'owner-uid',
    });
    expect(res.allowed).toBe(true);
  });

  it('J. Admin mismo tenant -> ALLOWED (incluso con otro asesor asignado)', () => {
    const res = checkConversationSendAccess({
      isSuperAdmin: false,
      role: 'Admin',
      conversationAdvisorId: 'advisor-B',
      uid: 'admin-uid',
    });
    expect(res.allowed).toBe(true);
  });

  it('K. SuperAdmin + tenant match -> ALLOWED (bypass de rol)', () => {
    const res = checkConversationSendAccess({
      isSuperAdmin: true,
      role: null,
      conversationAdvisorId: 'advisor-B',
      uid: 'superadmin-uid',
    });
    expect(res.allowed).toBe(true);
  });

  it('L. Advisor sobre conversación sin asignar -> DENIED (unassigned-conversation)', () => {
    const res = checkConversationSendAccess({
      isSuperAdmin: false,
      role: 'Asesor Comercial',
      conversationAdvisorId: null,
      uid: 'advisor-A',
    });
    expect(res.allowed).toBe(false);
    expect(res.reason).toBe('unassigned-conversation');
  });

  it('L2. Advisor sobre conversación con advisorId vacío -> DENIED (unassigned-conversation)', () => {
    const res = checkConversationSendAccess({
      isSuperAdmin: false,
      role: 'Asesor Comercial',
      conversationAdvisorId: '',
      uid: 'advisor-A',
    });
    expect(res.allowed).toBe(false);
    expect(res.reason).toBe('unassigned-conversation');
  });

  it('M. Técnico sobre conversación sin asignar -> DENIED (unassigned-conversation)', () => {
    const res = checkConversationSendAccess({
      isSuperAdmin: false,
      role: 'Técnico',
      conversationAdvisorId: null,
      uid: 'tecnico-A',
    });
    expect(res.allowed).toBe(false);
    expect(res.reason).toBe('unassigned-conversation');
  });

  it('N. Owner sobre conversación sin asignar -> ALLOWED', () => {
    const res = checkConversationSendAccess({
      isSuperAdmin: false,
      role: 'Owner',
      conversationAdvisorId: null,
      uid: 'owner-uid',
    });
    expect(res.allowed).toBe(true);
  });

  it('N2. Admin sobre conversación sin asignar -> ALLOWED', () => {
    const res = checkConversationSendAccess({
      isSuperAdmin: false,
      role: 'Admin',
      conversationAdvisorId: null,
      uid: 'admin-uid',
    });
    expect(res.allowed).toBe(true);
  });
});

describe('sendWhatsappMessage — pipeline de autorización y guardias de seguridad (CORRECTION 04)', () => {
  interface PipelineContext {
    authUid?: string;
    isSuperAdmin?: boolean;
    membership?: { status: string; role: string } | null;
    requestedTenantId: string;
    conversation?: { tenantId: string; advisorId?: string | null } | null;
  }

  function simulateSendWhatsappPipeline(ctx: PipelineContext, callbacks: {
    callGraph: () => void;
    persistMessage: () => void;
    updateConversation: () => void;
  }): { allowed: boolean; error?: string } {
    // 1. Auth check
    if (!ctx.authUid) {
      return { allowed: false, error: 'Usuario no autenticado' };
    }

    // 2. Membership & role check
    const membershipAuth = checkMembershipAuth({
      isSuperAdmin: ctx.isSuperAdmin ?? false,
      membership: ctx.membership ?? null,
    });
    if (!membershipAuth.allowed) {
      return {
        allowed: false,
        error: membershipAuth.reason === 'read-only-role'
          ? 'Tu rol es de solo lectura — no podés enviar mensajes.'
          : 'No tienes una membresía activa en este tenant',
      };
    }

    // 4. Conversation read & tenant match
    if (!ctx.conversation) {
      return { allowed: false, error: 'Conversación no encontrada' };
    }
    if (!checkConversationTenantMatch(ctx.conversation.tenantId, ctx.requestedTenantId)) {
      return { allowed: false, error: 'Esta conversación no pertenece a tu negocio.' };
    }

    // 4b. Conversation ownership check (CORRECTION 04)
    const access = checkConversationSendAccess({
      isSuperAdmin: ctx.isSuperAdmin ?? false,
      role: ctx.membership?.role ?? null,
      conversationAdvisorId: ctx.conversation.advisorId,
      uid: ctx.authUid,
    });
    if (!access.allowed) {
      return {
        allowed: false,
        error: access.reason === 'unassigned-conversation'
          ? 'La conversación no tiene asesor asignado. Tómala primero.'
          : 'Esta conversación está asignada a otro asesor.',
      };
    }

    // Si pasa todas las guardias, ejecuta Graph y persistencia
    callbacks.callGraph();
    callbacks.persistMessage();
    callbacks.updateConversation();
    return { allowed: true };
  }

  it('A. unauthenticated -> DENIED; Graph NO llamado, mensaje NO persistido, conversación NO actualizada', () => {
    const callGraph = vi.fn();
    const persistMessage = vi.fn();
    const updateConversation = vi.fn();
    const res = simulateSendWhatsappPipeline(
      { requestedTenantId: 'tA', conversation: { tenantId: 'tA', advisorId: 'u1' } },
      { callGraph, persistMessage, updateConversation }
    );
    expect(res.allowed).toBe(false);
    expect(res.error).toBe('Usuario no autenticado');
    expect(callGraph).not.toHaveBeenCalled();
    expect(persistMessage).not.toHaveBeenCalled();
    expect(updateConversation).not.toHaveBeenCalled();
  });

  it('B. inactive membership -> DENIED; Graph NO llamado, mensaje NO persistido', () => {
    const callGraph = vi.fn();
    const persistMessage = vi.fn();
    const updateConversation = vi.fn();
    const res = simulateSendWhatsappPipeline(
      {
        authUid: 'u1',
        membership: { status: 'suspended', role: 'Asesor Comercial' },
        requestedTenantId: 'tA',
        conversation: { tenantId: 'tA', advisorId: 'u1' },
      },
      { callGraph, persistMessage, updateConversation }
    );
    expect(res.allowed).toBe(false);
    expect(res.error).toBe('No tienes una membresía activa en este tenant');
    expect(callGraph).not.toHaveBeenCalled();
    expect(persistMessage).not.toHaveBeenCalled();
    expect(updateConversation).not.toHaveBeenCalled();
  });

  it('C. Solo lectura -> DENIED; Graph NO llamado, mensaje NO persistido', () => {
    const callGraph = vi.fn();
    const persistMessage = vi.fn();
    const updateConversation = vi.fn();
    const res = simulateSendWhatsappPipeline(
      {
        authUid: 'u1',
        membership: { status: 'active', role: 'Solo lectura' },
        requestedTenantId: 'tA',
        conversation: { tenantId: 'tA', advisorId: 'u1' },
      },
      { callGraph, persistMessage, updateConversation }
    );
    expect(res.allowed).toBe(false);
    expect(res.error).toBe('Tu rol es de solo lectura — no podés enviar mensajes.');
    expect(callGraph).not.toHaveBeenCalled();
    expect(persistMessage).not.toHaveBeenCalled();
    expect(updateConversation).not.toHaveBeenCalled();
  });

  it('D. Tenant A + conversation Tenant B -> DENIED; Graph NO llamado, mensaje NO persistido', () => {
    const callGraph = vi.fn();
    const persistMessage = vi.fn();
    const updateConversation = vi.fn();
    const res = simulateSendWhatsappPipeline(
      {
        authUid: 'u1',
        membership: { status: 'active', role: 'Asesor Comercial' },
        requestedTenantId: 'tA',
        conversation: { tenantId: 'tB', advisorId: 'u1' },
      },
      { callGraph, persistMessage, updateConversation }
    );
    expect(res.allowed).toBe(false);
    expect(res.error).toBe('Esta conversación no pertenece a tu negocio.');
    expect(callGraph).not.toHaveBeenCalled();
    expect(persistMessage).not.toHaveBeenCalled();
    expect(updateConversation).not.toHaveBeenCalled();
  });

  it('E. Advisor A + conversation Advisor B -> DENIED; Graph NO llamado, mensaje NO persistido', () => {
    const callGraph = vi.fn();
    const persistMessage = vi.fn();
    const updateConversation = vi.fn();
    const res = simulateSendWhatsappPipeline(
      {
        authUid: 'advisor-A',
        membership: { status: 'active', role: 'Asesor Comercial' },
        requestedTenantId: 'tA',
        conversation: { tenantId: 'tA', advisorId: 'advisor-B' },
      },
      { callGraph, persistMessage, updateConversation }
    );
    expect(res.allowed).toBe(false);
    expect(res.error).toBe('Esta conversación está asignada a otro asesor.');
    expect(callGraph).not.toHaveBeenCalled();
    expect(persistMessage).not.toHaveBeenCalled();
    expect(updateConversation).not.toHaveBeenCalled();
  });

  it('F. Técnico A + conversation ajena -> DENIED; Graph NO llamado, mensaje NO persistido', () => {
    const callGraph = vi.fn();
    const persistMessage = vi.fn();
    const updateConversation = vi.fn();
    const res = simulateSendWhatsappPipeline(
      {
        authUid: 'tecnico-A',
        membership: { status: 'active', role: 'Técnico' },
        requestedTenantId: 'tA',
        conversation: { tenantId: 'tA', advisorId: 'advisor-B' },
      },
      { callGraph, persistMessage, updateConversation }
    );
    expect(res.allowed).toBe(false);
    expect(res.error).toBe('Esta conversación está asignada a otro asesor.');
    expect(callGraph).not.toHaveBeenCalled();
    expect(persistMessage).not.toHaveBeenCalled();
    expect(updateConversation).not.toHaveBeenCalled();
  });

  it('L. Advisor sobre conversación sin asignar -> DENIED; Graph NO llamado, mensaje NO persistido', () => {
    const callGraph = vi.fn();
    const persistMessage = vi.fn();
    const updateConversation = vi.fn();
    const res = simulateSendWhatsappPipeline(
      {
        authUid: 'advisor-A',
        membership: { status: 'active', role: 'Asesor Comercial' },
        requestedTenantId: 'tA',
        conversation: { tenantId: 'tA', advisorId: null },
      },
      { callGraph, persistMessage, updateConversation }
    );
    expect(res.allowed).toBe(false);
    expect(res.error).toBe('La conversación no tiene asesor asignado. Tómala primero.');
    expect(callGraph).not.toHaveBeenCalled();
    expect(persistMessage).not.toHaveBeenCalled();
    expect(updateConversation).not.toHaveBeenCalled();
  });

  it('M. Técnico sobre conversación sin asignar -> DENIED; Graph NO llamado, mensaje NO persistido', () => {
    const callGraph = vi.fn();
    const persistMessage = vi.fn();
    const updateConversation = vi.fn();
    const res = simulateSendWhatsappPipeline(
      {
        authUid: 'tecnico-A',
        membership: { status: 'active', role: 'Técnico' },
        requestedTenantId: 'tA',
        conversation: { tenantId: 'tA', advisorId: '' },
      },
      { callGraph, persistMessage, updateConversation }
    );
    expect(res.allowed).toBe(false);
    expect(res.error).toBe('La conversación no tiene asesor asignado. Tómala primero.');
    expect(callGraph).not.toHaveBeenCalled();
    expect(persistMessage).not.toHaveBeenCalled();
    expect(updateConversation).not.toHaveBeenCalled();
  });

  it('G. Advisor asignado -> ALLOWED; Graph y persistencia ejecutados', () => {
    const callGraph = vi.fn();
    const persistMessage = vi.fn();
    const updateConversation = vi.fn();
    const res = simulateSendWhatsappPipeline(
      {
        authUid: 'advisor-A',
        membership: { status: 'active', role: 'Asesor Comercial' },
        requestedTenantId: 'tA',
        conversation: { tenantId: 'tA', advisorId: 'advisor-A' },
      },
      { callGraph, persistMessage, updateConversation }
    );
    expect(res.allowed).toBe(true);
    expect(callGraph).toHaveBeenCalledTimes(1);
    expect(persistMessage).toHaveBeenCalledTimes(1);
    expect(updateConversation).toHaveBeenCalledTimes(1);
  });

  it('H. Técnico asignado -> ALLOWED; Graph y persistencia ejecutados', () => {
    const callGraph = vi.fn();
    const persistMessage = vi.fn();
    const updateConversation = vi.fn();
    const res = simulateSendWhatsappPipeline(
      {
        authUid: 'tecnico-A',
        membership: { status: 'active', role: 'Técnico' },
        requestedTenantId: 'tA',
        conversation: { tenantId: 'tA', advisorId: 'tecnico-A' },
      },
      { callGraph, persistMessage, updateConversation }
    );
    expect(res.allowed).toBe(true);
    expect(callGraph).toHaveBeenCalledTimes(1);
    expect(persistMessage).toHaveBeenCalledTimes(1);
    expect(updateConversation).toHaveBeenCalledTimes(1);
  });

  it('I. Owner mismo tenant -> ALLOWED (incluso sobre conversación de otro asesor)', () => {
    const callGraph = vi.fn();
    const persistMessage = vi.fn();
    const updateConversation = vi.fn();
    const res = simulateSendWhatsappPipeline(
      {
        authUid: 'owner-uid',
        membership: { status: 'active', role: 'Owner' },
        requestedTenantId: 'tA',
        conversation: { tenantId: 'tA', advisorId: 'advisor-B' },
      },
      { callGraph, persistMessage, updateConversation }
    );
    expect(res.allowed).toBe(true);
    expect(callGraph).toHaveBeenCalledTimes(1);
  });

  it('J. Admin mismo tenant -> ALLOWED (incluso sobre conversación de otro asesor)', () => {
    const callGraph = vi.fn();
    const persistMessage = vi.fn();
    const updateConversation = vi.fn();
    const res = simulateSendWhatsappPipeline(
      {
        authUid: 'admin-uid',
        membership: { status: 'active', role: 'Admin' },
        requestedTenantId: 'tA',
        conversation: { tenantId: 'tA', advisorId: 'advisor-B' },
      },
      { callGraph, persistMessage, updateConversation }
    );
    expect(res.allowed).toBe(true);
    expect(callGraph).toHaveBeenCalledTimes(1);
  });

  it('K. SuperAdmin + tenant match -> ALLOWED (incluso sin membership)', () => {
    const callGraph = vi.fn();
    const persistMessage = vi.fn();
    const updateConversation = vi.fn();
    const res = simulateSendWhatsappPipeline(
      {
        authUid: 'superadmin-uid',
        isSuperAdmin: true,
        membership: null,
        requestedTenantId: 'tA',
        conversation: { tenantId: 'tA', advisorId: 'advisor-B' },
      },
      { callGraph, persistMessage, updateConversation }
    );
    expect(res.allowed).toBe(true);
    expect(callGraph).toHaveBeenCalledTimes(1);
  });

  it('N. Owner/Admin sobre conversación sin asignar -> ALLOWED', () => {
    const callGraph = vi.fn();
    const persistMessage = vi.fn();
    const updateConversation = vi.fn();
    const resOwner = simulateSendWhatsappPipeline(
      {
        authUid: 'owner-uid',
        membership: { status: 'active', role: 'Owner' },
        requestedTenantId: 'tA',
        conversation: { tenantId: 'tA', advisorId: null },
      },
      { callGraph, persistMessage, updateConversation }
    );
    expect(resOwner.allowed).toBe(true);

    const resAdmin = simulateSendWhatsappPipeline(
      {
        authUid: 'admin-uid',
        membership: { status: 'active', role: 'Admin' },
        requestedTenantId: 'tA',
        conversation: { tenantId: 'tA', advisorId: '' },
      },
      { callGraph, persistMessage, updateConversation }
    );
    expect(resAdmin.allowed).toBe(true);
    expect(callGraph).toHaveBeenCalledTimes(2);
  });
});
