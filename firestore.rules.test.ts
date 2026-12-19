import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import {
  initializeTestEnvironment,
  assertFails,
  assertSucceeds,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import { readFileSync } from 'fs';
import { setDoc, doc, getDoc, deleteDoc, collection, query, where, limit, getDocs, writeBatch } from 'firebase/firestore';

// LOOP Fase 20, casos 14-16 — aislamiento multi-tenant y privacidad de las
// 4 colecciones nuevas (vendor_credentials, trusted_devices, work_sessions,
// work_status_events) + el endurecimiento de user_presence. Corre contra el
// emulador REAL de Firestore (no un mock de las Rules) — requiere
// `firebase emulators:start --only firestore` corriendo en el puerto de
// firebase.json antes de `npm run test`.

const PROJECT_ID = 'smartflow-rules-test';
let testEnv: RulesTestEnvironment;

beforeAll(async () => {
  testEnv = await initializeTestEnvironment({
    projectId: PROJECT_ID,
    firestore: {
      rules: readFileSync('firestore.rules', 'utf8'),
      host: 'localhost',
      port: 8080,
    },
  });
});

afterAll(async () => {
  await testEnv.cleanup();
});

beforeEach(async () => {
  await testEnv.clearFirestore();
  // Seed con Admin SDK (bypassa Rules) — memberships 'active' para que
  // isTenantMember/isTenantAdmin resuelvan durante los tests.
  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, 'memberships', 'vendorA_tenantA'), {
      tenantId: 'tenantA', userId: 'vendorA', status: 'active', role: 'Asesor Comercial',
    });
    await setDoc(doc(db, 'memberships', 'ownerA_tenantA'), {
      tenantId: 'tenantA', userId: 'ownerA', status: 'active', role: 'Owner',
    });
    await setDoc(doc(db, 'memberships', 'vendorB_tenantB'), {
      tenantId: 'tenantB', userId: 'vendorB', status: 'active', role: 'Asesor Comercial',
    });
  });
});

describe('caso 14 — tenant A no puede leer presencia de tenant B', () => {
  it('user_presence de otro tenant es ilegible', async () => {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'user_presence', 'tenantB_vendorB'), {
        uid: 'vendorB', tenantId: 'tenantB', status: 'online',
      });
    });
    const vendorA = testEnv.authenticatedContext('vendorA').firestore();
    await assertFails(getDoc(doc(vendorA, 'user_presence', 'tenantB_vendorB')));
  });

  it('trusted_devices de otro tenant es ilegible', async () => {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'trusted_devices', 'device-b1'), {
        tenantId: 'tenantB', userId: 'vendorB', status: 'active', label: 'x',
      });
    });
    const vendorA = testEnv.authenticatedContext('vendorA').firestore();
    await assertFails(getDoc(doc(vendorA, 'trusted_devices', 'device-b1')));
  });

  it('work_sessions de otro tenant es ilegible', async () => {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'work_sessions', 'sess-b1'), {
        tenantId: 'tenantB', userId: 'vendorB', activeSeconds: 0, idleSeconds: 0, status: 'working',
      });
    });
    const vendorA = testEnv.authenticatedContext('vendorA').firestore();
    await assertFails(getDoc(doc(vendorA, 'work_sessions', 'sess-b1')));
  });
});

describe('caso 15 — un asesor no puede editar la presencia de otro asesor', () => {
  it('vendorA no puede escribir user_presence de vendorA-otro dentro del mismo tenant', async () => {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'memberships', 'vendorA2_tenantA'), {
        tenantId: 'tenantA', userId: 'vendorA2', status: 'active', role: 'Asesor Comercial',
      });
    });
    const vendorA = testEnv.authenticatedContext('vendorA').firestore();
    await assertFails(setDoc(doc(vendorA, 'user_presence', 'tenantA_vendorA2'), {
      uid: 'vendorA2', tenantId: 'tenantA', status: 'online',
    }));
  });

  it('vendorA no puede leer user_presence de vendorA2 (no es Owner/Admin)', async () => {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'memberships', 'vendorA2_tenantA'), {
        tenantId: 'tenantA', userId: 'vendorA2', status: 'active', role: 'Asesor Comercial',
      });
      await setDoc(doc(ctx.firestore(), 'user_presence', 'tenantA_vendorA2'), {
        uid: 'vendorA2', tenantId: 'tenantA', status: 'online',
      });
    });
    const vendorA = testEnv.authenticatedContext('vendorA').firestore();
    await assertFails(getDoc(doc(vendorA, 'user_presence', 'tenantA_vendorA2')));
  });
});

describe('caso 16 — Owner/Admin sí puede leer la presencia de su equipo', () => {
  it('ownerA lee user_presence de vendorA (mismo tenant)', async () => {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'user_presence', 'tenantA_vendorA'), {
        uid: 'vendorA', tenantId: 'tenantA', status: 'online',
      });
    });
    const ownerA = testEnv.authenticatedContext('ownerA').firestore();
    await assertSucceeds(getDoc(doc(ownerA, 'user_presence', 'tenantA_vendorA')));
  });

  it('ownerA lee trusted_devices de su tenant', async () => {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'trusted_devices', 'device-a1'), {
        tenantId: 'tenantA', userId: 'vendorA', status: 'active', label: 'x',
      });
    });
    const ownerA = testEnv.authenticatedContext('ownerA').firestore();
    await assertSucceeds(getDoc(doc(ownerA, 'trusted_devices', 'device-a1')));
  });
});

describe('vendor_credentials — inalcanzable desde el cliente bajo cualquier rol', () => {
  it('ni siquiera el propio Owner del tenant puede leerlo', async () => {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'vendor_credentials', 'vendorA_tenantA'), {
        tenantId: 'tenantA', pinHash: 'x', pinSalt: 'y',
      });
    });
    const ownerA = testEnv.authenticatedContext('ownerA').firestore();
    await assertFails(getDoc(doc(ownerA, 'vendor_credentials', 'vendorA_tenantA')));
  });
  it('escritura directa desde el cliente también falla', async () => {
    const ownerA = testEnv.authenticatedContext('ownerA').firestore();
    await assertFails(setDoc(doc(ownerA, 'vendor_credentials', 'vendorA_tenantA'), { pinHash: 'x' }));
  });
});

describe('trusted_devices — escritura directa desde el cliente siempre falla (solo Admin SDK)', () => {
  it('ni el propio dueño puede auto-registrar un dispositivo por escritura directa', async () => {
    const vendorA = testEnv.authenticatedContext('vendorA').firestore();
    await assertFails(setDoc(doc(vendorA, 'trusted_devices', 'device-fake'), {
      tenantId: 'tenantA', userId: 'vendorA', status: 'active', label: 'Auto-otorgado',
    }));
  });
});

// CHECKPOINT DE SEGURIDAD (post-Bloque 5): work_sessions y work_status_events
// pasaron de "self-write" a "if false" total — el cliente ya NO puede
// crear ni actualizar estos documentos por ningún camino, ni siquiera los
// propios. Todo pasa por setOperationalStatus/tickPresence (Admin SDK, ver
// functions/src/index.ts), que nunca están sujetas a estas Rules.
describe('work_sessions — cliente sin write directo bajo ningún caso (checkpoint de seguridad)', () => {
  it('vendorA no puede CREAR su propio work_session directamente', async () => {
    const vendorA = testEnv.authenticatedContext('vendorA').firestore();
    await assertFails(setDoc(doc(vendorA, 'work_sessions', 'sess-fake'), {
      tenantId: 'tenantA', userId: 'vendorA', activeSeconds: 0, idleSeconds: 0, status: 'working',
    }));
  });
  it('vendorA no puede falsificar startedAt/endedAt de un work_session ya existente', async () => {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'work_sessions', 'sess-a1'), {
        tenantId: 'tenantA', userId: 'vendorA', startedAt: new Date('2026-01-01'), endedAt: null,
        activeSeconds: 0, idleSeconds: 0, status: 'working',
      });
    });
    const vendorA = testEnv.authenticatedContext('vendorA').firestore();
    await assertFails(setDoc(doc(vendorA, 'work_sessions', 'sess-a1'), {
      tenantId: 'tenantA', userId: 'vendorA', startedAt: new Date('2020-01-01'), endedAt: new Date(),
      activeSeconds: 999999, idleSeconds: 0, status: 'working',
    }, { merge: true }));
  });
  it('vendorA no puede inflar activeSeconds/idleSeconds de un work_session ya existente', async () => {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'work_sessions', 'sess-a2'), {
        tenantId: 'tenantA', userId: 'vendorA', activeSeconds: 0, idleSeconds: 0, status: 'working',
      });
    });
    const vendorA = testEnv.authenticatedContext('vendorA').firestore();
    await assertFails(setDoc(doc(vendorA, 'work_sessions', 'sess-a2'), { activeSeconds: 14400 }, { merge: true }));
  });
});

