import { LocalNotifications } from '@capacitor/local-notifications';
import type {
  PublicUpdateManifest,
  UpdateChannel,
  UpdateCheckResponse,
  UpdateDownloadProgress,
  UpdateDownloadStatus,
  UpdateVerificationResult,
} from '../types/bornomotion';
import {
  ensureNotificationPermissionOnDemand,
  getBornoNativePlugin,
  isNativeAndroid,
  logClientDiagnostic,
  resolveApiUrl,
} from './androidBridge';

export const BUNDLED_VERSION_NAME = '19.0.0';
export const BUNDLED_VERSION_CODE = 19;
const PENDING_UPDATE_TARGET_KEY = 'bm_pending_update_target';
const UPDATE_SNOOZE_KEY = 'bm_update_snooze_v1';

/**
 * Fix 4: ইনস্টল ব্যর্থ হলে "পরে" চাপলে ওই versionCode আজকের দিনের জন্য
 * snooze হয় — ওইদিন আর পূর্ণ পপআপ দেখাবে না।
 */
export function isUpdateSnoozedToday(versionCode: number): boolean {
  try {
    const raw = localStorage.getItem(UPDATE_SNOOZE_KEY);
    if (!raw) return false;
    const parsed = JSON.parse(raw) as { versionCode?: number; date?: string };
    return parsed.versionCode === versionCode && parsed.date === new Date().toDateString();
  } catch {
    return false;
  }
}

export function snoozeUpdateForToday(versionCode: number): void {
  try {
    localStorage.setItem(
      UPDATE_SNOOZE_KEY,
      JSON.stringify({ versionCode, date: new Date().toDateString() }),
    );
  } catch {
    // ignore storage errors
  }
}

export interface UpdateEnvironmentInfo {
  packageName: string;
  versionName: string;
  versionCode: number;
  signingCertSha256: string;
  canRequestPackageInstalls: boolean;
  isPlayStoreInstall: boolean;
}

export interface ClientUpdateState {
  environment: UpdateEnvironmentInfo;
  checkResult: UpdateCheckResponse | null;
  manifest: PublicUpdateManifest | null;
  modalOpen: boolean;
  minimized: boolean;
  progress: UpdateDownloadProgress;
  verification: UpdateVerificationResult | null;
  lastErrorCode:
    | 'offline'
    | 'download_failed'
    | 'sha256_mismatch'
    | 'cert_mismatch'
    | 'downgrade_blocked'
    | 'invalid_apk'
    | 'needs_permission'
    | null;
  lastErrorMessage: string | null;
  postUpdateSuccessVersion: string | null;
}

let state: ClientUpdateState = {
  environment: {
    packageName: 'com.bornomotion.studio',
    versionName: BUNDLED_VERSION_NAME,
    versionCode: BUNDLED_VERSION_CODE,
    signingCertSha256: '',
    canRequestPackageInstalls: true,
    isPlayStoreInstall: false,
  },
  checkResult: null,
  manifest: null,
  modalOpen: false,
  minimized: false,
  progress: {
    status: 'idle',
    downloadedBytes: 0,
    totalBytes: 0,
    percent: 0,
    canResume: true,
  },
  verification: null,
  lastErrorCode: null,
  lastErrorMessage: null,
  postUpdateSuccessVersion: null,
};

const listeners = new Set<() => void>();
let nativeListenerCleanup: (() => void) | null = null;
let browserAbortController: AbortController | null = null;
let browserChunks: Uint8Array[] = [];
let browserDownloadedBytes = 0;
let browserPauseRequested = false;
let browserBlobUrl: string | null = null;
let lastNotifiedReleaseId: string | null = null;

function emit() {
  listeners.forEach((fn) => fn());
}

function setState(updater: (prev: ClientUpdateState) => ClientUpdateState) {
  state = updater(state);
  emit();
}

