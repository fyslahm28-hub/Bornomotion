import React, { useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  type Timestamp,
} from 'firebase/firestore';
import { Copy, KeyRound, Loader2, Lock, ShieldCheck } from 'lucide-react';
import {
  auth,
  db,
  isFirestoreQuotaCooldownActive,
  isFirestoreQuotaExceededError,
  markFirestoreQuotaCooldown,
  OWNER_EMAIL,
  signInWithEmailPassword,
  signInWithFirebaseGoogle,
  signOutFirebase,
} from '../firebase';
import {
  formatLegacyLicenseKey,
  generateLegacyLicenseKey,
  LEGACY_LICENSE_COLLECTION,
  legacyFirebase,
  legacyAdminCreateData,
  maskLegacyLicenseKey,
  sha256Hex,
  summarizeLegacyLicenses,
  type LegacyLicenseRecord,
} from '../utils/legacyLicense';
import { copyText } from '../utils/clip';

function dateText(value: unknown): string {
  const timestamp = value as Timestamp | undefined;
  return timestamp?.toDate ? timestamp.toDate().toLocaleString('bn-BD') : '';
}

export const LegacyLicenseAdmin: React.FC<{ keyScope?: 'user' | 'admin_grant' }> = ({ keyScope }) => {
  const hasAdminKey = keyScope === 'admin_grant';
  const [user, setUser] = useState<User | null>(() => auth.currentUser);
  const [email, setEmail] = useState(OWNER_EMAIL);
  const [password, setPassword] = useState('');
  const [records, setRecords] = useState<LegacyLicenseRecord[]>([]);
  const [customer, setCustomer] = useState('');
  const [count, setCount] = useState(1);
  const [newKeyScope, setNewKeyScope] = useState<'user' | 'admin_grant'>('user');
  const [adminDb, setAdminDb] = useState(db);
  const [adminUid, setAdminUid] = useState<string | null>(null);
  const [newKeys, setNewKeys] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const isOwner = Boolean(
    user && !user.isAnonymous && user.emailVerified && user.email === OWNER_EMAIL,
  );
  const canAdmin = isOwner || hasAdminKey;
  const totals = useMemo(() => summarizeLegacyLicenses(records), [records]);

  useEffect(() => onAuthStateChanged(auth, setUser), []);

  useEffect(() => {
    if (!hasAdminKey) return;
    let alive = true;
    void legacyFirebase().then(async ({ auth: legacyAuth, authMod, db: legacyDb }) => {
      await legacyAuth.authStateReady();
      if (!legacyAuth.currentUser) await authMod.signInAnonymously(legacyAuth);
      if (!alive) return;
      setAdminDb(legacyDb);
      setAdminUid(legacyAuth.currentUser?.uid ?? null);
    }).catch(() => setError('Admin key যাচাই করা যায়নি।'));
    return () => { alive = false; };
  }, [hasAdminKey]);

  useEffect(() => {
    if (!canAdmin || (hasAdminKey && !adminUid)) {
      setRecords([]);
      return;
    }
    if (isFirestoreQuotaCooldownActive()) {
      setError('Firestore দৈনিক ফ্রি কোটা পূর্ণ হয়েছে (রাত ১২টা Pacific Time-এ রিসেট হবে)।');
      return;
    }
    const q = query(collection(adminDb, LEGACY_LICENSE_COLLECTION), orderBy('createdAt', 'desc'), limit(100));
    return onSnapshot(
      q,
      (snap) =>
        setRecords(
          snap.docs.map((item) => ({ id: item.id, ...(item.data() as Omit<LegacyLicenseRecord, 'id'>) })),
        ),
      (err) => {
        if (isFirestoreQuotaExceededError(err)) {
          markFirestoreQuotaCooldown(adminDb);
          setError('Firestore দৈনিক ফ্রি কোটা পূর্ণ হয়েছে (রাত ১২টা Pacific Time-এ রিসেট হবে)।');
        } else {
          setError('তালিকা আনা যায়নি। Firestore rules ও owner sign-in যাচাই করুন।');
        }
      },
    );
  }, [canAdmin, hasAdminKey, adminUid, adminDb]);

  const signIn = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const signedIn = await signInWithEmailPassword(email.trim(), password);
      if (signedIn.email !== OWNER_EMAIL || !signedIn.emailVerified) {
        setError('শুধু verified owner অ্যাকাউন্ট দিয়ে ABNG admin খুলবে।');
      }
      setPassword('');
    } catch {
      setError('ইমেইল বা পাসওয়ার্ড ঠিক নয়।');
    } finally {
      setBusy(false);
    }
  };

  const signInGoogle = async () => {
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const signedIn = await signInWithFirebaseGoogle();
      if (signedIn.email !== OWNER_EMAIL || !signedIn.emailVerified) {
        setError('শুধু verified owner অ্যাকাউন্ট দিয়ে ABNG admin খুলবে।');
      }
    } catch {
      setError('Google সাইন ইন হয়নি। আবার চেষ্টা করুন।');
    } finally {
      setBusy(false);
    }
  };

  const createKeys = async () => {
    const actorUid = hasAdminKey ? adminUid : user?.uid;
    if (!actorUid || !canAdmin) return;
    setBusy(true);
    setError(null);
    setMessage(null);
    const made: string[] = [];
    try {
      for (let i = 0; i < count; i += 1) {
        const key = generateLegacyLicenseKey();
        const hash = await sha256Hex(key);
        await setDoc(doc(adminDb, LEGACY_LICENSE_COLLECTION, hash), {
          ...legacyAdminCreateData(customer, key.slice(-4), actorUid, newKeyScope),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        made.push(formatLegacyLicenseKey(key));
      }
      setNewKeys(made);
      setMessage(`${count}টি key তৈরি হয়েছে। এখনই কপি বা screenshot করে রাখুন।`);
    } catch {
      if (made.length) setNewKeys(made);
      setError(made.length ? 'কিছু key তৈরি হয়েছে, বাকিগুলো হয়নি।' : 'key তৈরি হয়নি। Firestore rules যাচাই করুন।');
    } finally {
      setBusy(false);
    }
  };

  const action = async (record: LegacyLicenseRecord, kind: 'toggle' | 'reset' | 'delete') => {
    if (kind === 'delete' && confirmDeleteId !== record.id) {
      setConfirmDeleteId(record.id);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const ref = doc(adminDb, LEGACY_LICENSE_COLLECTION, record.id);
      if (kind === 'toggle') {
        await updateDoc(ref, {
          status: record.status === 'active' ? 'cancelled' : 'active',
          updatedAt: serverTimestamp(),
        });
      } else if (kind === 'reset') {
        await updateDoc(ref, {
          uid: null,
          deviceName: null,
          boundAt: null,
          lastSeenAt: null,
          updatedAt: serverTimestamp(),
        });
      } else {
        await deleteDoc(ref);
        setConfirmDeleteId(null);
      }
    } catch {
      setError('কাজটি হয়নি, আবার চেষ্টা করুন।');
    } finally {
      setBusy(false);
    }
  };

  if (!canAdmin) {
    return (
      <section className="max-w-lg mx-auto space-y-4" aria-label="ABNG licence admin">
        <div className="flex items-center gap-2.5 text-[#E5B84B]">
          <Lock className="w-5 h-5" />
          <div>
            <h2 className="text-base font-bold text-[#ECFDF5]">ABNG Licence Admin</h2>
            <p className="text-[11px] text-[#93B8AA]">আগের BornoMotion-এর মতো key ব্যবস্থা</p>
          </div>
        </div>
        <form onSubmit={signIn} className="rounded-xl bg-[#06140F] border border-emerald-500/20 p-4 space-y-3">
          <label className="block text-xs text-[#93B8AA]">
            Owner ইমেইল
            <input
              type="email"
              required
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              className="mt-1 w-full min-h-[42px] rounded-xl bg-[#0B1F18] border border-emerald-500/20 px-3 text-sm text-[#ECFDF5]"
            />
          </label>
          <label className="block text-xs text-[#93B8AA]">
            পাসওয়ার্ড
            <input
              type="password"
              required
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className="mt-1 w-full min-h-[42px] rounded-xl bg-[#0B1F18] border border-emerald-500/20 px-3 text-sm text-[#ECFDF5]"
            />
          </label>
          <button
            type="submit"
            disabled={busy}
            className="w-full min-h-[42px] rounded-xl bg-[#E5B84B] text-[#06140F] font-semibold text-sm disabled:opacity-50"
          >
            {busy ? 'সাইন ইন হচ্ছে…' : 'সাইন ইন'}
          </button>
          {error && <p className="text-xs text-red-300">{error}</p>}
          <button
            type="button"
            disabled={busy}
            onClick={() => void signInGoogle()}
            className="w-full min-h-[42px] rounded-xl border border-emerald-500/30 text-[#ECFDF5] font-semibold text-sm disabled:opacity-50"
          >
            Google দিয়ে owner সাইন ইন
          </button>
        </form>
      </section>
    );
  }

  return (
    <section className="space-y-4" aria-label="ABNG licence admin">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <ShieldCheck className="w-5 h-5 text-[#E5B84B]" />
          <div>
            <h2 className="text-base font-bold text-[#ECFDF5]">ABNG Licence Admin</h2>
            <p className="text-[11px] text-[#93B8AA]">
              মোট {totals.total}টি key · ব্যবহার হচ্ছে {totals.used}টি · বাতিল {totals.cancelled}টি
            </p>
          </div>
        </div>
        {isOwner && (
          <button
            type="button"
            onClick={() => void signOutFirebase()}
            className="min-h-[36px] px-3 rounded-lg bg-red-950/50 text-xs text-red-300"
          >
            সাইন আউট
          </button>
        )}
      </div>

      <div className="rounded-xl bg-[#06140F] border border-emerald-500/20 p-4 space-y-3">
        <div className="grid sm:grid-cols-[1fr_140px] gap-3">
          <label className="block text-xs text-[#93B8AA]">
            কাস্টমারের নাম
            <input
              value={customer}
              onChange={(event) => setCustomer(event.target.value)}
              className="mt-1 w-full min-h-[42px] rounded-xl bg-[#0B1F18] border border-emerald-500/20 px-3 text-sm text-[#ECFDF5]"
            />
          </label>
          <label className="block text-xs text-[#93B8AA]">
            কয়টি key
            <select
              value={count}
              onChange={(event) => setCount(Number(event.target.value))}
              className="mt-1 w-full min-h-[42px] rounded-xl bg-[#0B1F18] border border-emerald-500/20 px-3 text-sm text-[#ECFDF5]"
            >
              {[1, 5, 10, 20].map((value) => (
                <option key={value} value={value}>{value}</option>
              ))}
            </select>
          </label>
          <label className="block text-xs text-[#93B8AA]">
            key-এর ধরন
            <select
              value={newKeyScope}
              onChange={(event) => setNewKeyScope(event.target.value as 'user' | 'admin_grant')}
              className="mt-1 w-full min-h-[42px] rounded-xl bg-[#0B1F18] border border-emerald-500/20 px-3 text-sm text-[#ECFDF5]"
            >
              <option value="user">সাধারণ user key</option>
              <option value="admin_grant">Admin key</option>
            </select>
          </label>
        </div>
        <button
          type="button"
          disabled={busy}
          onClick={() => void createKeys()}
          className="min-h-[42px] inline-flex items-center gap-2 px-4 rounded-xl bg-emerald-500 text-[#04120C] font-semibold text-sm disabled:opacity-50"
        >
          {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <KeyRound className="w-4 h-4" />}
          নতুন key বানান
        </button>
        {newKeys.length > 0 && (
          <div className="space-y-2">
            <label className="block text-xs text-[#FDE68A]">
              নতুন key — এখনই কপি বা screenshot করুন, পরে পুরো key আর দেখা যাবে না
              <textarea
                readOnly
                rows={Math.min(6, newKeys.length)}
                value={newKeys.join('\n')}
                className="mt-1 w-full rounded-xl bg-[#0B1F18] border border-[#E5B84B]/35 p-3 text-sm font-mono-tabular text-[#ECFDF5]"
              />
            </label>
            <button
              type="button"
              onClick={() => {
                void copyText(newKeys.join('\n')).then((ok) => {
                  setMessage(ok ? 'কপি হয়েছে' : 'কপি করা গেল না');
                });
              }}
              className="min-h-[36px] inline-flex items-center gap-1.5 px-3 rounded-lg bg-[#102A21] text-xs text-emerald-300"
            >
              <Copy className="w-3.5 h-3.5" /> কপি
            </button>
          </div>
        )}
        {message && <p className="text-xs text-emerald-300">{message}</p>}
        {error && <p className="text-xs text-red-300">{error}</p>}
      </div>

      <div className="rounded-xl bg-[#06140F] border border-emerald-500/20 p-4">
        <h3 className="text-sm font-bold text-[#ECFDF5] mb-2">key তালিকা</h3>
        {records.length === 0 ? (
          <p className="text-xs text-[#93B8AA]">এখনো কোনো key নেই।</p>
        ) : (
          <div className="divide-y divide-emerald-500/10">
            {records.map((record) => {
              const active = record.status === 'active';
              const bound = dateText(record.boundAt);
              const created = dateText(record.createdAt);
              return (
                <article key={record.id} className="py-3 space-y-1.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <strong className="text-sm text-[#ECFDF5] break-words">{record.label || '(নামহীন)'}</strong>
                    <span className={`text-[11px] px-2 py-0.5 rounded-full border ${active ? 'text-emerald-300 border-emerald-500/40' : 'text-red-300 border-red-500/40'}`}>
                      {active ? 'সক্রিয়' : 'বাতিল'}
                    </span>
                    <span className="text-[11px] px-2 py-0.5 rounded-full border text-[#E5B84B] border-[#E5B84B]/40">
                      {record.keyScope === 'admin_grant' ? 'Admin key' : 'User key'}
                    </span>
                  </div>
                  <p className="text-xs font-mono-tabular text-[#93B8AA]">{maskLegacyLicenseKey(record.hint)}</p>
                  <p className="text-xs text-[#93B8AA] break-words">
                    {record.uid ? `ডিভাইস: ${record.deviceName || 'অজানা'}${bound ? ` · ${bound}` : ''}` : 'এখনো ব্যবহার হয়নি'}
                    {created ? ` · তৈরি: ${created}` : ''}
                  </p>
                  <div className="flex flex-wrap gap-2 pt-1">
                    <button type="button" disabled={busy} onClick={() => void action(record, 'toggle')} className="min-h-[36px] px-3 rounded-lg bg-[#102A21] text-xs text-[#ECFDF5] disabled:opacity-50">
                      {active ? 'বাতিল করুন' : 'আবার চালু করুন'}
                    </button>
                    {record.uid && (
                      <button type="button" disabled={busy} onClick={() => void action(record, 'reset')} className="min-h-[36px] px-3 rounded-lg bg-[#102A21] text-xs text-[#ECFDF5] disabled:opacity-50">
                        ডিভাইস রিসেট
                      </button>
                    )}
                    <button type="button" disabled={busy} onClick={() => void action(record, 'delete')} className="min-h-[36px] px-3 rounded-lg bg-red-950/50 text-xs text-red-300 disabled:opacity-50">
                      {confirmDeleteId === record.id ? 'নিশ্চিত? আবার চাপুন' : 'মুছুন'}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
};
