import { describe, it, expect } from 'vitest';
import { assertSuperAdminCaller, type UserDocReader } from './superAdminOnlyAuth';

function fakeDb(users: Record<string, Record<string, unknown>>): UserDocReader {
  return {
    collection: () => ({
      doc: (uid: string) => ({
        get: async () => ({
          exists: uid in users,
          data: () => users[uid],
        }),
      }),
    }),
  };
}

describe('assertSuperAdminCaller', () => {
  const db = fakeDb({
    root: { isSuperAdmin: true },
    owner: { isSuperAdmin: false },
    plain: {},
    truthy: { isSuperAdmin: 'true' },
  });

  it('permite al SuperAdmin', async () => {
    await expect(assertSuperAdminCaller(db, { uid: 'root' })).resolves.toBeUndefined();
  });

  it('rechaza sin sesión', async () => {
    await expect(assertSuperAdminCaller(db, null)).rejects.toMatchObject({ code: 'unauthenticated' });
    await expect(assertSuperAdminCaller(db, undefined)).rejects.toMatchObject({ code: 'unauthenticated' });
  });

  it('rechaza a un Owner de negocio, a un usuario sin flag y a un uid sin documento', async () => {
    for (const uid of ['owner', 'plain', 'ghost']) {
      await expect(assertSuperAdminCaller(db, { uid })).rejects.toMatchObject({ code: 'permission-denied' });
    }
  });

  it('exige el booleano true exacto (no un string)', async () => {
    await expect(assertSuperAdminCaller(db, { uid: 'truthy' })).rejects.toMatchObject({ code: 'permission-denied' });
  });
});