export function subscribeUpdateState(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getUpdateSnapshot(): ClientUpdateState {
  return state;
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const mb = bytes / (1024 * 1024);
  if (mb >= 1) return `${mb.toFixed(2)} MB`;
  const kb = bytes / 1024;
  return `${kb.toFixed(1)} KB`;
}

async function computeSha256AndBufferFromChunks(
  chunks: Uint8Array[],
  totalLength: number,
): Promise<{ sha256: string; buffer: ArrayBuffer }> {
  const merged = new Uint8Array(totalLength);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  const digest = await crypto.subtle.digest('SHA-256', merged.buffer);
  const sha256 = Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
    .toLowerCase();
  return { sha256, buffer: merged.buffer };
}

export async function refreshUpdateEnvironment(): Promise<UpdateEnvironmentInfo> {
  if (!isNativeAndroid()) {
    return state.environment;
  }
  try {
    const info = await getBornoNativePlugin().checkUpdateEnvironment();
    const env: UpdateEnvironmentInfo = {
      packageName: info.packageName || 'com.bornomotion.studio',
      versionName: info.versionName || BUNDLED_VERSION_NAME,
      versionCode: Number(info.versionCode) || BUNDLED_VERSION_CODE,
      signingCertSha256: (info.signingCertSha256 || '').toLowerCase(),
      canRequestPackageInstalls: Boolean(info.canRequestPackageInstalls),
      isPlayStoreInstall: Boolean(info.isPlayStoreInstall),
    };
    setState((prev) => ({ ...prev, environment: env }));
    return env;
  } catch {
    return state.environment;
  }
}

export async function checkPostUpdateCompletion(): Promise<string | null> {
  const env = await refreshUpdateEnvironment();
  try {
    const raw = localStorage.getItem(PENDING_UPDATE_TARGET_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { versionCode?: number; versionName?: string };
    if (parsed.versionCode && env.versionCode >= parsed.versionCode) {
      localStorage.removeItem(PENDING_UPDATE_TARGET_KEY);
      const label = `v${env.versionName} (${env.versionCode})`;
      setState((prev) => ({
        ...prev,
        modalOpen: false,
        minimized: false,
        checkResult: prev.checkResult
          ? {
              ...prev.checkResult,
              updateAvailable: false,
              mandatoryEffective: false,
              currentVersionCode: env.versionCode,
              currentVersionName: env.versionName,
            }
          : null,
        progress: {
          ...prev.progress,
          status: 'up_to_date',
          percent: 100,
        },
        postUpdateSuccessVersion: label,
      }));
      return label;
    }
  } catch {
    // ignore storage parse issue
  }
  return null;
}

export function dismissPostUpdateBanner(): void {
  setState((prev) => ({ ...prev, postUpdateSuccessVersion: null }));
}

export function openUpdateModal(): void {
  setState((prev) => ({ ...prev, modalOpen: true, minimized: false }));
}

export function closeOrMinimizeUpdateModal(forceMinimize = false): void {
  if (state.checkResult?.mandatoryEffective) {
    return;
  }
  const isDownloading =
    state.progress.status === 'downloading' ||
    state.progress.status === 'paused' ||
    state.progress.status === 'verifying';
  setState((prev) => ({
    ...prev,
    modalOpen: false,
    minimized: forceMinimize || isDownloading,
  }));
}

async function notifyNewUpdateOnAndroid(manifest: PublicUpdateManifest): Promise<void> {
  if (!isNativeAndroid() || lastNotifiedReleaseId === manifest.releaseId) return;
  lastNotifiedReleaseId = manifest.releaseId;
  try {
    const granted = await ensureNotificationPermissionOnDemand();
    if (!granted) return;
    await LocalNotifications.schedule({
      notifications: [
        {
          id: 9801,
          title: `BornoMotion v${manifest.versionName}`,
          body: `${formatBytes(manifest.apkSizeBytes)} · ${manifest.changelog.slice(0, 90)}`,
        },
      ],
    });
  } catch {
    // non-fatal
  }
}

export async function checkAppUpdates(options?: {
  silent?: boolean;
  channel?: UpdateChannel;
  openModalIfAvailable?: boolean;
}): Promise<UpdateCheckResponse | null> {
  const silent = Boolean(options?.silent);
  const channel: UpdateChannel = options?.channel === 'beta' ? 'beta' : 'stable';

  const env = await refreshUpdateEnvironment();

  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    if (!silent) {
      setState((prev) => ({
        ...prev,
        lastErrorCode: 'offline',
        lastErrorMessage: 'Network offline',
        progress: { ...prev.progress, status: 'error' },
      }));
    }
    return null;
  }

  if (!silent) {
    setState((prev) => ({
      ...prev,
      lastErrorCode: null,
      lastErrorMessage: null,
      progress: {
        ...prev.progress,
        status: prev.progress.status === 'downloading' ? 'downloading' : 'checking',
      },
    }));
  }

  try {
    const query = new URLSearchParams({
      currentVersionCode: String(env.versionCode),
      currentVersionName: env.versionName,
      channel,
    });
    const res = await fetch(resolveApiUrl(`/api/updates/manifest?${query.toString()}`), {
      cache: 'no-store',
    });
    if (!res.ok) {
      throw new Error(`Update server responded with HTTP ${res.status}`);
    }
    const data = (await res.json()) as UpdateCheckResponse;

    const shouldOpen =
      data.updateAvailable &&
      data.manifest &&
      !isUpdateSnoozedToday(data.manifest.versionCode) &&
      (data.mandatoryEffective || options?.openModalIfAvailable || (!silent && Boolean(data.manifest)) || (silent && !state.minimized));

    setState((prev) => ({
      ...prev,
      checkResult: data,
      manifest: data.manifest,
      modalOpen: shouldOpen ? true : prev.modalOpen,
      minimized: data.mandatoryEffective ? false : prev.minimized,
      lastErrorCode: null,
      lastErrorMessage: null,
      progress:
        prev.progress.status === 'downloading' || prev.progress.status === 'paused' || prev.progress.status === 'ready_to_install'
          ? prev.progress
          : {
              status: data.updateAvailable ? 'available' : 'up_to_date',
              downloadedBytes: 0,
              totalBytes: data.manifest?.apkSizeBytes || 0,
              percent: 0,
              canResume: true,
            },
    }));

    if (silent && data.updateAvailable && data.manifest) {
      void notifyNewUpdateOnAndroid(data.manifest);
    }

    return data;
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Update check failed.';
    logClientDiagnostic('warn', 'update.check', msg);
    if (!silent) {
      setState((prev) => ({
        ...prev,
        lastErrorCode: typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'download_failed',
        lastErrorMessage: msg,
        progress: { ...prev.progress, status: 'error', errorMessage: msg },
      }));
    }
    return null;
  }
}

let resumeListenersAttached = false;

function ensureForegroundResumeListeners(): void {
  if (resumeListenersAttached || typeof window === 'undefined') return;
  resumeListenersAttached = true;

  const onAppResume = () => {
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
    void checkPostUpdateCompletion();
    if (state.progress.status === 'needs_permission' || state.progress.status === 'ready_to_install') {
      void refreshInstallPermissionOnResume();
    }
  };

  window.addEventListener('focus', onAppResume);
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', onAppResume);
  }
}

