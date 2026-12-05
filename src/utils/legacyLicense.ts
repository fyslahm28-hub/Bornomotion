import type { ClientLicenseState, FeaturePermissions, LicenseKeyScope } from '../types/bornomotion';
import firebaseConfig from '../../firebase-applet-config.json';

export const LEGACY_LICENSE_COLLECTION = 'legacyLicenses';
export const LEGACY_ADMIN_ACCESS_COLLECTION = 'legacyAdminAccess';
export const LEGACY_OFFLINE_GRACE_MS = 3 * 24 * 60 * 60 * 1000;
const LEGACY_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';

export type LegacyLicenseStatus = 'active' | 'cancelled';
export type LegacyLicenseErrorCode =
  | 'invalid_format'
  | 'invalid'
  | 'cancelled'
  | 'other_device'
  | 'reset_required'
  | 'network'
  | 'setup_pending';

export interface LegacyLicenseRecord {
  id: string;
  status: LegacyLicenseStatus;
  uid: string | null;
  deviceName: string | null;
  boundAt?: unknown;
  lastSeenAt?: unknown;
  label: string;
  hint: string;
  createdAt?: unknown;
  updatedAt?: unknown;
  createdByUid?: string;
  keyScope?: LicenseKeyScope;
}

export class LegacyLicenseError extends Error {
  code: LegacyLicenseErrorCode;
  constructor(code: LegacyLicenseErrorCode, message: string) {
    super(message);
    this.code = code;
  }
}

export function normalizeLegacyKeyInput(rawKey: string): string {
  return String(rawKey ?? '')
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
}

export function isLegacyLicenseKey(rawKey: string): boolean {
  const normalized = normalizeLegacyKeyInput(rawKey);
  return normalized.length === 16 && normalized.startsWith('ABNG');
}

export function formatLegacyLicenseKey(rawKey: string): string {
  const normalized = normalizeLegacyKeyInput(rawKey);
  if (!isLegacyLicenseKey(normalized)) return normalized;
  return [0, 4, 8, 12].map((start) => normalized.slice(start, start + 4)).join('-');
}

export function maskLegacyLicenseKey(rawKeyOrHint: string): string {
  const normalized = normalizeLegacyKeyInput(rawKeyOrHint);
  const hint = normalized.length >= 4 ? normalized.slice(-4) : '????';
  return `ABNG-••••-••••-${hint}`;
}

export function generateLegacyLicenseKey(randomBytes?: Uint8Array): string {
  const bytes = randomBytes ?? crypto.getRandomValues(new Uint8Array(12));
  if (bytes.length < 12) throw new Error('At least 12 random bytes are required.');
  return `ABNG${Array.from(bytes.slice(0, 12), (byte) => LEGACY_ALPHABET[byte % 32]).join('')}`;
}

export async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

export function legacyDeviceLabel(userAgent = navigator.userAgent): string {
  const os = /Android/i.test(userAgent)
    ? 'Android'
    : /iPhone|iPad/i.test(userAgent)
      ? 'iOS'
      : /Windows/i.test(userAgent)
        ? 'Windows'
        : /Mac/i.test(userAgent)
          ? 'Mac'
          : /Linux/i.test(userAgent)
            ? 'Linux'
            : 'ডিভাইস';
  const match =
    userAgent.match(/;\s*([^;)]+?)\s+Build\//) ||
    userAgent.match(/Android[^;]*;\s*([^;)]+)\)/);
  return os + (match ? ` · ${match[1].trim().slice(0, 40)}` : '');
}

export function evaluateLegacyLicenseRecord(
  record: Pick<LegacyLicenseRecord, 'status' | 'uid'> | null | undefined,
  uid: string,
): { ok: true } | { ok: false; code: LegacyLicenseErrorCode; message: string } {
  if (!record) return { ok: false, code: 'invalid', message: 'key ভুল।' };
  if (record.status !== 'active') {
    return { ok: false, code: 'cancelled', message: 'এই key বাতিল করা হয়েছে।' };
  }
  if (record.uid && record.uid !== uid) {
    return {
      ok: false,
      code: 'other_device',
      message: 'এই key অন্য ডিভাইসে চালু আছে। অ্যাডমিনকে রিসেট করতে বলুন।',
    };
  }
  if (!record.uid) {
    return {
      ok: false,
      code: 'reset_required',
      message: 'এই ডিভাইসের সাথে লাইসেন্সের সংযোগ নেই। অ্যাডমিন রিসেট করে থাকলে key আবার দিন।',
    };
  }
  return { ok: true };
}

export function isLegacyOfflineGraceValid(
  state: Pick<ClientLicenseState, 'licenseKind' | 'legacyKeyHash' | 'lastValidatedAt'> | null,
  now = Date.now(),
): boolean {
  if (!state || state.licenseKind !== 'legacy-abng' || !state.legacyKeyHash || !state.lastValidatedAt) {
    return false;
  }
  const last = new Date(state.lastValidatedAt).getTime();
  return !Number.isNaN(last) && now >= last && now - last < LEGACY_OFFLINE_GRACE_MS;
}