describe('work_status_events — cliente sin write directo bajo ningún caso (checkpoint de seguridad)', () => {
  it('vendorA no puede crear su propio evento directamente', async () => {
    const vendorA = testEnv.authenticatedContext('vendorA').firestore();
    await assertFails(setDoc(doc(vendorA, 'work_status_events', 'ev1'), {
      tenantId: 'tenantA', userId: 'vendorA', fromStatus: null, toStatus: 'working',
    }));
  });
  it('nadie puede modificar un evento ya creado (append-only)', async () => {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'work_status_events', 'ev1'), {
        tenantId: 'tenantA', userId: 'vendorA', fromStatus: null, toStatus: 'working',
      });
    });
    const vendorA = testEnv.authenticatedContext('vendorA').firestore();
    await assertFails(setDoc(doc(vendorA, 'work_status_events', 'ev1'), {
      tenantId: 'tenantA', userId: 'vendorA', fromStatus: 'working', toStatus: 'lunch',
    }));
  });
});

describe('user_presence — el cliente no puede tocar operationalStatus/activeWorkSessionId por su cuenta (checkpoint de seguridad)', () => {
  it('crear un user_presence propio CON operationalStatus seteado falla', async () => {
    const vendorA = testEnv.authenticatedContext('vendorA').firestore();
    await assertFails(setDoc(doc(vendorA, 'user_presence', 'tenantA_vendorA'), {
      uid: 'vendorA', tenantId: 'tenantA', status: 'online', operationalStatus: 'working',
    }));
  });
  it('crear un user_presence propio SIN operationalStatus (heartbeat normal) sigue funcionando', async () => {
    const vendorA = testEnv.authenticatedContext('vendorA').firestore();
    await assertSucceeds(setDoc(doc(vendorA, 'user_presence', 'tenantA_vendorA'), {
      uid: 'vendorA', tenantId: 'tenantA', status: 'online', lastSeenAt: new Date().toISOString(),
    }));
  });
  it('actualizar el propio user_presence intentando fijar operationalStatus="working" falla', async () => {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'user_presence', 'tenantA_vendorA'), {
        uid: 'vendorA', tenantId: 'tenantA', status: 'online',
      });
    });
    const vendorA = testEnv.authenticatedContext('vendorA').firestore();
    await assertFails(setDoc(doc(vendorA, 'user_presence', 'tenantA_vendorA'), {
      operationalStatus: 'working',
    }, { merge: true }));
  });
  it('actualizar el propio user_presence con campos de heartbeat normales (status/lastSeenAt) sigue funcionando', async () => {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'user_presence', 'tenantA_vendorA'), {
        uid: 'vendorA', tenantId: 'tenantA', status: 'online',
      });
    });
    const vendorA = testEnv.authenticatedContext('vendorA').firestore();
    await assertSucceeds(setDoc(doc(vendorA, 'user_presence', 'tenantA_vendorA'), {
      status: 'idle', lastSeenAt: new Date().toISOString(),
    }, { merge: true }));
  });
});

describe('login_handles — inalcanzable desde el cliente (checkpoint de seguridad)', () => {
  it('nadie puede leer el índice de usuarios de un tenant (evitaría enumeración)', async () => {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'login_handles', 'tenantA_michelle'), {
        tenantId: 'tenantA', membershipId: 'm1',
      });
    });
    const ownerA = testEnv.authenticatedContext('ownerA').firestore();
    await assertFails(getDoc(doc(ownerA, 'login_handles', 'tenantA_michelle')));
  });
  it('escritura directa desde el cliente falla', async () => {
    const ownerA = testEnv.authenticatedContext('ownerA').firestore();
    await assertFails(setDoc(doc(ownerA, 'login_handles', 'tenantA_michelle'), { membershipId: 'm1' }));
  });
});

// LOOP Fase 9 (canary Embedded Signup) — bug real encontrado: la regla de
// integrations usaba "resource.data.tenantId || request.resource.data.tenantId"
// como si fuera un "usar resource, si no existe usar request" al estilo JS.
// El operador || de Firestore Rules exige booleanos en ambos lados; con
// resource.data.tenantId como string no vacío, eso tira un error de tipo
// ("Received: [string] Expected: [bool]") y Firestore trata cualquier error
// de evaluación de regla como DENY — sin importar el rol. Confirmado con el
// emulador real: rompía el read/delete para TODO usuario (Owner, Admin, e
// incluso SuperAdmin, porque el error aborta la expresión completa antes de
// llegar al || isSuperAdmin()) sobre cualquier doc EXISTENTE. Fix: para
// read/delete, resource siempre existe (no se puede leer/borrar lo que no
// existe), así que el fallback a request nunca hacía falta ahí.
describe('integrations — read (get y list) tras el fix del bug de tipos en ||', () => {
  beforeEach(async () => {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      await setDoc(doc(db, 'memberships', 'adminA_tenantA'), { tenantId: 'tenantA', userId: 'adminA', status: 'active', role: 'Admin' });
      await setDoc(doc(db, 'users', 'superadmin1'), { isSuperAdmin: true });
      await setDoc(doc(db, 'integrations', 'intA'), { tenantId: 'tenantA', provider: 'whatsapp', isActive: true, phoneNumberId: '123', accessToken: 'tok' });
      await setDoc(doc(db, 'integrations', 'intB'), { tenantId: 'tenantB', provider: 'whatsapp', isActive: true, phoneNumberId: '456', accessToken: 'tok2' });
    });
  });

  // E0 (contención P0): estos 3 casos esperaban ALLOW; ahora el documento con
  // secretos solo lo lee SuperAdmin. Revertir junto con la reapertura.
  it('E0: Owner de tenantA ya NO lee el documento de integración (get)', async () => {
    const ownerA = testEnv.authenticatedContext('ownerA').firestore();
    await assertFails(getDoc(doc(ownerA, 'integrations', 'intA')));
  });

  it('E0: Owner de tenantA ya NO lo lee por list (shape de IntegrationService.getWhatsAppConfig)', async () => {
    const ownerA = testEnv.authenticatedContext('ownerA').firestore();
    const q = query(collection(ownerA, 'integrations'), where('tenantId', '==', 'tenantA'), where('provider', '==', 'whatsapp'), limit(1));
    await assertFails(getDocs(q));
  });

  it('E0: Admin de tenantA ya NO lee la integración de su tenant', async () => {
    const adminA = testEnv.authenticatedContext('adminA').firestore();
    await assertFails(getDoc(doc(adminA, 'integrations', 'intA')));
  });

  it('Asesor Comercial de tenantA NO puede leer la integración', async () => {
    const vendorA = testEnv.authenticatedContext('vendorA').firestore();
    await assertFails(getDoc(doc(vendorA, 'integrations', 'intA')));
  });

  it('Owner de tenantA NO puede leer la integración de tenantB (get)', async () => {
    const ownerA = testEnv.authenticatedContext('ownerA').firestore();
    await assertFails(getDoc(doc(ownerA, 'integrations', 'intB')));
  });

  it('Owner de tenantA NO puede leer integraciones de tenantB vía query', async () => {
    const ownerA = testEnv.authenticatedContext('ownerA').firestore();
    const q = query(collection(ownerA, 'integrations'), where('tenantId', '==', 'tenantB'), where('provider', '==', 'whatsapp'), limit(1));
    await assertFails(getDocs(q));
  });

  it('SuperAdmin lee la integración de cualquier tenant', async () => {
    const sa = testEnv.authenticatedContext('superadmin1').firestore();
    await assertSucceeds(getDoc(doc(sa, 'integrations', 'intA')));
    await assertSucceeds(getDoc(doc(sa, 'integrations', 'intB')));
  });
});