async function ensureNativeDownloadListener(): Promise<void> {
  ensureForegroundResumeListeners();
  if (!isNativeAndroid() || nativeListenerCleanup) return;
  const handle = await getBornoNativePlugin().addListener('updateDownloadProgress', (event) => {
    const nativeStatus = event.status || 'downloading';
    const status = (nativeStatus === 'completed' ? 'verifying' : nativeStatus) as UpdateDownloadStatus;
    const resolvedFilePath = event.filePath || state.progress.filePath;
    setState((prev) => ({
      ...prev,
      progress: {
        status,
        downloadedBytes: Number(event.downloadedBytes) || prev.progress.downloadedBytes || 0,
        totalBytes: Number(event.totalBytes) || prev.manifest?.apkSizeBytes || 0,
        percent: status === 'verifying' ? 100 : Number(event.percent) || 0,
        filePath: resolvedFilePath,
        errorMessage: event.errorMessage,
        canResume: true,
      },
      lastErrorCode: status === 'error' ? 'download_failed' : prev.lastErrorCode,
      lastErrorMessage: status === 'error' ? event.errorMessage || 'Download error' : prev.lastErrorMessage,
    }));

    if (status === 'verifying' && resolvedFilePath) {
      void verifyAndPrepareInstall(resolvedFilePath).then((result) => {
        if (result?.valid && state.progress.status === 'ready_to_install') {
          return installUpdateNow();
        }
        return undefined;
      });
    }
  });
  nativeListenerCleanup = () => {
    void handle.remove();
    nativeListenerCleanup = null;
  };
}

