import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  writeBatch,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import {
  auth,
  db,
  firebaseRuntimeInfo,
  handleFirestoreError,
  isFirestoreQuotaCooldownActive,
  OWNER_EMAIL,
  OWNER_NAME,
  OperationType,
} from '../firebase';
import type {
  AppReleaseRecord,
  LicenseActivityLog,
  LicensePlanType,
  LicenseRecord,
} from '../types/bornomotion';

function sanitizeId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
  return cleaned || `id_${Date.now().toString(36)}`;
}

async function sha256Hex(input: string): Promise<string> {
  const bytes = new TextEncoder().encode(input);
  const hashBuf = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(hashBuf))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function bootstrapFirebaseOwnerRecords(user: User, force = false): Promise<void> {
  if (!user.emailVerified || user.email?.toLowerCase() !== OWNER_EMAIL) {
    return;
  }
  if (isFirestoreQuotaCooldownActive()) {
    return;
  }
  const uid = sanitizeId(user.uid);
  const bootstrapFlagKey = `bornomotion_owner_bootstrapped_v1_${uid}`;
  if (!force) {
    try {
      if (localStorage.getItem(bootstrapFlagKey) === '1') {
        return;
      }
    } catch {
      // ignore
    }
  }
  const adminKeyHash = await sha256Hex(`ADMIN-${user.uid}-${OWNER_EMAIL}`);

  try {
    await setDoc(
      doc(db, 'admins', uid),
      {
        uid,
        email: OWNER_EMAIL,
        displayName: OWNER_NAME,
        role: 'owner',
        adminKeyHash,
        active: true,
        createdByUid: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
      { merge: false },
    ).catch(async () => {
      // If document already exists, update mutable fields respecting rules
      await setDoc(
        doc(db, 'admins', uid),
        {
          displayName: OWNER_NAME,
          role: 'owner',
          adminKeyHash,
          active: true,
          updatedAt: serverTimestamp(),
        },
        { merge: true },
      );
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `admins/${uid}`);
  }

  // Seed license_plans & app_settings
  const plans: Array<{
    planId: LicensePlanType;
    name: string;
    durationDays: number;
    isLifetime: boolean;
    defaultDeviceLimit: number;
  }> = [
    { planId: 'trial', name: 'Trial (3 Days)', durationDays: 3, isLifetime: false, defaultDeviceLimit: 1 },
    { planId: '7d', name: '7 Days', durationDays: 7, isLifetime: false, defaultDeviceLimit: 1 },
    { planId: '30d', name: '30 Days', durationDays: 30, isLifetime: false, defaultDeviceLimit: 2 },
    { planId: '90d', name: '90 Days', durationDays: 90, isLifetime: false, defaultDeviceLimit: 3 },
    { planId: '1y', name: '1 Year', durationDays: 365, isLifetime: false, defaultDeviceLimit: 5 },
    { planId: 'lifetime', name: 'Lifetime', durationDays: 0, isLifetime: true, defaultDeviceLimit: 5 },
    { planId: 'custom', name: 'Custom Duration', durationDays: 30, isLifetime: false, defaultDeviceLimit: 2 },
  ];

  try {
    const batch = writeBatch(db);
    for (const p of plans) {
      batch.set(doc(db, 'license_plans', p.planId), {
        ...p,
        active: true,
        updatedAt: serverTimestamp(),
      });
    }
    batch.set(doc(db, 'app_settings', 'license_policy'), {
      settingId: 'license_policy',
      ownerName: OWNER_NAME,
      ownerEmail: OWNER_EMAIL,
      appCheckEnforced: firebaseRuntimeInfo.appCheckActive,
      allowOfflineGraceHours: 24,
      strictUserBinding: true,
      updatedByUid: uid,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    try {
      localStorage.setItem(bootstrapFlagKey, '1');
    } catch {
      // ignore
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'license_plans|app_settings');
  }
}

export async function syncLicenseRecordToFirestore(
  rec: LicenseRecord,
  isNew = false,
): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return;
  const actorUid = sanitizeId(user.uid);
  const licenseId = sanitizeId(rec.id);

  // Never send plaintext rec.key to Firestore — strictly licenseKeyHash + licenseKeyMasked
  const payloadBase = {
    licenseId,
    licenseKeyHash: rec.licenseKeyHash,
    licenseKeyMasked: rec.licenseKeyMasked,
    keyScope: rec.keyScope || 'user',
    userId: rec.userId ? sanitizeId(rec.userId) : '',
    assignedName: (rec.assignedTo || '').slice(0, 120),
    assignedEmail: (rec.assignedEmail || '').slice(0, 200),
    label: rec.label.slice(0, 120),
    licenseType: rec.plan,
    status: rec.status,
    deviceLimit: Math.max(1, Math.min(100, Number(rec.maxDevices) || 1)),
    activeDeviceCount: Math.max(0, Math.min(100, rec.devices.length)),
    allowedFeatures: rec.permissions,
    activatedAt: rec.activatedAt ? Timestamp.fromDate(new Date(rec.activatedAt)) : null,
    expiresAt: rec.expiresAt ? Timestamp.fromDate(new Date(rec.expiresAt)) : null,
    updatedAt: serverTimestamp(),
  };

  try {
    if (isNew) {
      await setDoc(doc(db, 'licenses', licenseId), {
        ...payloadBase,
        createdByUid: actorUid,
        createdAt: serverTimestamp(),
      });
    } else {
      await setDoc(
        doc(db, 'licenses', licenseId),
        {
          userId: payloadBase.userId,
          assignedName: payloadBase.assignedName,
          assignedEmail: payloadBase.assignedEmail,
          label: payloadBase.label,
          licenseType: payloadBase.licenseType,
          status: payloadBase.status,
          deviceLimit: payloadBase.deviceLimit,
          activeDeviceCount: payloadBase.activeDeviceCount,
          allowedFeatures: payloadBase.allowedFeatures,
          activatedAt: payloadBase.activatedAt,
          expiresAt: payloadBase.expiresAt,
          updatedAt: serverTimestamp(),
        },
        { merge: true },
      );
    }

    // Sync bound user profile if assignedEmail / userId is provided
    if (rec.userId && rec.assignedEmail) {
      const targetUid = sanitizeId(rec.userId);
      await setDoc(
        doc(db, 'users', targetUid),
        {
          uid: targetUid,
          displayName: (rec.assignedTo || rec.assignedEmail).slice(0, 120),
          email: rec.assignedEmail.slice(0, 200),
          activeLicenseId: licenseId,
          status: 'active',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        },
        { merge: true },
      ).catch(() => {
        // Ignore if existing user immutable fields match
      });
    }

    // Sync active devices bound to this license
    for (const dev of rec.devices) {
      const devId = sanitizeId(`${licenseId}_${dev.deviceId}`);
      await setDoc(
        doc(db, 'devices', devId),
        {
          deviceId: devId,
          licenseId,
          userId: rec.userId ? sanitizeId(rec.userId) : sanitizeId(dev.deviceId),
          deviceLabel: dev.deviceLabel.slice(0, 120),
          status: dev.status || 'active',
          activatedAt: serverTimestamp(),
          lastSeenAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        },
        { merge: true },
      ).catch(() => {});
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `licenses/${licenseId}`);
  }
}

export async function syncLogToFirestore(log: LicenseActivityLog): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return;
  const logId = sanitizeId(log.id);
  try {
    await setDoc(doc(db, 'license_logs', logId), {
      logId,
      licenseId: sanitizeId(log.licenseId),
      licenseKeyMasked: log.licenseKeyMasked.slice(0, 64),
      userId: log.userId ? sanitizeId(log.userId) : '',
      ...(log.deviceId ? { deviceId: sanitizeId(log.deviceId) } : {}),
      action: log.action,
      detail: log.detail.slice(0, 300),
      actorUid: sanitizeId(user.uid),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `license_logs/${logId}`);
  }
}

export async function syncOwnerAuditLogToFirestore(entry: {
  id: string;
  action:
    | 'owner_bootstrap'
    | 'owner_login'
    | 'owner_login_blocked'
    | 'owner_email_changed'
    | 'admin_created'
    | 'admin_suspended'
    | 'admin_activated'
    | 'admin_revoked'
    | 'key_rotated'
    | 'update_published'
    | 'update_disabled'
    | 'update_rolled_back';
  targetEmail?: string;
  detail: string;
}): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified || user.email?.toLowerCase() !== OWNER_EMAIL) return;
  const logId = sanitizeId(entry.id);
  try {
    await setDoc(doc(db, 'owner_audit_logs', logId), {
      logId,
      action: entry.action,
      actorUid: sanitizeId(user.uid),
      actorEmail: (user.email || OWNER_EMAIL).slice(0, 200),
      targetEmail: (entry.targetEmail || '').slice(0, 200),
      detail: entry.detail.slice(0, 300),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `owner_audit_logs/${logId}`);
  }
}

export async function deleteLicenseFromFirestore(licenseId: string): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return;
  const safeId = sanitizeId(licenseId);
  try {
    await deleteDoc(doc(db, 'licenses', safeId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `licenses/${safeId}`);
  }
}

export interface FirestoreSyncSnapshot {
  adminsCount: number;
  licensesCount: number;
  usersCount: number;
  devicesCount: number;
  logsCount: number;
  plansCount: number;
  settingsConfigured: boolean;
}

export async function syncAppReleaseToFirestore(
  rel: AppReleaseRecord,
  publicHttpsOrigin?: string,
  isNew = false,
): Promise<{ synced: boolean; reason?: string }> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) {
    return { synced: false, reason: 'Firebase verified Owner/Admin sign-in is required to sync to Firestore.' };
  }

  let resolvedUrl = rel.apkUrl.trim();
  if (resolvedUrl.startsWith('/')) {
    const origin = (publicHttpsOrigin || (typeof window !== 'undefined' ? window.location.origin : '')).replace(/\/+$/, '');
    if (origin.startsWith('https://')) {
      resolvedUrl = `${origin}${resolvedUrl}`;
    }
  }

  if (!resolvedUrl.startsWith('https://')) {
    return {
      synced: false,
      reason: 'Firestore security rules require an https:// APK URL before syncing app_releases.',
    };
  }
  if (!/^[a-f0-9]{64}$/.test(rel.sha256)) {
    return {
      synced: false,
      reason: 'A verified 64-character SHA-256 checksum is required before syncing to Firestore.',
    };
  }

  const releaseId = sanitizeId(rel.id);
  const actorUid = sanitizeId(user.uid);
  const payload = {
    releaseId,
    versionName: rel.versionName.slice(0, 32),
    versionCode: Math.max(1, Math.floor(Number(rel.versionCode) || 1)),
    channel: rel.channel === 'beta' ? 'beta' : 'stable',
    apkUrl: resolvedUrl.slice(0, 500),
    apkSizeBytes: Math.max(1, Math.floor(Number(rel.apkSizeBytes) || 1)),
    sha256: rel.sha256.toLowerCase(),
    signingCertSha256: rel.signingCertSha256.slice(0, 95),
    releaseDate: (rel.releaseDate || new Date().toISOString()).slice(0, 64),
    changelog: rel.changelog.slice(0, 2000),
    minSupportedVersionCode: Math.max(1, Math.min(rel.versionCode, Number(rel.minSupportedVersionCode) || 1)),
    mandatory: Boolean(rel.mandatory),
    status: rel.status,
    isActiveManifest: Boolean(rel.isActiveManifest),
    verified: Boolean(rel.verified),
    createdByUid: actorUid,
    updatedAt: serverTimestamp(),
  };

  try {
    if (isNew) {
      await setDoc(doc(db, 'app_releases', releaseId), {
        ...payload,
        createdAt: serverTimestamp(),
      });
    } else {
      await setDoc(
        doc(db, 'app_releases', releaseId),
        {
          versionName: payload.versionName,
          versionCode: payload.versionCode,
          channel: payload.channel,
          apkUrl: payload.apkUrl,
          apkSizeBytes: payload.apkSizeBytes,
          sha256: payload.sha256,
          signingCertSha256: payload.signingCertSha256,
          releaseDate: payload.releaseDate,
          changelog: payload.changelog,
          minSupportedVersionCode: payload.minSupportedVersionCode,
          mandatory: payload.mandatory,
          status: payload.status,
          isActiveManifest: payload.isActiveManifest,
          verified: payload.verified,
          updatedAt: serverTimestamp(),
        },
        { merge: true },
      ).catch(async () => {
        await setDoc(doc(db, 'app_releases', releaseId), {
          ...payload,
          createdAt: serverTimestamp(),
        });
      });
    }
    return { synced: true };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `app_releases/${releaseId}`);
  }
}