// FIX URGENTE — Owner local solo veía su propio usuario en /usuarios.
// Causa raíz real: NO era esta query (list sobre memberships con
// where('tenantId','==',...)) — esa ya funcionaba bien, confirmado acá
// abajo con el dataset real de USADITOS (10 memberships, 1 Owner activo +
// 9 prepared con userId:null). El bug estaba en useUserStore.subscribe,
// que además llamaba getUserProfile(m.userId) — un getDoc sobre
// users/{uid} de CADA compañero — y esa colección solo permite leer el
// propio perfil o SuperAdmin. Un getDoc rechazado adentro de un
// Promise.all tira TODO el lote, así que teamMembers se quedaba pegado en
// el primer snapshot (antes de que hubiera un segundo miembro con userId
// real). El fix fue dejar de leer users/{uid} de otros — este describe
// cubre los 7 escenarios pedidos, todos contra la query real de
// memberships, sin ningún getUserProfile de por medio.
describe('FIX — Owner/Admin local ve el equipo completo de su tenant (no solo a sí mismo)', () => {
  beforeEach(async () => {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      // Dataset real de USADITOS: 1 Owner activo (ID {uid}_{tenantId}), 1
      // Admin activo, 1 Asesor activo, varios prepared/pending con
      // userId:null, y uno suspended con userId real.
      await setDoc(doc(db, 'memberships', 'ownerA_tenantA'), { tenantId: 'tenantA', userId: 'ownerA', status: 'active', role: 'Owner', name: 'EDUARDO ADMIN' });
      await setDoc(doc(db, 'memberships', 'adminA_tenantA'), { tenantId: 'tenantA', userId: 'adminA', status: 'active', role: 'Admin', name: 'Admin A' });
      await setDoc(doc(db, 'memberships', 'vendorA_tenantA'), { tenantId: 'tenantA', userId: 'vendorA', status: 'active', role: 'Asesor Comercial', name: 'Vendedor A' });
      await setDoc(doc(db, 'memberships', 'prepared1'), { tenantId: 'tenantA', userId: null, status: 'prepared', role: 'Asesor Comercial', name: 'Preparado 1' });
      await setDoc(doc(db, 'memberships', 'prepared2'), { tenantId: 'tenantA', userId: null, status: 'prepared', role: 'Asesor Comercial', name: 'Preparado 2' });
      await setDoc(doc(db, 'memberships', 'pending1'), { tenantId: 'tenantA', userId: null, status: 'pending', role: 'Owner', email: 'pendiente@x.com' });
      await setDoc(doc(db, 'memberships', 'suspendedA_tenantA'), { tenantId: 'tenantA', userId: 'suspendedA', status: 'suspended', role: 'Asesor Comercial', name: 'Suspendido A' });
      // Tenant B — para el caso de aislamiento cruzado.
      await setDoc(doc(db, 'memberships', 'ownerB_tenantB'), { tenantId: 'tenantB', userId: 'ownerB', status: 'active', role: 'Owner', name: 'Owner B' });
      await setDoc(doc(db, 'memberships', 'vendorB_tenantB'), { tenantId: 'tenantB', userId: 'vendorB', status: 'active', role: 'Asesor Comercial', name: 'Vendor B' });
      await setDoc(doc(db, 'users', 'superadmin1'), { isSuperAdmin: true });
    });
  });

  const listTenantMemberships = (db: ReturnType<RulesTestEnvironment['authenticatedContext']>['firestore'] extends () => infer R ? R : never, tenantId: string) =>
    getDocs(query(collection(db, 'memberships'), where('tenantId', '==', tenantId)));

  it('1. Owner activo ve TODOS los usuarios de su tenant (7 de tenantA, incluidos prepared/pending/suspended)', async () => {
    const ownerA = testEnv.authenticatedContext('ownerA').firestore();
    const snap = await assertSucceeds(listTenantMemberships(ownerA, 'tenantA'));
    expect(snap.size).toBe(7);
  });

  it('2. Owner de tenantA NO ve usuarios de tenantB', async () => {
    // No hay membership ownerA_tenantB, así que isTenantAdmin('tenantB') ni
    // siquiera llega a evaluar false: falla al leer .data de un doc
    // inexistente, y como ninguna condición previa del OR fue true, la regla
    // deniega toda la query (no "éxito con 0 resultados" — denegación total,
    // que es un aislamiento cruzado más fuerte, no más débil).
    const ownerA = testEnv.authenticatedContext('ownerA').firestore();
    await assertFails(listTenantMemberships(ownerA, 'tenantB'));
  });

  it('3. Admin activo ve el equipo completo del tenant (mismo alcance que Owner)', async () => {
    const adminA = testEnv.authenticatedContext('adminA').firestore();
    const snap = await assertSucceeds(listTenantMemberships(adminA, 'tenantA'));
    expect(snap.size).toBe(7);
  });

  it('4. Asesor Comercial NO obtiene privilegios de administración — la query de lista completa le falla', async () => {
    const vendorA = testEnv.authenticatedContext('vendorA').firestore();
    await assertFails(listTenantMemberships(vendorA, 'tenantA'));
  });

  it('5. prepared/pending con userId:null siguen apareciendo para el Owner', async () => {
    const ownerA = testEnv.authenticatedContext('ownerA').firestore();
    const snap = await assertSucceeds(listTenantMemberships(ownerA, 'tenantA'));
    const ids = snap.docs.map((d) => d.id);
    expect(ids).toContain('prepared1');
    expect(ids).toContain('prepared2');
    expect(ids).toContain('pending1');
  });

  it('6. suspended/inactive sigue visible para gestión (no desaparece de la lista)', async () => {
    const ownerA = testEnv.authenticatedContext('ownerA').firestore();
    const snap = await assertSucceeds(listTenantMemberships(ownerA, 'tenantA'));
    const suspended = snap.docs.find((d) => d.id === 'suspendedA_tenantA');
    expect(suspended).toBeDefined();
    expect(suspended?.data().status).toBe('suspended');
  });

  it('7. SuperAdmin sigue viendo el equipo completo de cualquier tenant', async () => {
    const sa = testEnv.authenticatedContext('superadmin1').firestore();
    const snapA = await assertSucceeds(listTenantMemberships(sa, 'tenantA'));
    const snapB = await assertSucceeds(listTenantMemberships(sa, 'tenantB'));
    expect(snapA.size).toBe(7);
    expect(snapB.size).toBe(2);
  });
});

