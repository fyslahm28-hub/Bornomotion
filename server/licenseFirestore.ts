import fs from 'fs';
import path from 'path';
import { cert, getApps, initializeApp, type App } from 'firebase-admin/app';
import { getFirestore, type Firestore } from 'firebase-admin/firestore';
import type { StoredData } from './storage.ts';

// Firestore mirror for license data so license records survive backend
// restarts/redeploys on hosts with ephemeral filesystems (e.g. Render free).
// Active only when FIREBASE_SERVICE_ACCOUNT_JSON (or
// FIREBASE_SERVICE_ACCOUNT_PATH) is configured; otherwise the local JSON
// store remains the only persistence, exactly as before.

const APP_NAME = 'bornomotion-license-store';
const LICENSES_COLLECTION = 'licenses';
const RELEASES_COLLECTION = 'app_releases';
const LOGS_COLLECTION = 'license_logs';
const RENEWALS_COLLECTION = 'license_renewal_requests';
const META_COLLECTION = 'license_store_meta';
const META_DOC = 'state';

let cachedDb: Firestore | null | undefined;

function normalizeServiceAccount(parsed: Record<string, unknown>): Record<string, unknown> {
  // Env-var paste flows (e.g. Render dashboard) often mangle the PEM
  // private_key: literal "\n" sequences or double-escaped backslashes
  // instead of real newlines make cert() fail with "Failed to parse
  // private key". Normalize to real newlines before use.
  const key = parsed.private_key;
  if (typeof key === 'string') {
    let pem = key.replace(/\\\\n/g, '\n').replace(/\\n/g, '\n');
    // Rebuild the PEM from its base64 body so any mangling of the
    // whitespace (spaces instead of newlines, collapsed lines, etc.)
    // still yields a parseable key.
    const match = pem.match(/-----BEGIN ([A-Z ]*PRIVATE KEY)-----([\s\S]*?)-----END \1-----/);
    if (match) {
      const body = match[2].replace(/[^A-Za-z0-9+/=]/g, '');
      const wrapped = body.match(/.{1,64}/g)?.join('\n') ?? body;
      pem = `-----BEGIN ${match[1]}-----\n${wrapped}\n-----END ${match[1]}-----\n`;
    }
    parsed.private_key = pem;
  }
  return parsed;
}

function readServiceAccount(): Record<string, unknown> | null {
  const inline = process.env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim();
  if (inline) {
    try {
      return normalizeServiceAccount(JSON.parse(inline) as Record<string, unknown>);
    } catch {
      console.error('[BornoMotion LicenseStore] FIREBASE_SERVICE_ACCOUNT_JSON is not valid JSON.');
      return null;
    }
  }
  const filePath = process.env.FIREBASE_SERVICE_ACCOUNT_PATH?.trim();
  if (filePath && fs.existsSync(filePath)) {
    try {
      return JSON.parse(fs.readFileSync(filePath, 'utf8')) as Record<string, unknown>;
    } catch {
      console.error('[BornoMotion LicenseStore] FIREBASE_SERVICE_ACCOUNT_PATH file is not valid JSON.');
      return null;
    }
  }
  return null;
}

function readFirestoreDatabaseId(): string | undefined {
  try {
    const cfgPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (fs.existsSync(cfgPath)) {
      const parsed = JSON.parse(fs.readFileSync(cfgPath, 'utf8')) as { firestoreDatabaseId?: string };
      const id = parsed.firestoreDatabaseId?.trim();
      if (id && id !== '(default)') return id;
    }
  } catch {
    // Ignore — fall back to default database.
  }
  return undefined;
}

export function getLicenseFirestore(): Firestore | null {
  if (cachedDb !== undefined) return cachedDb;
  const serviceAccount = readServiceAccount();
  if (!serviceAccount) {
    cachedDb = null;
    return null;
  }
  try {
    const existing = getApps().find((a) => a.name === APP_NAME);
    const app: App =
      existing ??
      initializeApp(
        { credential: cert(serviceAccount as Parameters<typeof cert>[0]) },
        APP_NAME,
      );
    const databaseId = readFirestoreDatabaseId();
    cachedDb = databaseId ? getFirestore(app, databaseId) : getFirestore(app);
    cachedDb.settings({ ignoreUndefinedProperties: true });
    console.log('[BornoMotion LicenseStore] Firestore license mirror enabled.');
  } catch (err) {
    console.error(
      '[BornoMotion LicenseStore] Firestore init failed:',
      err instanceof Error ? err.message : err,
    );
    cachedDb = null;
  }
  return cachedDb;
}

function stripPlaintextKey<T extends Record<string, unknown>>(record: T): T {
  const copy = { ...record };
  delete copy.key;
  delete copy.plaintextKey;
  return copy;
}

function recordFreshness(rec: Record<string, unknown>): number {
  let latest = 0;
  const consider = (v: unknown) => {
    if (typeof v === 'string') {
      const t = Date.parse(v);
      if (!Number.isNaN(t) && t > latest) latest = t;
    }
  };
  consider(rec.activatedAt);
  consider(rec.createdAt);
  const devices = Array.isArray(rec.devices) ? rec.devices : [];
  for (const d of devices as Array<Record<string, unknown>>) {
    consider(d.lastSeenAt);
    consider(d.activatedAt);
  }
  return latest;
}