export async function startOrResumeUpdateDownload(isResume = false): Promise<void> {
  const manifest = state.manifest;
  if (!manifest) return;

  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    setState((prev) => ({
      ...prev,
      lastErrorCode: 'offline',
      lastErrorMessage: 'Network offline',
      progress: { ...prev.progress, status: 'error' },
    }));
    return;
  }

  if (!isResume) {
    browserChunks = [];
    browserDownloadedBytes = 0;
    if (browserBlobUrl) {
      URL.revokeObjectURL(browserBlobUrl);
      browserBlobUrl = null;
    }
  }

  setState((prev) => ({
    ...prev,
    verification: null,
    lastErrorCode: null,
    lastErrorMessage: null,
    progress: {
      ...prev.progress,
      status: 'downloading',
      totalBytes: manifest.apkSizeBytes || prev.progress.totalBytes,
      errorMessage: undefined,
    },
  }));

  if (isNativeAndroid()) {
    try {
      await ensureNativeDownloadListener();
      const targetUrl = resolveApiUrl(manifest.apkUrl);
      const res = await getBornoNativePlugin().startApkDownload({
        url: targetUrl,
        fileName: `BornoMotion-v${manifest.versionName}-${manifest.versionCode}.apk`,
        expectedSizeBytes: manifest.apkSizeBytes,
        allowResume: true,
      });
      setState((prev) => ({
        ...prev,
        progress: { ...prev.progress, filePath: res.filePath },
      }));
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to start APK download.';
      logClientDiagnostic('error', 'update.download', msg);
      setState((prev) => ({
        ...prev,
        lastErrorCode: 'download_failed',
        lastErrorMessage: msg,
        progress: { ...prev.progress, status: 'error', errorMessage: msg },
      }));
    }
    return;
  }

  // Browser / PWA streaming download with real HTTP Range Pause/Resume & WebCrypto SHA-256 verification
  browserPauseRequested = false;
  browserAbortController = new AbortController();

  try {
    const targetUrl = resolveApiUrl(manifest.apkUrl);
    const headers: Record<string, string> = {};
    if (isResume && browserDownloadedBytes > 0) {
      headers.Range = `bytes=${browserDownloadedBytes}-`;
    }

    const res = await fetch(targetUrl, {
      headers,
      signal: browserAbortController.signal,
    });

    if (!res.ok && res.status !== 206) {
      throw new Error(`APK download failed (HTTP ${res.status})`);
    }

    if (isResume && res.status === 200 && browserDownloadedBytes > 0) {
      // Server returned full file instead of partial; reset buffer cleanly
      browserChunks = [];
      browserDownloadedBytes = 0;
    }

    const headerLen = Number(res.headers.get('content-length') || 0);
    const expectedTotal =
      manifest.apkSizeBytes > 0
        ? manifest.apkSizeBytes
        : res.status === 206
          ? browserDownloadedBytes + headerLen
          : headerLen;

    const reader = res.body?.getReader();
    if (!reader) {
      const ab = await res.arrayBuffer();
      const bytes = new Uint8Array(ab);
      browserChunks.push(bytes);
      browserDownloadedBytes += bytes.byteLength;
    } else {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value && value.byteLength > 0) {
          browserChunks.push(value);
          browserDownloadedBytes += value.byteLength;
          const pct = expectedTotal > 0 ? Math.min(100, Math.round((browserDownloadedBytes * 100) / expectedTotal)) : 0;
          setState((prev) => ({
            ...prev,
            progress: {
              ...prev.progress,
              status: 'downloading',
              downloadedBytes: browserDownloadedBytes,
              totalBytes: expectedTotal,
              percent: pct,
              canResume: true,
            },
          }));
        }
      }
    }

    setState((prev) => ({
      ...prev,
      progress: {
        ...prev.progress,
        status: 'verifying',
        downloadedBytes: browserDownloadedBytes,
        totalBytes: expectedTotal || browserDownloadedBytes,
        percent: 100,
      },
    }));

    await verifyAndPrepareInstall();
  } catch (err) {
    if (browserPauseRequested || (err instanceof DOMException && err.name === 'AbortError')) {
      setState((prev) => ({
        ...prev,
        progress: {
          ...prev.progress,
          status: 'paused',
          downloadedBytes: browserDownloadedBytes,
          canResume: true,
        },
      }));
      return;
    }
    const msg = err instanceof Error ? err.message : 'Download interrupted.';
    logClientDiagnostic('error', 'update.download', msg);
    setState((prev) => ({
      ...prev,
      lastErrorCode: typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'download_failed',
      lastErrorMessage: msg,
      progress: {
        ...prev.progress,
        status: 'error',
        downloadedBytes: browserDownloadedBytes,
        errorMessage: msg,
      },
    }));
  } finally {
    browserAbortController = null;
  }
}

