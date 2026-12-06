import { getLicenseFirestore } from './licenseFirestore.ts';
import type { StoredData } from './storage.ts';

// Firestore mirror for provider configs + encrypted API keys so providers
// survive backend restarts/redeploys on hosts with ephemeral filesystems
// (e.g. Render free). Same pattern as the license mirror in
// licenseFirestore.ts: active only when FIREBASE_SERVICE_ACCOUNT_JSON (or
// FIREBASE_SERVICE_ACCOUNT_PATH) is configured; otherwise the local JSON
// store remains the only persistence, exactly as before.
//
// Keys are stored EXACTLY as they are in the store — encryptedKey values
// only. Plaintext API keys are never written here.

const PROVIDER_META_COLLECTION = 'provider_store_meta';
const PROVIDER_META_DOC = 'state';

let mirrorInFlight: Promise<void> | null = null;
let mirrorQueued = false;
let lastMirroredFingerprint = '';
let serverQuotaCooldownUntil = 0;

export function computeProviderFingerprint(store: StoredData): string {
  try {
    return JSON.stringify({
      providers: store.providers ?? [],
      encryptedProviderKeys: store.encryptedProviderKeys ?? {},
    });
  } catch {
    return '';
  }
}

export function mirrorProvidersToFirestore(store: StoredData): void {
  const db = getLicenseFirestore();
  if (!db) return;
  if (Date.now() < serverQuotaCooldownUntil) return;

  const fingerprint = computeProviderFingerprint(store);
  if (fingerprint && fingerprint === lastMirroredFingerprint) {
    // Providers/keys unchanged since last mirror — skip Firestore write.
    return;
  }

  if (mirrorInFlight) {
    mirrorQueued = true;
    return;
  }
  const run = async () => {
    try {
      // Full-state write: a user delete propagates because the deleted
      // provider/key is simply absent from the next mirrored state.
      await db
        .collection(PROVIDER_META_COLLECTION)
        .doc(PROVIDER_META_DOC)
        .set({
          providers: store.providers ?? [],
          encryptedProviderKeys: store.encryptedProviderKeys ?? {},
          mirroredAt: new Date().toISOString(),
        });
      lastMirroredFingerprint = fingerprint;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (/resource-exhausted|quota exceeded/i.test(msg)) {
        serverQuotaCooldownUntil = Date.now() + 15 * 60 * 1000;
      }
      console.error('[BornoMotion ProviderStore] Firestore mirror failed:', msg);
    } finally {
      mirrorInFlight = null;
      if (mirrorQueued && Date.now() >= serverQuotaCooldownUntil) {
        mirrorQueued = false;
        mirrorProvidersToFirestore(store);
      }
    }
  };
  mirrorInFlight = run();
}

export async function hydrateProvidersFromFirestore(
  store: StoredData,
): Promise<boolean> {
  const db = getLicenseFirestore();
  if (!db) return false;
  try {
    const snap = await db
      .collection(PROVIDER_META_COLLECTION)
      .doc(PROVIDER_META_DOC)
      .get();
    if (!snap.exists) return false;
    const remote = snap.data() as {
      providers?: StoredData['providers'];
      encryptedProviderKeys?: StoredData['encryptedProviderKeys'];
    };
    let changed = false;

    // Add remote providers missing locally. Never delete or overwrite
    // local providers here — a user delete propagates only through the
    // mirror (full-state write), never through hydration.
    const localIds = new Set((store.providers ?? []).map((p) => p.id));
    for (const remoteProvider of remote.providers ?? []) {
      if (!remoteProvider || typeof remoteProvider.id !== 'string') continue;
      if (!localIds.has(remoteProvider.id)) {
        store.providers = [...(store.providers ?? []), remoteProvider];
        localIds.add(remoteProvider.id);
        changed = true;
      }
    }

    // Add remote keys missing locally, per provider. Never delete local
    // keys here.
    const remoteKeys = remote.encryptedProviderKeys ?? {};
    for (const [providerId, keys] of Object.entries(remoteKeys)) {
      if (!Array.isArray(keys)) continue;
      const localKeys = store.encryptedProviderKeys[providerId] ?? [];
      const localKeyIds = new Set(localKeys.map((k) => k.id));
      const missing = keys.filter(
        (k) => k && typeof k.id === 'string' && !localKeyIds.has(k.id),
      );
      if (missing.length > 0) {
        store.encryptedProviderKeys = {
          ...store.encryptedProviderKeys,
          [providerId]: [...localKeys, ...missing],
        };
        changed = true;
      }
    }

    if (changed) {
      console.log(
        '[BornoMotion ProviderStore] Hydrated providers/keys from Firestore.',
      );
    }
    return changed;
  } catch (err) {
    console.error(
      '[BornoMotion ProviderStore] Firestore hydration failed:',
      err instanceof Error ? err.message : err,
    );
    return false;
  }
}

export function startProviderFirestoreSync(
  getStore: () => StoredData,
  persistLocal: (store: StoredData) => void,
): void {
  const db = getLicenseFirestore();
  if (!db) return;
  // Hydrate once on server startup (avoid 60s polling to preserve Firestore daily read quota)
  const tick = async () => {
    if (Date.now() < serverQuotaCooldownUntil) return;
    const store = getStore();
    const changed = await hydrateProvidersFromFirestore(store);
    if (changed) {
      lastMirroredFingerprint = computeProviderFingerprint(store);
      persistLocal(store);
    }
  };
  void tick();
}