// AJUSTE FINAL DE PERMISOS — el catálogo es el PRODUCTO MAESTRO del negocio.
// Antes, create/update/delete pedían solo isTenantMember, así que un Asesor
// Comercial podía alterar el catálogo saltándose la UI (y ahora que el módulo
// /catalogo quedó cerrado por rol, la Rule era el único control que faltaba).
// Leer sigue abierto a cualquier miembro activo: el asesor consulta el catálogo
// DESDE la conversación para elegir un producto y mandárselo al cliente.
describe('Catálogo — leer todos, administrar solo Owner/Admin', () => {
  beforeEach(async () => {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      await setDoc(doc(db, 'memberships', 'ownerCat_tCat'), { tenantId: 'tCat', userId: 'ownerCat', status: 'active', role: 'Owner' });
      await setDoc(doc(db, 'memberships', 'adminCat_tCat'), { tenantId: 'tCat', userId: 'adminCat', status: 'active', role: 'Admin' });
      await setDoc(doc(db, 'memberships', 'asesorCat_tCat'), { tenantId: 'tCat', userId: 'asesorCat', status: 'active', role: 'Asesor Comercial' });
      await setDoc(doc(db, 'catalog', 'itemCat'), { tenantId: 'tCat', name: 'Cuna de madera', rate: 45000 });
    });
  });

  it('el Asesor SÍ puede leer el catálogo (lo necesita desde la conversación)', async () => {
    const db = testEnv.authenticatedContext('asesorCat').firestore();
    await assertSucceeds(getDoc(doc(db, 'catalog', 'itemCat')));
  });

  it('el Asesor NO puede crear un producto maestro', async () => {
    const db = testEnv.authenticatedContext('asesorCat').firestore();
    await assertFails(setDoc(doc(db, 'catalog', 'itemNuevo'), { tenantId: 'tCat', name: 'Inventado', rate: 1 }));
  });

  it('el Asesor NO puede editar un producto maestro', async () => {
    const db = testEnv.authenticatedContext('asesorCat').firestore();
    await assertFails(setDoc(doc(db, 'catalog', 'itemCat'), { tenantId: 'tCat', name: 'Precio cambiado', rate: 1 }));
  });

  it('el Asesor NO puede borrar un producto maestro', async () => {
    const db = testEnv.authenticatedContext('asesorCat').firestore();
    await assertFails(deleteDoc(doc(db, 'catalog', 'itemCat')));
  });

  it('el Owner administra el catálogo con normalidad', async () => {
    const db = testEnv.authenticatedContext('ownerCat').firestore();
    await assertSucceeds(setDoc(doc(db, 'catalog', 'itemOwner'), { tenantId: 'tCat', name: 'Coche', rate: 60000 }));
    await assertSucceeds(setDoc(doc(db, 'catalog', 'itemCat'), { tenantId: 'tCat', name: 'Cuna', rate: 50000 }));
    await assertSucceeds(deleteDoc(doc(db, 'catalog', 'itemCat')));
  });

  it('el Admin también', async () => {
    const db = testEnv.authenticatedContext('adminCat').firestore();
    await assertSucceeds(setDoc(doc(db, 'catalog', 'itemAdmin'), { tenantId: 'tCat', name: 'Andadera', rate: 20000 }));
  });

  it('un Owner de OTRO negocio no toca este catálogo', async () => {
    const db = testEnv.authenticatedContext('ownerAjeno').firestore();
    await assertFails(setDoc(doc(db, 'catalog', 'itemAjeno'), { tenantId: 'tCat', name: 'Intruso', rate: 1 }));
  });
});

