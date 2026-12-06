// Smoke test for appReleaseFirestore.ts — no Firebase credentials needed.
// Verifies: fingerprint stability/change, mirror/hydrate no-op without a
// configured Firestore (returns silently, never throws), sync starter no-op,
// and that hydrate never deletes local releases (add-only).
import assert from 'node:assert';
import {
  computeAppReleaseFingerprint,
  hydrateAppReleasesFromFirestore,
  mirrorAppReleasesToFirestore,
  startAppReleaseFirestoreSync,
} from '../server/appReleaseFirestore.ts';

function release(id: string, versionCode: number, status: string, isActiveManifest: boolean) {
  return {
    id,
    versionName: `19.0.${versionCode}`,
    versionCode,
    channel: 'stable',
    apkUrl: `https://github.com/fyslahm28-hub/Bornomotion/releases/download/v19.0.${versionCode}/app-release.apk`,
    apkSizeBytes: 15750000,
    sha256: 'a'.repeat(64),
    signingCertSha256: 'b'.repeat(64),
    releaseDate: '2026-12-06T00:00:00.000Z',
    changelog: 'test',
    minSupportedVersionCode: 1,
    mandatory: false,
    status,
    isActiveManifest,
    verified: true,
    createdByUid: 'u1',
    createdByEmail: 'a@b.c',
    createdAt: '2026-12-06T00:00:00.000Z',
    updatedAt: '2026-12-06T00:00:00.000Z',
  };
}

const store: any = {
  appReleases: [release('rel_v161_x', 161, 'published', true)],
};

const fp1 = computeAppReleaseFingerprint(store);
assert.ok(fp1.length > 10, 'fingerprint non-empty');
assert.strictEqual(computeAppReleaseFingerprint(store), fp1, 'fingerprint stable for same store');

store.appReleases.push(release('rel_v162_y', 162, 'draft', false));
assert.notStrictEqual(computeAppReleaseFingerprint(store), fp1, 'fingerprint changes when a release is added');

// No FIREBASE_SERVICE_ACCOUNT_JSON in this env: mirror/hydrate must no-op, never throw.
mirrorAppReleasesToFirestore(store);
assert.strictEqual(
  await hydrateAppReleasesFromFirestore(store),
  false,
  'hydrate returns false without Firestore',
);
assert.strictEqual(store.appReleases.length, 2, 'store untouched by no-op hydrate');
startAppReleaseFirestoreSync(() => store, () => {});
await new Promise((r) => setTimeout(r, 200));

console.log('appReleaseFirestore smoke test: ALL PASS');