export async function hydrateLicensesFromFirestore(store: StoredData): Promise<boolean> {
  const db = getLicenseFirestore();
  if (!db) return false;
  try {
    const [licenseSnap, releaseSnap, metaSnap] = await Promise.all([
      db.collection(LICENSES_COLLECTION).get(),
      db.collection(RELEASES_COLLECTION).get(),
      db.collection(META_COLLECTION).doc(META_DOC).get(),
    ]);
    if (!licenseSnap.empty) {
      const remote = licenseSnap.docs.map(
        (d) => d.data() as StoredData['licenses'][number],
      );
      const byId = new Map<string, StoredData['licenses'][number]>();
      for (const rec of store.licenses ?? []) byId.set(rec.id, rec);
      for (const rec of remote) {
        if (!rec || typeof rec.id !== 'string') continue;
        const local = byId.get(rec.id);
        if (
          !local ||
          recordFreshness(rec as unknown as Record<string, unknown>) >=
            recordFreshness(local as unknown as Record<string, unknown>)
        ) {
          byId.set(rec.id, rec);
        }
      }
      store.licenses = [...byId.values()];
    }
    if (!releaseSnap.empty) {
      const remote = releaseSnap.docs.map(
        (d) => d.data() as StoredData['appReleases'][number],
      );
      const byId = new Map<string, StoredData['appReleases'][number]>();
      for (const rec of store.appReleases ?? []) byId.set(rec.id, rec);
      for (const rec of remote) {
        if (!rec || typeof rec.id !== 'string') continue;
        const local = byId.get(rec.id);
        if (
          !local ||
          recordFreshness(rec as unknown as Record<string, unknown>) >=
            recordFreshness(local as unknown as Record<string, unknown>)
        ) {
          byId.set(rec.id, rec);
        }
      }
      store.appReleases = [...byId.values()];
    }
    if (metaSnap.exists) {
      const meta = metaSnap.data() as {
        adminCredentialHash?: string;
        ownerBootstrap?: StoredData['ownerBootstrap'];
      };
      if (meta.adminCredentialHash && !store.adminCredentialHash) {
        store.adminCredentialHash = meta.adminCredentialHash;
      }
      if (meta.ownerBootstrap?.completed && !store.ownerBootstrap?.completed) {
        store.ownerBootstrap = meta.ownerBootstrap;
      }
    }
    console.log(
      `[BornoMotion LicenseStore] Hydrated ${store.licenses.length} license record(s) from Firestore.`,
    );
    return true;
  } catch (err) {
    console.error(
      '[BornoMotion LicenseStore] Firestore hydration failed:',
      err instanceof Error ? err.message : err,
    );
    return false;
  }
}

let mirrorInFlight: Promise<void> | null = null;
let mirrorQueued = false;

export function mirrorLicensesToFirestore(store: StoredData): void {
  const db = getLicenseFirestore();
  if (!db) return;
  if (mirrorInFlight) {
    mirrorQueued = true;
    return;
  }
  const run = async () => {
    try {
      const licenses = store.licenses ?? [];
      const batch = db.batch();
      const liveIds = new Set<string>();
      for (const rec of licenses) {
        if (!rec?.id) continue;
        liveIds.add(rec.id);
        batch.set(
          db.collection(LICENSES_COLLECTION).doc(rec.id),
          stripPlaintextKey(rec as unknown as Record<string, unknown>),
        );
      }
      const existing = await db.collection(LICENSES_COLLECTION).select().get();
      for (const doc of existing.docs) {
        if (!liveIds.has(doc.id)) batch.delete(doc.ref);
      }
      // Mirror app update releases too, so a published auto-update survives
      // backend restarts/redeploys on ephemeral filesystems.
      const releases = store.appReleases ?? [];
      const liveReleaseIds = new Set<string>();
      for (const rec of releases) {
        if (!rec?.id) continue;
        liveReleaseIds.add(rec.id);
        batch.set(
          db.collection(RELEASES_COLLECTION).doc(rec.id),
          JSON.parse(JSON.stringify(rec)) as Record<string, unknown>,
        );
      }
      const existingReleases = await db.collection(RELEASES_COLLECTION).select().get();
      for (const doc of existingReleases.docs) {
        if (!liveReleaseIds.has(doc.id)) batch.delete(doc.ref);
      }
      batch.set(db.collection(META_COLLECTION).doc(META_DOC), {
        adminCredentialHash: store.adminCredentialHash ?? null,
        ownerBootstrap: store.ownerBootstrap ?? null,
        mirroredAt: new Date().toISOString(),
      });
      await batch.commit();
    } catch (err) {
      console.error(
        '[BornoMotion LicenseStore] Firestore mirror failed:',
        err instanceof Error ? err.message : err,
      );
    } finally {
      mirrorInFlight = null;
      if (mirrorQueued) {
        mirrorQueued = false;
        mirrorLicensesToFirestore(store);
      }
    }
  };
  mirrorInFlight = run();
}

export function startLicenseFirestoreSync(
  getStore: () => StoredData,
  persistLocal: (store: StoredData) => void,
): void {
  const db = getLicenseFirestore();
  if (!db) return;
  const tick = async () => {
    const store = getStore();
    const changed = await hydrateLicensesFromFirestore(store);
    if (changed) persistLocal(store);
  };
  void tick();
  setInterval(() => void tick(), 60_000).unref?.();
}