const ALL_PERMISSIONS: FeaturePermissions = {
  aiVideoStudio: true,
  codeImportAutoPreview: true,
  aiAgents: true,
  voiceoverStudio: true,
  animationStudio: true,
  advancedRendering: true,
  exportQuality: true,
  premiumTools: true,
};

export function legacySuccessState(
  keyHash: string,
  hint: string,
  now = new Date(),
  offlineGraceMode = false,
  keyScope: LicenseKeyScope = 'user',
): ClientLicenseState {
  return {
    activated: true,
    licenseKind: 'legacy-abng',
    licenseId: keyHash,
    legacyKeyHash: keyHash,
    licenseKey: maskLegacyLicenseKey(hint),
    licenseKeyMasked: maskLegacyLicenseKey(hint),
    keyScope,
    plan: 'lifetime',
    status: 'active',
    expiresAt: null,
    maxDevices: 1,
    permissions: { ...ALL_PERMISSIONS },
    lastValidatedAt: now.toISOString(),
    offlineLeaseUntil: new Date(now.getTime() + LEGACY_OFFLINE_GRACE_MS).toISOString(),
    offlineGraceMode,
  };
}

export function legacyRejectedState(
  previous: ClientLicenseState,
  code: LegacyLicenseErrorCode,
  message: string,
): ClientLicenseState {
  return {
    activated: false,
    licenseKind: 'legacy-abng',
    licenseId: previous.legacyKeyHash,
    legacyKeyHash: previous.legacyKeyHash,
    licenseKey: previous.licenseKeyMasked || previous.licenseKey || '',
    licenseKeyMasked: previous.licenseKeyMasked,
    status: code === 'cancelled' ? 'revoked' : previous.status,
    lastValidatedAt: previous.lastValidatedAt,
    offlineGraceMode: false,
    errorCode: code === 'cancelled' ? 'revoked' : code === 'other_device' ? 'already_activated' : code === 'network' ? 'network' : 'invalid',
    errorMessage: message,
  };
}

export function summarizeLegacyLicenses(records: LegacyLicenseRecord[]) {
  return {
    total: records.length,
    used: records.filter((record) => Boolean(record.uid)).length,
    cancelled: records.filter((record) => record.status !== 'active').length,
  };
}

export function legacyAdminCreateData(label: string, hint: string, createdByUid: string, keyScope: LicenseKeyScope = 'user') {
  return {
    status: 'active' as const,
    uid: null,
    deviceName: null,
    boundAt: null,
    lastSeenAt: null,
    label: label.trim(),
    hint,
    createdByUid,
    keyScope,
  };
}

export async function legacyFirebase() {
  const [{ getApp, getApps, initializeApp }, authMod, firestoreMod] = await Promise.all([
    import('firebase/app'),
    import('firebase/auth'),
    import('firebase/firestore'),
  ]);
  const existing = getApps().find((app) => app.name === 'legacy-license');
  const app = existing ?? initializeApp(firebaseConfig, 'legacy-license');
  void getApp;
  return {
    authMod,
    firestoreMod,
    auth: authMod.getAuth(app),
    db: firestoreMod.getFirestore(app, firebaseConfig.firestoreDatabaseId),
  };
}

async function legacyDeviceUid(): Promise<string> {
  const { auth, authMod } = await legacyFirebase();
  await auth.authStateReady();
  if (!auth.currentUser) await authMod.signInAnonymously(auth);
  if (!auth.currentUser) throw new LegacyLicenseError('network', 'যাচাই করা যায়নি। ইন্টারনেট চেক করে আবার চেষ্টা করুন।');
  return auth.currentUser.uid;
}

function mapFirebaseError(error: unknown): LegacyLicenseError {
  if (error instanceof LegacyLicenseError) return error;
  const code = String((error as { code?: string })?.code || '');
  if (code.includes('operation-not-allowed')) {
    return new LegacyLicenseError(
      'setup_pending',
      'যাচাই করা যায়নি। Firebase Authentication-এ Anonymous সাইন-ইন চালু করুন।',
    );
  }
  if (code.includes('permission-denied')) {
    return new LegacyLicenseError(
      'setup_pending',
      'যাচাই করা যায়নি। Firestore rules ঠিকমতো বসানো হয়নি।',
    );
  }
  return new LegacyLicenseError(
    'network',
    'যাচাই করা যায়নি। ইন্টারনেট চেক করে আবার চেষ্টা করুন।',
  );
}

