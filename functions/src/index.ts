import * as crypto from 'crypto';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { FieldValue, Timestamp, getFirestore } from 'firebase-admin/firestore';
import { defineSecret } from 'firebase-functions/params';
import { HttpsError, onCall } from 'firebase-functions/v2/https';

const LICENSE_HMAC_SECRET = defineSecret('LICENSE_HMAC_SECRET');

const OWNER_EMAIL = 'foysalahamad102@gmail.com';
const OWNER_NAME = 'FOYSAL AHAMAD';
const DATABASE_ID = 'ai-studio-bornomotionmaste-f934847f-4742-4724-a248-a8dedff085b6';

const app = getApps().length ? getApp() : initializeApp();
const db = getFirestore(app, DATABASE_ID);
const adminAuth = getAuth(app);

type PlanType = 'trial' | '7d' | '30d' | '90d' | '1y' | 'lifetime' | 'custom';

function normalizeLicenseKey(rawKey: string): string {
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

function hashLicenseKey(rawKey: string, hmacSecret: string): string {
  return crypto
    .createHmac('sha256', hmacSecret)
    .update(normalizeLicenseKey(rawKey))
    .digest('hex');
}

function maskKey(rawKey: string): string {
  const k = normalizeLicenseKey(rawKey);
  if (k.length <= 8) return '••••••••';
  return `${k.slice(0, 7)}••••${k.slice(-4)}`;
}

function generateLicenseString(scope: 'user' | 'admin_grant'): string {
  const raw = crypto.randomBytes(8).toString('hex').toUpperCase();
  const prefix = scope === 'admin_grant' ? 'BMA' : 'BMU';
  return `${prefix}-${raw.slice(0, 4)}-${raw.slice(4, 8)}-${raw.slice(8, 12)}-${raw.slice(12, 16)}`;
}

function computeServerExpiration(
  plan: PlanType,
  customDays?: number,
  fromTs: Timestamp = Timestamp.now(),
): Timestamp | null {
  if (plan === 'lifetime') return null;
  const daysMap: Record<Exclude<PlanType, 'lifetime'>, number> = {
    trial: 3,
    '7d': 7,
    '30d': 30,
    '90d': 90,
    '1y': 365,
    custom: Math.max(1, Number(customDays) || 30),
  };
  const days = daysMap[plan] ?? 30;
  return Timestamp.fromMillis(fromTs.toMillis() + days * 24 * 60 * 60 * 1000);
}

async function getLockedOwnerState(): Promise<{
  bootstrapped: boolean;
  ownerUid: string | null;
  ownerEmail: string;
}> {
  const snap = await db.collection('app_settings').doc('owner_bootstrap_lock').get();
  if (!snap.exists) {
    return { bootstrapped: false, ownerUid: null, ownerEmail: OWNER_EMAIL };
  }
  const data = snap.data() || {};
  return {
    bootstrapped: Boolean(data.bootstrapped),
    ownerUid: typeof data.ownerUid === 'string' ? data.ownerUid : null,
    ownerEmail: typeof data.ownerEmail === 'string' ? data.ownerEmail.toLowerCase() : OWNER_EMAIL,
  };
}

async function assertOwnerOrAdmin(
  auth: { uid: string; token: Record<string, unknown> } | undefined,
  ownerOnly = false,
) {
  if (!auth || !auth.token.email_verified) {
    throw new HttpsError('unauthenticated', 'Verified Firebase Authentication is required.');
  }
  const email = String(auth.token.email ?? '').toLowerCase();
  const lock = await getLockedOwnerState();
  const isOwner =
    email === lock.ownerEmail && (!lock.bootstrapped || !lock.ownerUid || lock.ownerUid === auth.uid);

  if (ownerOnly && !isOwner) {
    throw new HttpsError('permission-denied', `Only Project Owner (${OWNER_NAME}) may perform this action.`);
  }
  if (isOwner) return { uid: auth.uid, email, isOwner: true };

  const adminSnap = await db.collection('admins').doc(auth.uid).get();
  if (!adminSnap.exists || adminSnap.data()?.active !== true) {
    throw new HttpsError('permission-denied', 'Admin permission record not active in Firestore.');
  }
  return { uid: auth.uid, email, isOwner: false };
}

/**
 * Owner-only one-time bootstrap: locks Owner UID, assigns { owner: true, admin: true } custom claims,
 * creates Owner Admin doc, default plans, app_settings, and immutable audit log.
 */
export const bootstrapOwnerAdmin = onCall(
  { enforceAppCheck: true, secrets: [LICENSE_HMAC_SECRET] },
  async (req) => {
    if (!req.auth || !req.auth.token.email_verified) {
      throw new HttpsError('unauthenticated', 'Verified Firebase Authentication is required.');
    }
    const callerEmail = String(req.auth.token.email ?? '').toLowerCase();
    const callerUid = req.auth.uid;
    const lock = await getLockedOwnerState();

    if (callerEmail !== lock.ownerEmail) {
      const logId = `olog_${Date.now().toString(36)}_${crypto.randomBytes(4).toString('hex')}`;
      await db.collection('owner_audit_logs').doc(logId).set({
        logId,
        action: 'owner_login_blocked',
        actorUid: callerUid,
        actorEmail: callerEmail || 'unknown',
        targetEmail: lock.ownerEmail,
        detail: `Unauthorized Owner bootstrap attempt blocked for ${callerEmail || callerUid}`,
        createdAt: FieldValue.serverTimestamp(),
      });
      throw new HttpsError('permission-denied', `Only ${lock.ownerEmail} may bootstrap Owner access.`);
    }

    if (lock.bootstrapped && lock.ownerUid && lock.ownerUid !== callerUid) {
      const logId = `olog_${Date.now().toString(36)}_${crypto.randomBytes(4).toString('hex')}`;
      await db.collection('owner_audit_logs').doc(logId).set({
        logId,
        action: 'owner_login_blocked',
        actorUid: callerUid,
        actorEmail: callerEmail,
        targetEmail: lock.ownerEmail,
        detail: `Re-bootstrap attempt blocked: Owner already locked to UID ${lock.ownerUid}`,
        createdAt: FieldValue.serverTimestamp(),
      });
      throw new HttpsError('permission-denied', 'Owner bootstrap is permanently locked.');
    }

    await adminAuth.setCustomUserClaims(callerUid, { owner: true, admin: true });

    const adminRef = db.collection('admins').doc(callerUid);
    const adminKeyHash = hashLicenseKey(`ADMIN-${callerUid}`, LICENSE_HMAC_SECRET.value());

    await adminRef.set(
      {
        uid: callerUid,
        email: lock.ownerEmail,
        displayName: OWNER_NAME,
        role: 'owner',
        adminKeyHash,
        active: true,
        createdByUid: callerUid,
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      },
      { merge: true },
    );

    const plans: Array<{ planId: PlanType; name: string; durationDays: number; isLifetime: boolean; defaultDeviceLimit: number }> = [
      { planId: 'trial', name: 'Trial (3 Days)', durationDays: 3, isLifetime: false, defaultDeviceLimit: 1 },
      { planId: '7d', name: '7 Days', durationDays: 7, isLifetime: false, defaultDeviceLimit: 1 },
      { planId: '30d', name: '30 Days', durationDays: 30, isLifetime: false, defaultDeviceLimit: 2 },
      { planId: '90d', name: '90 Days', durationDays: 90, isLifetime: false, defaultDeviceLimit: 3 },
      { planId: '1y', name: '1 Year', durationDays: 365, isLifetime: false, defaultDeviceLimit: 5 },
      { planId: 'lifetime', name: 'Lifetime', durationDays: 0, isLifetime: true, defaultDeviceLimit: 5 },
      { planId: 'custom', name: 'Custom Duration', durationDays: 30, isLifetime: false, defaultDeviceLimit: 2 },
    ];
    const batch = db.batch();
    for (const p of plans) {
      batch.set(db.collection('license_plans').doc(p.planId), {
        ...p,
        active: true,
        updatedAt: FieldValue.serverTimestamp(),
      });
    }
    batch.set(db.collection('app_settings').doc('license_policy'), {
      settingId: 'license_policy',
      ownerName: OWNER_NAME,
      ownerEmail: lock.ownerEmail,
      appCheckEnforced: true,
      allowOfflineGraceHours: 24,
      strictUserBinding: true,
      updatedByUid: callerUid,
      updatedAt: FieldValue.serverTimestamp(),
    });
    batch.set(
      db.collection('app_settings').doc('owner_bootstrap_lock'),
      {
        bootstrapped: true,
        ownerUid: callerUid,
        ownerEmail: lock.ownerEmail,
        lockedAt: FieldValue.serverTimestamp(),
      },
      { merge: true },
    );
    const logId = `olog_${Date.now().toString(36)}_${crypto.randomBytes(4).toString('hex')}`;
    batch.set(db.collection('owner_audit_logs').doc(logId), {
      logId,
      action: lock.bootstrapped ? 'owner_login' : 'owner_bootstrap',
      actorUid: callerUid,
      actorEmail: callerEmail,
      targetEmail: lock.ownerEmail,
      detail: lock.bootstrapped
        ? 'Verified Owner login & custom claims confirmed'
        : 'Initial Owner bootstrap locked & custom claims { owner: true, admin: true } assigned',
      createdAt: FieldValue.serverTimestamp(),
    });
    await batch.commit();

    return { ok: true, owner: OWNER_NAME, uid: callerUid, claimsAssigned: true };
  },
);

/**
 * Owner-only Admin Governance: approve, activate, suspend, or revoke delegated admins + sync custom claims.
 */
export const manageAdminRole = onCall(
  { enforceAppCheck: true, secrets: [LICENSE_HMAC_SECRET] },
  async (req) => {
    const caller = await assertOwnerOrAdmin(req.auth, true);
    const data = req.data as {
      uid: string;
      email?: string;
      displayName?: string;
      action: 'approve' | 'activate' | 'suspend' | 'revoke';
    };
    const targetUid = (data.uid || '').trim();
    if (!targetUid) {
      throw new HttpsError('invalid-argument', 'Target admin UID is required.');
    }
    if (targetUid === caller.uid && data.action !== 'activate') {
      throw new HttpsError('failed-precondition', 'Primary Owner cannot suspend or revoke self.');
    }

    const adminRef = db.collection('admins').doc(targetUid);
    const existingSnap = await adminRef.get();
    const targetEmail = (data.email || existingSnap.data()?.email || '').trim().toLowerCase();
    const targetName = (data.displayName || existingSnap.data()?.displayName || 'Delegated Admin').trim();

    if (data.action === 'revoke') {
      await adminAuth.setCustomUserClaims(targetUid, { owner: false, admin: false });
      await adminRef.delete();
    } else {
      const active = data.action === 'approve' || data.action === 'activate';
      await adminAuth.setCustomUserClaims(targetUid, { owner: false, admin: active });
      const adminKeyHash = hashLicenseKey(`ADMIN-${targetUid}`, LICENSE_HMAC_SECRET.value());
      await adminRef.set(
        {
          uid: targetUid,
          email: targetEmail,
          displayName: targetName,
          role: 'admin',
          adminKeyHash,
          active,
          createdByUid: existingSnap.exists ? existingSnap.data()?.createdByUid || caller.uid : caller.uid,
          createdAt: existingSnap.exists ? existingSnap.data()?.createdAt || FieldValue.serverTimestamp() : FieldValue.serverTimestamp(),
          updatedAt: FieldValue.serverTimestamp(),
        },
        { merge: true },
      );
    }

    const logId = `olog_${Date.now().toString(36)}_${crypto.randomBytes(4).toString('hex')}`;
    await db.collection('owner_audit_logs').doc(logId).set({
      logId,
      action:
        data.action === 'suspend'
          ? 'admin_suspended'
          : data.action === 'revoke'
            ? 'admin_revoked'
            : data.action === 'activate'
              ? 'admin_activated'
              : 'admin_created',
      actorUid: caller.uid,
      actorEmail: caller.email,
      targetEmail: targetEmail || targetUid,
      detail: `Owner ${data.action} action on admin UID ${targetUid}`,
      createdAt: FieldValue.serverTimestamp(),
    });

    return { ok: true, uid: targetUid, action: data.action };
  },
);

/**
 * Server-side License Key Generator (stores ONLY HMAC-SHA256 hash in Firestore; returns plaintext once).
 */
export const generateLicenseKeys = onCall(
  { enforceAppCheck: true, secrets: [LICENSE_HMAC_SECRET] },
  async (req) => {
    const caller = await assertOwnerOrAdmin(req.auth, false);
    const data = req.data as {
      count?: number;
      keyScope?: 'user' | 'admin_grant';
      plan?: PlanType;
      customDays?: number;
      deviceLimit?: number;
      userId?: string;
      assignedName?: string;
      assignedEmail?: string;
      label?: string;
      allowedFeatures?: Record<string, boolean>;
    };

    const scope = data.keyScope === 'admin_grant' ? 'admin_grant' : 'user';
    if (scope === 'admin_grant' && !caller.isOwner) {
      throw new HttpsError('permission-denied', 'Only Project Owner may generate Admin-scoped keys.');
    }

    const count = Math.max(1, Math.min(50, Number(data.count) || 1));
    const plan: PlanType = data.plan || '30d';
    const deviceLimit = Math.max(1, Math.min(100, Number(data.deviceLimit) || 2));
    const serverNow = Timestamp.now();
    const expiresAt = computeServerExpiration(plan, data.customDays, serverNow);
    const allowedFeatures = {
      aiVideoStudio: true,
      codeImportAutoPreview: true,
      aiAgents: true,
      voiceoverStudio: true,
      animationStudio: true,
      advancedRendering: true,
      exportQuality: true,
      premiumTools: true,
      ...(data.allowedFeatures ?? {}),
    };

    const createdKeys: Array<{ licenseId: string; plaintextKey: string; maskedKey: string }> = [];
    const batch = db.batch();

    for (let i = 0; i < count; i++) {
      const plaintextKey = generateLicenseString(scope);
      const licenseKeyHash = hashLicenseKey(plaintextKey, LICENSE_HMAC_SECRET.value());
      const licenseKeyMasked = maskKey(plaintextKey);
      const licenseId = `lic_${Date.now().toString(36)}_${crypto.randomBytes(4).toString('hex')}`;
      const logId = `log_${Date.now().toString(36)}_${crypto.randomBytes(4).toString('hex')}`;

      batch.set(db.collection('licenses').doc(licenseId), {
        licenseId,
        licenseKeyHash,
        licenseKeyMasked,
        keyScope: scope,
        userId: (data.userId || '').trim(),
        assignedName: (data.assignedName || '').trim(),
        assignedEmail: (data.assignedEmail || '').trim().toLowerCase(),
        label: count > 1 ? `${data.label || 'Batch Key'} #${i + 1}` : data.label || `${plan.toUpperCase()} Key`,
        licenseType: plan,
        status: 'active',
        deviceLimit,
        activeDeviceCount: 0,
        allowedFeatures,
        createdByUid: caller.uid,
        createdAt: FieldValue.serverTimestamp(),
        activatedAt: null,
        expiresAt,
        updatedAt: FieldValue.serverTimestamp(),
      });

      batch.set(db.collection('license_logs').doc(logId), {
        logId,
        licenseId,
        licenseKeyMasked,
        userId: (data.userId || '').trim(),
        action: 'generated',
        detail: `Cloud Function generated ${plan} (${scope}) license`,
        actorUid: caller.uid,
        createdAt: FieldValue.serverTimestamp(),
      });

      createdKeys.push({ licenseId, plaintextKey, maskedKey: licenseKeyMasked });
    }

    await batch.commit();
    return { created: createdKeys };
  },
);

/**
 * Server-side License Activation using Firebase Server Time (Timestamp.now()) & Atomic Device Counting.
 */
export const activateLicenseKey = onCall(
  { enforceAppCheck: true, secrets: [LICENSE_HMAC_SECRET] },
  async (req) => {
    const data = req.data as {
      licenseKey?: string;
      deviceId?: string;
      deviceLabel?: string;
      userEmail?: string;
    };
    const rawKey = (data.licenseKey || '').trim().toUpperCase();
    const deviceId = (data.deviceId || '').trim();
    if (!rawKey || !deviceId) {
      throw new HttpsError('invalid-argument', 'licenseKey and deviceId are required.');
    }

    const keyHash = hashLicenseKey(rawKey, LICENSE_HMAC_SECRET.value());
    const snap = await db.collection('licenses').where('licenseKeyHash', '==', keyHash).limit(1).get();
    if (snap.empty) {
      throw new HttpsError('not-found', 'Invalid License Key.');
    }

    const licDoc = snap.docs[0];
    const serverNow = Timestamp.now();

    return db.runTransaction(async (tx) => {
      const freshLic = await tx.get(licDoc.ref);
      const lic = freshLic.data();
      if (!lic) throw new HttpsError('not-found', 'License not found.');

      if (lic.status !== 'active') {
        throw new HttpsError('permission-denied', `License is ${lic.status}.`);
      }
      if (lic.expiresAt && lic.expiresAt instanceof Timestamp && lic.expiresAt.toMillis() <= serverNow.toMillis()) {
        tx.update(licDoc.ref, { status: 'expired', updatedAt: FieldValue.serverTimestamp() });
        throw new HttpsError('permission-denied', 'License has expired according to Firebase Server Time.');
      }

      const callerUid = req.auth?.uid || '';
      if (lic.userId && callerUid && lic.userId !== callerUid) {
        throw new HttpsError('permission-denied', 'This license is bound to another user account.');
      }

      const deviceDocId = `${lic.licenseId}_${deviceId.replace(/[^a-zA-Z0-9_-]/g, '_')}`;
      const deviceRef = db.collection('devices').doc(deviceDocId);
      const devSnap = await tx.get(deviceRef);

      if (!devSnap.exists || devSnap.data()?.status !== 'active') {
        const currentCount = Number(lic.activeDeviceCount || 0);
        if (currentCount >= Number(lic.deviceLimit || 1)) {
          throw new HttpsError('resource-exhausted', `Device limit (${lic.deviceLimit}) reached.`);
        }
        tx.set(deviceRef, {
          deviceId: deviceDocId,
          licenseId: lic.licenseId,
          userId: lic.userId || callerUid || deviceId,
          deviceLabel: (data.deviceLabel || 'Studio Device').slice(0, 120),
          status: 'active',
          activatedAt: FieldValue.serverTimestamp(),
          lastSeenAt: FieldValue.serverTimestamp(),
          updatedAt: FieldValue.serverTimestamp(),
        });
        tx.update(licDoc.ref, {
          activeDeviceCount: currentCount + 1,
          activatedAt: lic.activatedAt || FieldValue.serverTimestamp(),
          updatedAt: FieldValue.serverTimestamp(),
        });
      } else {
        tx.update(deviceRef, {
          lastSeenAt: FieldValue.serverTimestamp(),
          updatedAt: FieldValue.serverTimestamp(),
        });
      }

      return {
        activated: true,
        licenseId: lic.licenseId,
        licenseType: lic.licenseType,
        expiresAt: lic.expiresAt ? lic.expiresAt.toDate().toISOString() : null,
        allowedFeatures: lic.allowedFeatures,
        deviceLimit: lic.deviceLimit,
      };
    });
  },
);

/**
 * Server-side License Verification (Server Time, Status, Device binding).
 */
export const validateLicenseKey = onCall(
  { enforceAppCheck: true, secrets: [LICENSE_HMAC_SECRET] },
  async (req) => {
    const data = req.data as { licenseKey?: string; deviceId?: string };
    const rawKey = (data.licenseKey || '').trim().toUpperCase();
    const deviceId = (data.deviceId || '').trim();
    if (!rawKey || !deviceId) {
      throw new HttpsError('invalid-argument', 'licenseKey and deviceId are required.');
    }
    const keyHash = hashLicenseKey(rawKey, LICENSE_HMAC_SECRET.value());
    const snap = await db.collection('licenses').where('licenseKeyHash', '==', keyHash).limit(1).get();
    if (snap.empty) {
      throw new HttpsError('not-found', 'License not found.');
    }
    const licDoc = snap.docs[0];
    const lic = licDoc.data();
    const serverNow = Timestamp.now();
    if (lic.status !== 'active') {
      throw new HttpsError('permission-denied', `License is ${lic.status}.`);
    }
    if (lic.expiresAt && lic.expiresAt instanceof Timestamp && lic.expiresAt.toMillis() <= serverNow.toMillis()) {
      await licDoc.ref.update({ status: 'expired', updatedAt: FieldValue.serverTimestamp() });
      throw new HttpsError('permission-denied', 'License has expired.');
    }
    const deviceDocId = `${lic.licenseId}_${deviceId.replace(/[^a-zA-Z0-9_-]/g, '_')}`;
    const devSnap = await db.collection('devices').doc(deviceDocId).get();
    if (!devSnap.exists || devSnap.data()?.status !== 'active') {
      throw new HttpsError('permission-denied', 'Device is not active for this license.');
    }
    return {
      activated: true,
      licenseId: lic.licenseId,
      licenseType: lic.licenseType,
      expiresAt: lic.expiresAt ? lic.expiresAt.toDate().toISOString() : null,
      allowedFeatures: lic.allowedFeatures,
      deviceLimit: lic.deviceLimit,
      activeDeviceCount: lic.activeDeviceCount,
    };
  },
);

/**
 * Admin Lifecycle Control: suspend, revoke, activate, deactivate, renew, reset devices, update permissions.
 */
export const manageLicense = onCall(
  { enforceAppCheck: true },
  async (req) => {
    const caller = await assertOwnerOrAdmin(req.auth, false);
    const data = req.data as {
      licenseId: string;
      action: 'activate' | 'deactivate' | 'suspend' | 'revoke' | 'renew' | 'reset_devices' | 'update_permissions';
      plan?: PlanType;
      customDays?: number;
      deviceLimit?: number;
      allowedFeatures?: Record<string, boolean>;
    };
    const licRef = db.collection('licenses').doc(data.licenseId);
    const snap = await licRef.get();
    if (!snap.exists) throw new HttpsError('not-found', 'License document not found.');
    const lic = snap.data()!;

    if (data.action === 'reset_devices') {
      const devicesSnap = await db.collection('devices').where('licenseId', '==', data.licenseId).get();
      const batch = db.batch();
      for (const d of devicesSnap.docs) {
        batch.delete(d.ref);
      }
      batch.update(licRef, { activeDeviceCount: 0, updatedAt: FieldValue.serverTimestamp() });
      await batch.commit();
      return { ok: true };
    }

    const patch: Record<string, unknown> = { updatedAt: FieldValue.serverTimestamp() };
    if (data.action === 'activate') patch.status = 'active';
    if (data.action === 'deactivate') patch.status = 'inactive';
    if (data.action === 'suspend') patch.status = 'suspended';
    if (data.action === 'revoke') patch.status = 'revoked';
    if (data.action === 'renew') {
      const base =
        lic.expiresAt && lic.expiresAt instanceof Timestamp && lic.expiresAt.toMillis() > Timestamp.now().toMillis()
          ? lic.expiresAt
          : Timestamp.now();
      patch.status = 'active';
      patch.licenseType = data.plan || lic.licenseType || '30d';
      patch.expiresAt = computeServerExpiration(patch.licenseType as PlanType, data.customDays, base);
    }
    if (typeof data.deviceLimit === 'number') {
      patch.deviceLimit = Math.max(1, Math.min(100, data.deviceLimit));
    }
    if (data.allowedFeatures) {
      patch.allowedFeatures = data.allowedFeatures;
    }

    await licRef.update(patch);
    const logId = `log_${Date.now().toString(36)}_${crypto.randomBytes(4).toString('hex')}`;
    await db.collection('license_logs').doc(logId).set({
      logId,
      licenseId: data.licenseId,
      licenseKeyMasked: lic.licenseKeyMasked,
      userId: lic.userId || '',
      action:
        data.action === 'update_permissions'
          ? 'permissions_updated'
          : data.action === 'renew'
            ? 'renewed'
            : data.action === 'suspend'
              ? 'suspended'
              : data.action === 'revoke'
                ? 'revoked'
                : data.action === 'deactivate'
                  ? 'deactivated'
                  : 'reactivated',
      detail: `Cloud Function admin action: ${data.action}`,
      actorUid: caller.uid,
      createdAt: FieldValue.serverTimestamp(),
    });
    return { ok: true };
  },
);