// ==============================================================================
// CORRECCIÓN 01 — AISLAMIENTO SERVER-SIDE POR ASESOR (CASOS A HASTA O)
// ==============================================================================
describe('CORRECCIÓN 01 — Aislamiento Server-Side por Asesor', () => {
  const T_SEC = 'tSec';
  const T_OTHER = 'tOther';

  beforeEach(async () => {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();

      // Memberships tenant T_SEC
      await setDoc(doc(db, 'memberships', 'ownerSec_tSec'), {
        tenantId: T_SEC, userId: 'ownerSec', status: 'active', role: 'Owner',
      });
      await setDoc(doc(db, 'memberships', 'adminSec_tSec'), {
        tenantId: T_SEC, userId: 'adminSec', status: 'active', role: 'Admin',
      });
      await setDoc(doc(db, 'memberships', 'advisorA_tSec'), {
        tenantId: T_SEC, userId: 'advisorA', status: 'active', role: 'Asesor Comercial',
      });
      await setDoc(doc(db, 'memberships', 'advisorB_tSec'), {
        tenantId: T_SEC, userId: 'advisorB', status: 'active', role: 'Asesor Comercial',
      });
      await setDoc(doc(db, 'memberships', 'suspendedAdv_tSec'), {
        tenantId: T_SEC, userId: 'suspendedAdv', status: 'suspended', role: 'Asesor Comercial',
      });

      // Memberships tenant T_OTHER
      await setDoc(doc(db, 'memberships', 'ownerOther_tOther'), {
        tenantId: T_OTHER, userId: 'ownerOther', status: 'active', role: 'Owner',
      });
      await setDoc(doc(db, 'memberships', 'advisorOther_tOther'), {
        tenantId: T_OTHER, userId: 'advisorOther', status: 'active', role: 'Asesor Comercial',
      });

      // Settings Modo Libre por defecto para T_SEC
      await setDoc(doc(db, 'settings', T_SEC), {
        multiAgentConfig: { isAutoDistributionEnabled: false },
      });

      // Leads en T_SEC
      await setDoc(doc(db, 'leads', 'leadA'), {
        tenantId: T_SEC, advisorId: 'advisorA', name: 'Lead de A', stage: 'Nuevo',
      });
      await setDoc(doc(db, 'leads', 'leadB'), {
        tenantId: T_SEC, advisorId: 'advisorB', name: 'Lead de B', stage: 'Nuevo',
      });

      // Leads en T_OTHER
      await setDoc(doc(db, 'leads', 'leadOther'), {
        tenantId: T_OTHER, advisorId: 'advisorOther', name: 'Lead Other', stage: 'Nuevo',
      });

      // Conversaciones en T_SEC
      await setDoc(doc(db, 'conversations', 'convA'), {
        tenantId: T_SEC, advisorId: 'advisorA', status: 'open', lastMessage: 'hola A',
      });
      await setDoc(doc(db, 'conversations', 'convB'), {
        tenantId: T_SEC, advisorId: 'advisorB', status: 'open', lastMessage: 'hola B',
      });
      await setDoc(doc(db, 'conversations', 'convUnassigned'), {
        tenantId: T_SEC, advisorId: null, status: 'open', lastMessage: 'alguien?',
      });

      // Mensajes en convA y convB
      await setDoc(doc(db, 'conversations', 'convA', 'messages', 'msgA1'), {
        text: 'Mensaje A', sender: 'advisor',
      });
      await setDoc(doc(db, 'conversations', 'convB', 'messages', 'msgB1'), {
        text: 'Mensaje B', sender: 'advisor',
      });

      // Conversaciones en T_OTHER
      await setDoc(doc(db, 'conversations', 'convOther'), {
        tenantId: T_OTHER, advisorId: 'advisorOther', status: 'open',
      });
    });
  });

  // A. Advisor A lee su propio lead: ALLOW
  it('A. Advisor A lee su propio lead: ALLOW', async () => {
    const db = testEnv.authenticatedContext('advisorA').firestore();
    await assertSucceeds(getDoc(doc(db, 'leads', 'leadA')));
  });

  // B. Advisor A lee lead de Advisor B: DENY (direct get)
  it('B. Advisor A lee lead de Advisor B: DENY', async () => {
    const db = testEnv.authenticatedContext('advisorA').firestore();
    await assertFails(getDoc(doc(db, 'leads', 'leadB')));
  });

  // C. Advisor A actualiza lead de Advisor B: DENY
  it('C. Advisor A actualiza lead de Advisor B: DENY', async () => {
    const db = testEnv.authenticatedContext('advisorA').firestore();
    await assertFails(setDoc(doc(db, 'leads', 'leadB'), {
      tenantId: T_SEC, advisorId: 'advisorB', name: 'Hackeado', stage: 'Ganado',
    }, { merge: true }));
  });

  // D. Advisor A lee su conversación: ALLOW
  it('D. Advisor A lee su conversación: ALLOW', async () => {
    const db = testEnv.authenticatedContext('advisorA').firestore();
    await assertSucceeds(getDoc(doc(db, 'conversations', 'convA')));
  });

  // E. Advisor A lee conversación de Advisor B: DENY
  it('E. Advisor A lee conversación de Advisor B: DENY', async () => {
    const db = testEnv.authenticatedContext('advisorA').firestore();
    await assertFails(getDoc(doc(db, 'conversations', 'convB')));
  });

  // F. Advisor A cambia advisorId de su registro hacia otro usuario: DENY
  it('F. Advisor A cambia advisorId de su lead o conversación: DENY', async () => {
    const db = testEnv.authenticatedContext('advisorA').firestore();
    // Intenta transferir su lead a advisorB
    await assertFails(setDoc(doc(db, 'leads', 'leadA'), {
      tenantId: T_SEC, advisorId: 'advisorB', name: 'Transferido',
    }, { merge: true }));

    // Intenta transferir su conversación a advisorB
    await assertFails(setDoc(doc(db, 'conversations', 'convA'), {
      tenantId: T_SEC, advisorId: 'advisorB',
    }, { merge: true }));
  });

  // G. Advisor A cambia tenantId: DENY
  it('G. Advisor A cambia tenantId: DENY', async () => {
    const db = testEnv.authenticatedContext('advisorA').firestore();
    await assertFails(setDoc(doc(db, 'leads', 'leadA'), {
      tenantId: T_OTHER, advisorId: 'advisorA',
    }, { merge: true }));
  });

  // H. Owner/Admin lee registros de cualquier asesor dentro de su tenant: ALLOW
  it('H. Owner/Admin lee registros de cualquier asesor dentro de su tenant: ALLOW', async () => {
    const dbOwner = testEnv.authenticatedContext('ownerSec').firestore();
    const dbAdmin = testEnv.authenticatedContext('adminSec').firestore();

    await assertSucceeds(getDoc(doc(dbOwner, 'leads', 'leadA')));
    await assertSucceeds(getDoc(doc(dbOwner, 'leads', 'leadB')));
    await assertSucceeds(getDoc(doc(dbOwner, 'conversations', 'convA')));
    await assertSucceeds(getDoc(doc(dbOwner, 'conversations', 'convB')));

    await assertSucceeds(getDoc(doc(dbAdmin, 'leads', 'leadA')));
    await assertSucceeds(getDoc(doc(dbAdmin, 'leads', 'leadB')));
    await assertSucceeds(getDoc(doc(dbAdmin, 'conversations', 'convA')));
    await assertSucceeds(getDoc(doc(dbAdmin, 'conversations', 'convB')));
  });

  // I. Owner/Admin cruza a otro tenant: DENY
  it('I. Owner/Admin cruza a otro tenant: DENY', async () => {
    const dbOwner = testEnv.authenticatedContext('ownerSec').firestore();
    await assertFails(getDoc(doc(dbOwner, 'leads', 'leadOther')));
    await assertFails(getDoc(doc(dbOwner, 'conversations', 'convOther')));
  });

  // J. Advisor cruza a otro tenant: DENY
  it('J. Advisor cruza a otro tenant: DENY', async () => {
    const db = testEnv.authenticatedContext('advisorA').firestore();
    await assertFails(getDoc(doc(db, 'leads', 'leadOther')));
    await assertFails(getDoc(doc(db, 'conversations', 'convOther')));
  });

  // K. Modo Libre: conversación unassigned elegible puede ser leída: ALLOW
  it('K. Modo Libre: conversación unassigned elegible puede ser leída: ALLOW', async () => {
    const db = testEnv.authenticatedContext('advisorA').firestore();
    await assertSucceeds(getDoc(doc(db, 'conversations', 'convUnassigned')));
  });

  // L. Modo Auto: conversación unassigned NO es visible para advisor: DENY
  it('L. Modo Auto: conversación unassigned NO es visible para advisor: DENY', async () => {
    // Activamos auto-distribution en settings de T_SEC
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'settings', T_SEC), {
        multiAgentConfig: { isAutoDistributionEnabled: true },
      });
    });

    const db = testEnv.authenticatedContext('advisorA').firestore();
    await assertFails(getDoc(doc(db, 'conversations', 'convUnassigned')));

    // Pero Owner/Admin todavía pueden verla
    const dbOwner = testEnv.authenticatedContext('ownerSec').firestore();
    await assertSucceeds(getDoc(doc(dbOwner, 'conversations', 'convUnassigned')));
  });

  // M. Mensajes de conversación: aislamiento estricto
  it('M. Mensajes: Advisor A no puede leer ni escribir en mensajes de convB', async () => {
    const db = testEnv.authenticatedContext('advisorA').firestore();
    // Leer propio mensaje: ALLOW
    await assertSucceeds(getDoc(doc(db, 'conversations', 'convA', 'messages', 'msgA1')));
    // Escribir en propia conversación: ALLOW
    await assertSucceeds(setDoc(doc(db, 'conversations', 'convA', 'messages', 'msgA2'), {
      text: 'Nuevo mensaje', sender: 'advisor',
    }));
    // Leer mensaje de convB: DENY
    await assertFails(getDoc(doc(db, 'conversations', 'convB', 'messages', 'msgB1')));
    // Escribir mensaje en convB: DENY
    await assertFails(setDoc(doc(db, 'conversations', 'convB', 'messages', 'msgB2'), {
      text: 'Inyección', sender: 'advisor',
    }));
  });

  // N. Suspended membership: DENY
  it('N. Suspended membership: DENY según reglas actuales', async () => {
    const db = testEnv.authenticatedContext('suspendedAdv').firestore();
    await assertFails(getDoc(doc(db, 'leads', 'leadA')));
    await assertFails(getDoc(doc(db, 'conversations', 'convA')));
  });

  // O. Direct creation: Advisor no puede crear lead con advisorId de otro usuario
  it('O. Create: Advisor no puede crear lead atribuyéndolo a otro asesor', async () => {
    const db = testEnv.authenticatedContext('advisorA').firestore();
    // Crearse a sí mismo: ALLOW
    await assertSucceeds(setDoc(doc(db, 'leads', 'leadNuevoA'), {
      tenantId: T_SEC, advisorId: 'advisorA', name: 'Propio',
    }));
    // Crear para advisorB: DENY
    await assertFails(setDoc(doc(db, 'leads', 'leadNuevoB'), {
      tenantId: T_SEC, advisorId: 'advisorB', name: 'Ajeno',
    }));
  });
});


// Hub Next S2 — public_payment_links: /pay/{id} lee UN link por id (get público),
// pero la colección no se puede enumerar (list) sin sesión ni con sesión de otro negocio.
describe('public_payment_links — get público, list cerrado (Hub Next S2)', () => {
  beforeEach(async () => {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      await setDoc(doc(db, 'public_payment_links', 'linkA'), {
        id: 'linkA', tenantId: 'tenantA', businessName: 'Negocio A', customer: 'Cliente A',
        concept: 'Servicio', amount: 100, currency: 'USD', status: 'pending',
      });
      await setDoc(doc(db, 'public_payment_links', 'linkB'), {
        id: 'linkB', tenantId: 'tenantB', businessName: 'Negocio B', customer: 'Cliente B',
        concept: 'Servicio', amount: 50, currency: 'USD', status: 'pending',
      });
    });
  });

  it('sin sesión: get de un link concreto = ALLOW (flujo /pay/{id})', async () => {
    const db = testEnv.unauthenticatedContext().firestore();
    await assertSucceeds(getDoc(doc(db, 'public_payment_links', 'linkA')));
  });

  it('sin sesión: listar la colección = DENY', async () => {
    const db = testEnv.unauthenticatedContext().firestore();
    await assertFails(getDocs(collection(db, 'public_payment_links')));
  });

  it('sin sesión: query filtrada por tenantId = DENY', async () => {
    const db = testEnv.unauthenticatedContext().firestore();
    await assertFails(getDocs(query(collection(db, 'public_payment_links'), where('tenantId', '==', 'tenantA'))));
  });

  it('miembro de otro negocio: listar = DENY (también autenticado)', async () => {
    const db = testEnv.authenticatedContext('vendorB').firestore();
    await assertFails(getDocs(collection(db, 'public_payment_links')));
  });

  it('crear sigue permitido al Owner del negocio y denegado a otro negocio', async () => {
    const owner = testEnv.authenticatedContext('ownerA').firestore();
    await assertSucceeds(setDoc(doc(owner, 'public_payment_links', 'linkNuevo'), {
      id: 'linkNuevo', tenantId: 'tenantA', businessName: 'A', customer: 'C', concept: 'X',
      amount: 10, currency: 'USD', status: 'pending',
    }));
    const other = testEnv.authenticatedContext('vendorB').firestore();
    await assertFails(setDoc(doc(other, 'public_payment_links', 'linkAjeno'), {
      id: 'linkAjeno', tenantId: 'tenantA', businessName: 'A', customer: 'C', concept: 'X',
      amount: 10, currency: 'USD', status: 'pending',
    }));
  });
});