export async function pauseUpdateDownload(): Promise<void> {
  if (isNativeAndroid()) {
    try {
      await getBornoNativePlugin().pauseApkDownload();
      setState((prev) => ({
        ...prev,
        progress: { ...prev.progress, status: 'paused', canResume: true },
      }));
    } catch {
      // ignore
    }
    return;
  }

  browserPauseRequested = true;
  browserAbortController?.abort();
}

export async function cancelUpdateDownload(): Promise<void> {
  if (isNativeAndroid()) {
    try {
      await getBornoNativePlugin().cancelApkDownload();
    } catch {
      // ignore
    }
  } else {
    browserPauseRequested = false;
    browserAbortController?.abort();
    browserChunks = [];
    browserDownloadedBytes = 0;
    if (browserBlobUrl) {
      URL.revokeObjectURL(browserBlobUrl);
      browserBlobUrl = null;
    }
  }

  setState((prev) => ({
    ...prev,
    verification: null,
    lastErrorCode: null,
    lastErrorMessage: null,
    minimized: false,
    progress: {
      status: prev.checkResult?.updateAvailable ? 'available' : 'idle',
      downloadedBytes: 0,
      totalBytes: prev.manifest?.apkSizeBytes || 0,
      percent: 0,
      canResume: true,
    },
  }));
}

