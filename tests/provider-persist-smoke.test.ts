// Smoke test for providerFirestore.ts — no Firebase credentials needed.
// Verifies: fingerprint stability/change, mirror/hydrate no-op without a
// configured Firestore (returns silently, never throws), sync starter no-op.
import assert from 'node:assert';
import {
  computeProviderFingerprint,
  hydrateProvidersFromFirestore,
  mirrorProvidersToFirestore,
  startProviderFirestoreSync,
} from '../server/providerFirestore.ts';

const store: any = {
  providers: [
    { id: 'openrouter', name: 'OpenRouter', modelId: 'x', availableModels: [] },
  ],
  encryptedProviderKeys: {
    openrouter: [
      { id: 'k1', label: 'K', encryptedKey: 'ENC-ONLY', priority: 1, enabled: true, status: 'active' },
    ],
  },
};

const fp1 = computeProviderFingerprint(store);
assert.ok(fp1.length > 10, 'fingerprint non-empty');
assert.strictEqual(computeProviderFingerprint(store), fp1, 'fingerprint stable for same store');
assert.ok(!fp1.includes('PLAIN'), 'no plaintext in fingerprint input');

store.providers.push({ id: 'groq', name: 'Groq', modelId: 'y', availableModels: [] });
assert.notStrictEqual(computeProviderFingerprint(store), fp1, 'fingerprint changes when provider added');

// No FIREBASE_SERVICE_ACCOUNT_JSON in this env: mirror/hydrate must no-op, never throw.
mirrorProvidersToFirestore(store);
assert.strictEqual(
  await hydrateProvidersFromFirestore(store),
  false,
  'hydrate returns false without Firestore',
);
assert.strictEqual(store.providers.length, 2, 'store untouched by no-op hydrate');
startProviderFirestoreSync(() => store, () => {});
await new Promise((r) => setTimeout(r, 200));

console.log('providerFirestore smoke test: ALL PASS');
