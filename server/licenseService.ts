import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { getApp, getApps, initializeApp, type App as FirebaseAdminApp } from 'firebase-admin/app';
import { getAppCheck } from 'firebase-admin/app-check';
import { getAuth } from 'firebase-admin/auth';
import type {
  AdminUserRecord,
  ClientLicenseState,
  FeaturePermissions,
  LicenseActivityLog,
  LicenseKeyScope,
  LicensePlanType,
  LicenseRecord,
  LicenseRenewalRequest,
  LicenseStatus,
  OwnerAuditLog,
} from '../src/types/bornomotion.ts';
import {
  ENCRYPTION_SCHEME,
  maskSecret,
  validateMasterEncryptionKey,
} from './cryptoVault.ts';
import { loadStore, saveStore } from './storage.ts';

export const OWNER_NAME = 'FOYSAL AHAMAD';
export const OWNER_EMAIL = 'foysalahamad102@gmail.com';

export function getActiveOwnerEmail(): string {
  const store = loadStore();
  return (store.ownerBootstrap?.ownerEmail || OWNER_EMAIL).toLowerCase();
}

export function appendOwnerAuditLog(
  actorUid: string,
  actorEmail: string,
  event: OwnerAuditLog['event'],
  detail: string,
): void {
  const store = loadStore();
  if (!Array.isArray(store.ownerAuditLogs)) store.ownerAuditLogs = [];
  store.ownerAuditLogs.unshift({
    id: `olog-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`,
    timestamp: new Date().toISOString(),
    actorUid,
    actorEmail,
    event,
    detail,
  });
  store.ownerAuditLogs = store.ownerAuditLogs.slice(0, 300);
}

// Read public Firebase projectId from provisioned config (never hardcode service account keys)
function readFirebaseProjectId(): string {
  try {
    const cfgPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (fs.existsSync(cfgPath)) {
      const parsed = JSON.parse(fs.readFileSync(cfgPath, 'utf8')) as {
        projectId?: string;
        firestoreDatabaseId?: string;
      };
      if (parsed.projectId && parsed.projectId !== 'remixed-project-id') {
        return parsed.projectId;
      }
    }
  } catch {
    // Ignore read errors
  }
  return '';
}

function readFirebaseConfigMeta() {
  try {
    const cfgPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (fs.existsSync(cfgPath)) {
      const parsed = JSON.parse(fs.readFileSync(cfgPath, 'utf8')) as {
        projectId?: string;
        firestoreDatabaseId?: string;
        recaptchaSiteKey?: string;
      };
      return {
        projectId: parsed.projectId || '',
        firestoreDatabaseId: parsed.firestoreDatabaseId || '',
        recaptchaSiteKey: parsed.recaptchaSiteKey?.trim() || '',
        appCheckConfigured: Boolean(
          parsed.recaptchaSiteKey?.trim() || process.env.VITE_FIREBASE_APPCHECK_SITE_KEY?.trim(),
        ),
      };
    }
  } catch {
    // Ignore
  }
  return { projectId: '', firestoreDatabaseId: '', recaptchaSiteKey: '', appCheckConfigured: false };
}

export function getPublicAppCheckSiteKey(): string {
  const envKey = process.env.VITE_FIREBASE_APPCHECK_SITE_KEY?.trim();
  if (envKey) return envKey;
  return readFirebaseConfigMeta().recaptchaSiteKey || '';
}

function getFirebaseAdminAppInstance(): FirebaseAdminApp | null {
  const projectId = readFirebaseProjectId();
  if (!projectId) return null;
  // A named app (e.g. the Firestore license mirror) may exist without a
  // default app; getApp() would throw app/no-app in that case.
  const defaultApp = getApps().find((a) => a.name === '[DEFAULT]');
  return defaultApp ?? initializeApp({ projectId });
}

function getFirebaseAdminAuthInstance() {
  const app = getFirebaseAdminAppInstance();
  if (!app) return null;
  return getAuth(app);
}

export async function verifyFirebaseAppCheckToken(
  token: string | undefined,
): Promise<{ valid: boolean; reason?: string }> {
  if (!token || !token.trim()) {
    return { valid: false, reason: 'Missing X-Firebase-AppCheck attestation token.' };
  }
  let app: FirebaseAdminApp | null;
  try {
    app = getFirebaseAdminAppInstance();
  } catch (err) {
    return {
      valid: false,
      reason: err instanceof Error ? err.message : 'Firebase App Check verification failed.',
    };
  }
  if (!app) {
    return { valid: false, reason: 'Firebase project configuration is missing.' };
  }
  try {
    const decoded = await getAppCheck(app).verifyToken(token.trim());
    return { valid: true, reason: `app:${decoded.appId}` };
  } catch (err) {
    return {
      valid: false,
      reason: err instanceof Error ? err.message : 'Firebase App Check verification failed.',
    };
  }
}

export const MIN_HMAC_SECRET_LENGTH = 32;

function getOrCreatePersistedPreviewSecret(field: 'previewLicenseHmacKey' | 'previewSigningKey'): string {
  const store = loadStore();
  const existing = store[field]?.trim();
  if (existing && existing.length >= MIN_HMAC_SECRET_LENGTH) {
    return existing;
  }
  const generated = crypto.randomBytes(32).toString('hex');
  store[field] = generated;
  saveStore(store);
  return generated;
}

function getActiveSigningSecret(): Buffer {
  const isProduction = process.env.NODE_ENV === 'production';
  const envSecret =
    process.env.LICENSE_HMAC_SECRET?.trim() ||
    process.env.MASTER_ENCRYPTION_KEY?.trim();
  if (envSecret && envSecret.length >= MIN_HMAC_SECRET_LENGTH) {
    return crypto.scryptSync(envSecret, 'bornomotion-license-signing', 32);
  }
  if (isProduction) {
    throw new Error(
      'Server configuration error: Backend signing secret (LICENSE_HMAC_SECRET / MASTER_ENCRYPTION_KEY) is missing or incomplete.',
    );
  }
  if (envSecret && envSecret.length >= 16) {
    return crypto.scryptSync(envSecret, 'bornomotion-license-signing', 32);
  }
  const persistedPreview = getOrCreatePersistedPreviewSecret('previewSigningKey');
  return crypto.scryptSync(persistedPreview, 'bornomotion-license-signing', 32);
}

function getSigningVerificationRing(): Buffer[] {
  const ring: Buffer[] = [getActiveSigningSecret()];
  const prevKeys = [
    ...(process.env.LICENSE_HMAC_SECRET_PREVIOUS ?? '').split(','),
    ...(process.env.MASTER_ENCRYPTION_KEY_PREVIOUS ?? '').split(','),
  ]
    .map((s) => s.trim())
    .filter((s) => s.length >= 8);
  for (const prev of prevKeys) {
    ring.push(crypto.scryptSync(prev, 'bornomotion-license-signing', 32));
  }
  if (process.env.NODE_ENV !== 'production') {
    const store = loadStore();
    if (store.previewSigningKey && store.previewSigningKey.length >= MIN_HMAC_SECRET_LENGTH) {
      ring.push(crypto.scryptSync(store.previewSigningKey, 'bornomotion-license-signing', 32));
    }
  }
  return ring;
}

function getLicenseHmacKey(): string | Buffer {
  const isProduction = process.env.NODE_ENV === 'production';
  const envHmac = process.env.LICENSE_HMAC_SECRET?.trim() ?? '';
  if (envHmac.length >= MIN_HMAC_SECRET_LENGTH) {
    return envHmac;
  }
  if (isProduction) {
    throw new Error(
      'Server configuration error: LICENSE_HMAC_SECRET is missing or shorter than 32 characters in production.',
    );
  }
  if (envHmac.length >= 16) {
    return envHmac;
  }
  const vaultSecret = process.env.MASTER_ENCRYPTION_KEY?.trim() ?? '';
  if (vaultSecret.length >= MIN_HMAC_SECRET_LENGTH) {
    return crypto.scryptSync(vaultSecret, 'bornomotion-license-hmac-preview', 32);
  }
  return getOrCreatePersistedPreviewSecret('previewLicenseHmacKey');
}