export async function fetchFirestoreAdminSnapshot(): Promise<FirestoreSyncSnapshot | null> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified || user.email?.toLowerCase() !== OWNER_EMAIL) {
    return null;
  }
  if (isFirestoreQuotaCooldownActive()) {
    return null;
  }
  try {
    const [adminsSnap, licSnap, usersSnap, devSnap, logsSnap, plansSnap, settingsSnap] =
      await Promise.all([
        getDocs(query(collection(db, 'admins'), limit(100))),
        getDocs(query(collection(db, 'licenses'), limit(100))),
        getDocs(query(collection(db, 'users'), limit(100))),
        getDocs(query(collection(db, 'devices'), limit(100))),
        getDocs(query(collection(db, 'license_logs'), orderBy('createdAt', 'desc'), limit(50))),
        getDocs(query(collection(db, 'license_plans'), limit(20))),
        getDocs(query(collection(db, 'app_settings'), limit(10))),
      ]);
    return {
      adminsCount: adminsSnap.size,
      licensesCount: licSnap.size,
      usersCount: usersSnap.size,
      devicesCount: devSnap.size,
      logsCount: logsSnap.size,
      plansCount: plansSnap.size,
      settingsConfigured: settingsSnap.size > 0,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'admin_snapshot');
  }
}
