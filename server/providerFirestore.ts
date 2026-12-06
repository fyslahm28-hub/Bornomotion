import { getLicenseFirestore } from './licenseFirestore.ts';
import type { StoredData } from './storage.ts';
import type { ProviderConfig } from '../src/types/bornomotion.ts';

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
// Set once the first hydration attempt has finished (success or failure).
// Until then the local store is just defaults, and mirroring it would wipe
// the good remote state before hydration ever reads it.
let hydrationAttempted = false;

/** Server-managed provider state fields carried by the Firestore mirror. */
const MERGED_PROVIDER_FIELDS = [
  'enabled',
  'health',
  'modelId',
  'availableModels',
  'lastError',
  'lastErrorClass',
  'lastCheckedAt',
  'lastLatencyMs',
  'capabilities',
  'baseUrl',
] as const;

/**
 * Merge a remotely mirrored provider over the local entry. The Firestore
 * mirror holds the full server state, so after a restart (disk wiped, local
 * store rebuilt from defaults: every provider enabled:false, health
 * unknown) the remote enabled/health/modelId must win — otherwise every
 * restart silently disables providers whose keys survived, which is exactly
 * the "provider disappears" bug. Fields the mirror does not carry are left
 * alone; identity fields (id, name, protocol, priority) always stay local.
 */
export function mergeRemoteProviderState(
  local: ProviderConfig,
  remote: Partial<ProviderConfig>,
): ProviderConfig {
  const merged: ProviderConfig = { ...local };
  for (const field of MERGED_PROVIDER_FIELDS) {
    const value = remote[field];
    if (value !== undefined) {
      (merged as unknown as Record<string, unknown>)[field] = value;
    }
  }
  return merged;
}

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
  // Never mirror before the first hydration has read the remote state: on
  // a fresh boot the local store is just defaults (no keys, every provider
  // disabled), and mirroring that would wipe the good remote state.
  if (!hydrationAttempted) return;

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

    // Merge remote provider state over local entries, and add remote
    // providers missing locally. The Firestore mirror is the full server
    // state: after a restart the local store is rebuilt from defaults
    // (every provider enabled:false, health unknown), so without this
    // merge the remote enabled/health/modelId is silently lost on every
    // boot even though the keys survive. A user delete still propagates
    // only through the mirror (full-state write), never through
    // hydration — local providers absent from the mirror are kept.
    const localById = new Map((store.providers ?? []).map((p) => [p.id, p]));
    for (const remoteProvider of remote.providers ?? []) {
      if (!remoteProvider || typeof remoteProvider.id !== 'string') continue;
      const local = localById.get(remoteProvider.id);
      if (!local) {
        store.providers = [...(store.providers ?? []), remoteProvider];
        localById.set(remoteProvider.id, remoteProvider);
        changed = true;
        continue;
      }
      const merged = mergeRemoteProviderState(local, remoteProvider);
      if (JSON.stringify(merged) !== JSON.stringify(local)) {
        store.providers = (store.providers ?? []).map((p) =>
          p.id === local.id ? merged : p,
        );
        localById.set(local.id, merged);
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
  } finally {
    hydrationAttempted = true;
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