// ==============================================================================
// E0 — CONTENCIÓN P0 (2026-12-01). Cada caso describe el comportamiento SEGURO
// esperado: con las reglas anteriores los casos de ataque fallan. Datos sintéticos.
// ==============================================================================
describe('E0 — contención P0', () => {
  const V = 'tVictim';
  const M = 'tMalo';
  const SA_UID = 'qsiEuc1lBWUOkjUQRiYvsRf3Syn2';
  const OWNER_EMAIL = 'publicidadynegociosenlinea@gmail.com';
  const AUTO_ID = 'AbCdEfGhIjKlMnOpQrSt'; // forma de un auto-ID de Firestore (20)
  const db = (uid: string, token?: Record<string, unknown>) => testEnv.authenticatedContext(uid, token as never).firestore();
  const seed = async (fn: (d: ReturnType<typeof db>) => Promise<void>) =>
    testEnv.withSecurityRulesDisabled(async (ctx) => { await fn(ctx.firestore()); });
  const mem = (d: ReturnType<typeof db>, id: string, data: Record<string, unknown>) => setDoc(doc(d, 'memberships', id), data);
  const active = (uid: string, tenantId: string, role: string) => ({ userId: uid, tenantId, role, status: 'active' });

  beforeEach(async () => {
    await seed(async (d) => {
      await setDoc(doc(d, 'tenants', V), { createdBy: 'vOwner', name: 'Victima QA' });
      await setDoc(doc(d, 'tenants', M), { createdBy: 'atk', name: 'Atacante QA' });
      await setDoc(doc(d, 'settings', V), { tenantId: V });
      await mem(d, `vOwner_${V}`, { ...active('vOwner', V, 'Owner'), email: 'vowner@qa.invalid' });
      await mem(d, `vAdmin_${V}`, active('vAdmin', V, 'Admin'));
      await mem(d, `vAdv_${V}`, active('vAdv', V, 'Asesor Comercial'));
      await mem(d, `vTec_${V}`, active('vTec', V, 'Técnico'));
      await mem(d, `vRead_${V}`, active('vRead', V, 'Solo lectura'));
      await mem(d, `vSusp_${V}`, { ...active('vSusp', V, 'Admin'), status: 'suspended' });
      await mem(d, `atk_${M}`, active('atk', M, 'Owner'));
      await mem(d, 'pendOwnerAAAAAAAAAAA', { userId: null, tenantId: V, role: 'Owner', status: 'pending', email: 'po@qa.invalid' });
      await mem(d, 'draftAdvisorAAAAAAAA', { userId: null, tenantId: V, role: 'Asesor Comercial', status: 'draft', email: 'da@qa.invalid' });
      await mem(d, 'prepAdvisorAAAAAAAAA', { userId: null, tenantId: V, role: 'Asesor Comercial', status: 'prepared', email: null });
      await setDoc(doc(d, 'integrations', 'intVictim'), { tenantId: V, provider: 'whatsapp', isActive: true, phoneNumberId: 'PN-1', accessToken: 'FAKE', appSecret: 'FAKE' });
      await setDoc(doc(d, 'conversations', 'cV'), { tenantId: V, advisorId: 'vAdv' });
      await setDoc(doc(d, 'conversations', 'cV', 'messages', 'm1'), { sender: 'lead' });
      for (const c of ['leads', 'quotes', 'tasks', 'agenda_items', 'notifications', 'catalog']) {
        await setDoc(doc(d, c, `${c}V`), { tenantId: V, advisorId: 'vAdv' });
      }
    });
  });

  const forge = () => seed(async (d) => { await mem(d, `atk_${V}`, active('atk', M, 'Owner')); });

  describe('H1 — membresías y apropiación de negocios', () => {
    it('H1a no puede crear {suUid}_{tenantAjeno} declarando su propio tenantId', async () => {
      await assertFails(mem(db('atk'), `atk_${V}`, active('atk', M, 'Owner')));
    });
    it('H1b un documento falsificado preexistente no da lectura de conversación ajena', async () => {
      await forge(); await assertFails(getDoc(doc(db('atk'), 'conversations', 'cV')));
    });
    it('H1c ... ni de mensajes', async () => {
      await forge(); await assertFails(getDoc(doc(db('atk'), 'conversations', 'cV', 'messages', 'm1')));
    });
    it('H1d ... ni de leads', async () => {
      await forge(); await assertFails(getDoc(doc(db('atk'), 'leads', 'leadsV')));
    });
    it('H1e ... ni de la configuración', async () => {
      await forge(); await assertFails(getDoc(doc(db('atk'), 'settings', V)));
    });
    it('H1f ... ni modificar el negocio', async () => {
      await forge(); await assertFails(setDoc(doc(db('atk'), 'tenants', V), { name: 'Tomado' }, { merge: true }));
    });
    it('H1g ... ni borrar la membresía del dueño legítimo', async () => {
      await forge(); await assertFails(deleteDoc(doc(db('atk'), 'memberships', `vOwner_${V}`)));
    });
    it('H1h un documento con userId de otra persona no da acceso', async () => {
      await seed(async (d) => { await mem(d, `intruso_${V}`, active('otroUid', V, 'Owner')); });
      await assertFails(getDoc(doc(db('intruso'), 'conversations', 'cV')));
    });
    it('H1i un documento sin userId/tenantId (ambiguo) no da acceso', async () => {
      await seed(async (d) => { await mem(d, `ambiguo_${V}`, { role: 'Owner', status: 'active' }); });
      await assertFails(getDoc(doc(db('ambiguo'), 'conversations', 'cV')));
    });
    it('H1j admin no puede crear membresía ligada a otro usuario', async () => {
      await assertFails(mem(db('atk'), AUTO_ID, { userId: 'vOwner', tenantId: M, role: 'Asesor Comercial', status: 'pending' }));
    });
    it('H1k admin no puede crear membresía ya activa', async () => {
      await assertFails(mem(db('atk'), AUTO_ID, { userId: null, tenantId: M, role: 'Asesor Comercial', status: 'active' }));
    });
    it('H1l admin no puede elegir el ID del documento', async () => {
      await assertFails(mem(db('atk'), `vOwner_${M}`, { userId: null, tenantId: M, role: 'Asesor Comercial', status: 'pending' }));
    });
    it('H1m admin ajeno no puede invitar dentro del negocio víctima (control)', async () => {
      await assertFails(mem(db('atk'), AUTO_ID, { userId: null, tenantId: V, role: 'Asesor Comercial', status: 'pending' }));
    });
  });

  describe('Roles — sin escalamiento', () => {
    const upd = (who: string, id: string, data: Record<string, unknown>) => setDoc(doc(db(who), 'memberships', id), data, { merge: true });
    it('R1 Admin no puede invitar un Owner', async () => {
      await assertFails(mem(db('vAdmin'), AUTO_ID, { userId: null, tenantId: V, role: 'Owner', status: 'pending', email: 'x@qa.invalid' }));
    });
    it('R2 Admin no puede ascenderse a Owner', async () => { await assertFails(upd('vAdmin', `vAdmin_${V}`, { role: 'Owner' })); });
    it('R3 Admin no puede ascender a otro a Owner', async () => { await assertFails(upd('vAdmin', `vAdv_${V}`, { role: 'Owner' })); });
    it('R4 Admin no puede degradar al Owner', async () => { await assertFails(upd('vAdmin', `vOwner_${V}`, { role: 'Asesor Comercial' })); });
    it('R5 Admin no puede borrar al Owner', async () => { await assertFails(deleteDoc(doc(db('vAdmin'), 'memberships', `vOwner_${V}`))); });
    it('R6 Admin no puede editar la invitación de un Owner', async () => {
      await assertFails(upd('vAdmin', 'pendOwnerAAAAAAAAAAA', { email: 'atacante@qa.invalid' }));
    });
    it('R7 no se puede reasignar userId', async () => { await assertFails(upd('vAdmin', `vAdv_${V}`, { userId: 'atk' })); });
    it('R8 no se puede activar una membresía desde el cliente', async () => {
      await assertFails(upd('vAdmin', 'draftAdvisorAAAAAAAA', { status: 'active' }));
    });
    it('R9 no se puede reactivar un suspendido desde el cliente', async () => {
      await assertFails(upd('vAdmin', `vSusp_${V}`, { status: 'active' }));
    });
    it('R10 no se puede cambiar el correo de una membresía ya vinculada', async () => {
      await assertFails(upd('vAdmin', `vAdv_${V}`, { email: 'otro@qa.invalid' }));
    });
    it('R11 Asesor no puede cambiar su rol (control)', async () => { await assertFails(upd('vAdv', `vAdv_${V}`, { role: 'Admin' })); });
    it('R12 Admin suspendido no administra (control)', async () => { await assertFails(upd('vSusp', `vAdv_${V}`, { role: 'Admin' })); });
  });

  describe('Propiedad de tenants', () => {
    it('T1 no puede crear un negocio a nombre de otro creador', async () => {
      await assertFails(setDoc(doc(db('atk'), 'tenants', 'tNuevo'), { createdBy: 'vOwner' }));
    });
    it('T2 no puede reclamar un tenantId que ya tiene configuración', async () => {
      await seed(async (d) => { await setDoc(doc(d, 'settings', 'tHuerfano'), { tenantId: 'tHuerfano' }); });
      await assertFails(setDoc(doc(db('atk'), 'tenants', 'tHuerfano'), { createdBy: 'atk' }));
    });
    it('T3 Admin no puede cambiar createdBy', async () => {
      await assertFails(setDoc(doc(db('vAdmin'), 'tenants', V), { createdBy: 'vAdmin' }, { merge: true }));
    });
    it('T4 Admin no puede borrar el negocio', async () => { await assertFails(deleteDoc(doc(db('vAdmin'), 'tenants', V))); });
    it('T5 un creador sin membresía ya no escribe la configuración', async () => {
      await seed(async (d) => {
        await setDoc(doc(d, 'tenants', 'tEx'), { createdBy: 'exCreador' });
        await setDoc(doc(d, 'settings', 'tEx'), { tenantId: 'tEx' });
      });
      await assertFails(setDoc(doc(db('exCreador'), 'settings', 'tEx'), { x: 1 }, { merge: true }));
    });
    it('OK-T6 alta propia completa: negocio, Owner y configuración', async () => {
      const n = db('nuevo', { email: 'n@qa.invalid' });
      await assertSucceeds(setDoc(doc(n, 'tenants', 'negocio-nuevo'), { createdBy: 'nuevo', name: 'N' }));
      await assertSucceeds(mem(n, 'nuevo_negocio-nuevo', { ...active('nuevo', 'negocio-nuevo', 'Owner'), email: 'n@qa.invalid' }));
      await assertSucceeds(setDoc(doc(n, 'settings', 'negocio-nuevo'), { tenantId: 'negocio-nuevo' }, { merge: true }));
      await assertSucceeds(getDoc(doc(n, 'tenants', 'negocio-nuevo')));
    });
    it('OK-T7 SuperAdmin da de alta un negocio con invitación pendiente', async () => {
      const s = db(SA_UID);
      await assertSucceeds(setDoc(doc(s, 'tenants', 't-sa'), { createdBy: SA_UID }));
      await assertSucceeds(setDoc(doc(s, 'settings', 't-sa'), { tenantId: 't-sa' }));
      await assertSucceeds(mem(s, 'pending_o_qa_invalid_t-sa', { userId: null, email: 'o@qa.invalid', tenantId: 't-sa', role: 'Owner', status: 'pending' }));
    });
    it('OK-T8 Owner actualiza datos de su negocio', async () => {
      await assertSucceeds(setDoc(doc(db('vOwner'), 'tenants', V), { name: 'Nuevo' }, { merge: true }));
    });
  });

  describe('Secretos e integraciones', () => {
    it('S1 Owner no lee el documento con secretos (get)', async () => { await assertFails(getDoc(doc(db('vOwner'), 'integrations', 'intVictim'))); });
    it('S2 Admin no lo lee por consulta', async () => {
      await assertFails(getDocs(query(collection(db('vAdmin'), 'integrations'), where('tenantId', '==', V), where('provider', '==', 'whatsapp'), limit(1))));
    });
    it('S3 Asesor no lo lee (control)', async () => { await assertFails(getDoc(doc(db('vAdv'), 'integrations', 'intVictim'))); });
    it('S4 negocio ajeno no lo lee (control)', async () => { await assertFails(getDoc(doc(db('atk'), 'integrations', 'intVictim'))); });
    it('I1 un negocio no registra un número (casos 1 y 3)', async () => {
      await assertFails(setDoc(doc(db('atk'), 'integrations', '0000'), { tenantId: M, provider: 'whatsapp', phoneNumberId: 'PN-1', isActive: true }));
    });
    it('I2 Owner no modifica su integración desde el cliente', async () => {
      await assertFails(setDoc(doc(db('vOwner'), 'integrations', 'intVictim'), { phoneNumberId: 'PN-2' }, { merge: true }));
    });
    it('I3 Admin no crea integraciones Meta', async () => {
      await assertFails(setDoc(doc(db('vAdmin'), 'integrations', 'fbX'), { tenantId: V, provider: 'facebook', platformId: 'P', isActive: true }));
    });
    it('I4 Admin no borra integraciones', async () => { await assertFails(deleteDoc(doc(db('vAdmin'), 'integrations', 'intVictim'))); });
    it('I5 admin ajeno no modifica la integración (caso 2, control)', async () => {
      await assertFails(setDoc(doc(db('atk'), 'integrations', 'intVictim'), { isActive: false }, { merge: true }));
    });
    it('OK-I6 SuperAdmin lee y escribe integraciones', async () => {
      const s = db(SA_UID);
      await assertSucceeds(getDoc(doc(s, 'integrations', 'intVictim')));
      await assertSucceeds(setDoc(doc(s, 'integrations', 'intVictim'), { isAiAutomated: false }, { merge: true }));
    });
  });

  describe('SuperAdmin', () => {
    it('A1 correo del propietario SIN verificar no es SuperAdmin', async () => {
      await assertFails(getDoc(doc(db('falso', { email: OWNER_EMAIL, email_verified: false }), 'conversations', 'cV')));
    });
    it('OK-A2 correo del propietario verificado sí', async () => {
      await assertSucceeds(getDoc(doc(db('otroUidProp', { email: OWNER_EMAIL, email_verified: true }), 'conversations', 'cV')));
    });
    it('OK-A3 UID fijo sí', async () => { await assertSucceeds(getDoc(doc(db(SA_UID), 'conversations', 'cV'))); });
    it('A4 nadie se marca isSuperAdmin (control)', async () => {
      await assertFails(setDoc(doc(db('atk'), 'users', 'atk'), { isSuperAdmin: true }));
    });
  });

  describe('H8 — documentos no migran entre negocios', () => {
    for (const [c, id] of [['leads', 'leadsV'], ['conversations', 'cV'], ['quotes', 'quotesV'], ['tasks', 'tasksV'], ['agenda_items', 'agenda_itemsV'], ['notifications', 'notificationsV']]) {
      it(`M-${c}: no se puede cambiar tenantId`, async () => {
        await assertFails(setDoc(doc(db('vAdmin'), c, id), { tenantId: M }, { merge: true }));
      });
      it(`OK-M-${c}: Admin actualiza dentro de su negocio`, async () => {
        await assertSucceeds(setDoc(doc(db('vAdmin'), c, id), { nota: 'ok' }, { merge: true }));
      });
    }
    it('P1 no se puede ocupar el documento de presencia de otra persona', async () => {
      await assertFails(setDoc(doc(db('atk'), 'user_presence', `${V}_vAdv`), { uid: 'atk', tenantId: M, status: 'online' }));
    });
  });

  describe('OK — operaciones legítimas del equipo', () => {
    const upd = (who: string, id: string, data: Record<string, unknown>) => setDoc(doc(db(who), 'memberships', id), data, { merge: true });
    const inv = (status: string, role = 'Asesor Comercial') => ({ userId: null, tenantId: V, role, status, email: status === 'prepared' ? null : 'n@qa.invalid', name: 'N', invitedBy: 'vAdmin' });
    it('OK-L1 Admin invita, crea borrador y preparado', async () => {
      await assertSucceeds(mem(db('vAdmin'), AUTO_ID, inv('pending')));
      await assertSucceeds(mem(db('vAdmin'), 'BbCdEfGhIjKlMnOpQrSt', inv('draft')));
      await assertSucceeds(mem(db('vAdmin'), 'CbCdEfGhIjKlMnOpQrSt', inv('prepared', 'Admin')));
    });
    it('OK-L2 Admin envía invitación y convierte preparado en borrador', async () => {
      await assertSucceeds(upd('vAdmin', 'draftAdvisorAAAAAAAA', { status: 'pending', invitedAt: new Date() }));
      await assertSucceeds(upd('vAdmin', 'prepAdvisorAAAAAAAAA', { email: 'p@qa.invalid', status: 'draft' }));
    });
    it('OK-L3 Admin cambia rol y herramientas de un no-Owner', async () => {
      await assertSucceeds(upd('vAdmin', `vAdv_${V}`, { role: 'Técnico' }));
      await assertSucceeds(upd('vAdmin', `vAdv_${V}`, { allowedTools: ['crm'] }));
      await assertSucceeds(upd('vAdmin', `vAdv_${V}`, { allowedTools: null }));
    });
    it('OK-L4 Owner invita Owner, asciende y reenvía invitación de Owner', async () => {
      await assertSucceeds(mem(db('vOwner'), AUTO_ID, inv('pending', 'Owner')));
      await assertSucceeds(upd('vOwner', `vAdmin_${V}`, { role: 'Owner' }));
      await assertSucceeds(upd('vOwner', 'pendOwnerAAAAAAAAAAA', { status: 'pending', invitedAt: new Date() }));
    });
    it('OK-L5 Owner y Admin listan el equipo', async () => {
      for (const who of ['vOwner', 'vAdmin']) await assertSucceeds(getDocs(query(collection(db(who), 'memberships'), where('tenantId', '==', V))));
    });
    it('OK-L6 cada rol lee su membresía y su negocio', async () => {
      for (const who of ['vOwner', 'vAdmin', 'vAdv', 'vTec', 'vRead']) {
        await assertSucceeds(getDoc(doc(db(who), 'memberships', `${who}_${V}`)));
        await assertSucceeds(getDoc(doc(db(who), 'tenants', V)));
        await assertSucceeds(getDocs(query(collection(db(who), 'memberships'), where('userId', '==', who))));
      }
    });
    it('OK-L7 Asesor opera su conversación, mensajes y su consulta', async () => {
      await assertSucceeds(getDoc(doc(db('vAdv'), 'conversations', 'cV')));
      await assertSucceeds(setDoc(doc(db('vAdv'), 'conversations', 'cV', 'messages', 'm2'), { sender: 'advisor' }));
      await assertSucceeds(setDoc(doc(db('vAdv'), 'conversations', 'cV'), { unreadCount: 0 }, { merge: true }));
      await assertSucceeds(getDocs(query(collection(db('vAdv'), 'conversations'), where('tenantId', '==', V), where('advisorId', '==', 'vAdv'))));
    });
    it('OK-L7b Asesor escribe mensaje y conversación en un mismo lote (ConversationService)', async () => {
      const a = db('vAdv');
      const batch = writeBatch(a);
      batch.set(doc(a, 'conversations', 'cV', 'messages', 'm3'), { sender: 'advisor' });
      batch.update(doc(a, 'conversations', 'cV'), { lastMessage: 'ok' });
      await assertSucceeds(batch.commit());
    });
    it('OK-L8 notificaciones, tareas y presencia propia', async () => {
      await assertSucceeds(setDoc(doc(db('vAdv'), 'notifications', 'notificationsV'), { read: true }, { merge: true }));
      await assertSucceeds(setDoc(doc(db('vAdv'), 'tasks', 'nueva'), { tenantId: V }));
      await assertSucceeds(setDoc(doc(db('vAdv'), 'user_presence', `${V}_vAdv`), { uid: 'vAdv', tenantId: V, status: 'online' }));
    });
    it('OK-L9 Admin administra configuración y paneles', async () => {
      await assertSucceeds(setDoc(doc(db('vAdmin'), 'settings', V), { x: 1 }, { merge: true }));
      await assertSucceeds(getDocs(query(collection(db('vAdmin'), 'leads'), where('tenantId', '==', V))));
      await assertSucceeds(getDocs(query(collection(db('vAdmin'), 'conversations'), where('tenantId', '==', V))));
    });
    it('OK-L10 cualquier sesión lee la configuración global del agente', async () => {
      await assertSucceeds(getDoc(doc(db('vAdv'), 'config', 'agent_global')));
    });

    // Fase 1 — S1, S5, H11, superadmin_marketing_history y Solo lectura
    it('F1-S1 Owner/Admin NO puede editar plan/status/features en tenants ni features en settings', async () => {
      await assertFails(setDoc(doc(db('vOwner'), 'tenants', V), { plan: 'enterprise' }, { merge: true }));
      await assertFails(setDoc(doc(db('vAdmin'), 'tenants', V), { status: 'active' }, { merge: true }));
      await assertFails(setDoc(doc(db('vOwner'), 'settings', V), { features: { hasAiAgent: true } }, { merge: true }));
      await assertFails(setDoc(doc(db('vOwner'), 'tenant_entitlements', V), { plan: 'enterprise' }));
      // Pero SÍ puede actualizar campos operativos normales de settings
      await assertSucceeds(setDoc(doc(db('vAdmin'), 'settings', V), { tradeName: 'Nuevo Nombre' }, { merge: true }));
    });
    it('F1-S5 Asesor crea mensajes pero NO puede editar ni borrar mensajes existentes', async () => {
      await assertSucceeds(setDoc(doc(db('vAdv'), 'conversations', 'cV', 'messages', 'mAppend'), { sender: 'advisor', text: 'hola' }));
      await assertFails(setDoc(doc(db('vAdv'), 'conversations', 'cV', 'messages', 'mAppend'), { text: 'alterado' }, { merge: true }));
      await assertFails(deleteDoc(doc(db('vAdv'), 'conversations', 'cV', 'messages', 'mAppend')));
    });
    it('F1-H11 tenant_secrets y whatsapp_phone_locks cerrados al cliente', async () => {
      await assertFails(getDoc(doc(db('vOwner'), 'tenant_secrets', V)));
      await assertFails(setDoc(doc(db('vOwner'), 'tenant_secrets', V), { metaCapiAccessToken: 'tok' }));
      await assertFails(setDoc(doc(db('vOwner'), 'whatsapp_phone_locks', '12345'), { tenantId: V }));
    });
    it('F1-RO Solo lectura NO puede crear leads, cotizaciones ni links pagados', async () => {
      await assertFails(setDoc(doc(db('vRead'), 'leads', 'lRo'), { tenantId: V, advisorId: 'vRead' }));
      await assertFails(setDoc(doc(db('vRead'), 'quotes', 'qRo'), { tenantId: V }));
      await assertFails(setDoc(doc(db('vAdv'), 'payment_requests', 'prPaid'), { tenantId: V, status: 'paid' }));
    });
    it('F1-MKT superadmin_marketing_history solo SuperAdmin', async () => {
      await assertFails(getDoc(doc(db('vOwner'), 'superadmin_marketing_history', 'h1')));
      await assertSucceeds(setDoc(doc(db('qsiEuc1lBWUOkjUQRiYvsRf3Syn2'), 'superadmin_marketing_history', 'h1'), { ok: true }));
    });
  });
});
