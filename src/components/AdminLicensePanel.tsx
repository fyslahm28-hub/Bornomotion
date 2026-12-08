import React, { useEffect, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  AlertTriangle,
  Check,
  Cloud,
  Copy,
  Download,
  History,
  KeyRound,
  Lock,
  Mail,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import {
  auth,
  firebaseRuntimeInfo,
  OWNER_NAME,
  registerOwnerWithEmailPassword,
  sendVerificationForCurrentUser,
  signInWithEmailPassword,
  signInWithFirebaseGoogle,
  signOutFirebase,
} from '../firebase';
import { getAppCheckHeaders, getLastAppCheckDiagnostic } from '../firebaseAppCheck';
import {
  bootstrapFirebaseOwnerRecords,
  deleteLicenseFromFirestore,
  fetchFirestoreAdminSnapshot,
  syncLicenseRecordToFirestore,
  syncLogToFirestore,
  syncOwnerAuditLogToFirestore,
  type FirestoreSyncSnapshot,
} from '../utils/firebaseLicenseSync';
import type {
  AdminUserRecord,
  FeaturePermissions,
  LicenseActivityLog,
  LicenseKeyScope,
  LicensePlanType,
  LicenseRecord,
  LicenseRenewalRequest,
  OwnerAuditLog,
  UILanguage,
} from '../types/bornomotion';
import { t } from '../i18n/translations';
import { AdminUpdateManager } from './AdminUpdateManager';
import { LegacyLicenseAdmin } from './LegacyLicenseAdmin';
import { resolveApiUrl } from '../utils/androidBridge';
import { copyText } from '../utils/clip';
import {
  loadAdminPlaintextKeys,
  removeAdminPlaintextKey,
  saveAdminPlaintextKeys,
} from '../utils/adminPlaintextKeys';
import { CopyBtn } from './ui/CopyPasteButtons';

export interface VerifiedAdminSession {
  token: string;
  role: 'owner' | 'admin';
  email: string;
}

interface AdminLicensePanelProps {
  lang: UILanguage;
  keyScope?: LicenseKeyScope;
  session?: VerifiedAdminSession | null;
  onSessionChange?: (session: VerifiedAdminSession | null) => void;
}

const DEFAULT_PERMS: FeaturePermissions = {
  aiVideoStudio: true,
  codeImportAutoPreview: true,
  aiAgents: true,
  voiceoverStudio: true,
  animationStudio: true,
  advancedRendering: true,
  exportQuality: true,
  premiumTools: true,
};

const PERMISSION_KEYS: Array<keyof FeaturePermissions> = [
  'aiVideoStudio',
  'codeImportAutoPreview',
  'aiAgents',
  'voiceoverStudio',
  'animationStudio',
  'advancedRendering',
  'exportQuality',
  'premiumTools',
];

interface SetupChecklistItem {
  id: string;
  label: string;
  scope: 'backend' | 'firebase_app_check' | 'ai_runtime';
  requiredForProduction: boolean;
  status: 'configured' | 'setup_pending' | 'invalid';
  detail: string;
}

interface ServerSecurityInfo {
  isProduction: boolean;
  setupStatus?: 'ready' | 'setup_pending';
  adminPasscodeConfigured: boolean;
  adminClaimed: boolean;
  needsInitialClaim: boolean;
  encryptionScheme: string;
  encryptionConfigured: boolean;
  encryptionValid: boolean;
  encryptionFormat: string;
  activeKeyFingerprint: string;
  previousKeysCount: number;
  licenseHmacConfigured?: boolean;
  geminiConfigured?: boolean;
  appUrlConfigured?: boolean;
  productionReady: boolean;
  configErrors: string[];
  setupChecklist?: SetupChecklistItem[];
  firebaseProjectId?: string;
  firestoreDatabaseId?: string;
  appCheckConfigured?: boolean;
  appCheckEnforced?: boolean;
  ownerName?: string;
  ownerEmail?: string;
}

export const AdminLicensePanel: React.FC<AdminLicensePanelProps> = ({ keyScope }) => {
  // Foysal-এর সিদ্ধান্ত: নতুন app-এ ABNG licence-ই প্রধান পথ। বিদ্যমান
  // BMU/BMA server licence code delete না করে dormant রাখা হয়েছে।
  return <LegacyLicenseAdmin keyScope={keyScope} />;
};

const DormantAdminLicensePanel: React.FC<AdminLicensePanelProps> = ({
  lang,
  session,
  onSessionChange,
}) => {
  const copy = t(lang);
  const [localSession, setLocalSession] = useState<VerifiedAdminSession | null>(session || null);
  const activeSession = session !== undefined ? session : localSession;
  const adminToken = activeSession?.token || null;
  const isOwnerSession = activeSession?.role === 'owner';

  const setSessionBoth = (next: VerifiedAdminSession | null) => {
    setLocalSession(next);
    onSessionChange?.(next);
  };

  const [firebaseUser, setFirebaseUser] = useState<User | null>(() => auth.currentUser);
  const [authStatus, setAuthStatus] = useState<{
    envConfigured?: boolean;
    claimed?: boolean;
    needsInitialClaim?: boolean;
    ownerBootstrapped?: boolean;
    setupStatus?: 'ready' | 'setup_pending';
    productionReady?: boolean;
    isProduction?: boolean;
    appCheckConfigured?: boolean;
    appCheckEnforced?: boolean;
    setupChecklist?: SetupChecklistItem[];
    security?: ServerSecurityInfo;
  } | null>(null);

  // Email/Password & Verification states
  const [authMode, setAuthMode] = useState<'signin' | 'register'>('signin');
  const [emailInput, setEmailInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [pendingVerificationUser, setPendingVerificationUser] = useState<User | null>(null);
  const [passcode, setPasscode] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [authNotice, setAuthNotice] = useState<string | null>(null);
  const [authBusy, setAuthBusy] = useState(false);

  const [rotationNotice, setRotationNotice] = useState<string | null>(null);
  const [rotatingKeys, setRotatingKeys] = useState(false);

  // Admin & Firestore state
  const [licenses, setLicenses] = useState<LicenseRecord[]>([]);
  const [admins, setAdmins] = useState<AdminUserRecord[]>([]);
  const [logs, setLogs] = useState<LicenseActivityLog[]>([]);
  const [ownerAuditLogs, setOwnerAuditLogs] = useState<OwnerAuditLog[]>([]);
  const [renewalRequests, setRenewalRequests] = useState<LicenseRenewalRequest[]>([]);
  const [firestoreSnapshot, setFirestoreSnapshot] = useState<FirestoreSyncSnapshot | null>(null);
  const [syncMessage, setSyncMessage] = useState<string | null>(null);
  const [subTab, setSubTab] = useState<'keys' | 'generate' | 'updates' | 'admins' | 'audit' | 'requests' | 'logs'>('keys');

  // Filter & Search
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<
    'all' | 'active' | 'inactive' | 'expired' | 'suspended' | 'revoked'
  >('all');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [editingPermsId, setEditingPermsId] = useState<string | null>(null);
  const [customRenewDaysById, setCustomRenewDaysById] = useState<Record<string, number>>({});

  // Generator Form
  const [genKeyScope, setGenKeyScope] = useState<LicenseKeyScope>('user');
  const [genPlan, setGenPlan] = useState<LicensePlanType>('30d');
  const [genCustomDays, setGenCustomDays] = useState(14);
  const [genCount, setGenCount] = useState(1);
  const [genMaxDevices, setGenMaxDevices] = useState(2);
  const [genLabel, setGenLabel] = useState('');
  const [genUserId, setGenUserId] = useState('');
  const [genAssignee, setGenAssignee] = useState('');
  const [genAssignedEmail, setGenAssignedEmail] = useState('');
  const [genPerms, setGenPerms] = useState<FeaturePermissions>({ ...DEFAULT_PERMS });
  const [genCreatedKeys, setGenCreatedKeys] = useState<
    Array<{ id: string; plaintextKey: string; maskedKey: string; label: string }>
  >([]);
  const [genBusy, setGenBusy] = useState(false);
  // Phone-only copy-anytime: plaintext keys generated on this device are
  // kept in localStorage (see src/utils/adminPlaintextKeys.ts) so the keys
  // list can copy them again any time. Never sent to the server/Firestore.
  const [storedPlaintextKeys, setStoredPlaintextKeys] = useState<Record<string, string>>(() =>
    loadAdminPlaintextKeys(),
  );

  // Add Delegated Admin & Owner Email Change (Owner only)
  const [newAdminUid, setNewAdminUid] = useState('');
  const [newAdminEmail, setNewAdminEmail] = useState('');
  const [newAdminName, setNewAdminName] = useState('');
  const [newOwnerEmail, setNewOwnerEmail] = useState('');
  const [ownerManageMsg, setOwnerManageMsg] = useState<string | null>(null);

  // Fix 10: অ্যাডমিন স্ট্যাটাস ফেচের এরর অবস্থা — সার্ভারে সংযোগ না হলে সাদা
  // স্ক্রিন নয়, লাল বার্তা + কপি + আবার চেষ্টা দেখাবে।
  const [adminStatusError, setAdminStatusError] = useState<string | null>(null);
  const [adminStatusRetry, setAdminStatusRetry] = useState(0);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const url = resolveApiUrl('/api/admin/status');
        const r = await fetch(url);
        const text = await r.text();
        if (cancelled) return;
        if (text.trim().startsWith('<')) {
          setAdminStatusError(
            `অ্যাডমিন সার্ভারে সংযোগ হচ্ছে না — সার্ভার HTML উত্তর দিয়েছে, JSON নয়। ঠিকানা: ${url}`,
          );
          return;
        }
        const d = JSON.parse(text) as typeof authStatus;
        setAuthStatus(d);
        setAdminStatusError(null);
      } catch (err) {
        if (cancelled) return;
        const url = resolveApiUrl('/api/admin/status');
        setAdminStatusError(
          `অ্যাডমিন সার্ভারে সংযোগ হচ্ছে না — ${err instanceof Error ? err.message : 'নেটওয়ার্ক ত্রুটি'}। ঠিকানা: ${url}`,
        );
      }
    })();
    const unsub = onAuthStateChanged(auth, (u) => {
      setFirebaseUser(u);
    });
    return () => {
      cancelled = true;
      unsub();
    };
  }, [adminStatusRetry]);

  useEffect(() => {
    if (adminToken) {
      void fetchAdminData(adminToken, activeSession?.role || 'admin');
    }
  }, [adminToken]);

  const refreshFirestoreSnapshot = async () => {
    try {
      const snap = await fetchFirestoreAdminSnapshot();
      if (snap) setFirestoreSnapshot(snap);
    } catch {
      // Ignore if not signed in via Firebase Auth
    }
  };

  const fetchAdminData = async (token: string, role: 'owner' | 'admin') => {
    const appCheckHeaders = await getAppCheckHeaders();
    const authHeaders = { Authorization: `Bearer ${token}`, ...appCheckHeaders };
    const requests: Array<Promise<Response>> = [
      fetch(resolveApiUrl('/api/admin/licenses'), { headers: authHeaders }),
      fetch(resolveApiUrl('/api/admin/security/status'), { headers: authHeaders }),
    ];
    if (role === 'owner') {
      requests.push(fetch(resolveApiUrl('/api/admin/admins'), { headers: authHeaders }));
      requests.push(fetch(resolveApiUrl('/api/admin/audit-logs'), { headers: authHeaders }));
    }

    const [licRes, secRes, admRes, audRes] = await Promise.all(requests);
    if (licRes.status === 401 || secRes.status === 401) {
      const errSource = licRes.status === 401 ? licRes : secRes;
      const errBody = await errSource.json().catch(() => ({} as { error?: string }));
      const diag = getLastAppCheckDiagnostic();
      const combined = [errBody.error, diag].filter(Boolean).join(' · ');
      if (combined) {
        setAuthError(combined);
      }
      setSessionBoth(null);
      return;
    }
    const data = await licRes.json();
    setLicenses(data.licenses || []);
    setLogs(data.logs || []);
    setRenewalRequests(data.renewalRequests || []);

    if (admRes?.ok) {
      const admData = await admRes.json();
      setAdmins(admData.admins || []);
    }
    if (audRes?.ok) {
      const audData = await audRes.json();
      setOwnerAuditLogs(audData.auditLogs || []);
    }
    if (secRes.ok) {
      const secData = await secRes.json();
      if (secData.security) {
        setAuthStatus((prev) => (prev ? { ...prev, security: secData.security } : prev));
      }
    }
    await refreshFirestoreSnapshot();
  };

  const completeBackendFirebaseVerification = async (user: User) => {
    await user.reload();
    if (!user.emailVerified) {
      setPendingVerificationUser(user);
      setAuthNotice(copy.owner.verificationPendingMsg);
      return;
    }
    const idToken = await user.getIdToken(true);
    const appCheckHeaders = await getAppCheckHeaders();
    const res = await fetch(resolveApiUrl('/api/admin/bootstrap-owner'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...appCheckHeaders },
      body: JSON.stringify({ idToken }),
    });
    const data = await res.json();
    if (!res.ok || !data.token) {
      if (data.security) {
        setAuthStatus((prev) => ({ ...(prev || {}), security: data.security }));
      }
      const diag = res.status === 401 ? getLastAppCheckDiagnostic() : null;
      const msg = [data.error || 'Access denied by backend verification.', diag]
        .filter(Boolean)
        .join(' · ');
      setAuthError(msg);
      return;
    }
    const verified: VerifiedAdminSession = {
      token: data.token,
      role: data.role === 'owner' ? 'owner' : 'admin',
      email: data.email || user.email || '',
    };
    setPendingVerificationUser(null);
    setSessionBoth(verified);
    if (data.status) setAuthStatus(data.status);

    if (verified.role === 'owner') {
      await bootstrapFirebaseOwnerRecords(user).catch(() => {});
      await syncOwnerAuditLogToFirestore({
        id: `olog_${Date.now().toString(36)}`,
        action: 'owner_login',
        targetEmail: verified.email,
        detail: 'Verified Owner authenticated via hidden Owner Portal',
      }).catch(() => {});
      setSyncMessage('Firebase Auth & Owner Security Claims verified.');
    }
    await fetchAdminData(verified.token, verified.role);
  };

  const handleFirebaseGoogleLogin = async () => {
    setAuthError(null);
    setAuthNotice(null);
    setAuthBusy(true);
    try {
      const user = await signInWithFirebaseGoogle();
      await completeBackendFirebaseVerification(user);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Firebase Google Sign-In failed.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleEmailPasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthNotice(null);
    setAuthBusy(true);
    try {
      const user =
        authMode === 'register'
          ? await registerOwnerWithEmailPassword(emailInput.trim(), passwordInput)
          : await signInWithEmailPassword(emailInput.trim(), passwordInput);
      await completeBackendFirebaseVerification(user);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Firebase Email Sign-In failed.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleResendVerification = async () => {
    setAuthError(null);
    setAuthBusy(true);
    try {
      await sendVerificationForCurrentUser();
      setAuthNotice(copy.owner.verificationPendingMsg);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Could not resend verification email.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleCheckVerification = async () => {
    const target = auth.currentUser || pendingVerificationUser;
    if (!target) return;
    setAuthError(null);
    setAuthBusy(true);
    try {
      await completeBackendFirebaseVerification(target);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Verification check failed.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    const endpoint = authStatus?.needsInitialClaim ? '/api/admin/claim' : '/api/admin/login';
    const appCheckHeaders = await getAppCheckHeaders();
    const res = await fetch(resolveApiUrl(endpoint), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...appCheckHeaders },
      body: JSON.stringify({ passcode }),
    });
    const data = await res.json();
    if (!res.ok || !data.token) {
      if (data.security) {
        setAuthStatus((prev) => (prev ? { ...prev, security: data.security } : prev));
      }
      setAuthError(data.error || 'Authentication failed.');
      return;
    }
    const verified: VerifiedAdminSession = {
      token: data.token,
      role: 'owner',
      email: 'owner-session',
    };
    setPasscode('');
    setSessionBoth(verified);
    if (data.status) setAuthStatus(data.status);
    await fetchAdminData(verified.token, 'owner');
  };

  const handleSyncAllToFirestore = async () => {
    if (!firebaseUser || !firebaseUser.emailVerified || !isOwnerSession) {
      setSyncMessage('Sign in via verified Firebase Owner account to sync Firestore.');
      return;
    }
    try {
      await bootstrapFirebaseOwnerRecords(firebaseUser);
      for (const lic of licenses) {
        await syncLicenseRecordToFirestore(lic, true).catch(() => syncLicenseRecordToFirestore(lic, false));
      }
      for (const lg of logs.slice(0, 25)) {
        await syncLogToFirestore(lg).catch(() => {});
      }
      await refreshFirestoreSnapshot();
      setSyncMessage(`Synced ${licenses.length} hashed license(s) to Cloud Firestore.`);
    } catch (err) {
      setSyncMessage(err instanceof Error ? err.message : 'Firestore sync failed.');
    }
  };

  const handleRotateKeys = async () => {
    if (!adminToken || !isOwnerSession) return;
    setRotatingKeys(true);
    setRotationNotice(null);
    try {
      const appCheckHeaders = await getAppCheckHeaders();
      const res = await fetch(resolveApiUrl('/api/admin/security/rotate-keys'), {
        method: 'POST',
        headers: { Authorization: `Bearer ${adminToken}`, ...appCheckHeaders },
      });
      const data = await res.json();
      if (!res.ok) {
        setRotationNotice(data.error || 'Vault re-encryption failed.');
      } else {
        if (data.security) {
          setAuthStatus((prev) => (prev ? { ...prev, security: data.security } : prev));
        }
        setRotationNotice(
          `${data.rotatedCount ?? 0} secret(s) re-encrypted under key ${data.activeFingerprint ?? ''}.`,
        );
        await fetchAdminData(adminToken, 'owner');
      }
    } catch {
      setRotationNotice('Network error while rotating vault keys.');
    } finally {
      setRotatingKeys(false);
    }
  };

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminToken || genBusy) return;
    setGenBusy(true);
    setGenCreatedKeys([]);
    try {
      const appCheckHeaders = await getAppCheckHeaders();
      const res = await fetch(resolveApiUrl('/api/admin/licenses'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
          ...appCheckHeaders,
        },
        body: JSON.stringify({
          count: genCount,
          keyScope: isOwnerSession ? genKeyScope : 'user',
          plan: genPlan,
          customDays: genPlan === 'custom' ? genCustomDays : undefined,
          maxDevices: genMaxDevices,
          label: genLabel,
          userId: genUserId,
          assignedTo: genAssignee,
          assignedEmail: genAssignedEmail,
          permissions: genPerms,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        setLicenses(data.licenses || []);
        setLogs(data.logs || []);
        const created = (data.created || []) as Array<LicenseRecord & { plaintextKey: string }>;
        setGenCreatedKeys(
          created.map((c) => ({
            id: c.id,
            plaintextKey: c.plaintextKey,
            maskedKey: c.licenseKeyMasked,
            label: c.label,
          })),
        );
        // Copy-anytime on this device: keep the plaintext locally. This
        // runs BEFORE the Firestore sync below, and the sync payload is
        // still the destructured hashed record — plaintext never leaves
        // this device.
        setStoredPlaintextKeys(
          saveAdminPlaintextKeys(created.map((c) => ({ id: c.id, plaintextKey: c.plaintextKey }))),
        );
        if (isOwnerSession && firebaseUser?.emailVerified) {
          for (const c of created) {
            const { plaintextKey: _omit, ...hashedRecord } = c;
            void _omit;
            await syncLicenseRecordToFirestore(hashedRecord, true).catch(() => {});
          }
          if (data.logs?.[0]) {
            await syncLogToFirestore(data.logs[0]).catch(() => {});
          }
          await refreshFirestoreSnapshot();
        }
        setSubTab('keys');
      }
    } finally {
      setGenBusy(false);
    }
  };

  const adminAction = async (
    url: string,
    method: 'PUT' | 'POST' | 'DELETE',
    body?: unknown,
    deleteId?: string,
  ) => {
    if (!adminToken) return;
    const appCheckHeaders = await getAppCheckHeaders();
    const res = await fetch(resolveApiUrl(url), {
      method,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
        ...appCheckHeaders,
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (res.ok) {
      const data = await res.json();
      setLicenses(data.licenses || []);
      setLogs(data.logs || []);
      setRenewalRequests(data.renewalRequests || []);

      // Deleted on the server: drop this device's stored plaintext copy
      // too, so a deleted key does not linger on the phone.
      if (method === 'DELETE' && deleteId) {
        setStoredPlaintextKeys(removeAdminPlaintextKey(deleteId));
      }

      if (isOwnerSession && firebaseUser?.emailVerified) {
        if (method === 'DELETE' && deleteId) {
          await deleteLicenseFromFirestore(deleteId).catch(() => {});
        } else if (data.license) {
          await syncLicenseRecordToFirestore(data.license, false).catch(() => {});
        }
        if (data.logs?.[0]) {
          await syncLogToFirestore(data.logs[0]).catch(() => {});
        }
        await refreshFirestoreSnapshot();
      }
    }
  };

  const handleManageDelegatedAdmin = async (payload: {
    uid: string;
    email?: string;
    displayName?: string;
    action: 'approve' | 'activate' | 'suspend' | 'revoke';
  }) => {
    if (!adminToken || !isOwnerSession) return;
    setOwnerManageMsg(null);
    const appCheckHeaders = await getAppCheckHeaders();
    const res = await fetch(resolveApiUrl('/api/admin/admins'), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
        ...appCheckHeaders,
      },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (res.ok) {
      setAdmins(data.admins || []);
      if (data.auditLogs) setOwnerAuditLogs(data.auditLogs);
      setNewAdminUid('');
      setNewAdminEmail('');
      setNewAdminName('');
      setOwnerManageMsg(`Admin ${payload.action} completed.`);
    } else {
      setOwnerManageMsg(data.error || 'Admin management error.');
    }
  };

  const handleChangeOwnerEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminToken || !isOwnerSession) return;
    setOwnerManageMsg(null);
    try {
      const idToken = firebaseUser ? await firebaseUser.getIdToken(true) : undefined;
      const appCheckHeaders = await getAppCheckHeaders();
      const res = await fetch(resolveApiUrl('/api/admin/change-owner-email'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
          ...appCheckHeaders,
        },
        body: JSON.stringify({
          newOwnerEmail: newOwnerEmail.trim(),
          idToken,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setOwnerManageMsg(data.error || 'Failed to update Owner email.');
        return;
      }
      if (data.auditLogs) setOwnerAuditLogs(data.auditLogs);
      setNewOwnerEmail('');
      setOwnerManageMsg(`Owner email updated to ${data.newOwnerEmail}. Re-authenticate with the new verified email.`);
    } catch (err) {
      setOwnerManageMsg(err instanceof Error ? err.message : 'Failed to update Owner email.');
    }
  };

  const handleExportRecords = (format: 'json' | 'csv') => {
    const content =
      format === 'json'
        ? JSON.stringify(licenses, null, 2)
        : [
            'id,licenseKeyMasked,keyScope,label,userId,assignedTo,assignedEmail,plan,status,expiresAt,devicesUsed,maxDevices',
            ...licenses.map((l) =>
              [
                l.id,
                l.licenseKeyMasked,
                l.keyScope || 'user',
                `"${l.label.replace(/"/g, '""')}"`,
                `"${(l.userId || '').replace(/"/g, '""')}"`,
                `"${(l.assignedTo || '').replace(/"/g, '""')}"`,
                `"${(l.assignedEmail || '').replace(/"/g, '""')}"`,
                l.plan,
                l.status,
                l.expiresAt || 'lifetime',
                l.devices.length,
                l.maxDevices,
              ].join(','),
            ),
          ].join('\n');
    const blob = new Blob([content], { type: format === 'json' ? 'application/json' : 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `bornomotion-licenses-hashed.${format}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const sec = authStatus?.security;
  const setupChecklist = sec?.setupChecklist || authStatus?.setupChecklist || [];
  const isProdMode = sec ? sec.isProduction : Boolean(authStatus?.isProduction);
  const isProdReady = sec ? sec.productionReady : Boolean(authStatus?.productionReady);
  const prodBlocked = Boolean(isProdMode && !isProdReady);
  const hasPendingItems = setupChecklist.some((item) => item.status !== 'configured');

  const renderSetupChecklistCard = () => {
    if (setupChecklist.length === 0) return null;
    return (
      <div
        className={`rounded-xl border p-3.5 text-xs space-y-2.5 ${
          prodBlocked
            ? 'bg-red-950/45 border-red-500/40 text-red-100'
            : hasPendingItems
              ? 'bg-[#06140F] border-[#E5B84B]/30 text-[#ECFDF5]'
              : 'bg-[#06140F] border-emerald-500/25 text-[#ECFDF5]'
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 font-semibold">
            {prodBlocked ? (
              <ShieldAlert className="w-4 h-4 text-red-400 shrink-0" />
            ) : hasPendingItems ? (
              <AlertTriangle className="w-4 h-4 text-[#E5B84B] shrink-0" />
            ) : (
              <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
            )}
            <span>
              {prodBlocked
                ? copy.owner.prodErrorTitle
                : hasPendingItems
                  ? copy.owner.previewEnvTitle
                  : copy.owner.setupChecklistTitle}
            </span>
          </div>
          <span
            className={`px-2 py-0.5 rounded text-[10px] font-mono-tabular uppercase ${
              isProdReady
                ? 'bg-emerald-500/20 text-emerald-300'
                : prodBlocked
                  ? 'bg-red-500/20 text-red-200'
                  : 'bg-[#E5B84B]/15 text-[#E5B84B]'
            }`}
          >
            {isProdReady ? copy.owner.statusConfigured : copy.owner.statusSetupPending}
          </span>
        </div>

        <div className="space-y-1.5">
          {setupChecklist.map((item) => {
            const badgeStyle =
              item.status === 'configured'
                ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                : item.status === 'invalid'
                  ? 'bg-red-500/15 text-red-300 border-red-500/35'
                  : prodBlocked && item.requiredForProduction
                    ? 'bg-red-500/20 text-red-200 border-red-500/40'
                    : 'bg-[#E5B84B]/10 text-[#FDE68A] border-[#E5B84B]/30';
            const statusText =
              item.status === 'configured'
                ? copy.owner.statusConfigured
                : item.status === 'invalid'
                  ? copy.owner.statusInvalid
                  : copy.owner.statusSetupPending;

            return (
              <div
                key={item.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-[#0B1F18]/80 border border-emerald-500/10 px-2.5 py-2"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-mono-tabular text-[11px] font-semibold text-[#ECFDF5]">
                      {item.id}
                    </span>
                    <span className="text-[10px] text-[#7FA697]">
                      ({item.requiredForProduction ? copy.owner.requiredProdTag : copy.owner.optionalTag})
                    </span>
                  </div>
                  <p className="text-[11px] text-[#93B8AA] mt-0.5">{item.detail}</p>
                </div>
                <span className={`px-2 py-0.5 rounded border text-[10px] font-semibold shrink-0 ${badgeStyle}`}>
                  {statusText}
                </span>
              </div>
            );
          })}
        </div>

        {hasPendingItems && (
          <p className="text-[11px] text-[#93B8AA] leading-relaxed">{copy.owner.zeroCodeHint}</p>
        )}
      </div>
    );
  };

  if (!adminToken) {
    return (
      <div className="max-w-lg mx-auto py-2 space-y-5">
        <div className="flex items-center gap-2.5 text-[#E5B84B]">
          <Lock className="w-5 h-5 shrink-0" />
          <div>
            <h2 className="text-base font-bold text-[#ECFDF5]">{copy.owner.portalTitle}</h2>
            <p className="text-[11px] text-[#93B8AA]">{copy.owner.portalSubtitle}</p>
          </div>
        </div>

        {/* Fix 10: সার্ভারে সংযোগ না হলে সাদা স্ক্রিন নয় — লাল বার্তা + কপি + আবার চেষ্টা। লগইন ফর্ম সবসময় প্রথমে থাকে। */}
        {adminStatusError && (
          <div className="rounded-xl bg-red-950/40 border border-red-500/35 p-4 space-y-2">
            <div className="flex items-start gap-2 text-xs text-red-200">
              <AlertTriangle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
              <span className="break-words">{adminStatusError}</span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <CopyBtn value={adminStatusError} label="ত্রুটি কপি করুন" />
              <button
                type="button"
                onClick={() => {
                  setAdminStatusError(null);
                  setAdminStatusRetry((v) => v + 1);
                }}
                className="min-h-[40px] px-3.5 rounded-lg bg-red-500/20 border border-red-500/40 text-xs font-semibold text-red-200 cursor-pointer"
              >
                আবার চেষ্টা করুন
              </button>
            </div>
          </div>
        )}

        {/* Firebase Email & Password Sign-In / Owner Account Registration */}
        <div className="rounded-xl bg-[#06140F] border border-emerald-500/20 p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="text-xs text-[#ECFDF5] font-semibold flex items-center gap-1.5">
              <Mail className="w-4 h-4 text-emerald-400" />
              <span>{copy.owner.emailPasswordTitle}</span>
            </div>
            <div className="flex gap-1 text-[11px]">
              <button
                type="button"
                onClick={() => {
                  setAuthMode('signin');
                  setAuthError(null);
                }}
                className={`px-2 py-1 rounded-md cursor-pointer ${
                  authMode === 'signin' ? 'bg-[#102A21] text-emerald-300' : 'text-[#93B8AA]'
                }`}
              >
                {copy.owner.signInEmailBtn}
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthMode('register');
                  setAuthError(null);
                }}
                className={`px-2 py-1 rounded-md cursor-pointer ${
                  authMode === 'register' ? 'bg-[#102A21] text-[#E5B84B]' : 'text-[#93B8AA]'
                }`}
              >
                {copy.owner.createOwnerAccountBtn}
              </button>
            </div>
          </div>

          <form onSubmit={handleEmailPasswordSubmit} className="space-y-2.5">
            <input
              type="email"
              required
              disabled={prodBlocked}
              value={emailInput}
              onChange={(e) => setEmailInput(e.target.value)}
              placeholder={copy.owner.emailLabel}
              className="w-full min-h-[40px] rounded-xl bg-[#0B1F18] border border-emerald-500/20 px-3 text-xs text-[#ECFDF5] focus:border-emerald-400 focus:outline-none disabled:opacity-50"
            />
            <input
              type="password"
              required
              minLength={6}
              disabled={prodBlocked}
              value={passwordInput}
              onChange={(e) => setPasswordInput(e.target.value)}
              placeholder={copy.owner.passwordLabel}
              className="w-full min-h-[40px] rounded-xl bg-[#0B1F18] border border-emerald-500/20 px-3 text-xs text-[#ECFDF5] focus:border-emerald-400 focus:outline-none disabled:opacity-50"
            />
            <button
              type="submit"
              disabled={authBusy || prodBlocked}
              className="w-full min-h-[40px] rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-60 text-[#04120C] font-semibold text-xs cursor-pointer"
            >
              {authMode === 'register' ? copy.owner.createOwnerAccountBtn : copy.owner.signInEmailBtn}
            </button>
          </form>

          {pendingVerificationUser && (
            <div className="rounded-lg bg-[#102A21] border border-[#E5B84B]/30 p-3 text-xs space-y-2">
              <p className="text-[#FDE68A]">{copy.owner.verificationPendingMsg}</p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={authBusy}
                  onClick={handleCheckVerification}
                  className="px-3 py-1.5 rounded-lg bg-emerald-500 text-[#04120C] font-semibold cursor-pointer"
                >
                  {copy.owner.checkVerificationBtn}
                </button>
                <button
                  type="button"
                  disabled={authBusy}
                  onClick={handleResendVerification}
                  className="px-3 py-1.5 rounded-lg bg-[#06140F] text-emerald-300 cursor-pointer"
                >
                  {copy.owner.resendVerificationBtn}
                </button>
              </div>
            </div>
          )}

          <div className="pt-2 border-t border-emerald-500/10">
            <button
              type="button"
              disabled={authBusy || prodBlocked}
              onClick={handleFirebaseGoogleLogin}
              className="w-full min-h-[42px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#102A21] hover:bg-[#16382C] border border-emerald-500/30 disabled:opacity-60 text-emerald-300 font-semibold text-xs cursor-pointer"
            >
              <Cloud className="w-4 h-4" />
              <span>{copy.owner.googleSignInBtn}</span>
            </button>
          </div>

          {authNotice && <p className="text-xs text-emerald-300">{authNotice}</p>}
          {authError && <p className="text-xs text-red-400">{authError}</p>}
        </div>

        {renderSetupChecklistCard()}

        {(Boolean(authStatus?.envConfigured) ||
          setupChecklist.some((i) => i.id === 'BORNO_ADMIN_PASSCODE' && i.status === 'configured') ||
          Boolean(authStatus?.needsInitialClaim)) && (
          <form onSubmit={handleAuthSubmit} className="space-y-3 pt-2 border-t border-emerald-500/10">
            <div className="text-[11px] text-[#93B8AA]">
              {authStatus?.needsInitialClaim
                ? copy.owner.passcodeClaimPrompt
                : copy.owner.passcodeSectionLabel}
            </div>
            <input
              type="password"
              value={passcode}
              onChange={(e) => setPasscode(e.target.value)}
              disabled={prodBlocked}
              placeholder="••••••••"
              className="w-full min-h-[42px] rounded-xl bg-[#06140F] border border-emerald-500/25 px-3.5 text-sm text-[#ECFDF5] disabled:opacity-50"
            />
            <button
              type="submit"
              disabled={prodBlocked}
              className="w-full min-h-[40px] rounded-xl bg-[#E5B84B] hover:bg-[#ecc563] text-[#06140F] font-semibold text-xs cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {authStatus?.needsInitialClaim ? copy.owner.passcodeBtnClaim : copy.owner.passcodeBtnUnlock}
            </button>
          </form>
        )}
      </div>
    );
  }

  const filtered = licenses.filter((l) => {
    if (statusFilter !== 'all' && l.status !== statusFilter) return false;
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      l.licenseKeyMasked.toLowerCase().includes(q) ||
      l.id.toLowerCase().includes(q) ||
      l.label.toLowerCase().includes(q) ||
      (l.userId || '').toLowerCase().includes(q) ||
      (l.assignedTo || '').toLowerCase().includes(q) ||
      (l.assignedEmail || '').toLowerCase().includes(q)
    );
  });

  const pendingReqCount = renewalRequests.filter((r) => r.status === 'pending').length;

  const adminTabs = [
    { id: 'keys' as const, label: `${copy.owner.licensesTab} (${licenses.length})` },
    { id: 'generate' as const, label: copy.owner.generateTab },
    { id: 'updates' as const, label: copy.updates.adminTabTitle },
    ...(isOwnerSession
      ? [
          { id: 'admins' as const, label: `${copy.owner.adminsTab} (${admins.length + 1})` },
          { id: 'audit' as const, label: `${copy.owner.auditTab} (${ownerAuditLogs.length})` },
        ]
      : []),
    { id: 'requests' as const, label: `${copy.owner.requestsTab} (${pendingReqCount})` },
    { id: 'logs' as const, label: `${copy.owner.logsTab} (${logs.length})` },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-5 h-5 text-[#E5B84B]" />
          <div>
            <h2 className="text-base font-bold text-[#ECFDF5]">
              {copy.owner.portalTitle} ({activeSession?.role?.toUpperCase()})
            </h2>
            <p className="text-[11px] text-[#93B8AA] tabular-nums">
              {licenses.filter((l) => l.status === 'active').length} active ·{' '}
              {licenses.filter((l) => l.status === 'inactive').length} inactive ·{' '}
              {licenses.filter((l) => l.status === 'expired').length} expired ·{' '}
              {licenses.filter((l) => l.status === 'suspended' || l.status === 'revoked').length} restricted
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {isOwnerSession && (
            <>
              <button
                type="button"
                onClick={handleSyncAllToFirestore}
                className="min-h-[34px] inline-flex items-center gap-1 px-3 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-xs text-emerald-300 cursor-pointer"
              >
                <Cloud className="w-3.5 h-3.5" /> {copy.owner.syncFirestoreBtn}
              </button>
              <button
                type="button"
                onClick={handleRotateKeys}
                disabled={rotatingKeys}
                className="min-h-[34px] inline-flex items-center gap-1 px-3 rounded-lg bg-[#06140F] border border-[#E5B84B]/30 text-xs text-[#E5B84B] cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${rotatingKeys ? 'animate-spin' : ''}`} />
                {rotatingKeys ? copy.owner.rotatingBtn : copy.owner.rotateVaultBtn}
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() => handleExportRecords('csv')}
            className="min-h-[34px] inline-flex items-center gap-1 px-3 rounded-lg bg-[#06140F] border border-emerald-500/20 text-xs text-[#ECFDF5] cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" /> CSV
          </button>
          <button
            type="button"
            onClick={() => handleExportRecords('json')}
            className="min-h-[34px] inline-flex items-center gap-1 px-3 rounded-lg bg-[#06140F] border border-emerald-500/20 text-xs text-[#ECFDF5] cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" /> JSON
          </button>
          <button
            type="button"
            onClick={() => {
              setSessionBoth(null);
              void signOutFirebase();
            }}
            className="min-h-[34px] px-3 rounded-lg bg-red-950/50 text-xs text-red-300 cursor-pointer"
          >
            {copy.owner.lockAdminBtn}
          </button>
        </div>
      </div>

      {/* Firebase Project & Security Info Banner */}
      <div className="rounded-xl bg-[#06140F] border border-emerald-500/15 p-3 text-xs space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-semibold text-[#ECFDF5]">
            Project: <span className="font-mono-tabular text-emerald-300">{firebaseRuntimeInfo.projectId}</span> ·
            App Check:{' '}
            <span className={firebaseRuntimeInfo.appCheckActive ? 'text-emerald-300' : 'text-[#E5B84B]'}>
              {firebaseRuntimeInfo.appCheckActive ? copy.owner.appCheckActiveLabel : copy.owner.appCheckPendingLabel}
            </span>
          </span>
          <span className="font-mono-tabular text-[11px] text-[#93B8AA]">
            Auth: {firebaseUser?.email || activeSession?.email}
          </span>
        </div>
        {firestoreSnapshot && (
          <div className="text-[11px] font-mono-tabular text-[#93B8AA] flex flex-wrap gap-x-3 gap-y-1">
            <span>Firestore →</span>
            <span>admins: {firestoreSnapshot.adminsCount}</span>
            <span>licenses: {firestoreSnapshot.licensesCount}</span>
            <span>users: {firestoreSnapshot.usersCount}</span>
            <span>devices: {firestoreSnapshot.devicesCount}</span>
            <span>license_logs: {firestoreSnapshot.logsCount}</span>
          </div>
        )}
        {sec && (
          <div className="text-[11px] font-mono-tabular text-[#7FA697]">
            Vault: {sec.encryptionScheme} · Key ID: {sec.activeKeyFingerprint} ({sec.encryptionFormat})
          </div>
        )}
        {hasPendingItems && renderSetupChecklistCard()}
        {syncMessage && <div className="text-[11px] text-emerald-300">{syncMessage}</div>}
        {rotationNotice && <div className="text-[11px] text-emerald-300 font-mono-tabular">{rotationNotice}</div>}
      </div>

      {/* Admin Sub-tabs */}
      <div className="flex flex-wrap gap-1.5 p-1 rounded-xl bg-[#06140F] border border-emerald-500/15">
        {adminTabs.map((tb) => (
          <button
            key={tb.id}
            type="button"
            onClick={() => setSubTab(tb.id)}
            className={`min-h-[36px] px-3.5 rounded-lg text-xs font-medium cursor-pointer ${
              subTab === tb.id ? 'bg-[#102A21] text-[#E5B84B]' : 'text-[#93B8AA] hover:text-[#ECFDF5]'
            }`}
          >
            {tb.label}
          </button>
        ))}
      </div>

      {/* One-time plaintext reveal box — dismissing only hides this box;
          the keys stay saved on this device and remain copyable below. */}
      {genCreatedKeys.length > 0 && (
        <div className="rounded-xl bg-emerald-950/50 border border-emerald-500/35 p-3.5 space-y-2 text-xs">
          <div className="flex items-center justify-between gap-2">
            <div className="font-semibold text-emerald-200">
              +{genCreatedKeys.length} License Key(s)
            </div>
            <button
              type="button"
              onClick={() => setGenCreatedKeys([])}
              className="p-1 rounded-lg text-[#93B8AA] hover:text-[#ECFDF5] cursor-pointer"
              aria-label="বন্ধ করুন"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="text-[#93B8AA]">এই ডিভাইসে সংরক্ষিত — নিচের তালিকা থেকে যেকোনো সময় আবার কপি করা যাবে।</div>
          <div className="space-y-1.5">
            {genCreatedKeys.map((ck) => (
              <div key={ck.id} className="flex items-center justify-between gap-2 bg-[#06140F] rounded-lg px-3 py-2 font-mono-tabular">
                <span className="text-[#ECFDF5]">{ck.plaintextKey}</span>
                <button
                  type="button"
                  onClick={() => {
                    void copyText(ck.plaintextKey).then((ok) => {
                      if (ok) {
                        setCopiedKey(ck.id);
                        setTimeout(() => setCopiedKey(null), 1500);
                      }
                    });
                  }}
                  className="inline-flex items-center gap-1 text-emerald-400 cursor-pointer"
                >
                  {copiedKey === ck.id ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  {copy.common.copy}
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {subTab === 'generate' && (
        <form onSubmit={handleGenerate} className="rounded-xl bg-[#06140F] border border-emerald-500/15 p-4 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs text-[#93B8AA] mb-1">Key Scope</label>
              <select
                value={genKeyScope}
                onChange={(e) => setGenKeyScope(e.target.value as LicenseKeyScope)}
                className="w-full min-h-[38px] rounded-lg bg-[#0B1F18] border border-emerald-500/20 px-3 text-xs text-[#ECFDF5]"
              >
                <option value="user">User License Key (BMU-)</option>
                {isOwnerSession && <option value="admin_grant">Admin Grant Key (BMA-)</option>}
              </select>
            </div>
            <div>
              <label className="block text-xs text-[#93B8AA] mb-1">Plan</label>
              <select
                value={genPlan}
                onChange={(e) => setGenPlan(e.target.value as LicensePlanType)}
                className="w-full min-h-[38px] rounded-lg bg-[#0B1F18] border border-emerald-500/20 px-3 text-xs text-[#ECFDF5]"
              >
                <option value="trial">Trial (3 Days)</option>
                <option value="7d">7 Days</option>
                <option value="30d">30 Days</option>
                <option value="90d">90 Days</option>
                <option value="1y">1 Year</option>
                <option value="lifetime">Lifetime</option>
                <option value="custom">Custom Duration</option>
              </select>
            </div>
            {genPlan === 'custom' && (
              <div>
                <label className="block text-xs text-[#93B8AA] mb-1">Custom Days</label>
                <input
                  type="number"
                  min={1}
                  max={3650}
                  value={genCustomDays}
                  onChange={(e) => setGenCustomDays(Number(e.target.value) || 14)}
                  className="w-full min-h-[38px] rounded-lg bg-[#0B1F18] border border-emerald-500/20 px-3 text-xs text-[#ECFDF5]"
                />
              </div>
            )}
            <div>
              <label className="block text-xs text-[#93B8AA] mb-1">Batch Count (1–50)</label>
              <input
                type="number"
                min={1}
                max={50}
                value={genCount}
                onChange={(e) => setGenCount(Number(e.target.value) || 1)}
                className="w-full min-h-[38px] rounded-lg bg-[#0B1F18] border border-emerald-500/20 px-3 text-xs text-[#ECFDF5]"
              />
            </div>
            <div>
              <label className="block text-xs text-[#93B8AA] mb-1">Device Limit</label>
              <input
                type="number"
                min={1}
                max={50}
                value={genMaxDevices}
                onChange={(e) => setGenMaxDevices(Number(e.target.value) || 2)}
                className="w-full min-h-[38px] rounded-lg bg-[#0B1F18] border border-emerald-500/20 px-3 text-xs text-[#ECFDF5]"
              />
            </div>
            <div>
              <label className="block text-xs text-[#93B8AA] mb-1">Label</label>
              <input
                type="text"
                value={genLabel}
                onChange={(e) => setGenLabel(e.target.value)}
                placeholder="Pro Studio User"
                className="w-full min-h-[38px] rounded-lg bg-[#0B1F18] border border-emerald-500/20 px-3 text-xs text-[#ECFDF5]"
              />
            </div>
            <div>
              <label className="block text-xs text-[#93B8AA] mb-1">Bind User UID</label>
              <input
                type="text"
                value={genUserId}
                onChange={(e) => setGenUserId(e.target.value)}
                placeholder="Optional UID"
                className="w-full min-h-[38px] rounded-lg bg-[#0B1F18] border border-emerald-500/20 px-3 text-xs text-[#ECFDF5]"
              />
            </div>
            <div>
              <label className="block text-xs text-[#93B8AA] mb-1">Assigned Name</label>
              <input
                type="text"
                value={genAssignee}
                onChange={(e) => setGenAssignee(e.target.value)}
                placeholder="Full Name"
                className="w-full min-h-[38px] rounded-lg bg-[#0B1F18] border border-emerald-500/20 px-3 text-xs text-[#ECFDF5]"
              />
            </div>
            <div>
              <label className="block text-xs text-[#93B8AA] mb-1">Assigned Email</label>
              <input
                type="email"
                value={genAssignedEmail}
                onChange={(e) => setGenAssignedEmail(e.target.value)}
                placeholder="user@example.com"
                className="w-full min-h-[38px] rounded-lg bg-[#0B1F18] border border-emerald-500/20 px-3 text-xs text-[#ECFDF5]"
              />
            </div>
          </div>

          <div>
            <div className="text-xs font-semibold text-[#ECFDF5] mb-2">
              {copy.license.permittedModulesTitle}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
              {PERMISSION_KEYS.map((key) => (
                <label
                  key={key}
                  className="flex items-center gap-2 p-2 rounded-lg bg-[#0B1F18] border border-emerald-500/15 text-xs text-[#ECFDF5] cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={genPerms[key]}
                    onChange={(e) => setGenPerms({ ...genPerms, [key]: e.target.checked })}
                    className="accent-emerald-500"
                  />
                  <span>{copy.common.featureLabels[key]}</span>
                </label>
              ))}
            </div>
          </div>

          <button
            type="submit"
            disabled={genBusy}
            className="min-h-[42px] inline-flex items-center gap-2 px-5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-[#04120C] font-semibold text-xs cursor-pointer disabled:opacity-60 disabled:cursor-wait"
          >
            <Plus className="w-4 h-4" />
            {genBusy ? 'তৈরি হচ্ছে…' : `${copy.owner.generateTab} (${genCount})`}
          </button>
        </form>
      )}

      {subTab === 'admins' && isOwnerSession && (
        <div className="space-y-4">
          <div className="rounded-xl bg-[#06140F] border border-[#E5B84B]/25 p-4 text-xs space-y-1.5">
            <div className="flex items-center gap-2 font-semibold text-[#E5B84B]">
              <Users className="w-4 h-4" />
              <span>{OWNER_NAME} (OWNER)</span>
            </div>
            <div className="font-mono-tabular text-emerald-300">
              {sec?.ownerEmail || activeSession?.email}
            </div>
          </div>

          {ownerManageMsg && (
            <div className="rounded-xl bg-[#102A21] border border-emerald-500/25 p-3 text-xs text-emerald-300">
              {ownerManageMsg}
            </div>
          )}

          {/* Add / Approve Delegated Admin */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleManageDelegatedAdmin({
                uid: newAdminUid,
                email: newAdminEmail,
                displayName: newAdminName,
                action: 'approve',
              });
            }}
            className="rounded-xl bg-[#06140F] border border-emerald-500/15 p-4 space-y-3"
          >
            <div className="text-xs font-semibold text-[#ECFDF5]">{copy.owner.addDelegatedAdminTitle}</div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <input
                type="text"
                required
                value={newAdminUid}
                onChange={(e) => setNewAdminUid(e.target.value)}
                placeholder="Firebase Auth UID"
                className="min-h-[38px] rounded-lg bg-[#0B1F18] border border-emerald-500/20 px-3 text-xs text-[#ECFDF5]"
              />
              <input
                type="email"
                required
                value={newAdminEmail}
                onChange={(e) => setNewAdminEmail(e.target.value)}
                placeholder="Verified Email"
                className="min-h-[38px] rounded-lg bg-[#0B1F18] border border-emerald-500/20 px-3 text-xs text-[#ECFDF5]"
              />
              <input
                type="text"
                required
                value={newAdminName}
                onChange={(e) => setNewAdminName(e.target.value)}
                placeholder="Display Name"
                className="min-h-[38px] rounded-lg bg-[#0B1F18] border border-emerald-500/20 px-3 text-xs text-[#ECFDF5]"
              />
            </div>
            <button
              type="submit"
              className="min-h-[38px] px-4 rounded-lg bg-[#E5B84B] text-[#06140F] font-semibold text-xs cursor-pointer"
            >
              {copy.owner.approveAdminBtn}
            </button>
          </form>

          {admins.map((a) => (
            <div
              key={a.uid}
              className="rounded-xl bg-[#06140F] border border-emerald-500/15 p-3 text-xs flex flex-wrap items-center justify-between gap-2"
            >
              <div>
                <div className="font-semibold text-[#ECFDF5]">
                  {a.displayName} ({a.role}) ·{' '}
                  <span className={a.active ? 'text-emerald-400' : 'text-[#E5B84B]'}>
                    {a.active ? 'ACTIVE' : 'SUSPENDED'}
                  </span>
                </div>
                <div className="text-[#93B8AA] font-mono-tabular">
                  {a.email} · UID: {a.uid}
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                {a.active ? (
                  <button
                    type="button"
                    onClick={() => handleManageDelegatedAdmin({ uid: a.uid, action: 'suspend' })}
                    className="px-2.5 py-1 rounded-lg bg-[#102A21] text-[#E5B84B] cursor-pointer"
                  >
                    {copy.owner.suspendAdminBtn}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => handleManageDelegatedAdmin({ uid: a.uid, action: 'activate' })}
                    className="px-2.5 py-1 rounded-lg bg-emerald-500 text-[#04120C] font-semibold cursor-pointer"
                  >
                    {copy.owner.activateAdminBtn}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => handleManageDelegatedAdmin({ uid: a.uid, action: 'revoke' })}
                  className="px-2.5 py-1 rounded-lg bg-red-950/60 text-red-300 cursor-pointer"
                >
                  {copy.owner.revokeAdminBtn}
                </button>
              </div>
            </div>
          ))}

          {/* Secure Owner Email Change */}
          <form
            onSubmit={handleChangeOwnerEmail}
            className="rounded-xl bg-[#06140F] border border-[#E5B84B]/20 p-4 space-y-3"
          >
            <div className="text-xs font-semibold text-[#E5B84B]">{copy.owner.changeOwnerEmailTitle}</div>
            <div className="flex flex-wrap gap-2">
              <input
                type="email"
                required
                value={newOwnerEmail}
                onChange={(e) => setNewOwnerEmail(e.target.value)}
                placeholder={copy.owner.newOwnerEmailPlaceholder}
                className="flex-1 min-w-[220px] min-h-[38px] rounded-lg bg-[#0B1F18] border border-emerald-500/20 px-3 text-xs text-[#ECFDF5]"
              />
              <button
                type="submit"
                className="min-h-[38px] px-4 rounded-lg bg-[#102A21] border border-[#E5B84B]/30 text-[#E5B84B] font-semibold text-xs cursor-pointer"
              >
                {copy.owner.changeOwnerEmailBtn}
              </button>
            </div>
          </form>
        </div>
      )}

      {subTab === 'audit' && isOwnerSession && (
        <div className="space-y-2 max-h-80 overflow-y-auto">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#E5B84B] mb-1">
            <History className="w-4 h-4" />
            <span>{copy.owner.ownerAuditTitle}</span>
          </div>
          {ownerAuditLogs.length === 0 ? (
            <div className="p-6 text-center text-xs text-[#93B8AA] rounded-xl bg-[#06140F]">
              {copy.owner.noAuditLogs}
            </div>
          ) : (
            ownerAuditLogs.map((entry) => (
              <div
                key={entry.id}
                className="p-2.5 rounded-lg bg-[#06140F] border border-emerald-500/10 text-xs flex flex-wrap justify-between gap-2"
              >
                <div>
                  <span className="font-semibold text-[#E5B84B] uppercase">{entry.event}</span>{' '}
                  <span className="font-mono-tabular text-emerald-300">{entry.actorEmail}</span> —{' '}
                  <span className="text-[#ECFDF5]">{entry.detail}</span>
                </div>
                <span className="text-[11px] font-mono-tabular text-[#63887A]">
                  {new Date(entry.timestamp).toLocaleString()}
                </span>
              </div>
            ))
          )}
        </div>
      )}

      {subTab === 'keys' && (
        <div className="space-y-3">
          <div className="flex flex-col sm:flex-row gap-2">
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 text-[#7FA697] absolute start-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="ID, masked key, user, email..."
                className="w-full min-h-[38px] rounded-xl bg-[#06140F] border border-emerald-500/20 ps-8 pe-3 text-xs text-[#ECFDF5]"
              />
            </div>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
              className="min-h-[38px] rounded-xl bg-[#06140F] border border-emerald-500/20 px-3 text-xs text-[#ECFDF5]"
            >
              <option value="all">All</option>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
              <option value="expired">Expired</option>
              <option value="suspended">Suspended</option>
              <option value="revoked">Revoked</option>
            </select>
          </div>

          {filtered.length === 0 ? (
            <div className="p-6 text-center text-xs text-[#93B8AA] rounded-xl bg-[#06140F]">
              No license keys generated yet.
            </div>
          ) : (
            <div className="space-y-2.5">
              {filtered.map((lic) => (
                <div
                  key={lic.id}
                  className="rounded-xl bg-[#06140F] border border-emerald-500/15 p-3.5 space-y-2.5 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <KeyRound className="w-3.5 h-3.5 text-[#E5B84B]" />
                      <span className="font-mono-tabular font-semibold text-[#ECFDF5]">
                        {lic.licenseKeyMasked}
                      </span>
                      {storedPlaintextKeys[lic.id] ? (
                        <button
                          type="button"
                          onClick={() => {
                            void copyText(storedPlaintextKeys[lic.id]).then((ok) => {
                              if (ok) {
                                setCopiedKey(lic.id);
                                setTimeout(() => setCopiedKey(null), 1500);
                              }
                            });
                          }}
                          className="inline-flex items-center gap-1 text-emerald-400 cursor-pointer"
                        >
                          {copiedKey === lic.id ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                          {copy.common.copy}
                        </button>
                      ) : null}
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#102A21] text-emerald-300 uppercase">
                        {lic.keyScope === 'admin_grant' ? 'Admin Grant' : 'User Key'}
                      </span>
                      <span className="text-[10px] font-mono-tabular text-[#63887A]">ID: {lic.id}</span>
                    </div>
                    <span
                      className={`font-semibold uppercase text-[11px] ${
                        lic.status === 'active'
                          ? 'text-emerald-400'
                          : lic.status === 'suspended' || lic.status === 'inactive'
                            ? 'text-[#E5B84B]'
                            : 'text-red-400'
                      }`}
                    >
                      {lic.status}
                    </span>
                  </div>

                  <div className="text-[#93B8AA] font-mono-tabular flex flex-wrap gap-x-3 gap-y-1">
                    <span>{lic.label}</span>
                    {lic.assignedTo && <span>{lic.assignedTo}</span>}
                    {lic.assignedEmail && <span>{lic.assignedEmail}</span>}
                    <span>{lic.plan}</span>
                    <span>
                      {lic.expiresAt ? new Date(lic.expiresAt).toLocaleDateString() : copy.common.lifetime}
                    </span>
                    <span>
                      {lic.devices.length}/{lic.maxDevices}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 pt-1">
                    {lic.status === 'active' ? (
                      <>
                        <button
                          type="button"
                          onClick={() => adminAction(`/api/admin/licenses/${lic.id}`, 'PUT', { status: 'inactive' })}
                          className="px-2.5 py-1 rounded-lg bg-[#102A21] text-[#ECFDF5] cursor-pointer"
                        >
                          Deactivate
                        </button>
                        <button
                          type="button"
                          onClick={() => adminAction(`/api/admin/licenses/${lic.id}`, 'PUT', { status: 'suspended' })}
                          className="px-2.5 py-1 rounded-lg bg-[#102A21] text-[#E5B84B] cursor-pointer"
                        >
                          Suspend
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => adminAction(`/api/admin/licenses/${lic.id}`, 'PUT', { status: 'active' })}
                        className="px-2.5 py-1 rounded-lg bg-emerald-500 text-[#04120C] font-semibold cursor-pointer"
                      >
                        Activate
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => adminAction(`/api/admin/licenses/${lic.id}`, 'PUT', { status: 'revoked' })}
                      className="px-2.5 py-1 rounded-lg bg-red-950/60 text-red-300 cursor-pointer"
                    >
                      Revoke
                    </button>
                    <button
                      type="button"
                      onClick={() => adminAction(`/api/admin/licenses/${lic.id}/renew`, 'POST', { plan: '30d' })}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#102A21] text-emerald-300 cursor-pointer"
                    >
                      <RefreshCw className="w-3 h-3" /> +30d
                    </button>
                    <input
                      type="number"
                      min={1}
                      max={3650}
                      value={customRenewDaysById[lic.id] ?? 30}
                      onChange={(e) =>
                        setCustomRenewDaysById((m) => ({ ...m, [lic.id]: Number(e.target.value) || 30 }))
                      }
                      className="w-16 px-2 py-1 rounded-lg bg-[#0B1F18] border border-emerald-500/20 text-[#ECFDF5]"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        adminAction(`/api/admin/licenses/${lic.id}/renew`, 'POST', {
                          plan: 'custom',
                          customDays: customRenewDaysById[lic.id] ?? 30,
                        })
                      }
                      className="px-2.5 py-1 rounded-lg bg-[#102A21] text-emerald-300 cursor-pointer"
                    >
                      +Days
                    </button>
                    <button
                      type="button"
                      onClick={() => adminAction(`/api/admin/licenses/${lic.id}/reset-devices`, 'POST')}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#102A21] text-[#ECFDF5] cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" /> Reset Devices
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingPermsId(editingPermsId === lic.id ? null : lic.id)}
                      className="px-2.5 py-1 rounded-lg bg-[#102A21] text-[#93B8AA] cursor-pointer"
                    >
                      Permissions
                    </button>
                    <button
                      type="button"
                      onClick={() => adminAction(`/api/admin/licenses/${lic.id}`, 'DELETE', undefined, lic.id)}
                      className="p-1.5 rounded-lg text-[#93B8AA] hover:text-red-400 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {editingPermsId === lic.id && (
                    <div className="pt-2.5 border-t border-emerald-500/10 space-y-2.5">
                      <label className="text-[11px] text-[#93B8AA]">
                        Device Limit:
                        <input
                          type="number"
                          min={1}
                          max={100}
                          value={lic.maxDevices}
                          onChange={(e) =>
                            adminAction(`/api/admin/licenses/${lic.id}`, 'PUT', {
                              maxDevices: Number(e.target.value) || 1,
                            })
                          }
                          className="ms-2 w-16 px-2 py-1 rounded bg-[#0B1F18] border border-emerald-500/20 text-[#ECFDF5]"
                        />
                      </label>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                        {PERMISSION_KEYS.map((key) => (
                          <label key={key} className="flex items-center gap-1.5 text-[11px] text-[#ECFDF5] cursor-pointer">
                            <input
                              type="checkbox"
                              checked={lic.permissions[key]}
                              onChange={(e) =>
                                adminAction(`/api/admin/licenses/${lic.id}`, 'PUT', {
                                  permissions: { ...lic.permissions, [key]: e.target.checked },
                                })
                              }
                              className="accent-emerald-500"
                            />
                            <span>{copy.common.featureLabels[key]}</span>
                          </label>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {subTab === 'requests' && (
        <div className="space-y-2.5">
          {renewalRequests.length === 0 ? (
            <div className="p-6 text-center text-xs text-[#93B8AA] rounded-xl bg-[#06140F]">
              No renewal requests yet.
            </div>
          ) : (
            renewalRequests.map((req) => (
              <div
                key={req.id}
                className="rounded-xl bg-[#06140F] border border-emerald-500/15 p-3.5 text-xs flex flex-wrap justify-between gap-3"
              >
                <div>
                  <div className="font-mono-tabular font-semibold text-[#ECFDF5]">
                    {req.licenseKeyMasked} · {req.requestedPlan} ·{' '}
                    <span className="text-[#E5B84B]">{req.status}</span>
                  </div>
                  <div className="text-[#93B8AA] mt-0.5">{req.message}</div>
                </div>
                {req.status === 'pending' && (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        const match = licenses.find(
                          (l) => l.id === req.licenseId || l.licenseKeyMasked === req.licenseKeyMasked,
                        );
                        if (match) {
                          adminAction(`/api/admin/licenses/${match.id}/renew`, 'POST', { plan: req.requestedPlan });
                        } else {
                          adminAction(`/api/admin/renewal-requests/${req.id}`, 'PUT', { status: 'approved' });
                        }
                      }}
                      className="px-3 py-1.5 rounded-lg bg-emerald-500 text-[#04120C] font-semibold cursor-pointer"
                    >
                      {copy.owner.approveAdminBtn}
                    </button>
                    <button
                      type="button"
                      onClick={() => adminAction(`/api/admin/renewal-requests/${req.id}`, 'PUT', { status: 'dismissed' })}
                      className="px-3 py-1.5 rounded-lg bg-[#102A21] text-[#93B8AA] cursor-pointer"
                    >
                      {copy.common.cancel}
                    </button>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {subTab === 'updates' && adminToken && (
        <AdminUpdateManager
          lang={lang}
          adminToken={adminToken}
          firebaseVerified={Boolean(firebaseUser?.emailVerified)}
        />
      )}

      {subTab === 'logs' && (
        <div className="space-y-1.5 max-h-72 overflow-y-auto">
          {logs.map((lg) => (
            <div
              key={lg.id}
              className="p-2.5 rounded-lg bg-[#06140F] border border-emerald-500/10 text-xs flex flex-wrap justify-between gap-2"
            >
              <div>
                <span className="font-semibold text-[#E5B84B] uppercase">{lg.action}</span>{' '}
                <span className="font-mono-tabular text-[#ECFDF5]">{lg.licenseKeyMasked}</span> —{' '}
                <span className="text-[#93B8AA]">{lg.detail}</span>
              </div>
              <span className="text-[11px] font-mono-tabular text-[#63887A]">
                {new Date(lg.timestamp).toLocaleString()}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