export async function verifyAndPrepareInstall(explicitFilePath?: string): Promise<UpdateVerificationResult | null> {
  ensureForegroundResumeListeners();
  const manifest = state.manifest;
  if (!manifest) return null;

  if (isNativeAndroid()) {
    const filePath = explicitFilePath || state.progress.filePath;
    if (!filePath) return null;
    try {
      const result = await getBornoNativePlugin().verifyDownloadedApk({
        filePath,
        expectedSha256: manifest.sha256,
        expectedCertSha256: manifest.signingCertSha256,
      });
      const env = await refreshUpdateEnvironment();

      if (!result.valid) {
        const errCode = (result.errorCode as ClientUpdateState['lastErrorCode']) || 'invalid_apk';
        setState((prev) => ({
          ...prev,
          modalOpen: true,
          minimized: false,
          verification: result as UpdateVerificationResult,
          lastErrorCode: errCode,
          lastErrorMessage: result.reason || 'APK verification failed.',
          progress: { ...prev.progress, status: 'error', errorMessage: result.reason },
        }));
        return result as UpdateVerificationResult;
      }

      const nextStatus: UpdateDownloadStatus = env.canRequestPackageInstalls ? 'ready_to_install' : 'needs_permission';
      setState((prev) => ({
        ...prev,
        modalOpen: true,
        minimized: false,
        verification: result as UpdateVerificationResult,
        lastErrorCode: env.canRequestPackageInstalls ? null : 'needs_permission',
        lastErrorMessage: null,
        progress: { ...prev.progress, status: nextStatus, percent: 100, filePath },
      }));
      return result as UpdateVerificationResult;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Verification failed.';
      setState((prev) => ({
        ...prev,
        modalOpen: true,
        minimized: false,
        lastErrorCode: 'invalid_apk',
        lastErrorMessage: msg,
        progress: { ...prev.progress, status: 'error', errorMessage: msg },
      }));
      return null;
    }
  }

  // Web / PWA verification via WebCrypto SHA-256
  try {
    const { sha256: actualSha, buffer: mergedBuffer } = await computeSha256AndBufferFromChunks(
      browserChunks,
      browserDownloadedBytes,
    );
    const shaMatch = actualSha === manifest.sha256.toLowerCase();
    const versionAllowed = manifest.versionCode >= state.environment.versionCode;

    if (!shaMatch) {
      browserChunks = [];
      browserDownloadedBytes = 0;
      const failRes: UpdateVerificationResult = {
        valid: false,
        sha256Match: false,
        certMatch: false,
        packageMatch: true,
        versionAllowed,
        actualSha256: actualSha,
        errorCode: 'sha256_mismatch',
        reason: 'SHA-256 checksum mismatch',
      };
      setState((prev) => ({
        ...prev,
        verification: failRes,
        lastErrorCode: 'sha256_mismatch',
        lastErrorMessage: failRes.reason || 'SHA-256 mismatch',
        progress: { ...prev.progress, status: 'error', errorMessage: failRes.reason },
      }));
      return failRes;
    }

    if (!versionAllowed) {
      const failRes: UpdateVerificationResult = {
        valid: false,
        sha256Match: true,
        certMatch: false,
        packageMatch: true,
        versionAllowed: false,
        actualSha256: actualSha,
        errorCode: 'downgrade_blocked',
        reason: 'Downgrade blocked',
      };
      setState((prev) => ({
        ...prev,
        verification: failRes,
        lastErrorCode: 'downgrade_blocked',
        lastErrorMessage: failRes.reason || 'Downgrade blocked',
        progress: { ...prev.progress, status: 'error', errorMessage: failRes.reason },
      }));
      return failRes;
    }

    const blob = new Blob([mergedBuffer], { type: 'application/vnd.android.package-archive' });
    if (browserBlobUrl) URL.revokeObjectURL(browserBlobUrl);
    browserBlobUrl = URL.createObjectURL(blob);

    const okRes: UpdateVerificationResult = {
      valid: true,
      sha256Match: true,
      certMatch: true,
      packageMatch: true,
      versionAllowed: true,
      actualSha256: actualSha,
      expectedCertSha256: manifest.signingCertSha256,
    };

    setState((prev) => ({
      ...prev,
      verification: okRes,
      lastErrorCode: null,
      lastErrorMessage: null,
      progress: {
        ...prev.progress,
        status: 'ready_to_install',
        filePath: browserBlobUrl || undefined,
      },
    }));
    return okRes;
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Checksum verification failed.';
    setState((prev) => ({
      ...prev,
      lastErrorCode: 'invalid_apk',
      lastErrorMessage: msg,
      progress: { ...prev.progress, status: 'error', errorMessage: msg },
    }));
    return null;
  }
}

