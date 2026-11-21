import { HttpsError } from 'firebase-functions/v2/https';

// Autorización compartida para endpoints de IA de uso exclusivo de la
// plataforma (generador de marketing de SmartFlow en /super-admin/marketing).
// Antes solo exigían request.auth: cualquier cuenta autenticada de cualquier
// negocio podía consumir el presupuesto de OpenAI/Gemini. Usa el mismo criterio
// que getWhatsappNumbers: /users/{uid}.isSuperAdmin === true, leído server-side.

export interface UserDocReader {
  collection(name: 'users'): {
    doc(uid: string): { get(): Promise<{ exists: boolean; data(): Record<string, unknown> | undefined }> };
  };
}

export async function assertSuperAdminCaller(
  db: UserDocReader,
  auth: { uid: string } | undefined | null,
  message = 'Solo el SuperAdmin puede usar esta función.'
): Promise<void> {
  if (!auth?.uid) {
    throw new HttpsError('unauthenticated', 'Usuario no autenticado');
  }
  const snap = await db.collection('users').doc(auth.uid).get();
  if (!snap.exists || snap.data()?.isSuperAdmin !== true) {
    throw new HttpsError('permission-denied', message);
  }
}
