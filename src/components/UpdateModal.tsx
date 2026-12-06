import React from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  ExternalLink,
  HardDriveDownload,
  Loader2,
  Minimize2,
  Pause,
  Play,
  RefreshCw,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  WifiOff,
  X,
} from 'lucide-react';
import type { UILanguage } from '../types/bornomotion';
import { t } from '../i18n/translations';
import {
  cancelUpdateDownload,
  closeOrMinimizeUpdateModal,
  formatBytes,
  installUpdateNow,
  openInstallPermissionSettings,
  openPlayStoreForUpdate,
  pauseUpdateDownload,
  refreshInstallPermissionOnResume,
  snoozeUpdateForToday,
  startOrResumeUpdateDownload,
  type ClientUpdateState,
} from '../utils/updateClient';
import { isNativeAndroid } from '../utils/androidBridge';

interface UpdateModalProps {
  lang: UILanguage;
  updateState: ClientUpdateState;
  /** Fix 4: এডিটর/প্রিভিউ চলাকালীন পূর্ণ মোডাল নয় — ছোট bottom sheet। */
  variant?: 'dialog' | 'sheet';
}

export const UpdateModal: React.FC<UpdateModalProps> = ({ lang, updateState, variant = 'dialog' }) => {
  const copy = t(lang);
  const { manifest, checkResult, modalOpen, progress, verification, environment, lastErrorCode } = updateState;

  const isMandatory = Boolean(checkResult?.mandatoryEffective);
  const belowMin = Boolean(checkResult?.belowMinSupported);
  const status = progress.status;
  const nativeAndroid = isNativeAndroid();

  React.useEffect(() => {
    if (!modalOpen || !manifest || !checkResult) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isMandatory) {
        e.preventDefault();
        closeOrMinimizeUpdateModal(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [modalOpen, manifest, checkResult, isMandatory]);

  if (!modalOpen || !manifest || !checkResult) {
    return null;
  }

  const resolveErrorText = (): string | null => {
    if (!lastErrorCode && status !== 'error') return null;
    switch (lastErrorCode) {
      case 'offline':
        return copy.updates.errorOffline;
      case 'sha256_mismatch':
        return copy.updates.errorSha256Mismatch;
      case 'cert_mismatch':
        return copy.updates.errorCertMismatch;
      case 'downgrade_blocked':
        return copy.updates.errorDowngradeBlocked;
      case 'invalid_apk':
        return copy.updates.errorInvalidApk;
      case 'download_failed':
      default:
        return `${copy.updates.errorDownloadFailed}${updateState.lastErrorMessage ? ` (${updateState.lastErrorMessage})` : ''}`;
    }
  };

  const errorText = resolveErrorText();

  const handleLater = () => {
    // Fix 4: "পরে" চাপলে আজকের দিনের জন্য এই ভার্সন snooze হয়।
    if (manifest) snoozeUpdateForToday(manifest.versionCode);
    closeOrMinimizeUpdateModal(false);
  };

  // Fix 4: এডিটর/প্রিভিউ চলাকালীন ছোট bottom sheet — কাজে বাধা দেবে না।
  if (variant === 'sheet') {
    return (
      <div className="fixed bottom-20 md:bottom-6 inset-x-3 sm:inset-x-auto sm:end-4 sm:w-[380px] z-40 rounded-2xl bg-[#0B1F18]/97 border border-emerald-500/30 shadow-2xl p-4 space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="text-xs font-bold text-[#ECFDF5]">
              {isMandatory ? copy.updates.mandatoryTitle : copy.updates.dialogTitle} · v{manifest.versionName} ({manifest.versionCode})
            </div>
            <div className="text-[11px] text-[#93B8AA] mt-0.5">
              {status === 'downloading' || status === 'paused' || status === 'verifying'
                ? `${copy.updates.backgroundDownloading} ${progress.percent}%`
                : status === 'ready_to_install' || status === 'installing'
                  ? copy.updates.readyToInstall
                  : status === 'error'
                    ? (errorText ?? copy.updates.errorDownloadFailed)
                    : `${formatBytes(manifest.apkSizeBytes)} · ${new Date(manifest.releaseDate).toLocaleDateString()}`}
            </div>
          </div>
          {!isMandatory && (
            <button
              type="button"
              onClick={handleLater}
              aria-label={copy.common.close}
              className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-xl text-[#93B8AA] hover:text-[#ECFDF5] hover:bg-[#102A21] cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
        {(status === 'downloading' || status === 'paused' || status === 'verifying') && (
          <div className="h-2 w-full rounded-full bg-[#102A21] overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-emerald-500 to-[#E5B84B] transition-all duration-200"
              style={{ width: `${Math.min(100, Math.max(0, progress.percent))}%` }}
            />
          </div>
        )}
        <div className="flex flex-wrap gap-2">
          {(status === 'available' || status === 'up_to_date' || status === 'idle' || status === 'error') && (
            <button
              type="button"
              onClick={() => void startOrResumeUpdateDownload(progress.downloadedBytes > 0)}
              className="min-h-[38px] flex-1 inline-flex items-center justify-center gap-1.5 px-4 rounded-xl bg-emerald-500 text-[#04120C] font-bold text-xs cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{status === 'error' ? copy.updates.retryBtn : copy.updates.downloadNow}</span>
            </button>
          )}
          {status === 'downloading' && (
            <button
              type="button"
              onClick={() => void pauseUpdateDownload()}
              className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 rounded-xl bg-[#102A21] border border-emerald-500/25 text-[#E5B84B] font-semibold text-xs cursor-pointer"
            >
              <Pause className="w-3.5 h-3.5" />
              <span>{copy.updates.pauseBtn}</span>
            </button>
          )}
          {(status === 'ready_to_install' || status === 'installing') && (
            <button
              type="button"
              onClick={() => void installUpdateNow()}
              className="min-h-[38px] flex-1 inline-flex items-center justify-center gap-1.5 px-4 rounded-xl bg-[#E5B84B] text-[#06140F] font-bold text-xs cursor-pointer"
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>{copy.updates.installNow}</span>
            </button>
          )}
          {!isMandatory && (
            <button
              type="button"
              onClick={handleLater}
              className="min-h-[38px] px-3.5 rounded-xl bg-[#06140F] border border-emerald-500/20 text-[#93B8AA] hover:text-[#ECFDF5] text-xs cursor-pointer"
            >
              {copy.updates.laterBtn}
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="bm-update-dialog-title"
      className="fixed inset-0 z-40 bg-[#04100C]/92 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto pt-safe pb-safe"
    >
      <div className="w-full max-w-lg rounded-2xl bg-[#0B1F18] border border-emerald-500/30 shadow-2xl overflow-hidden my-auto">
        {/* Header */}
        <div className="p-5 border-b border-emerald-500/15 flex items-start justify-between gap-3 bg-[#06140F]/70">
          <div className="flex items-start gap-3">
            <div
              className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                isMandatory ? 'bg-[#E5B84B]/15 text-[#E5B84B]' : 'bg-emerald-500/15 text-emerald-400'
              }`}
            >
              {isMandatory ? <ShieldAlert className="w-5 h-5" /> : <Sparkles className="w-5 h-5" />}
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wide ${
                    isMandatory
                      ? 'bg-[#E5B84B] text-[#06140F]'
                      : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                  }`}
                >
                  {isMandatory ? copy.updates.mandatoryBadge : copy.updates.availableBadge}
                </span>
                <span className="text-[11px] font-mono-tabular text-[#7FA697] uppercase">
                  {manifest.channel}
                </span>
              </div>
              <h2 id="bm-update-dialog-title" className="text-base font-bold text-[#ECFDF5] mt-1">
                {isMandatory ? copy.updates.mandatoryTitle : copy.updates.dialogTitle}
              </h2>
            </div>
          </div>

          {!isMandatory && (
            <button
              type="button"
              onClick={() => closeOrMinimizeUpdateModal(false)}
              aria-label={copy.common.close}
              className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-[#93B8AA] hover:text-[#ECFDF5] hover:bg-[#102A21] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Body */}
        <div className="p-5 space-y-4 text-xs">
          {/* Version Matrix */}
          <div className="grid grid-cols-2 gap-2.5">
            <div className="rounded-xl bg-[#06140F] border border-emerald-500/15 p-3">
              <div className="text-[11px] text-[#7FA697]">{copy.updates.currentVersion}</div>
              <div className="font-mono-tabular font-semibold text-[#ECFDF5] mt-0.5">
                v{environment.versionName} ({environment.versionCode})
              </div>
            </div>
            <div className="rounded-xl bg-[#06140F] border border-emerald-500/30 p-3">
              <div className="text-[11px] text-emerald-300">{copy.updates.latestVersion}</div>
              <div className="font-mono-tabular font-bold text-[#E5B84B] mt-0.5">
                v{manifest.versionName} ({manifest.versionCode})
              </div>
            </div>
            <div className="rounded-xl bg-[#06140F] border border-emerald-500/15 p-3">
              <div className="text-[11px] text-[#7FA697]">{copy.updates.fileSize}</div>
              <div className="font-mono-tabular font-medium text-[#ECFDF5] mt-0.5">
                {formatBytes(manifest.apkSizeBytes)}
              </div>
            </div>
            <div className="rounded-xl bg-[#06140F] border border-emerald-500/15 p-3">
              <div className="text-[11px] text-[#7FA697]">{copy.updates.releaseDate}</div>
              <div className="font-mono-tabular font-medium text-[#ECFDF5] mt-0.5">
                {new Date(manifest.releaseDate).toLocaleDateString()}
              </div>
            </div>
          </div>

          {/* Mandatory / Minimum Version Notice */}
          {isMandatory && (
            <div className="rounded-xl bg-[#E5B84B]/10 border border-[#E5B84B]/30 p-3 text-[#FDE68A] space-y-1">
              <p className="leading-relaxed">
                {belowMin ? copy.updates.belowMinVersionNotice : copy.updates.mandatoryDataSafeNote}
              </p>
            </div>
          )}

          {/* Changelog */}
          <div className="rounded-xl bg-[#06140F] border border-emerald-500/15 p-3.5 space-y-1.5">
            <div className="text-[11px] font-semibold text-emerald-300">
              {copy.updates.changelogTitle}
            </div>
            <div className="max-h-36 overflow-y-auto whitespace-pre-wrap text-[#D1FAE5] leading-relaxed text-xs pe-1">
              {manifest.changelog}
            </div>
          </div>

          {/* Play Store Advisory */}
          {environment.isPlayStoreInstall && (
            <div className="rounded-xl bg-emerald-950/40 border border-emerald-500/25 p-3 space-y-2 text-emerald-200">
              <p>{copy.updates.playStoreInstallNote}</p>
              <button
                type="button"
                onClick={() => void openPlayStoreForUpdate()}
                className="w-full min-h-[38px] inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 text-[#04120C] font-semibold cursor-pointer"
              >
                <ExternalLink className="w-4 h-4" />
                <span>{copy.updates.openPlayStoreBtn}</span>
              </button>
            </div>
          )}

          {/* Download Progress Bar */}
          {(status === 'downloading' ||
            status === 'paused' ||
            status === 'verifying' ||
            status === 'ready_to_install' ||
            status === 'needs_permission' ||
            status === 'installing') && (
            <div className="rounded-xl bg-[#06140F] border border-emerald-500/20 p-3.5 space-y-2">
              <div className="flex items-center justify-between text-[11px] font-mono-tabular">
                <span className="text-[#ECFDF5] flex items-center gap-1.5">
                  {status === 'verifying' ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-[#E5B84B]" />
                  ) : (
                    <HardDriveDownload className="w-3.5 h-3.5 text-emerald-400" />
                  )}
                  <span>
                    {status === 'verifying'
                      ? copy.updates.verifyingIntegrity
                      : status === 'ready_to_install' || status === 'needs_permission'
                        ? copy.updates.readyToInstall
                        : status === 'installing'
                          ? copy.updates.installingNotice
                          : copy.updates.backgroundDownloading}
                  </span>
                </span>
                <span className="text-emerald-300 font-semibold">{progress.percent || 100}%</span>
              </div>

              <div className="h-2 w-full rounded-full bg-[#102A21] overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-emerald-500 to-[#E5B84B] transition-all duration-200"
                  style={{ width: `${Math.min(100, Math.max(0, progress.percent))}%` }}
                />
              </div>

              <div className="flex items-center justify-between text-[11px] font-mono-tabular text-[#93B8AA]">
                <span>
                  {formatBytes(progress.downloadedBytes)} / {formatBytes(progress.totalBytes || manifest.apkSizeBytes)}
                </span>
                {manifest.sha256 && <span>SHA-256: {manifest.sha256.slice(0, 12)}…</span>}
              </div>
            </div>
          )}

          {/* Verification Badges */}
          {verification?.valid && (
            <div className="rounded-xl bg-emerald-950/45 border border-emerald-500/30 p-3 space-y-1 text-emerald-200">
              <div className="flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>{copy.updates.sha256Verified}</span>
              </div>
              {nativeAndroid && (
                <div className="flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span>{copy.updates.certVerified}</span>
                </div>
              )}
            </div>
          )}

          {/* Missing Install Permission Guide (Android) */}
          {status === 'needs_permission' && (
            <div className="rounded-xl bg-[#E5B84B]/10 border border-[#E5B84B]/35 p-3.5 space-y-2.5 text-[#FDE68A]">
              <div className="flex items-center gap-2 font-semibold">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{copy.updates.permissionTitle}</span>
              </div>
              <p className="leading-relaxed opacity-90">{copy.updates.permissionGuide}</p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => void openInstallPermissionSettings()}
                  className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 rounded-xl bg-[#E5B84B] text-[#06140F] font-semibold cursor-pointer"
                >
                  <Settings className="w-3.5 h-3.5" />
                  <span>{copy.updates.openPermissionSettings}</span>
                </button>
                <button
                  type="button"
                  onClick={() => void refreshInstallPermissionOnResume()}
                  className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 rounded-xl bg-[#102A21] text-emerald-300 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>{copy.updates.recheckPermissionBtn}</span>
                </button>
              </div>
            </div>
          )}

          {/* Error Banner */}
          {errorText && (
            <div className="rounded-xl bg-red-950/45 border border-red-500/35 p-3 text-red-200 flex items-start gap-2">
              {lastErrorCode === 'offline' ? (
                <WifiOff className="w-4 h-4 shrink-0 mt-0.5 text-red-300" />
              ) : (
                <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-red-300" />
              )}
              <span className="leading-relaxed">{errorText}</span>
            </div>
          )}
        </div>

        {/* Action Footer */}
        <div className="p-5 pt-0 flex flex-wrap items-center justify-end gap-2">
          {(status === 'available' || status === 'up_to_date' || status === 'idle') && (
            <button
              type="button"
              onClick={() => void startOrResumeUpdateDownload(false)}
              className="min-h-[42px] flex-1 sm:flex-none inline-flex items-center justify-center gap-2 px-5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-[#04120C] font-bold text-xs cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>{copy.updates.downloadNow}</span>
            </button>
          )}

          {status === 'downloading' && (
            <>
              <button
                type="button"
                onClick={() => void pauseUpdateDownload()}
                className="min-h-[40px] inline-flex items-center gap-1.5 px-4 rounded-xl bg-[#102A21] border border-emerald-500/25 text-[#E5B84B] font-semibold text-xs cursor-pointer"
              >
                <Pause className="w-3.5 h-3.5" />
                <span>{copy.updates.pauseBtn}</span>
              </button>
              <button
                type="button"
                onClick={() => void cancelUpdateDownload()}
                className="min-h-[40px] px-3.5 rounded-xl bg-red-950/60 text-red-300 text-xs cursor-pointer"
              >
                {copy.updates.cancelBtn}
              </button>
            </>
          )}

          {status === 'paused' && (
            <>
              <button
                type="button"
                onClick={() => void startOrResumeUpdateDownload(true)}
                className="min-h-[40px] inline-flex items-center gap-1.5 px-4 rounded-xl bg-emerald-500 text-[#04120C] font-semibold text-xs cursor-pointer"
              >
                <Play className="w-3.5 h-3.5" />
                <span>{copy.updates.resumeBtn}</span>
              </button>
              <button
                type="button"
                onClick={() => void cancelUpdateDownload()}
                className="min-h-[40px] px-3.5 rounded-xl bg-red-950/60 text-red-300 text-xs cursor-pointer"
              >
                {copy.updates.cancelBtn}
              </button>
            </>
          )}

          {status === 'error' && (
            <button
              type="button"
              onClick={() => void startOrResumeUpdateDownload(progress.downloadedBytes > 0)}
              className="min-h-[40px] inline-flex items-center gap-1.5 px-4 rounded-xl bg-emerald-500 text-[#04120C] font-semibold text-xs cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>{copy.updates.retryBtn}</span>
            </button>
          )}

          {status === 'needs_permission' && (
            <button
              type="button"
              onClick={() => void openInstallPermissionSettings()}
              className="min-h-[42px] flex-1 sm:flex-none inline-flex items-center justify-center gap-2 px-5 rounded-xl bg-[#E5B84B] hover:bg-[#ecc563] text-[#06140F] font-bold text-xs cursor-pointer"
            >
              <Settings className="w-4 h-4" />
              <span>{copy.updates.openPermissionSettings}</span>
            </button>
          )}

          {(status === 'ready_to_install' || status === 'installing') && (
            <button
              type="button"
              onClick={() => void installUpdateNow()}
              className="min-h-[42px] flex-1 sm:flex-none inline-flex items-center justify-center gap-2 px-5 rounded-xl bg-[#E5B84B] hover:bg-[#ecc563] text-[#06140F] font-bold text-xs cursor-pointer"
            >
              <ShieldCheck className="w-4 h-4" />
              <span>{copy.updates.installNow}</span>
            </button>
          )}

          {!isMandatory && status === 'downloading' && (
            <button
              type="button"
              onClick={() => closeOrMinimizeUpdateModal(true)}
              className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 rounded-xl bg-[#06140F] border border-emerald-500/20 text-[#93B8AA] hover:text-[#ECFDF5] text-xs cursor-pointer"
            >
              <Minimize2 className="w-3.5 h-3.5" />
              <span>{copy.updates.minimizeBtn}</span>
            </button>
          )}

          {!isMandatory && status !== 'downloading' && (
            <button
              type="button"
              onClick={handleLater}
              className="min-h-[40px] px-3.5 rounded-xl bg-[#06140F] border border-emerald-500/20 text-[#93B8AA] hover:text-[#ECFDF5] text-xs cursor-pointer"
            >
              {copy.updates.laterBtn}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