export async function openInstallPermissionSettings(): Promise<void> {
  if (!isNativeAndroid()) return;
  try {
    await getBornoNativePlugin().openUnknownAppSourcesSettings();
  } catch (err) {
    logClientDiagnostic('warn', 'update.permission', err instanceof Error ? err.message : 'Failed to open settings');
  }
}

export async function refreshInstallPermissionOnResume(): Promise<void> {
  if (!isNativeAndroid()) return;
  if (state.progress.status !== 'needs_permission' && state.progress.status !== 'ready_to_install') {
    return;
  }
  const env = await refreshUpdateEnvironment();
  if (state.progress.status === 'needs_permission' && env.canRequestPackageInstalls && state.verification?.valid) {
    setState((prev) => ({
      ...prev,
      modalOpen: true,
      minimized: false,
      lastErrorCode: null,
      lastErrorMessage: null,
      progress: { ...prev.progress, status: 'ready_to_install' },
    }));
    await installUpdateNow();
  }
}

export async function installUpdateNow(): Promise<void> {
  ensureForegroundResumeListeners();
  const manifest = state.manifest;
  if (!manifest) return;

  if (isNativeAndroid()) {
    const filePath = state.progress.filePath;
    if (!filePath) return;

    try {
      localStorage.setItem(
        PENDING_UPDATE_TARGET_KEY,
        JSON.stringify({
          versionCode: manifest.versionCode,
          versionName: manifest.versionName,
          startedAt: new Date().toISOString(),
        }),
      );
    } catch {
      // non-fatal
    }

    try {
      setState((prev) => ({
        ...prev,
        modalOpen: true,
        minimized: false,
        progress: { ...prev.progress, status: 'installing' },
      }));
      const res = await getBornoNativePlugin().installVerifiedApk({
        filePath,
        expectedSha256: manifest.sha256,
        expectedCertSha256: manifest.signingCertSha256,
      });

      if (res.needsPermission) {
        setState((prev) => ({
          ...prev,
          modalOpen: true,
          minimized: false,
          lastErrorCode: 'needs_permission',
          progress: { ...prev.progress, status: 'needs_permission' },
        }));
        await openInstallPermissionSettings();
        return;
      }

      if (!res.started) {
        const failReason = res.reason || 'Android Package Installer did not start.';
        logClientDiagnostic('error', 'update.install_blocked', failReason);
        setState((prev) => ({
          ...prev,
          modalOpen: true,
          minimized: false,
          lastErrorCode: 'invalid_apk',
          lastErrorMessage: failReason,
          progress: { ...prev.progress, status: 'error', errorMessage: failReason },
        }));
        return;
      }

      // Restore status to ready_to_install after a short delay so "Install Now" remains clickable if user dismisses OS prompt
      setTimeout(() => {
        setState((prev) =>
          prev.progress.status === 'installing'
            ? { ...prev, progress: { ...prev.progress, status: 'ready_to_install' } }
            : prev,
        );
      }, 1500);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to launch Android Package Installer.';
      logClientDiagnostic('error', 'update.install', msg);
      setState((prev) => ({
        ...prev,
        modalOpen: true,
        minimized: false,
        lastErrorCode: 'invalid_apk',
        lastErrorMessage: msg,
        progress: { ...prev.progress, status: 'error', errorMessage: msg },
      }));
    }
    return;
  }

  // Browser fallback: download verified APK artifact directly or reload PWA Service Worker
  if (browserBlobUrl) {
    const a = document.createElement('a');
    a.href = browserBlobUrl;
    a.download = `BornoMotion-v${manifest.versionName}-${manifest.versionCode}.apk`;
    a.click();
  }
}

export async function openPlayStoreForUpdate(): Promise<void> {
  if (!isNativeAndroid()) return;
  try {
    await getBornoNativePlugin().openPlayStoreUpdate();
  } catch (err) {
    logClientDiagnostic('warn', 'update.playstore', err instanceof Error ? err.message : 'Play Store open failed');
  }
}
