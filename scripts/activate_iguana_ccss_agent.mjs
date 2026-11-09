// Reemplaza el conocimiento del agente de Iguana Park por el programa CCSS y activa strictMode.
// Respalda primero lo que se elimina (sin apiKey) en BACKUP_PATH. Uso: node scripts/activate_iguana_ccss_agent.mjs <BACKUP_PATH>
import admin from 'firebase-admin';
import fs from 'node:fs';
delete process.env.FIRESTORE_EMULATOR_HOST;
admin.initializeApp({ projectId: 'paneles-solares-bcs-mx' });
const db = admin.firestore();
const TENANT = 't-1779680745567'; // IGUANA PARK
const backupPath = process.argv[2];
if (!backupPath) { console.error('Falta BACKUP_PATH'); process.exit(1); }

(async () => {
  const ref = db.collection('settings').doc(TENANT);
  const snap = await ref.get();
  if (!snap.exists) throw new Error('settings del tenant no existe');
  const cfg = snap.data()?.aiAgentConfig || {};
  const backup = { tenant: TENANT, at: new Date().toISOString(), knowledgeFiles: cfg.knowledgeFiles || [], productFiles: cfg.productFiles || [], mediaLibrary: cfg.mediaLibrary || [], strictMode: cfg.strictMode ?? null };
  fs.writeFileSync(backupPath, JSON.stringify(backup, null, 2), 'utf8');
  console.log(`Backup: ${backup.knowledgeFiles.length} knowledge, ${backup.productFiles.length} product, ${backup.mediaLibrary.length} media → ${backupPath}`);

  const content = fs.readFileSync(new URL('../iguana_park_agente_ccss.txt', import.meta.url), 'utf8').trim();
  await ref.update({
    'aiAgentConfig.knowledgeFiles': [{ name: 'Programa CCSS - Viva en Guanacaste', url: 'manual', type: 'text/plain', content }],
    'aiAgentConfig.productFiles': [],
    'aiAgentConfig.mediaLibrary': [],
    'aiAgentConfig.strictMode': true,
  });
  const after = (await ref.get()).data()?.aiAgentConfig || {};
  console.log('Ahora:', after.knowledgeFiles.length, 'doc,', (after.productFiles||[]).length, 'product,', (after.mediaLibrary||[]).length, 'media, strictMode =', after.strictMode, ', chars =', after.knowledgeFiles[0].content.length);
  process.exit(0);
})().catch((e) => { console.error('ERR', e.message); process.exit(1); });
