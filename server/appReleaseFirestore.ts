import { getLicenseFirestore } from './licenseFirestore.ts';
import type { StoredData } from './storage.ts';

// Firestore mirror for published in-app update records (appReleases) so the
// active update manifest survives backend restarts/redeploys on hosts with
// ephemeral filesystems (e.g. Render free). Same pattern as the provider
// mirror in providerFirestore.ts: active only when
// FIREBASE_SERVICE_ACCOUNT_JSON (or FIREBASE_SERVICE_ACCOUNT_PATH) is
// configured; otherwise the local JSON store remains the only persistence,
// exactly as before.
//
// Why this exists: appReleases lived only in data/bornomotion-store.json.
// Every Render restart wiped the published record, so the manifest offered
// no update even though the GitHub release existed (v19.0.59 vanished
// ~2026-12-06 16:16, v19.0.61 vanished ~19:03). The mirror restores the
// latest published record on startup without anyone re-publishing.
//
// Limitation: only the release RECORDS are mirrored. APK binaries uploaded
// to the server disk (hostedApkFileName, data/releases/*.apk) are not
// mirrored — Firestore documents cannot hold a 15 MB APK. CI-published
// releases use an external GitHub URL as apkUrl, so they survive restarts
// fully; a manually uploaded hosted APK must be re-uploaded after a
// restart (its record is restored, but the file is gone).

const APP_RELEASE_META_COLLECTION = 'app_release_meta';
const APP_RELEASE_META_DOC = 'state';

let mirrorInFlight: Promise<void> | null = null;
let mirrorQueued = false;
let lastMirroredFingerprint = '';
let serverQuotaCooldownUntil = 0;

export function computeAppReleaseFingerprint(store: StoredData): string {
  try {
    return JSON.stringify({
      appReleases: store.appReleases ?? [],
    });
  } catch {
    return '';
  }
}

export function mirrorAppReleasesToFirestore(store: StoredData): void {
  const db = getLicenseFirestore();
  if (!db) return;
  if (Date.now() < serverQuotaCooldownUntil) return;

  const fingerprint = computeAppReleaseFingerprint(store);
  if (fingerprint && fingerprint === lastMirroredFingerprint) {
    // Releases unchanged since last mirror — skip Firestore write.
    return;
  }

  if (mirrorInFlight) {
    mirrorQueued = true;
    return;
  }
  const run = async () => {
    try {
      // Full-state write: a deleted/archived release propagates because
      // its record is simply absent (or updated) in the next mirrored state.
      await db
        .collection(APP_RELEASE_META_COLLECTION)
        .doc(APP_RELEASE_META_DOC)
        .set({
          appReleases: store.appReleases ?? [],
          mirroredAt: new Date().toISOString(),
        });
      lastMirroredFingerprint = fingerprint;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (/resource-exhausted|quota exceeded/i.test(msg)) {
        serverQuotaCooldownUntil = Date.now() + 15 * 60 * 1000;
      }
      console.error('[BornoMotion AppReleaseStore] Firestore mirror failed:', msg);
    } finally {
      mirrorInFlight = null;
      if (mirrorQueued && Date.now() >= serverQuotaCooldownUntil) {
        mirrorQueued = false;
        mirrorAppReleasesToFirestore(store);
      }
    }
  };
  mirrorInFlight = run();
}

export async function hydrateAppReleasesFromFirestore(
  store: StoredData,
): Promise<boolean> {
  const db = getLicenseFirestore();
  if (!db) return false;
  try {
    const snap = await db
      .collection(APP_RELEASE_META_COLLECTION)
      .doc(APP_RELEASE_META_DOC)
      .get();
    if (!snap.exists) return false;
    const remote = snap.data() as {
      appReleases?: StoredData['appReleases'];
    };
    let changed = false;

    // Add remote releases missing locally. Never delete or overwrite
    // local releases here — a delete/archive propagates only through the
    // mirror (full-state write), never through hydration.
    const localIds = new Set((store.appReleases ?? []).map((r) => r.id));
    for (const remoteRelease of remote.appReleases ?? []) {
      if (!remoteRelease || typeof remoteRelease.id !== 'string') continue;
      if (!localIds.has(remoteRelease.id)) {
        store.appReleases = [...(store.appReleases ?? []), remoteRelease];
        localIds.add(remoteRelease.id);
        changed = true;
      }
    }

    if (changed) {
      console.log(
        '[BornoMotion AppReleaseStore] Hydrated release record(s) from Firestore.',
      );
    }
    return changed;
  } catch (err) {
    console.error(
      '[BornoMotion AppReleaseStore] Firestore hydration failed:',
      err instanceof Error ? err.message : err,
    );
    return false;
  }
}

export function startAppReleaseFirestoreSync(
  getStore: () => StoredData,
  persistLocal: (store: StoredData) => void,
): void {
  const db = getLicenseFirestore();
  if (!db) return;
  // Hydrate once on server startup (avoid 60s polling to preserve Firestore daily read quota)
  const tick = async () => {
    if (Date.now() < serverQuotaCooldownUntil) return;
    const store = getStore();
    const changed = await hydrateAppReleasesFromFirestore(store);
    if (changed) {
      lastMirroredFingerprint = computeAppReleaseFingerprint(store);
      persistLocal(store);
    }
  };
  void tick();
}
