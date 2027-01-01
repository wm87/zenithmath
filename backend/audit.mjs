import {
  createHash,
  createPrivateKey,
  createPublicKey,
  generateKeyPairSync,
  sign,
  verify,
} from 'node:crypto';
import { appendFile, chmod, mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const AUDIT_LOG =
  process.env.MATRIXPRO_AUDIT_LOG_PATH ??
  resolve(__dirname, 'audit-log.jsonl');

function canonical(value) {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  if (value && typeof value === 'object') {
    return `{${Object.keys(value).sort().map((key) =>
      `${JSON.stringify(key)}:${canonical(value[key])}`
    ).join(',')}}`;
  }
  return JSON.stringify(value);
}

let privateKey;
let publicKey;
let keyInitialization;

async function ensureKeys() {
  if (privateKey && publicKey) return;
  if (!keyInitialization) {
    keyInitialization = (async () => {
      const configuredKey = process.env.MATRIXPRO_AUDIT_PRIVATE_KEY_BASE64;
      if (configuredKey) {
        privateKey = createPrivateKey({
          key: Buffer.from(configuredKey, 'base64'),
          format: 'der',
          type: 'pkcs8',
        });
      } else {
        await mkdir(resolve(__dirname, 'keys'), { recursive: true });
        const keyPath = resolve(__dirname, 'keys', 'audit-ed25519.pk8');
        try {
          const stored = await readFile(keyPath);
          privateKey = createPrivateKey({
            key: stored,
            format: 'der',
            type: 'pkcs8',
          });
        } catch (error) {
          if (
            !(error instanceof Error) ||
            !('code' in error) ||
            error.code !== 'ENOENT'
          ) throw error;
          const pair = generateKeyPairSync('ed25519');
          privateKey = pair.privateKey;
          const der = privateKey.export({ format: 'der', type: 'pkcs8' });
          await writeFile(keyPath, der, { mode: 0o600 });
          await chmod(keyPath, 0o600);
          console.warn('Generated persistent development audit key.');
        }
      }
      publicKey = createPublicKey(privateKey);
    })();
  }
  await keyInitialization;
}

export async function publicKeyBase64() {
  await ensureKeys();
  if (!publicKey) throw new Error('Audit keys are not initialized.');
  return publicKey.export({ format: 'der', type: 'spki' }).toString('base64');
}

export async function auditKeyId() {
  await ensureKeys();
  if (!publicKey) throw new Error('Audit public key is not initialized.');
  const der = publicKey.export({ format: 'der', type: 'spki' });
  return createHash('sha256').update(der).digest('hex').slice(0, 16);
}

export async function signAuditPayload(payload) {
  await ensureKeys();
  if (!privateKey || !publicKey) throw new Error('Audit keys are not initialized.');
  const serialized = canonical(payload);
  const hash = createHash('sha256').update(serialized).digest('hex');
  const signature = sign(null, Buffer.from(serialized), privateKey).toString('base64');
  const record = {
    ...payload,
    integrity: {
      algorithm: 'SHA-256',
      hash,
      scope: 'canonical payload excluding integrity and signature',
    },
    signature: {
      algorithm: 'Ed25519',
      keyId: await auditKeyId(),
      publicKey: await publicKeyBase64(),
      signature,
    },
  };
  await appendFile(AUDIT_LOG, `${JSON.stringify(record)}\n`, 'utf8');
  return record;
}

export function verifyAuditRecord(record) {
  const { integrity, signature, ...payload } = record;
  const serialized = canonical(payload);
  const hash = createHash('sha256').update(serialized).digest('hex');
  if (integrity?.hash !== hash) return false;
  const key = createPublicKey({
    key: Buffer.from(signature.publicKey, 'base64'),
    format: 'der',
    type: 'spki',
  });
  return verify(null, Buffer.from(serialized), key, Buffer.from(signature.signature, 'base64'));
}
