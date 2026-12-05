import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import {
  evaluateLegacyLicenseRecord,
  formatLegacyLicenseKey,
  generateLegacyLicenseKey,
  isLegacyLicenseKey,
  isLegacyOfflineGraceValid,
  legacyAdminCreateData,
  legacySuccessState,
  maskLegacyLicenseKey,
  normalizeLegacyKeyInput,
  sha256Hex,
  summarizeLegacyLicenses,
} from '../src/utils/legacyLicense.ts';

test('ABNG normalize/format/mask tolerates case, spaces and dashes', () => {
  const raw = ' abng - 2345 - 6789 - abcd ';
  assert.equal(normalizeLegacyKeyInput(raw), 'ABNG23456789ABCD');
  assert.equal(isLegacyLicenseKey(raw), true);
  assert.equal(formatLegacyLicenseKey(raw), 'ABNG-2345-6789-ABCD');
  assert.equal(maskLegacyLicenseKey(raw), 'ABNG-••••-••••-ABCD');
});

test('BMU/BMA is dormant and ABNG is the only user-facing gate', () => {
  assert.equal(isLegacyLicenseKey('BMU-0123-4567-89AB-CDEF'), false);
  const gate = readFileSync(new URL('../src/components/LicenseGateView.tsx', import.meta.url), 'utf8');
  const client = readFileSync(new URL('../src/utils/licenseClient.ts', import.meta.url), 'utf8');
  assert.match(gate, /startsWith\('ABNG'\)/);
  assert.match(gate, /ABNG-XXXX-XXXX-XXXX/);
  assert.match(client, /current keys are not migrated\/reused/);
});

test('generated key uses previous alphabet and format', () => {
  const key = generateLegacyLicenseKey(new Uint8Array(12));
  assert.equal(key, 'ABNG222222222222');
  assert.equal(formatLegacyLicenseKey(key), 'ABNG-2222-2222-2222');
});

test('SHA-256 doc id is deterministic and does not contain plaintext', async () => {
  const hash = await sha256Hex('ABNG23456789ABCD');
  assert.match(hash, /^[a-f0-9]{64}$/);
  assert.equal(hash, await sha256Hex('ABNG23456789ABCD'));
  assert.equal(hash.includes('ABNG'), false);
});

test('binding evaluation: same device ok, other/cancelled/invalid rejected', () => {
  assert.deepEqual(evaluateLegacyLicenseRecord({ status: 'active', uid: 'u1' }, 'u1'), { ok: true });
  assert.equal(evaluateLegacyLicenseRecord({ status: 'active', uid: 'u2' }, 'u1').ok, false);
  assert.match(
    evaluateLegacyLicenseRecord({ status: 'active', uid: 'u2' }, 'u1').message,
    /অন্য ডিভাইসে/,
  );
  assert.equal(evaluateLegacyLicenseRecord({ status: 'cancelled', uid: 'u1' }, 'u1').code, 'cancelled');
  assert.equal(evaluateLegacyLicenseRecord(null, 'u1').code, 'invalid');
  assert.equal(evaluateLegacyLicenseRecord({ status: 'active', uid: null }, 'u1').code, 'reset_required');
});

test('offline grace is valid inside 3 days and invalid outside', () => {
  const start = new Date('2026-12-05T00:00:00.000Z');
  const state = legacySuccessState('a'.repeat(64), 'ABCD', start);
  assert.equal(isLegacyOfflineGraceValid(state, start.getTime() + 2 * 86400000), true);
  assert.equal(isLegacyOfflineGraceValid(state, start.getTime() + 3 * 86400000), false);
  assert.equal(state.licenseKey, 'ABNG-••••-••••-ABCD');
});

test('admin create data and totals use masked/unbound records', () => {
  assert.deepEqual(legacyAdminCreateData(' Foysal ', 'ABCD', 'owner1'), {
    status: 'active',
    uid: null,
    deviceName: null,
    boundAt: null,
    lastSeenAt: null,
    label: 'Foysal',
    hint: 'ABCD',
    createdByUid: 'owner1',
    keyScope: 'user',
  });
  assert.equal(legacyAdminCreateData('Admin', 'EFGH', 'owner1', 'admin_grant').keyScope, 'admin_grant');
  const totals = summarizeLegacyLicenses([
    { id: '1', status: 'active', uid: 'u1', deviceName: 'Android', label: 'A', hint: 'ABCD' },
    { id: '2', status: 'cancelled', uid: null, deviceName: null, label: 'B', hint: 'EFGH' },
    { id: '3', status: 'active', uid: null, deviceName: null, label: 'C', hint: 'JKLM' },
  ]);
  assert.deepEqual(totals, { total: 3, used: 1, cancelled: 1 });
});
