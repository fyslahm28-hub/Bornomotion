import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clearAdminPlaintextKeys,
  getAdminPlaintextKey,
  loadAdminPlaintextKeys,
  removeAdminPlaintextKey,
  saveAdminPlaintextKeys,
} from '../src/utils/adminPlaintextKeys.ts';

// Minimal in-memory localStorage stand-in: the helper must work with the
// plain Storage interface and nothing else.
function installFakeStorage() {
  const backing = new Map<string, string>();
  const calls: Array<{ op: string; key: string }> = [];
  const fake = {
    getItem: (key: string) => {
      calls.push({ op: 'get', key });
      return backing.has(key) ? backing.get(key)! : null;
    },
    setItem: (key: string, value: string) => {
      calls.push({ op: 'set', key });
      backing.set(key, value);
    },
    removeItem: (key: string) => {
      calls.push({ op: 'remove', key });
      backing.delete(key);
    },
    clear: () => backing.clear(),
    get length() {
      return backing.size;
    },
    key: (i: number) => [...backing.keys()][i] ?? null,
  };
  (globalThis as Record<string, unknown>).localStorage = fake;
  return { backing, calls };
}

const STORE_KEY = 'bornomotion_admin_plaintext_keys_v1';

test('save then load returns the stored plaintext keys', () => {
  installFakeStorage();
  saveAdminPlaintextKeys([
    { id: 'lic-1', plaintextKey: 'ABNG-AAAA-1111-2222' },
    { id: 'lic-2', plaintextKey: 'ABNG-BBBB-3333-4444' },
  ]);
  assert.equal(getAdminPlaintextKey('lic-1'), 'ABNG-AAAA-1111-2222');
  assert.deepEqual(loadAdminPlaintextKeys(), {
    'lic-1': 'ABNG-AAAA-1111-2222',
    'lic-2': 'ABNG-BBBB-3333-4444',
  });
});

test('saving a new batch merges and never wipes older keys', () => {
  installFakeStorage();
  saveAdminPlaintextKeys([{ id: 'lic-1', plaintextKey: 'ABNG-AAAA-1111-2222' }]);
  saveAdminPlaintextKeys([{ id: 'lic-2', plaintextKey: 'ABNG-BBBB-3333-4444' }]);
  assert.deepEqual(loadAdminPlaintextKeys(), {
    'lic-1': 'ABNG-AAAA-1111-2222',
    'lic-2': 'ABNG-BBBB-3333-4444',
  });
});

test('empty id or empty plaintext is never stored', () => {
  installFakeStorage();
  saveAdminPlaintextKeys([
    { id: '', plaintextKey: 'ABNG-AAAA-1111-2222' },
    { id: 'lic-2', plaintextKey: '' },
    { id: 'lic-3', plaintextKey: 'ABNG-CCCC-5555-6666' },
  ]);
  assert.deepEqual(loadAdminPlaintextKeys(), { 'lic-3': 'ABNG-CCCC-5555-6666' });
});

test('remove drops only that licence; removing an unknown id is a no-op', () => {
  installFakeStorage();
  saveAdminPlaintextKeys([
    { id: 'lic-1', plaintextKey: 'ABNG-AAAA-1111-2222' },
    { id: 'lic-2', plaintextKey: 'ABNG-BBBB-3333-4444' },
  ]);
  removeAdminPlaintextKey('lic-1');
  assert.equal(getAdminPlaintextKey('lic-1'), null);
  assert.equal(getAdminPlaintextKey('lic-2'), 'ABNG-BBBB-3333-4444');
  removeAdminPlaintextKey('lic-missing');
  assert.deepEqual(loadAdminPlaintextKeys(), { 'lic-2': 'ABNG-BBBB-3333-4444' });
});

test('removing the last key clears the storage item entirely', () => {
  const { backing } = installFakeStorage();
  saveAdminPlaintextKeys([{ id: 'lic-1', plaintextKey: 'ABNG-AAAA-1111-2222' }]);
  assert.equal(backing.has(STORE_KEY), true);
  removeAdminPlaintextKey('lic-1');
  assert.equal(backing.has(STORE_KEY), false);
  assert.deepEqual(loadAdminPlaintextKeys(), {});
});

test('corrupt stored JSON degrades to empty, never throws', () => {
  const { backing } = installFakeStorage();
  backing.set(STORE_KEY, '{not json');
  assert.deepEqual(loadAdminPlaintextKeys(), {});
  assert.equal(getAdminPlaintextKey('lic-1'), null);
  // Saving after corruption overwrites with a clean map.
  saveAdminPlaintextKeys([{ id: 'lic-1', plaintextKey: 'ABNG-AAAA-1111-2222' }]);
  assert.equal(getAdminPlaintextKey('lic-1'), 'ABNG-AAAA-1111-2222');
});

test('non-string values in storage are ignored', () => {
  const { backing } = installFakeStorage();
  backing.set(
    STORE_KEY,
    JSON.stringify({ 'lic-1': 'ABNG-AAAA-1111-2222', 'lic-2': 42, 'lic-3': null, 'lic-4': { key: 'x' } }),
  );
  assert.deepEqual(loadAdminPlaintextKeys(), { 'lic-1': 'ABNG-AAAA-1111-2222' });
});

test('the helper only ever touches its own namespaced storage key', () => {
  const { calls } = installFakeStorage();
  saveAdminPlaintextKeys([{ id: 'lic-1', plaintextKey: 'ABNG-AAAA-1111-2222' }]);
  loadAdminPlaintextKeys();
  removeAdminPlaintextKey('lic-1');
  clearAdminPlaintextKeys();
  const touched = [...new Set(calls.map((c) => c.key))];
  assert.deepEqual(touched, [STORE_KEY]);
});

test('stored map holds only bare id -> plaintext strings, never record objects', () => {
  const { backing } = installFakeStorage();
  saveAdminPlaintextKeys([{ id: 'lic-1', plaintextKey: 'ABNG-AAAA-1111-2222' }]);
  const raw = JSON.parse(backing.get(STORE_KEY)!);
  assert.deepEqual(raw, { 'lic-1': 'ABNG-AAAA-1111-2222' });
  for (const value of Object.values(raw)) {
    assert.equal(typeof value, 'string');
  }
});
