import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Cloud,
  FileUp,
  Loader2,
  Plus,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Upload,
} from 'lucide-react';
import type { AppReleaseRecord, UILanguage, UpdateChannel } from '../types/bornomotion';
import { t } from '../i18n/translations';
import { formatBytes, getUpdateSnapshot } from '../utils/updateClient';
import { syncAppReleaseToFirestore } from '../utils/firebaseLicenseSync';
import { getAppCheckHeaders } from '../firebaseAppCheck';
import { resolveApiUrl } from '../utils/androidBridge';
import { SelectDropdown } from './ui/SelectDropdown';

interface AdminUpdateManagerProps {
  lang: UILanguage;
  adminToken: string;
  firebaseVerified: boolean;
}

export const AdminUpdateManager: React.FC<AdminUpdateManagerProps> = ({
  lang,
  adminToken,
  firebaseVerified,
}) => {
  const copy = t(lang);
  const [releases, setReleases] = useState<AppReleaseRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // New Release Form
  const [versionName, setVersionName] = useState('18.1.0');
  const [versionCode, setVersionCode] = useState(19);
  const [channel, setChannel] = useState<UpdateChannel>('stable');
  const [minSupportedVersionCode, setMinSupportedVersionCode] = useState(18);
  const [mandatory, setMandatory] = useState(false);
  const [signingCertSha256, setSigningCertSha256] = useState(
    () => getUpdateSnapshot().environment.signingCertSha256 || '',
  );
  const [changelog, setChangelog] = useState('');
  const [externalApkUrl, setExternalApkUrl] = useState('');
  const [externalApkSizeBytes, setExternalApkSizeBytes] = useState(0);
  const [externalSha256, setExternalSha256] = useState('');
  const [apkFile, setApkFile] = useState<File | null>(null);

  const loadReleases = async () => {
    setLoading(true);
    try {
      const appCheckHeaders = await getAppCheckHeaders();
      const res = await fetch(resolveApiUrl('/api/admin/updates'), {
        headers: { Authorization: `Bearer ${adminToken}`, ...appCheckHeaders },
      });
      const data = await res.json();
      if (res.ok) {
        setReleases(data.releases || []);
      }
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadReleases();
  }, [adminToken]);

  const handleCreateDraft = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setBusyId('create');

    try {
      const appCheckHeaders = await getAppCheckHeaders();
      const createRes = await fetch(resolveApiUrl('/api/admin/updates'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
          ...appCheckHeaders,
        },
        body: JSON.stringify({
          versionName: versionName.trim(),
          versionCode: Number(versionCode),
          channel,
          minSupportedVersionCode: Number(minSupportedVersionCode),
          mandatory,
          signingCertSha256: signingCertSha256.trim(),
          changelog: changelog.trim(),
          apkUrl: externalApkUrl.trim() || undefined,
          apkSizeBytes: externalApkUrl.trim() ? Number(externalApkSizeBytes) || 0 : undefined,
          sha256: externalApkUrl.trim() ? externalSha256.trim() : undefined,
        }),
      });
      const createData = await createRes.json();
      if (!createRes.ok || !createData.release) {
        throw new Error(createData.error || 'Failed to create release draft.');
      }

      const rel = createData.release as AppReleaseRecord;
      let latestList = createData.releases || [];

      if (apkFile) {
        const buf = await apkFile.arrayBuffer();
        const upRes = await fetch(resolveApiUrl(`/api/admin/updates/${rel.id}/upload-apk-binary`), {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${adminToken}`,
            'Content-Type': 'application/vnd.android.package-archive',
            'X-File-Name': apkFile.name,
            ...appCheckHeaders,
          },
          body: buf,
        });
        const upData = await upRes.json();
        if (!upRes.ok) {
          throw new Error(upData.error || 'APK upload failed.');
        }
        latestList = upData.releases || latestList;
      }

      setReleases(latestList);
      setApkFile(null);
      setChangelog('');
      setExternalApkUrl('');
      setExternalSha256('');
      setExternalApkSizeBytes(0);
      setNotice(`Draft v${rel.versionName} (${rel.versionCode}) created. Run "${copy.updates.adminVerifyBtn}" before publishing.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create release.');
    } finally {
      setBusyId(null);
    }
  };

  const handleUploadApkForExisting = async (releaseId: string, file: File) => {
    setError(null);
    setNotice(null);
    setBusyId(releaseId);
    try {
      const appCheckHeaders = await getAppCheckHeaders();
      const buf = await file.arrayBuffer();
      const res = await fetch(resolveApiUrl(`/api/admin/updates/${releaseId}/upload-apk-binary`), {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${adminToken}`,
          'Content-Type': 'application/vnd.android.package-archive',
          'X-File-Name': file.name,
          ...appCheckHeaders,
        },
        body: buf,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'APK upload failed.');
      setReleases(data.releases || []);
      setNotice(`APK uploaded (${data.inspection?.sizeBytes || file.size} bytes). Verify before publishing.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'APK upload failed.');
    } finally {
      setBusyId(null);
    }
  };

  const runReleaseAction = async (
    releaseId: string,
    action: 'verify' | 'publish' | 'disable' | 'rollback' | 'delete',
  ) => {
    setError(null);
    setNotice(null);
    setBusyId(releaseId);
    try {
      const appCheckHeaders = await getAppCheckHeaders();
      const url =
        action === 'delete'
          ? resolveApiUrl(`/api/admin/updates/${releaseId}`)
          : resolveApiUrl(`/api/admin/updates/${releaseId}/${action}`);
      const res = await fetch(url, {
        method: action === 'delete' ? 'DELETE' : 'POST',
        headers: { Authorization: `Bearer ${adminToken}`, ...appCheckHeaders },
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `Failed to ${action} release.`);

      setReleases(data.releases || []);
      if (data.release && firebaseVerified) {
        const fsRes = await syncAppReleaseToFirestore(data.release as AppReleaseRecord).catch(() => ({
          synced: false,
          reason: undefined,
        }));
        if (fsRes.synced) {
          setNotice(`Action "${action}" succeeded & synced to Firestore.`);
          return;
        }
      }
      setNotice(`Action "${action}" completed.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : `Failed to ${action} release.`);
    } finally {
      setBusyId(null);
    }
  };

  const handleSyncReleaseFirestore = async (rel: AppReleaseRecord) => {
    setError(null);
    setNotice(null);
    const res = await syncAppReleaseToFirestore(rel);
    if (res.synced) {
      setNotice(`Release v${rel.versionName} synced to Cloud Firestore.`);
    } else {
      setError(res.reason || 'Firestore sync failed.');
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h3 className="text-sm font-bold text-[#ECFDF5]">{copy.updates.adminManageTitle}</h3>
        <p className="text-[11px] text-[#93B8AA] mt-0.5">{copy.updates.adminNewReleaseTitle}</p>
      </div>

      {notice && (
        <div className="rounded-xl bg-emerald-950/45 border border-emerald-500/30 p-3 text-xs text-emerald-200">
          {notice}
        </div>
      )}
      {error && (
        <div className="rounded-xl bg-red-950/45 border border-red-500/35 p-3 text-xs text-red-200">
          {error}
        </div>
      )}

      {/* Create Draft & Upload APK Form */}
      <form
        onSubmit={handleCreateDraft}
        className="rounded-xl bg-[#06140F] border border-emerald-500/15 p-4 space-y-3 text-xs"
      >
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          <div>
            <label className="block text-[11px] text-[#93B8AA] mb-1">Version Name</label>
            <input
              type="text"
              required
              value={versionName}
              onChange={(e) => setVersionName(e.target.value)}
              placeholder="18.1.0"
              className="w-full min-h-[38px] rounded-lg bg-[#0B1F18] border border-emerald-500/20 px-3 text-xs text-[#ECFDF5]"
            />
          </div>
          <div>
            <label className="block text-[11px] text-[#93B8AA] mb-1">Version Code</label>
            <input
              type="number"
              required
              min={1}
              value={versionCode}
              onChange={(e) => setVersionCode(Number(e.target.value) || 1)}
              className="w-full min-h-[38px] rounded-lg bg-[#0B1F18] border border-emerald-500/20 px-3 text-xs text-[#ECFDF5]"
            />
          </div>
          <div>
            <SelectDropdown<UpdateChannel>
              compact
              label="Channel"
              value={channel}
              onChange={(val) => setChannel(val)}
              options={[
                { value: 'stable', label: 'stable' },
                { value: 'beta', label: 'beta' },
              ]}
            />
          </div>
          <div>
            <label className="block text-[11px] text-[#93B8AA] mb-1">Min Supported Code</label>
            <input
              type="number"
              required
              min={1}
              max={versionCode}
              value={minSupportedVersionCode}
              onChange={(e) => setMinSupportedVersionCode(Number(e.target.value) || 1)}
              className="w-full min-h-[38px] rounded-lg bg-[#0B1F18] border border-emerald-500/20 px-3 text-xs text-[#ECFDF5]"
            />
          </div>
        </div>

        <div>
          <label className="block text-[11px] text-[#93B8AA] mb-1">
            Signing Certificate SHA-256 (64 hex chars — verifies APK signer integrity)
          </label>
          <input
            type="text"
            required
            value={signingCertSha256}
            onChange={(e) => setSigningCertSha256(e.target.value)}
            placeholder="64 hex SHA-256 fingerprint of your Android keystore certificate"
            className="w-full min-h-[38px] rounded-lg bg-[#0B1F18] border border-emerald-500/20 px-3 font-mono-tabular text-xs text-[#ECFDF5]"
          />
        </div>

        <div>
          <label className="block text-[11px] text-[#93B8AA] mb-1">
            {copy.updates.changelogTitle}
          </label>
          <textarea
            required
            rows={3}
            value={changelog}
            onChange={(e) => setChangelog(e.target.value)}
            placeholder="- New timeline motion presets&#10;- Faster MP4 hardware export&#10;- Bug fixes and stability improvements"
            className="w-full rounded-lg bg-[#0B1F18] border border-emerald-500/20 p-3 text-xs text-[#ECFDF5]"
          />
        </div>

        <div className="rounded-lg bg-[#0B1F18] border border-emerald-500/15 p-3 space-y-2.5">
          <div className="text-[11px] font-semibold text-emerald-300">
            {copy.updates.adminUploadApkLabel}
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <label className="min-h-[36px] inline-flex items-center gap-2 px-3 rounded-lg bg-[#102A21] border border-emerald-500/25 text-emerald-300 cursor-pointer">
              <FileUp className="w-3.5 h-3.5" />
              <span>{apkFile ? `${apkFile.name} (${formatBytes(apkFile.size)})` : 'Select .apk file'}</span>
              <input
                type="file"
                accept=".apk,application/vnd.android.package-archive"
                className="hidden"
                onChange={(e) => setApkFile(e.target.files?.[0] || null)}
              />
            </label>
            <label className="flex items-center gap-2 text-xs text-[#E5B84B] cursor-pointer">
              <input
                type="checkbox"
                checked={mandatory}
                onChange={(e) => setMandatory(e.target.checked)}
                className="accent-[#E5B84B]"
              />
              <span>{copy.updates.mandatoryBadge} Update</span>
            </label>
          </div>

          {!apkFile && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1">
              <input
                type="url"
                value={externalApkUrl}
                onChange={(e) => setExternalApkUrl(e.target.value)}
                placeholder="https://cdn.example.com/BornoMotion.apk"
                className="min-h-[36px] rounded-lg bg-[#06140F] border border-emerald-500/20 px-3 text-xs text-[#ECFDF5]"
              />
              <input
                type="text"
                value={externalSha256}
                onChange={(e) => setExternalSha256(e.target.value)}
                placeholder="Expected APK SHA-256 (64 hex)"
                className="min-h-[36px] rounded-lg bg-[#06140F] border border-emerald-500/20 px-3 font-mono-tabular text-xs text-[#ECFDF5]"
              />
              <input
                type="number"
                min={0}
                value={externalApkSizeBytes || ''}
                onChange={(e) => setExternalApkSizeBytes(Number(e.target.value) || 0)}
                placeholder="APK Size Bytes"
                className="min-h-[36px] rounded-lg bg-[#06140F] border border-emerald-500/20 px-3 text-xs text-[#ECFDF5]"
              />
            </div>
          )}
        </div>

        <button
          type="submit"
          disabled={busyId === 'create'}
          className="min-h-[40px] inline-flex items-center gap-2 px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-60 text-[#04120C] font-semibold cursor-pointer"
        >
          {busyId === 'create' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
          <span>{copy.updates.adminNewReleaseTitle}</span>
        </button>
      </form>

      {/* Release History & Controls */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between text-xs font-semibold text-[#ECFDF5]">
          <span>
            {copy.updates.adminHistoryTitle} ({releases.length})
          </span>
          {loading && <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-400" />}
        </div>

        {releases.length === 0 ? (
          <div className="p-6 text-center text-xs text-[#93B8AA] rounded-xl bg-[#06140F]">
            No APK releases created yet.
          </div>
        ) : (
          releases.map((rel) => {
            const busy = busyId === rel.id;
            return (
              <div
                key={rel.id}
                className="rounded-xl bg-[#06140F] border border-emerald-500/15 p-3.5 space-y-2.5 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono-tabular font-bold text-[#ECFDF5]">
                      v{rel.versionName} ({rel.versionCode})
                    </span>
                    <span className="px-2 py-0.5 rounded bg-[#102A21] text-[10px] uppercase text-emerald-300">
                      {rel.channel}
                    </span>
                    {rel.isActiveManifest && rel.status === 'published' && (
                      <span className="px-2 py-0.5 rounded bg-emerald-500 text-[#04120C] text-[10px] font-bold uppercase">
                        ACTIVE MANIFEST
                      </span>
                    )}
                    {rel.mandatory && (
                      <span className="px-2 py-0.5 rounded bg-[#E5B84B]/20 text-[#E5B84B] text-[10px] font-bold uppercase">
                        MANDATORY
                      </span>
                    )}
                    {rel.verified ? (
                      <span className="inline-flex items-center gap-1 text-emerald-400 text-[11px]">
                        <CheckCircle2 className="w-3.5 h-3.5" /> Verified
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-[#E5B84B] text-[11px]">
                        <ShieldAlert className="w-3.5 h-3.5" /> Unverified
                      </span>
                    )}
                  </div>
                  <span className="uppercase font-mono-tabular text-[11px] text-[#93B8AA]">
                    {rel.status}
                  </span>
                </div>

                <div className="text-[11px] font-mono-tabular text-[#93B8AA] flex flex-wrap gap-x-3 gap-y-1">
                  <span>Size: {formatBytes(rel.apkSizeBytes)}</span>
                  <span>Min Code: {rel.minSupportedVersionCode}</span>
                  <span>SHA-256: {rel.sha256 ? `${rel.sha256.slice(0, 14)}…` : 'missing'}</span>
                  <span>Cert: {rel.signingCertSha256.slice(0, 14)}…</span>
                </div>

                <p className="text-[#D1FAE5] whitespace-pre-wrap text-[11px] bg-[#0B1F18] rounded-lg p-2">
                  {rel.changelog}
                </p>

                {rel.verificationNotes && (
                  <p className="text-[11px] text-[#7FA697] font-mono-tabular">{rel.verificationNotes}</p>
                )}

                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                  <label className="px-2.5 py-1 rounded-lg bg-[#102A21] text-emerald-300 inline-flex items-center gap-1 cursor-pointer">
                    <Upload className="w-3 h-3" />
                    <span>Upload APK</span>
                    <input
                      type="file"
                      accept=".apk,application/vnd.android.package-archive"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) void handleUploadApkForExisting(rel.id, f);
                      }}
                    />
                  </label>

                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void runReleaseAction(rel.id, 'verify')}
                    className="px-2.5 py-1 rounded-lg bg-[#102A21] border border-emerald-500/25 text-emerald-300 inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                  >
                    <ShieldCheck className="w-3 h-3" />
                    <span>{copy.updates.adminVerifyBtn}</span>
                  </button>

                  {(!rel.isActiveManifest || rel.status !== 'published') && (
                    <button
                      type="button"
                      disabled={busy || !rel.verified}
                      title={!rel.verified ? 'Run Verify APK & Manifest first' : undefined}
                      onClick={() =>
                        void runReleaseAction(
                          rel.id,
                          rel.status === 'archived' || rel.status === 'disabled' ? 'rollback' : 'publish',
                        )
                      }
                      className="px-2.5 py-1 rounded-lg bg-emerald-500 text-[#04120C] font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                      {rel.status === 'archived' || rel.status === 'disabled' ? (
                        <>
                          <RotateCcw className="w-3 h-3" />
                          <span>{copy.updates.adminRollbackBtn}</span>
                        </>
                      ) : (
                        <span>{copy.updates.adminPublishBtn}</span>
                      )}
                    </button>
                  )}

                  {rel.isActiveManifest && rel.status === 'published' && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void runReleaseAction(rel.id, 'disable')}
                      className="px-2.5 py-1 rounded-lg bg-[#102A21] text-[#E5B84B] cursor-pointer disabled:opacity-50"
                    >
                      {copy.updates.adminDisableBtn}
                    </button>
                  )}

                  {firebaseVerified && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleSyncReleaseFirestore(rel)}
                      className="px-2.5 py-1 rounded-lg bg-[#102A21] text-emerald-300 inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Cloud className="w-3 h-3" />
                      <span>{copy.updates.adminSyncFirestoreBtn}</span>
                    </button>
                  )}

                  {!(rel.isActiveManifest && rel.status === 'published') && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void runReleaseAction(rel.id, 'delete')}
                      className="p-1.5 rounded-lg text-[#93B8AA] hover:text-red-400 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
