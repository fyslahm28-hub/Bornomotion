import {
  createUserWithEmailAndPassword,
  getAuth,
  GoogleAuthProvider,
  sendEmailVerification,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type Auth,
  type User,
} from 'firebase/auth';
import {
  disableNetwork,
  doc,
  enableNetwork,
  getDocFromServer,
  getFirestore,
  setLogLevel,
  type Firestore,
} from 'firebase/firestore';
import { getFunctions, type Functions } from 'firebase/functions';
import firebaseConfig from '../firebase-applet-config.json';
import { app, appCheck } from './firebaseAppCheck';
import { isNativeAndroid } from './utils/androidBridge';

export { appCheck, getAppCheckHeaders } from './firebaseAppCheck';

export const OWNER_NAME = 'FOYSAL AHAMAD';
export const OWNER_EMAIL = 'foysalahamad102@gmail.com';

// Prevent @firebase/firestore internal WebChannel backoff logger from spamming
// console error streams when free-tier daily quota is temporarily exhausted.
try {
  setLogLevel('silent');
} catch {
  // ignore
}

// CRITICAL: Always pass firebaseConfig.firestoreDatabaseId so the app hits the provisioned Enterprise database
export const db: Firestore = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth: Auth = getAuth(app);
export const functions: Functions = getFunctions(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

const QUOTA_COOLDOWN_STORAGE_KEY = 'bornomotion_firestore_quota_cooldown_until_v1';
const QUOTA_COOLDOWN_DURATION_MS = 15 * 60 * 1000; // 15 minutes cooldown before retrying Firestore

export function isFirestoreQuotaExceededError(error: unknown): boolean {
  const code = String((error as { code?: string })?.code || '').toLowerCase();
  const msg = (error instanceof Error ? error.message : String(error || '')).toLowerCase();
  return (
    code.includes('resource-exhausted') ||
    msg.includes('resource-exhausted') ||
    msg.includes('quota exceeded')
  );
}

export function isFirestoreQuotaCooldownActive(now = Date.now()): boolean {
  try {
    const raw = localStorage.getItem(QUOTA_COOLDOWN_STORAGE_KEY);
    if (!raw) return false;
    const until = Number(raw);
    if (!Number.isFinite(until) || now >= until) {
      localStorage.removeItem(QUOTA_COOLDOWN_STORAGE_KEY);
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

export function markFirestoreQuotaCooldown(targetDb: Firestore = db): void {
  try {
    localStorage.setItem(
      QUOTA_COOLDOWN_STORAGE_KEY,
      String(Date.now() + QUOTA_COOLDOWN_DURATION_MS),
    );
  } catch {
    // ignore storage errors
  }
  // Immediately halt Firestore WebChannel background retry loop
  void disableNetwork(targetDb).catch(() => {});
}

export function clearFirestoreQuotaCooldown(targetDb: Firestore = db): void {
  try {
    localStorage.removeItem(QUOTA_COOLDOWN_STORAGE_KEY);
  } catch {
    // ignore
  }
  void enableNetwork(targetDb).catch(() => {});
}

const appCheckInstance = appCheck;
const appCheckSupported = Boolean(appCheckInstance) || isNativeAndroid();

export const firebaseRuntimeInfo = {
  projectId: firebaseConfig.projectId,
  firestoreDatabaseId: firebaseConfig.firestoreDatabaseId,
  appCheckActive: appCheckSupported,
  appCheckStatus: appCheckSupported ? ('configured' as const) : ('setup_pending' as const),
  useCloudFunctions: import.meta.env.VITE_USE_CLOUD_FUNCTIONS === 'true',
};

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): never {
  if (isFirestoreQuotaExceededError(error)) {
    markFirestoreQuotaCooldown(db);
  }
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.warn('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function testConnection(): Promise<{ ok: boolean; error?: string }> {
  if (isFirestoreQuotaCooldownActive()) {
    return {
      ok: false,
      error: 'Firestore daily free-tier quota exceeded. Quota resets at midnight Pacific Time.',
    };
  }
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return { ok: true };
  } catch (error) {
    if (isFirestoreQuotaExceededError(error)) {
      markFirestoreQuotaCooldown(db);
      return {
        ok: false,
        error: 'Firestore daily free-tier quota exceeded. Quota resets at midnight Pacific Time.',
      };
    }
    const msg = error instanceof Error ? error.message : String(error);
    if (msg.includes('the client is offline')) {
      return { ok: false, error: msg };
    }
    // Missing or insufficient permissions on unauthenticated ping simply confirms online connectivity to Firestore
    return { ok: true };
  }
}

export async function signInWithFirebaseGoogle(): Promise<User> {
  const result = await signInWithPopup(auth, googleProvider);
  return result.user;
}

export async function signInWithEmailPassword(email: string, password: string): Promise<User> {
  const result = await signInWithEmailAndPassword(auth, email.trim(), password);
  return result.user;
}

export async function registerOwnerWithEmailPassword(email: string, password: string): Promise<User> {
  const result = await createUserWithEmailAndPassword(auth, email.trim(), password);
  if (result.user) {
    await updateProfile(result.user, { displayName: OWNER_NAME }).catch(() => {});
    if (!result.user.emailVerified) {
      await sendEmailVerification(result.user).catch(() => {});
    }
  }
  return result.user;
}

export async function sendVerificationForCurrentUser(): Promise<void> {
  if (auth.currentUser && !auth.currentUser.emailVerified) {
    await sendEmailVerification(auth.currentUser);
  }
}

export async function signOutFirebase(): Promise<void> {
  await signOut(auth);
}

// NOTE: testConnection() is intentionally NOT auto-run on module load anymore.
// It fired a Firestore request on every app start and slowed first paint on
// weak networks. Call it explicitly from diagnostics when needed.