function getLicenseHmacVerificationKeys(): Array<string | Buffer> {
  const keys: Array<string | Buffer> = [getLicenseHmacKey()];
  const prevHmacs = (process.env.LICENSE_HMAC_SECRET_PREVIOUS ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter((s) => s.length >= 16);
  for (const prev of prevHmacs) {
    keys.push(prev);
  }
  if (process.env.NODE_ENV !== 'production') {
    const store = loadStore();
    if (store.previewLicenseHmacKey && store.previewLicenseHmacKey.length >= MIN_HMAC_SECRET_LENGTH) {
      keys.push(store.previewLicenseHmacKey);
    }
    const vaultSecret = process.env.MASTER_ENCRYPTION_KEY?.trim() ?? '';
    if (vaultSecret.length >= MIN_HMAC_SECRET_LENGTH) {
      keys.push(crypto.scryptSync(vaultSecret, 'bornomotion-license-hmac-preview', 32));
    }
  }
  return keys;
}

/**
 * Normalizes a BornoMotion license key pasted from web, chat apps, or mobile keyboards:
 * - Removes zero-width / invisible characters and all whitespace
 * - Converts Unicode dash/hyphen variants to ASCII '-'
 * - Uppercases and restores canonical BMU/BMA-XXXX-XXXX-XXXX-XXXX grouping when dashes were omitted
 */
export function normalizeLicenseKey(rawKey: string): string {
  const cleaned = String(rawKey ?? '')
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .replace(/[\u2010-\u2015\u2212]/g, '-')
    .replace(/\s+/g, '')
    .toUpperCase();
  const compact = cleaned.replace(/-/g, '');
  if (/^(BMU|BMA)[A-F0-9]{16}$/.test(compact)) {
    return `${compact.slice(0, 3)}-${compact.slice(3, 7)}-${compact.slice(7, 11)}-${compact.slice(11, 15)}-${compact.slice(15, 19)}`;
  }
  return cleaned;
}

export function inferLicenseKeyScope(rawKey: string): LicenseKeyScope {
  const normalized = normalizeLicenseKey(rawKey);
  return normalized.startsWith('BMA-') ? 'admin_grant' : 'user';
}

function hashLicenseKeyWithSecret(normalizedKey: string, secret: string | Buffer): string {
  return crypto.createHmac('sha256', secret).update(normalizedKey).digest('hex');
}

/**
 * Cryptographic HMAC-SHA256 hash of a License Key.
 * Plaintext License Keys are NEVER persisted in Firestore or server storage.
 */
export function hashLicenseKey(rawKey: string): string {
  const normalized = normalizeLicenseKey(rawKey);
  const secret = getLicenseHmacKey();
  return hashLicenseKeyWithSecret(normalized, secret);
}

export function maskLicenseKey(rawKey: string): string {
  const trimmed = normalizeLicenseKey(rawKey);
  if (trimmed.length <= 8) return '••••••••';
  return `${trimmed.slice(0, 7)}••••${trimmed.slice(-4)}`;
}

export const ALL_PERMISSIONS_ENABLED: FeaturePermissions = {
  aiVideoStudio: true,
  codeImportAutoPreview: true,
  aiAgents: true,
  voiceoverStudio: true,
  animationStudio: true,
  advancedRendering: true,
  exportQuality: true,
  premiumTools: true,
};

export type EnvItemStatus = 'configured' | 'setup_pending' | 'invalid';

export interface SecurityChecklistItem {
  id: string;
  label: string;
  scope: 'backend' | 'firebase_app_check' | 'ai_runtime';
  requiredForProduction: boolean;
  status: EnvItemStatus;
  detail: string;
}

export interface ServerSecurityStatus {
  isProduction: boolean;
  setupStatus: 'ready' | 'setup_pending';
  adminPasscodeConfigured: boolean;
  adminClaimed: boolean;
  needsInitialClaim: boolean;
  encryptionScheme: string;
  encryptionConfigured: boolean;
  encryptionValid: boolean;
  encryptionFormat: string;
  activeKeyFingerprint: string;
  previousKeysCount: number;
  licenseHmacConfigured: boolean;
  geminiConfigured: boolean;
  appUrlConfigured: boolean;
  productionReady: boolean;
  configErrors: string[];
  setupChecklist: SecurityChecklistItem[];
  firebaseProjectId: string;
  firestoreDatabaseId: string;
  appCheckConfigured: boolean;
  appCheckEnforced: boolean;
  ownerName: string;
  ownerEmail: string;
  ownerBootstrapCompleted: boolean;
}

export function getServerSecurityConfigStatus(): ServerSecurityStatus {
  const isProduction = process.env.NODE_ENV === 'production';
  const envPass = process.env.BORNO_ADMIN_PASSCODE?.trim() ?? '';
  const envHmac = process.env.LICENSE_HMAC_SECRET?.trim() ?? '';
  const geminiKey = process.env.GEMINI_API_KEY?.trim() ?? '';
  const appUrl = process.env.APP_URL?.trim() ?? '';
  const store = loadStore();
  const adminPasscodeConfigured = envPass.length >= 8;
  const licenseHmacConfigured = envHmac.length >= MIN_HMAC_SECRET_LENGTH;
  const adminClaimed = Boolean(store.adminCredentialHash);
  const enc = validateMasterEncryptionKey();
  const fbMeta = readFirebaseConfigMeta();
  const activeOwnerEmail = getActiveOwnerEmail();
  const geminiConfigured = Boolean(geminiKey);
  const appUrlConfigured = Boolean(appUrl);
  // Production never permits App Check bypass; non-production enforces only if site key & flag enabled
  const appCheckEnforced = isProduction || (fbMeta.appCheckConfigured && process.env.FIREBASE_APPCHECK_ENFORCE !== 'false');

  const configErrors: string[] = [];
  if (!envPass) {
    configErrors.push(
      isProduction
        ? 'BORNO_ADMIN_PASSCODE is setup pending in production backend environment.'
        : 'BORNO_ADMIN_PASSCODE is Setup Pending (add to deployment secrets for production).',
    );
  } else if (envPass.length < 8) {
    configErrors.push('BORNO_ADMIN_PASSCODE must be at least 8 characters.');
  }

  if (enc.error) {
    configErrors.push(enc.error);
  }

  if (!envHmac) {
    configErrors.push(
      isProduction
        ? 'LICENSE_HMAC_SECRET is setup pending in production backend environment.'
        : 'LICENSE_HMAC_SECRET is Setup Pending (preview uses ephemeral runtime HMAC key).',
    );
  } else if (!licenseHmacConfigured) {
    configErrors.push(`LICENSE_HMAC_SECRET must be at least ${MIN_HMAC_SECRET_LENGTH} characters.`);
  }

  if (!fbMeta.appCheckConfigured) {
    configErrors.push(
      isProduction
        ? 'Firebase App Check site key (VITE_FIREBASE_APPCHECK_SITE_KEY) is setup pending for production.'
        : 'Firebase App Check site key (VITE_FIREBASE_APPCHECK_SITE_KEY) is Setup Pending.',
    );
  }

  const setupChecklist: SecurityChecklistItem[] = [
    {
      id: 'BORNO_ADMIN_PASSCODE',
      label: 'Owner Admin Passcode',
      scope: 'backend',
      requiredForProduction: true,
      status: !envPass ? 'setup_pending' : adminPasscodeConfigured ? 'configured' : 'invalid',
      detail: !envPass
        ? 'Setup Pending — add BORNO_ADMIN_PASSCODE in server environment secrets.'
        : adminPasscodeConfigured
          ? 'Configured in server environment.'
          : 'Invalid length (minimum 8 characters required).',
    },
    {
      id: 'MASTER_ENCRYPTION_KEY',
      label: 'Master Encryption Vault Key (AES-256-GCM)',
      scope: 'backend',
      requiredForProduction: true,
      status: !enc.configured ? 'setup_pending' : enc.valid ? 'configured' : 'invalid',
      detail: !enc.configured
        ? 'Setup Pending — add 256-bit MASTER_ENCRYPTION_KEY in server secrets.'
        : enc.valid
          ? `Configured (${enc.keyFormat}, rotation keys: ${enc.previousKeysCount}).`
          : enc.error || 'Invalid key length.',
    },
    {
      id: 'LICENSE_HMAC_SECRET',
      label: 'License HMAC-SHA256 Signing Secret',
      scope: 'backend',
      requiredForProduction: true,
      status: !envHmac ? 'setup_pending' : licenseHmacConfigured ? 'configured' : 'invalid',
      detail: !envHmac
        ? 'Setup Pending — add LICENSE_HMAC_SECRET (>= 32 chars) in server & Functions secrets.'
        : licenseHmacConfigured
          ? 'Configured in server environment.'
          : `Minimum ${MIN_HMAC_SECRET_LENGTH} characters required.`,
    },
    {
      id: 'VITE_FIREBASE_APPCHECK_SITE_KEY',
      label: 'Firebase App Check Attestation',
      scope: 'firebase_app_check',
      requiredForProduction: true,
      status: fbMeta.appCheckConfigured ? 'configured' : 'setup_pending',
      detail: fbMeta.appCheckConfigured
        ? isProduction
          ? 'Configured & strictly enforced on production endpoints.'
          : 'Site key configured.'
        : 'Setup Pending — set VITE_FIREBASE_APPCHECK_SITE_KEY (reCAPTCHA Enterprise).',
    },
    {
      id: 'GEMINI_API_KEY',
      label: 'Gemini AI Server Key',
      scope: 'ai_runtime',
      requiredForProduction: false,
      status: geminiConfigured ? 'configured' : 'setup_pending',
      detail: geminiConfigured
        ? 'Configured on server.'
        : 'Setup Pending — optional unless using built-in Gemini AI features.',
    },
    {
      id: 'APP_URL',
      label: 'Public Application Base URL',
      scope: 'backend',
      requiredForProduction: false,
      status: appUrlConfigured ? 'configured' : 'setup_pending',
      detail: appUrlConfigured ? 'Configured on server.' : 'Setup Pending — falls back to request host headers.',
    },
  ];

  const productionReady =
    adminPasscodeConfigured &&
    enc.configured &&
    enc.valid &&
    licenseHmacConfigured &&
    fbMeta.appCheckConfigured;

  return {
    isProduction,
    setupStatus: productionReady ? 'ready' : 'setup_pending',
    adminPasscodeConfigured,
    adminClaimed,
    needsInitialClaim: !isProduction && !envPass && !adminClaimed,
    encryptionScheme: ENCRYPTION_SCHEME,
    encryptionConfigured: enc.configured,
    encryptionValid: enc.valid,
    encryptionFormat: enc.keyFormat,
    activeKeyFingerprint: enc.activeFingerprint,
    previousKeysCount: enc.previousKeysCount,
    licenseHmacConfigured,
    geminiConfigured,
    appUrlConfigured,
    productionReady,
    configErrors,
    setupChecklist,
    firebaseProjectId: fbMeta.projectId,
    firestoreDatabaseId: fbMeta.firestoreDatabaseId,
    appCheckConfigured: fbMeta.appCheckConfigured,
    appCheckEnforced,
    ownerName: OWNER_NAME,
    ownerEmail: activeOwnerEmail,
    ownerBootstrapCompleted: Boolean(store.ownerBootstrap?.completed),
  };
}

/**
 * Minimal unauthenticated status response — never leaks owner email or internal secrets to regular users,
 * while exposing sanitized Setup Pending / Configured flags for deployment verification.
 */
export function getPublicAdminStatus() {
  const store = loadStore();
  const sec = getServerSecurityConfigStatus();
  return {
    firebaseAuthRequired: true,
    firebaseConfigured: Boolean(sec.firebaseProjectId),
    ownerBootstrapped: Boolean(store.ownerBootstrap?.completed),
    setupStatus: sec.setupStatus,
    productionReady: sec.productionReady,
    isProduction: sec.isProduction,
    appCheckConfigured: sec.appCheckConfigured,
    appCheckEnforced: sec.appCheckEnforced,
    setupChecklist: sec.setupChecklist,
  };
}

// --- OWNER ADMIN AUTHENTICATION ---
export function getAdminAuthStatus() {
  const sec = getServerSecurityConfigStatus();
  return {
    envConfigured: sec.adminPasscodeConfigured,
    claimed: sec.adminClaimed,
    needsInitialClaim: sec.needsInitialClaim,
    ownerEmail: sec.ownerEmail,
    ownerName: OWNER_NAME,
    ownerBootstrapped: sec.ownerBootstrapCompleted,
    security: sec,
  };
}

function hashPasscode(passcode: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(passcode, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPasscodeHash(passcode: string, storedHash: string): boolean {
  const [salt, expectedHex] = storedHash.split(':');
  if (!salt || !expectedHex) return false;
  const derived = crypto.scryptSync(passcode, salt, 64);
  const expected = Buffer.from(expectedHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

export function claimInitialAdminPasscode(passcode: string): { token: string } {
  const status = getAdminAuthStatus();
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Server configuration error: BORNO_ADMIN_PASSCODE must be configured in production environment.');
  }
  if (!status.needsInitialClaim) {
    throw new Error('Admin passcode is already configured.');
  }
  if (!passcode || passcode.trim().length < 6) {
    throw new Error('Passcode must be at least 6 characters.');
  }
  const store = loadStore();
  store.adminCredentialHash = hashPasscode(passcode.trim());
  appendOwnerAuditLog('passcode-claim', getActiveOwnerEmail(), 'owner_login', 'Initial preview passcode claimed');
  saveStore(store);
  return { token: issueAdminToken(getActiveOwnerEmail(), 'owner', 'owner') };
}

export function loginAdminPasscode(passcode: string): { token: string } {
  const sec = getServerSecurityConfigStatus();
  if (sec.isProduction && !sec.productionReady) {
    throw new Error(`Server configuration error: ${sec.configErrors.join(' ')}`);
  }

  const envPass = process.env.BORNO_ADMIN_PASSCODE?.trim();
  const activeOwnerEmail = getActiveOwnerEmail();
  if (envPass) {
    const a = Buffer.from(passcode.trim(), 'utf8');
    const b = Buffer.from(envPass, 'utf8');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      appendOwnerAuditLog('unknown', 'passcode', 'login_rejected', 'Invalid BORNO_ADMIN_PASSCODE attempt');
      saveStore(loadStore());
      throw new Error('Invalid owner admin passcode.');
    }
    appendOwnerAuditLog('passcode-env', activeOwnerEmail, 'owner_login', 'Owner verified via server passcode');
    saveStore(loadStore());
    return { token: issueAdminToken(activeOwnerEmail, 'owner', 'owner') };
  }

  if (process.env.NODE_ENV === 'production') {
    throw new Error('Server configuration error: BORNO_ADMIN_PASSCODE must be set in production secrets.');
  }

  const store = loadStore();
  if (!store.adminCredentialHash) {
    throw new Error('Owner admin passcode has not been configured in backend environment.');
  }
  if (!verifyPasscodeHash(passcode.trim(), store.adminCredentialHash)) {
    appendOwnerAuditLog('unknown', 'passcode', 'login_rejected', 'Invalid claimed admin passcode attempt');
    saveStore(store);
    throw new Error('Invalid owner admin passcode.');
  }
  appendOwnerAuditLog('passcode-claim', activeOwnerEmail, 'owner_login', 'Owner unlocked via passcode');
  saveStore(store);
  return { token: issueAdminToken(activeOwnerEmail, 'owner', 'owner') };
}

export interface VerifiedFirebaseCaller {
  uid: string;
  email: string;
  emailVerified: boolean;
  claims: { owner?: boolean; admin?: boolean };
  authTimeSec?: number;
}

export async function decodeFirebaseIdTokenStrict(idToken: string): Promise<VerifiedFirebaseCaller | null> {
  if (!idToken) return null;
  const fbAuth = getFirebaseAdminAuthInstance();
  if (!fbAuth) return null;
  try {
    const decoded = await fbAuth.verifyIdToken(idToken);
    if (!decoded.email) return null;
    return {
      uid: decoded.uid,
      email: decoded.email.toLowerCase(),
      emailVerified: Boolean(decoded.email_verified),
      claims: {
        owner: decoded.owner === true,
        admin: decoded.admin === true,
      },
      authTimeSec: typeof decoded.auth_time === 'number' ? decoded.auth_time : undefined,
    };
  } catch {
    return null;
  }
}

async function tryAssignFirebaseCustomClaims(
  uid: string,
  claims: { owner: boolean; admin: boolean },
): Promise<boolean> {
  const fbAuth = getFirebaseAdminAuthInstance();
  if (!fbAuth) return false;
  try {
    await fbAuth.setCustomUserClaims(uid, claims);
    return true;
  } catch (err) {
    // On Google-hosted Starter Tier projects without roles/firebaseauth.admin IAM, custom claims assignment
    // is handled inside Cloud Functions when deployed; log cleanly and keep backend DB/rules enforcement active.
    console.warn(
      '[BornoMotion Auth] setCustomUserClaims deferred to Cloud Functions (IAM unavailable in preview):',
      err instanceof Error ? err.message : String(err),
    );
    return false;
  }
}

export async function bootstrapOwnerWithFirebaseToken(idToken: string): Promise<{
  ok: true;
  token: string;
  admin: { uid: string; email: string; role: 'owner'; claimsAssigned: boolean };
  status: ReturnType<typeof getAdminAuthStatus>;
}> {
  const caller = await decodeFirebaseIdTokenStrict(idToken);
  if (!caller) {
    throw new Error('Invalid or expired Firebase authentication token.');
  }
  if (!caller.emailVerified) {
    appendOwnerAuditLog(
      caller.uid,
      caller.email,
      'bootstrap_rejected',
      'Rejected unverified email during Owner Bootstrap',
    );
    saveStore(loadStore());
    throw new Error('Email verification required before Owner Bootstrap.');
  }

  const store = loadStore();
  const activeOwnerEmail = getActiveOwnerEmail();

  if (caller.email !== activeOwnerEmail) {
    appendOwnerAuditLog(
      caller.uid,
      caller.email,
      'bootstrap_rejected',
      `Unauthorized email attempted Owner Bootstrap (expected ${activeOwnerEmail})`,
    );
    saveStore(store);
    throw new Error(`Bootstrap denied. Only ${activeOwnerEmail} is authorized as Project Owner.`);
  }

  // Enforce strict one-time Owner Bootstrap lock
  if (store.ownerBootstrap?.completed) {
    if (store.ownerBootstrap.ownerUid && store.ownerBootstrap.ownerUid !== caller.uid) {
      appendOwnerAuditLog(
        caller.uid,
        caller.email,
        'bootstrap_rejected',
        'Blocked attempt to re-bootstrap Owner with a different UID after bootstrap lock',
      );
      saveStore(store);
      throw new Error('Owner Bootstrap is already completed and locked to the verified Owner UID.');
    }
  }

  const claimsAssigned = await tryAssignFirebaseCustomClaims(caller.uid, {
    owner: true,
    admin: true,
  });

  const now = new Date().toISOString();
  const wasCompleted = Boolean(store.ownerBootstrap?.completed);
  store.ownerBootstrap = {
    completed: true,
    ownerEmail: activeOwnerEmail,
    ownerUid: caller.uid,
    bootstrappedAt: store.ownerBootstrap?.bootstrappedAt || now,
    lastLoginAt: now,
  };

  if (!Array.isArray(store.admins)) store.admins = [];
  const ownerRecord: AdminUserRecord = {
    uid: caller.uid,
    email: activeOwnerEmail,
    displayName: OWNER_NAME,
    role: 'owner',
    adminKeyHash: hashLicenseKey(`ADMIN-${caller.uid}`),
    active: true,
    createdByUid: caller.uid,
    createdAt: now,
    updatedAt: now,
  };
  const existingIdx = store.admins.findIndex((a) => a.uid === caller.uid || a.role === 'owner');
  if (existingIdx !== -1) {
    store.admins[existingIdx] = {
      ...store.admins[existingIdx],
      ...ownerRecord,
      createdAt: store.admins[existingIdx].createdAt,
    };
  } else {
    store.admins.unshift(ownerRecord);
  }

  appendOwnerAuditLog(
    caller.uid,
    activeOwnerEmail,
    wasCompleted ? 'owner_login' : 'bootstrap_completed',
    wasCompleted
      ? `Verified Owner session refreshed (claimsAssigned=${claimsAssigned})`
      : `Initial Owner Bootstrap locked to UID ${caller.uid} (claimsAssigned=${claimsAssigned})`,
  );
  saveStore(store);

  const token = issueAdminToken(activeOwnerEmail, 'owner', caller.uid);
  return {
    ok: true,
    token,
    admin: {
      uid: caller.uid,
      email: activeOwnerEmail,
      role: 'owner',
      claimsAssigned,
    },
    status: getAdminAuthStatus(),
  };
}

export async function verifyFirebaseAdminIdToken(
  idToken: string,
): Promise<{ uid: string; email: string; role: 'owner' | 'admin'; claimsAssigned?: boolean } | null> {
  const caller = await decodeFirebaseIdTokenStrict(idToken);
  if (!caller || !caller.emailVerified) return null;

  const store = loadStore();
  const activeOwnerEmail = getActiveOwnerEmail();

  if (caller.email === activeOwnerEmail) {
    // If Owner has not yet bootstrapped, perform idempotent first-time bootstrap atomically
    if (!store.ownerBootstrap?.completed) {
      const boot = await bootstrapOwnerWithFirebaseToken(idToken);
      return { uid: boot.admin.uid, email: boot.admin.email, role: 'owner', claimsAssigned: boot.admin.claimsAssigned };
    }
    if (store.ownerBootstrap.ownerUid && store.ownerBootstrap.ownerUid !== caller.uid) {
      appendOwnerAuditLog(
        caller.uid,
        caller.email,
        'login_rejected',
        'Blocked Owner login from mismatched UID after bootstrap lock',
      );
      saveStore(store);
      return null;
    }
    const claimsAssigned =
      caller.claims.owner && caller.claims.admin
        ? true
        : await tryAssignFirebaseCustomClaims(caller.uid, { owner: true, admin: true });
    store.ownerBootstrap.lastLoginAt = new Date().toISOString();
    appendOwnerAuditLog(caller.uid, caller.email, 'owner_login', 'Owner signed in via Firebase Authentication');
    saveStore(store);
    return { uid: caller.uid, email: caller.email, role: 'owner', claimsAssigned };
  }

  // Check delegated admin records approved strictly by the Owner
  const delegated = (store.admins || []).find(
    (a) => a.active && a.role === 'admin' && a.email.toLowerCase() === caller.email && (a.uid === caller.uid || a.uid.startsWith('pending_')),
  );
  if (delegated) {
    if (delegated.uid.startsWith('pending_')) {
      delegated.uid = caller.uid;
      delegated.updatedAt = new Date().toISOString();
    }
    await tryAssignFirebaseCustomClaims(caller.uid, { owner: false, admin: true });
    appendOwnerAuditLog(caller.uid, caller.email, 'admin_login', 'Approved delegated Admin signed in');
    saveStore(store);
    return { uid: caller.uid, email: caller.email, role: 'admin' };
  }

  appendOwnerAuditLog(caller.uid, caller.email, 'login_rejected', 'Non-admin user attempted Admin login');
  saveStore(store);
  return null;
}

export async function ownerManageAdminAccount(params: {
  actorUid: string;
  actorEmail: string;
  action: 'upsert' | 'suspend' | 'activate' | 'revoke';
  uid?: string;
  email: string;
  displayName?: string;
}): Promise<AdminUserRecord[]> {
  const store = loadStore();
  const targetEmail = params.email.trim().toLowerCase();
  const activeOwnerEmail = getActiveOwnerEmail();
  if (!targetEmail || !targetEmail.includes('@')) {
    throw new Error('A valid admin email is required.');
  }
  if (targetEmail === activeOwnerEmail) {
    throw new Error('Cannot modify the primary Owner record through delegated admin controls.');
  }

  if (!Array.isArray(store.admins)) store.admins = [];
  const existingIdx = store.admins.findIndex(
    (a) => a.email.toLowerCase() === targetEmail || (params.uid && a.uid === params.uid.trim()),
  );
  const now = new Date().toISOString();

  if (params.action === 'revoke') {
    const existing = existingIdx !== -1 ? store.admins[existingIdx] : null;
    store.admins = store.admins.filter(
      (a) => a.email.toLowerCase() !== targetEmail && (!params.uid || a.uid !== params.uid.trim()),
    );
    if (existing && !existing.uid.startsWith('pending_')) {
      await tryAssignFirebaseCustomClaims(existing.uid, { owner: false, admin: false });
    }
    appendOwnerAuditLog(params.actorUid, params.actorEmail, 'admin_revoked', `Revoked admin access for ${targetEmail}`);
    saveStore(store);
    return store.admins;
  }

  if (params.action === 'suspend' || params.action === 'activate') {
    if (existingIdx === -1) throw new Error('Admin record not found.');
    const rec = store.admins[existingIdx];
    rec.active = params.action === 'activate';
    rec.updatedAt = now;
    if (!rec.uid.startsWith('pending_')) {
      await tryAssignFirebaseCustomClaims(rec.uid, { owner: false, admin: rec.active });
    }
    appendOwnerAuditLog(
      params.actorUid,
      params.actorEmail,
      'admin_updated',
      `${params.action === 'activate' ? 'Activated' : 'Suspended'} admin ${targetEmail}`,
    );
    saveStore(store);
    return store.admins;
  }

  const uidVal = params.uid?.trim() || `pending_${crypto.randomBytes(6).toString('hex')}`;
  const displayName = params.displayName?.trim() || targetEmail.split('@')[0];
  const record: AdminUserRecord = {
    uid: uidVal,
    email: targetEmail,
    displayName,
    role: 'admin',
    adminKeyHash: hashLicenseKey(`ADMIN-${uidVal}`),
    active: true,
    createdByUid: params.actorUid,
    createdAt: existingIdx !== -1 ? store.admins[existingIdx].createdAt : now,
    updatedAt: now,
  };
  if (existingIdx !== -1) {
    store.admins[existingIdx] = record;
  } else {
    store.admins.push(record);
  }
  if (!uidVal.startsWith('pending_')) {
    await tryAssignFirebaseCustomClaims(uidVal, { owner: false, admin: true });
  }
  appendOwnerAuditLog(params.actorUid, params.actorEmail, 'admin_created', `Approved delegated admin ${targetEmail}`);
  saveStore(store);
  return store.admins;
}

export async function ownerChangeOwnerEmail(params: {
  idToken: string;
  newEmail: string;
}): Promise<{ ownerEmail: string; status: ReturnType<typeof getAdminAuthStatus> }> {
  const caller = await decodeFirebaseIdTokenStrict(params.idToken);
  const currentOwner = getActiveOwnerEmail();
  if (!caller || !caller.emailVerified || caller.email !== currentOwner) {
    throw new Error('Fresh verified Firebase Owner authentication is required to change Owner Email.');
  }
  const normalizedNew = params.newEmail.trim().toLowerCase();
  if (!normalizedNew || !normalizedNew.includes('@')) {
    throw new Error('Please provide a valid new Gmail/Email address.');
  }
  const store = loadStore();
  if (store.ownerBootstrap?.ownerUid && store.ownerBootstrap.ownerUid !== caller.uid) {
    throw new Error('Owner UID mismatch.');
  }
  store.ownerBootstrap = {
    completed: false,
    ownerEmail: normalizedNew,
    bootstrappedAt: undefined,
    ownerUid: undefined,
  };
  appendOwnerAuditLog(
    caller.uid,
    currentOwner,
    'owner_email_changed',
    `Primary Owner email updated from ${currentOwner} to ${normalizedNew} (re-verification required)`,
  );
  saveStore(store);
  return { ownerEmail: normalizedNew, status: getAdminAuthStatus() };
}

export function issueAdminToken(
  email = getActiveOwnerEmail(),
  role: 'owner' | 'admin' = 'owner',
  uid = 'owner',
): string {
  const payload = {
    role: 'owner_admin',
    adminRole: role,
    uid,
    email,
    iat: Date.now(),
    exp: Date.now() + 12 * 60 * 60 * 1000,
    nonce: crypto.randomBytes(8).toString('hex'),
  };
  const body = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', getActiveSigningSecret())
    .update(body)
    .digest('base64url');
  return `${body}.${sig}`;
}

export interface AdminTokenClaims {
  adminRole: 'owner' | 'admin';
  uid: string;
  email: string;
}

export function verifyAdminToken(token: string | undefined): AdminTokenClaims | null {
  if (!token) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  const a = Buffer.from(sig, 'utf8');
  const matched = getSigningVerificationRing().some((secret) => {
    const expectedSig = crypto
      .createHmac('sha256', secret)
      .update(body)
      .digest('base64url');
    const b = Buffer.from(expectedSig, 'utf8');
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  });
  if (!matched) return null;
  try {
    const parsed = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as {
      role?: string;
      adminRole?: 'owner' | 'admin';
      uid?: string;
      email?: string;
      exp?: number;
    };
    if (parsed.role !== 'owner_admin' || typeof parsed.exp !== 'number' || parsed.exp <= Date.now()) {
      return null;
    }
    return {
      adminRole: parsed.adminRole === 'admin' ? 'admin' : 'owner',
      uid: parsed.uid || 'owner',
      email: parsed.email || getActiveOwnerEmail(),
    };
  } catch {
    return null;
  }
}

export async function verifyAdminRequestAuth(authHeader: string | undefined): Promise<AdminTokenClaims | null> {
  const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : undefined;
  if (!token) return null;
  const localClaims = verifyAdminToken(token);
  if (localClaims) return localClaims;
  const fbAdmin = await verifyFirebaseAdminIdToken(token);
  if (!fbAdmin) return null;
  return {
    adminRole: fbAdmin.role,
    uid: fbAdmin.uid,
    email: fbAdmin.email,
  };
}

// --- LICENSE HELPERS ---
function generateUniqueLicenseKeyString(scope: LicenseKeyScope): string {
  const raw = crypto.randomBytes(8).toString('hex').toUpperCase();
  const prefix = scope === 'admin_grant' ? 'BMA' : 'BMU';
  return `${prefix}-${raw.slice(0, 4)}-${raw.slice(4, 8)}-${raw.slice(8, 12)}-${raw.slice(12, 16)}`;
}

export function calculateExpirationIso(
  plan: LicensePlanType,
  customDays?: number,
  explicitExpiresAt?: string | null,
  fromDate: Date = new Date(),
): string | null {
  if (plan === 'lifetime') return null;
  if (explicitExpiresAt) {
    const d = new Date(explicitExpiresAt);
    if (!Number.isNaN(d.getTime())) return d.toISOString();
  }
  const daysMap: Record<Exclude<LicensePlanType, 'lifetime'>, number> = {
    trial: 3,
    '7d': 7,
    '30d': 30,
    '90d': 90,
    '1y': 365,
    custom: Math.max(1, Number(customDays) || 30),
  };
  const days = daysMap[plan] ?? 30;
  return new Date(fromDate.getTime() + days * 24 * 60 * 60 * 1000).toISOString();
}

function appendLicenseLog(
  license: Pick<LicenseRecord, 'id' | 'licenseKeyMasked' | 'userId'>,
  action: LicenseActivityLog['action'],
  detail: string,
  deviceId?: string,
) {
  const store = loadStore();
  if (!store.licenseLogs) store.licenseLogs = [];
  store.licenseLogs.unshift({
    id: `llog-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`,
    timestamp: new Date().toISOString(),
    licenseId: license.id,
    licenseKeyMasked: license.licenseKeyMasked,
    userId: license.userId,
    action,
    deviceId,
    detail,
  });
  store.licenseLogs = store.licenseLogs.slice(0, 300);
}

function computeEffectiveStatus(record: LicenseRecord): LicenseStatus {
  if (
    record.status === 'revoked' ||
    record.status === 'suspended' ||
    record.status === 'inactive'
  ) {
    return record.status;
  }
  // Strict Server Time expiration check (immune to user phone clock tampering)
  if (record.expiresAt && new Date(record.expiresAt).getTime() <= Date.now()) {
    return 'expired';
  }
  return 'active';
}

function findLicenseByPlaintextKey(licenses: LicenseRecord[], rawKey: string): LicenseRecord | undefined {
  const normalized = normalizeLicenseKey(rawKey);
  if (!normalized) return undefined;
  const verificationKeys = getLicenseHmacVerificationKeys();
  const activeHash = hashLicenseKeyWithSecret(normalized, verificationKeys[0]);
  const candidateHashes = verificationKeys.map((secret, idx) => ({
    isActive: idx === 0,
    hash: idx === 0 ? activeHash : hashLicenseKeyWithSecret(normalized, secret),
  }));

  return licenses.find((rec) => {
    if (rec.licenseKeyHash) {
      const targetBuf = Buffer.from(rec.licenseKeyHash, 'utf8');
      for (const candidate of candidateHashes) {
        const candidateBuf = Buffer.from(candidate.hash, 'utf8');
        if (candidateBuf.length === targetBuf.length && crypto.timingSafeEqual(candidateBuf, targetBuf)) {
          // Seamlessly upgrade hash to active HMAC secret when matched via rotated/previous key
          if (!candidate.isActive) {
            rec.licenseKeyHash = activeHash;
          }
          return true;
        }
      }
    }
    // Migrate legacy plaintext records seamlessly if encountered
    if (rec.key && normalizeLicenseKey(rec.key) === normalized) {
      rec.licenseKeyHash = activeHash;
      rec.licenseKeyMasked = maskLicenseKey(rec.key);
      delete rec.key;
      return true;
    }
    return false;
  });
}

function issueOfflineLeaseToken(record: LicenseRecord, rawKeyMasked: string, deviceId: string): {
  offlineLeaseToken: string;
  offlineLeaseUntil: string;
} {
  // Time-limited 24h offline grace lease, NEVER exceeding server-verified expiresAt
  const maxLeaseMs = Date.now() + 24 * 60 * 60 * 1000;
  const expLimitMs = record.expiresAt
    ? Math.min(maxLeaseMs, new Date(record.expiresAt).getTime())
    : maxLeaseMs;
  const leaseUntil = new Date(expLimitMs).toISOString();

  const payload = {
    licenseId: record.id,
    licenseKeyHash: record.licenseKeyHash,
    licenseKeyMasked: rawKeyMasked,
    deviceId,
    plan: record.plan,
    permissions: record.permissions,
    leaseUntilMs: expLimitMs,
  };
  const body = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', getActiveSigningSecret())
    .update(body)
    .digest('base64url');

  return {
    offlineLeaseToken: `${body}.${sig}`,
    offlineLeaseUntil: leaseUntil,
  };
}

// --- USER LICENSE OPERATIONS ---
export function activateLicenseForDevice(params: {
  licenseKey: string;
  deviceId: string;
  deviceLabel: string;
  userId?: string;
  userEmail?: string;
}): ClientLicenseState {
  const store = loadStore();
  if (!store.licenses) store.licenses = [];
  const normalizedKey = normalizeLicenseKey(params.licenseKey);
  const maskedAttempt = maskLicenseKey(normalizedKey || 'EMPTY');
  const record = findLicenseByPlaintextKey(store.licenses, normalizedKey);

  if (!record) {
    appendLicenseLog(
      { id: 'unknown', licenseKeyMasked: maskedAttempt },
      'rejected',
      'Invalid license key attempted',
      params.deviceId,
    );
    saveStore(store);
    return {
      activated: false,
      licenseKey: normalizedKey,
      errorCode: 'invalid',
      errorMessage: 'Invalid License Key. Please verify your key with FOYSAL AHAMAD.',
    };
  }

  const effectiveStatus = computeEffectiveStatus(record);
  if (effectiveStatus !== 'active') {
    record.status = effectiveStatus;
    appendLicenseLog(
      record,
      'rejected',
      `Activation blocked: license is ${effectiveStatus}`,
      params.deviceId,
    );
    saveStore(store);
    return {
      activated: false,
      licenseId: record.id,
      licenseKey: normalizedKey,
      licenseKeyMasked: record.licenseKeyMasked,
      keyScope: record.keyScope || inferLicenseKeyScope(normalizedKey),
      status: effectiveStatus,
      expiresAt: record.expiresAt,
      errorCode: effectiveStatus,
      errorMessage:
        effectiveStatus === 'expired'
          ? 'This License Key has expired per server time. Request renewal from Admin.'
          : effectiveStatus === 'suspended'
            ? 'This License Key is suspended by the Owner Admin.'
            : effectiveStatus === 'inactive'
              ? 'This License Key is currently deactivated by Admin.'
              : 'This License Key has been revoked and cannot be used.',
    };
  }

  // Enforce single-user ownership binding so keys cannot be shared unauthorized across users
  const incomingUid = params.userId?.trim();
  const incomingEmail = params.userEmail?.trim().toLowerCase();
  if (record.userId && incomingUid && record.userId !== incomingUid) {
    appendLicenseLog(
      record,
      'rejected',
      `Cross-user activation rejected (bound user ${record.userId})`,
      params.deviceId,
    );
    saveStore(store);
    return {
      activated: false,
      licenseId: record.id,
      licenseKey: normalizedKey,
      licenseKeyMasked: record.licenseKeyMasked,
      keyScope: record.keyScope || inferLicenseKeyScope(normalizedKey),
      errorCode: 'user_mismatch',
      errorMessage: 'This license key is bound to a different user and cannot be shared.',
    };
  }
  if (record.assignedEmail && incomingEmail && record.assignedEmail.toLowerCase() !== incomingEmail) {
    appendLicenseLog(
      record,
      'rejected',
      `Email binding mismatch (${incomingEmail})`,
      params.deviceId,
    );
    saveStore(store);
    return {
      activated: false,
      licenseId: record.id,
      licenseKey: normalizedKey,
      licenseKeyMasked: record.licenseKeyMasked,
      keyScope: record.keyScope || inferLicenseKeyScope(normalizedKey),
      errorCode: 'user_mismatch',
      errorMessage: 'This license key belongs to a different assigned user email.',
    };
  }

  const now = new Date().toISOString();
  if (!record.activatedAt) record.activatedAt = now;
  if (!record.userId && incomingUid) record.userId = incomingUid;

  const activeDevices = record.devices.filter((d) => d.status !== 'revoked');
  const existingDevice = record.devices.find((d) => d.deviceId === params.deviceId);
  if (existingDevice) {
    if (existingDevice.status === 'revoked' && activeDevices.length >= record.maxDevices) {
      const limitErrorCode = record.maxDevices <= 1 ? 'already_activated' : 'device_limit_reached';
      appendLicenseLog(
        record,
        'rejected',
        `Device limit (${record.maxDevices}) reached for previously deactivated device`,
        params.deviceId,
      );
      saveStore(store);
      return {
        activated: false,
        licenseId: record.id,
        licenseKey: normalizedKey,
        licenseKeyMasked: record.licenseKeyMasked,
        keyScope: record.keyScope || inferLicenseKeyScope(normalizedKey),
        status: 'active',
        maxDevices: record.maxDevices,
        devices: record.devices,
        errorCode: limitErrorCode,
        errorMessage:
          limitErrorCode === 'already_activated'
            ? 'This License Key is already activated on another device. Deactivate that device or ask Admin to reset devices.'
            : `Device limit (${record.maxDevices}) reached. Deactivate a device or ask Admin to reset devices.`,
      };
    }
    existingDevice.lastSeenAt = now;
    existingDevice.status = 'active';
    existingDevice.deviceLabel = params.deviceLabel || existingDevice.deviceLabel;
  } else {
    if (activeDevices.length >= record.maxDevices) {
      const limitErrorCode = record.maxDevices <= 1 ? 'already_activated' : 'device_limit_reached';
      appendLicenseLog(
        record,
        'rejected',
        `Device limit (${record.maxDevices}) reached`,
        params.deviceId,
      );
      saveStore(store);
      return {
        activated: false,
        licenseId: record.id,
        licenseKey: normalizedKey,
        licenseKeyMasked: record.licenseKeyMasked,
        keyScope: record.keyScope || inferLicenseKeyScope(normalizedKey),
        status: 'active',
        maxDevices: record.maxDevices,
        devices: record.devices,
        errorCode: limitErrorCode,
        errorMessage:
          limitErrorCode === 'already_activated'
            ? 'This License Key is already activated on another device. Deactivate that device or ask Admin to reset devices.'
            : `Device limit (${record.maxDevices}) reached. Deactivate a device or ask Admin to reset devices.`,
      };
    }
    record.devices.push({
      deviceId: params.deviceId,
      deviceLabel: params.deviceLabel || 'Studio Device',
      userId: record.userId || incomingUid || params.deviceId,
      status: 'active',
      activatedAt: now,
      lastSeenAt: now,
    });
  }

  const resolvedScope = record.keyScope || inferLicenseKeyScope(normalizedKey);
  record.keyScope = resolvedScope;

  appendLicenseLog(
    record,
    'activated',
    `Device activated (${record.devices.filter((d) => d.status !== 'revoked').length}/${record.maxDevices})`,
    params.deviceId,
  );
  saveStore(store);

  const lease = issueOfflineLeaseToken(record, record.licenseKeyMasked, params.deviceId);
  return {
    activated: true,
    licenseId: record.id,
    licenseKey: normalizedKey,
    licenseKeyMasked: record.licenseKeyMasked,
    keyScope: resolvedScope,
    plan: record.plan,
    status: 'active',
    expiresAt: record.expiresAt,
    maxDevices: record.maxDevices,
    devices: record.devices,
    permissions: record.permissions,
    lastValidatedAt: now,
    ...lease,
  };
}

export function validateLicenseForDevice(params: {
  licenseKey: string;
  deviceId: string;
}): ClientLicenseState {
  const store = loadStore();
  if (!store.licenses) store.licenses = [];
  const normalizedKey = normalizeLicenseKey(params.licenseKey);
  const record = findLicenseByPlaintextKey(store.licenses, normalizedKey);

  if (!record) {
    return {
      activated: false,
      licenseKey: normalizedKey,
      errorCode: 'invalid',
      errorMessage: 'License record does not exist.',
    };
  }

  const resolvedScope = record.keyScope || inferLicenseKeyScope(normalizedKey);
  const effectiveStatus = computeEffectiveStatus(record);
  if (effectiveStatus !== 'active') {
    record.status = effectiveStatus;
    saveStore(store);
    return {
      activated: false,
      licenseId: record.id,
      licenseKey: normalizedKey,
      licenseKeyMasked: record.licenseKeyMasked,
      keyScope: resolvedScope,
      status: effectiveStatus,
      expiresAt: record.expiresAt,
      errorCode: effectiveStatus,
      errorMessage: `License is ${effectiveStatus} per server verification.`,
    };
  }

  const device = record.devices.find((d) => d.deviceId === params.deviceId && d.status !== 'revoked');
  if (!device) {
    const activeCount = record.devices.filter((d) => d.status !== 'revoked').length;
    const isAlreadyFull = activeCount >= record.maxDevices;
    const errorCode = isAlreadyFull
      ? record.maxDevices <= 1
        ? 'already_activated'
        : 'device_limit_reached'
      : 'device_deactivated';
    return {
      activated: false,
      licenseId: record.id,
      licenseKey: normalizedKey,
      licenseKeyMasked: record.licenseKeyMasked,
      keyScope: resolvedScope,
      status: 'active',
      maxDevices: record.maxDevices,
      devices: record.devices,
      errorCode,
      errorMessage: isAlreadyFull
        ? 'This License Key is already activated on another device.'
        : 'This device is no longer authorized for this license (reset by Admin or deactivated). Please reactivate.',
    };
  }

  const now = new Date().toISOString();
  device.lastSeenAt = now;
  saveStore(store);

  const lease = issueOfflineLeaseToken(record, record.licenseKeyMasked, params.deviceId);
  return {
    activated: true,
    licenseId: record.id,
    licenseKey: normalizedKey,
    licenseKeyMasked: record.licenseKeyMasked,
    keyScope: resolvedScope,
    plan: record.plan,
    status: 'active',
    expiresAt: record.expiresAt,
    maxDevices: record.maxDevices,
    devices: record.devices,
    permissions: record.permissions,
    lastValidatedAt: now,
    ...lease,
  };
}

export function deactivateDeviceFromLicense(params: {
  licenseKey: string;
  deviceId: string;
}): { ok: boolean } {
  const store = loadStore();
  const record = findLicenseByPlaintextKey(store.licenses || [], params.licenseKey);
  if (!record) return { ok: true };
  record.devices = record.devices.filter((d) => d.deviceId !== params.deviceId);
  appendLicenseLog(record, 'deactivated', 'Device deactivated by user', params.deviceId);
  saveStore(store);
  return { ok: true };
}

export function submitRenewalRequest(params: {
  licenseKey: string;
  deviceId: string;
  requestedPlan: LicensePlanType;
  message: string;
}): LicenseRenewalRequest {
  const store = loadStore();
  if (!store.renewalRequests) store.renewalRequests = [];
  const rec = findLicenseByPlaintextKey(store.licenses || [], params.licenseKey);
  const masked = rec?.licenseKeyMasked || maskLicenseKey(params.licenseKey);
  const reqItem: LicenseRenewalRequest = {
    id: `ren-${Date.now().toString(36)}`,
    licenseKeyMasked: masked,
    licenseId: rec?.id,
    deviceId: params.deviceId,
    requestedPlan: params.requestedPlan,
    message: params.message.trim() || 'Requesting license renewal',
    createdAt: new Date().toISOString(),
    status: 'pending',
  };
  store.renewalRequests.unshift(reqItem);

  if (rec) {
    appendLicenseLog(rec, 'renewal_requested', `Requested ${params.requestedPlan}: ${reqItem.message}`, params.deviceId);
  }
  saveStore(store);
  return reqItem;
}

// --- ADMIN LICENSE MANAGEMENT OPERATIONS ---
export function adminGenerateLicenses(params: {
  count?: number;
  keyScope?: LicenseKeyScope;
  label?: string;
  userId?: string;
  assignedTo?: string;
  assignedEmail?: string;
  plan: LicensePlanType;
  customDays?: number;
  explicitExpiresAt?: string | null;
  maxDevices?: number;
  permissions?: Partial<FeaturePermissions>;
  notes?: string;
}): Array<LicenseRecord & { plaintextKey: string }> {
  const store = loadStore();
  if (!store.licenses) store.licenses = [];

  const count = Math.max(1, Math.min(50, Number(params.count) || 1));
  const scope: LicenseKeyScope = params.keyScope === 'admin_grant' ? 'admin_grant' : 'user';
  const now = new Date();
  const expiresAt = calculateExpirationIso(
    params.plan,
    params.customDays,
    params.explicitExpiresAt,
    now,
  );
  const perms: FeaturePermissions = {
    ...ALL_PERMISSIONS_ENABLED,
    ...(params.permissions ?? {}),
  };

  const created: Array<LicenseRecord & { plaintextKey: string }> = [];
  for (let i = 0; i < count; i++) {
    const plaintextKey = generateUniqueLicenseKeyString(scope);
    const licenseKeyHash = hashLicenseKey(plaintextKey);
    const licenseKeyMasked = maskLicenseKey(plaintextKey);

    const rec: LicenseRecord = {
      id: `lic-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`,
      licenseKeyHash,
      licenseKeyMasked,
      keyScope: scope,
      userId: params.userId?.trim() || undefined,
      assignedTo: params.assignedTo?.trim() || undefined,
      assignedEmail: params.assignedEmail?.trim().toLowerCase() || undefined,
      label:
        count > 1
          ? `${params.label?.trim() || 'Batch License'} #${i + 1}`
          : params.label?.trim() || `${params.plan.toUpperCase()} License`,
      plan: params.plan,
      status: 'active',
      createdAt: now.toISOString(),
      activatedAt: null,
      expiresAt,
      maxDevices: Math.max(1, Math.min(100, Number(params.maxDevices) || 2)),
      devices: [],
      permissions: { ...perms },
      notes: params.notes?.trim() || undefined,
    };
    store.licenses.unshift(rec);
    appendLicenseLog(
      rec,
      'generated',
      `Generated ${rec.plan} (${scope}) license (maxDevices=${rec.maxDevices})`,
    );
    // Plaintext returned ONLY once on creation; never stored in LicenseRecord
    created.push({ ...rec, plaintextKey });
  }

  saveStore(store);
  return created;
}

export function adminListLicenses(): {
  licenses: LicenseRecord[];
  logs: LicenseActivityLog[];
  renewalRequests: LicenseRenewalRequest[];
} {
  const store = loadStore();
  // Strip any legacy plaintext `key` before returning to client
  const licenses = (store.licenses || []).map((l) => {
    const clean = { ...l };
    if (clean.key && !clean.licenseKeyHash) {
      clean.licenseKeyHash = hashLicenseKey(clean.key);
      clean.licenseKeyMasked = maskLicenseKey(clean.key);
    }
    delete clean.key;
    if (!clean.licenseKeyMasked) {
      clean.licenseKeyMasked = maskSecret(clean.licenseKeyHash || clean.id);
    }
    if (!clean.keyScope) clean.keyScope = 'user';
    return {
      ...clean,
      status: computeEffectiveStatus(clean),
    };
  });
  return {
    licenses,
    logs: store.licenseLogs || [],
    renewalRequests: store.renewalRequests || [],
  };
}

export function adminUpdateLicense(
  licenseId: string,
  patch: {
    status?: LicenseStatus;
    plan?: LicensePlanType;
    customDays?: number;
    expiresAt?: string | null;
    maxDevices?: number;
    permissions?: FeaturePermissions;
    label?: string;
    userId?: string;
    assignedTo?: string;
    assignedEmail?: string;
    notes?: string;
  },
): LicenseRecord {
  const store = loadStore();
  const rec = (store.licenses || []).find((l) => l.id === licenseId);
  if (!rec) throw new Error('License not found.');

  if (patch.label !== undefined) rec.label = patch.label.trim();
  if (patch.userId !== undefined) rec.userId = patch.userId.trim() || undefined;
  if (patch.assignedTo !== undefined) rec.assignedTo = patch.assignedTo.trim() || undefined;
  if (patch.assignedEmail !== undefined) rec.assignedEmail = patch.assignedEmail.trim().toLowerCase() || undefined;
  if (patch.notes !== undefined) rec.notes = patch.notes.trim() || undefined;
  if (patch.maxDevices !== undefined) rec.maxDevices = Math.max(1, Math.min(100, Number(patch.maxDevices) || 1));

  if (patch.permissions) {
    rec.permissions = patch.permissions;
    appendLicenseLog(rec, 'permissions_updated', 'Feature permissions updated by Admin');
  }

  if (patch.plan !== undefined) {
    rec.plan = patch.plan;
    rec.expiresAt = calculateExpirationIso(patch.plan, patch.customDays, patch.expiresAt);
  } else if (patch.expiresAt !== undefined) {
    rec.expiresAt = patch.expiresAt;
  }

  if (patch.status !== undefined && patch.status !== rec.status) {
    rec.status = patch.status;
    const actionMap: Record<LicenseStatus, LicenseActivityLog['action']> = {
      active: 'reactivated',
      inactive: 'deactivated',
      suspended: 'suspended',
      revoked: 'revoked',
      expired: 'rejected',
    };
    appendLicenseLog(rec, actionMap[patch.status], `Status set to ${patch.status} by Admin`);
  }

  saveStore(store);
  const clean = { ...rec };
  delete clean.key;
  return { ...clean, status: computeEffectiveStatus(clean) };
}

export function adminRenewLicense(
  licenseId: string,
  plan: LicensePlanType,
  customDays?: number,
): LicenseRecord {
  const store = loadStore();
  const rec = (store.licenses || []).find((l) => l.id === licenseId);
  if (!rec) throw new Error('License not found.');

  const baseDate =
    rec.expiresAt && new Date(rec.expiresAt).getTime() > Date.now()
      ? new Date(rec.expiresAt)
      : new Date();
  rec.plan = plan;
  rec.status = 'active';
  rec.expiresAt = calculateExpirationIso(plan, customDays, undefined, baseDate);
  appendLicenseLog(rec, 'renewed', `Renewed (${plan}) until ${rec.expiresAt ?? 'Lifetime'}`);

  for (const r of store.renewalRequests || []) {
    if ((r.licenseId === rec.id || r.licenseKeyMasked === rec.licenseKeyMasked) && r.status === 'pending') {
      r.status = 'approved';
    }
  }
  saveStore(store);
  const clean = { ...rec };
  delete clean.key;
  return clean;
}

export function adminResetDevices(licenseId: string): LicenseRecord {
  const store = loadStore();
  const rec = (store.licenses || []).find((l) => l.id === licenseId);
  if (!rec) throw new Error('License not found.');
  const prevCount = rec.devices.length;
  rec.devices = [];
  appendLicenseLog(rec, 'device_reset', `Admin cleared ${prevCount} device activation(s)`);
  saveStore(store);
  const clean = { ...rec };
  delete clean.key;
  return clean;
}

export function adminDeleteLicense(licenseId: string): void {
  const store = loadStore();
  store.licenses = (store.licenses || []).filter((l) => l.id !== licenseId);
  saveStore(store);
}

export function adminUpdateRenewalRequestStatus(
  requestId: string,
  status: 'approved' | 'dismissed',
): void {
  const store = loadStore();
  const reqItem = (store.renewalRequests || []).find((r) => r.id === requestId);
  if (reqItem) {
    reqItem.status = status;
    saveStore(store);
  }
}