export async function activateLegacyLicense(rawKey: string): Promise<ClientLicenseState> {
  const normalized = normalizeLegacyKeyInput(rawKey);
  if (!isLegacyLicenseKey(normalized)) {
    throw new LegacyLicenseError('invalid_format', 'key ঠিক নয়। ABNG-XXXX-XXXX-XXXX ধরনের key দিন।');
  }
  try {
    const keyHash = await sha256Hex(normalized);
    const uid = await legacyDeviceUid();
    const { db, firestoreMod } = await legacyFirebase();
    const ref = firestoreMod.doc(db, LEGACY_LICENSE_COLLECTION, keyHash);
    const accessRef = firestoreMod.doc(db, LEGACY_ADMIN_ACCESS_COLLECTION, uid);
    const scopeHolder: { keyScope: LicenseKeyScope } = { keyScope: 'user' };
    await firestoreMod.runTransaction(db, async (transaction) => {
      const snap = await transaction.get(ref);
      if (!snap.exists()) throw new LegacyLicenseError('invalid', 'key ভুল।');
      const record = snap.data() as LegacyLicenseRecord;
      if (record.status !== 'active') {
        throw new LegacyLicenseError('cancelled', 'এই key বাতিল করা হয়েছে।');
      }
      if (record.uid && record.uid !== uid) {
        throw new LegacyLicenseError(
          'other_device',
          'এই key অন্য ডিভাইসে চালু আছে। অ্যাডমিনকে রিসেট করতে বলুন।',
        );
      }
      scopeHolder.keyScope = record.keyScope === 'admin_grant' ? 'admin_grant' : 'user';
      transaction.update(ref, {
        uid,
        deviceName: legacyDeviceLabel(),
        boundAt: record.uid === uid ? record.boundAt ?? firestoreMod.serverTimestamp() : firestoreMod.serverTimestamp(),
        lastSeenAt: firestoreMod.serverTimestamp(),
        updatedAt: firestoreMod.serverTimestamp(),
      });
    });
    if (scopeHolder.keyScope === 'admin_grant') {
      await firestoreMod.setDoc(accessRef, {
        keyHash,
        updatedAt: firestoreMod.serverTimestamp(),
      });
    } else {
      await firestoreMod.deleteDoc(accessRef).catch(() => undefined);
    }
    return legacySuccessState(keyHash, normalized.slice(-4), new Date(), false, scopeHolder.keyScope);
  } catch (error) {
    throw mapFirebaseError(error);
  }
}

export async function revalidateLegacyLicense(
  stored: ClientLicenseState,
): Promise<ClientLicenseState> {
  const keyHash =
    stored.legacyKeyHash ||
    (isLegacyLicenseKey(stored.licenseKey)
      ? await sha256Hex(normalizeLegacyKeyInput(stored.licenseKey))
      : '');
  if (!keyHash) return { activated: false, licenseKey: '' };
  const previous = { ...stored, legacyKeyHash: keyHash };
  try {
    const uid = await legacyDeviceUid();
    const { db, firestoreMod } = await legacyFirebase();
    const ref = firestoreMod.doc(db, LEGACY_LICENSE_COLLECTION, keyHash);
    const snap = await firestoreMod.getDoc(ref);
    if (!snap.exists()) {
      return legacyRejectedState(previous, 'invalid', 'এই key আর নেই। নতুন key দিন বা অ্যাডমিনের সাথে যোগাযোগ করুন।');
    }
    const record = snap.data() as LegacyLicenseRecord;
    const result = evaluateLegacyLicenseRecord(record, uid);
    if (!result.ok) return legacyRejectedState(previous, result.code, result.message);
    const keyScope: LicenseKeyScope = record.keyScope === 'admin_grant' ? 'admin_grant' : 'user';
    const accessRef = firestoreMod.doc(db, LEGACY_ADMIN_ACCESS_COLLECTION, uid);
    if (keyScope === 'admin_grant') {
      await firestoreMod.setDoc(accessRef, {
        keyHash,
        updatedAt: firestoreMod.serverTimestamp(),
      }).catch(() => undefined);
    } else {
      await firestoreMod.deleteDoc(accessRef).catch(() => undefined);
    }
    await firestoreMod
      .updateDoc(ref, {
        deviceName: legacyDeviceLabel(),
        lastSeenAt: firestoreMod.serverTimestamp(),
        updatedAt: firestoreMod.serverTimestamp(),
      })
      .catch(() => undefined);
    return legacySuccessState(keyHash, record.hint || stored.licenseKeyMasked || '????', new Date(), false, keyScope);
  } catch (error) {
    const mapped = mapFirebaseError(error);
    if (mapped.code === 'network' && isLegacyOfflineGraceValid(previous)) {
      return {
        ...previous,
        activated: true,
        offlineGraceMode: true,
        errorCode: undefined,
        errorMessage: undefined,
      };
    }
    return legacyRejectedState(previous, mapped.code, mapped.message);
  }
}
