import test from 'node:test';
import assert from 'node:assert/strict';
import {
  auditKeyId,
  publicKeyBase64,
  signAuditPayload,
  verifyAuditRecord,
} from './audit.mjs';

test('Ed25519 audit records verify and expose a stable key id', async () => {
  const payload = { format: 'test', value: 42 };
  const record = await signAuditPayload(payload);
  assert.equal(verifyAuditRecord(record), true);
  assert.equal(record.integrity.algorithm, 'SHA-256');
  assert.equal(record.signature.algorithm, 'Ed25519');
  assert.equal(record.signature.keyId, await auditKeyId());
  assert.equal(record.signature.publicKey, await publicKeyBase64());
});

test('audit integrity detects payload tampering', async () => {
  const record = await signAuditPayload({ format: 'test', value: 42 });
  const tampered = { ...record, value: 43 };
  assert.equal(verifyAuditRecord(tampered), false);
});
