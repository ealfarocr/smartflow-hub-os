import fs from 'fs';
import path from 'path';

/**
 * Escáner de seguridad sobre el bundle compilado `dist/`.
 * Falla el CI/build si detecta secretos privados filtrados accidentalmente en el cliente.
 */
const DIST_DIR = path.resolve(process.cwd(), 'dist');

const FORBIDDEN_PATTERNS = [
  { name: 'Anthropic API Key', regex: /sk-ant-[a-zA-Z0-9_-]{20,}/ },
  { name: 'OpenAI Secret Key', regex: /sk-(?:proj|live|svcacct)-[a-zA-Z0-9_-]{20,}/ },
  { name: 'SendGrid API Key', regex: /SG\.[a-zA-Z0-9_-]{16,}\.[a-zA-Z0-9_-]{16,}/ },
  { name: 'Meta System/Access Token', regex: /(?<![A-Za-z0-9+/])EAA[A-Za-z0-9]{90,}(?![A-Za-z0-9+/])/ },
  { name: 'Private PEM Key', regex: /-----BEGIN (?:RSA |EC )?PRIVATE KEY-----/ },
];

function walk(dir) {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) files.push(...walk(full));
    else if (/\.(js|mjs|html|css|json)$/i.test(entry.name)) files.push(full);
  }
  return files;
}

if (!fs.existsSync(DIST_DIR)) {
  console.error('dist/ no existe. Ejecuta `npm run build` primero.');
  process.exit(1);
}

const files = walk(DIST_DIR);
const findings = [];

for (const file of files) {
  const content = fs.readFileSync(file, 'utf8');
  for (const rule of FORBIDDEN_PATTERNS) {
    if (rule.regex.test(content)) {
      findings.push({ file: path.relative(process.cwd(), file), rule: rule.name });
    }
  }
}

if (findings.length > 0) {
  console.error('❌ SECRETOS DETECTADOS EN dist/:');
  for (const f of findings) {
    console.error(`  - [${f.rule}] en ${f.file}`);
  }
  process.exit(1);
}

console.log(`✅ Escaneo de secretos OK: 0 hallazgos en ${files.length} archivos de dist/.`);
