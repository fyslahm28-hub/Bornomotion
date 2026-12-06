import { Capacitor, registerPlugin } from '@capacitor/core';
import { App as CapApp } from '@capacitor/app';
import { Directory, Filesystem } from '@capacitor/filesystem';
import { Keyboard } from '@capacitor/keyboard';
import { LocalNotifications } from '@capacitor/local-notifications';
import { Share } from '@capacitor/share';
import { StatusBar, Style } from '@capacitor/status-bar';
import JSZip from 'jszip';
import type { ProjectFile } from '../types/bornomotion';

interface NativePickedFile {
  name: string;
  mimeType: string;
  size: number;
  encoding: 'utf8' | 'base64';
  textContent?: string;
  base64Data?: string;
}

interface BornoNativePluginInterface {
  pickDocuments(options?: { multiple?: boolean }): Promise<{
    cancelled: boolean;
    files: NativePickedFile[];
  }>;
  saveMediaToDevice(options: {
    fileName: string;
    mimeType: string;
    base64Data: string;
    subFolder?: string;
  }): Promise<{
    uri: string;
    fileName: string;
    displayPath: string;
    size: number;
  }>;
  checkAndRequestMicPermission(): Promise<{ granted: boolean }>;
  checkAndRequestCameraPermission(): Promise<{ granted: boolean }>;
  checkAndRequestNotificationPermission(): Promise<{ granted: boolean }>;
  setKeepScreenOn(options: { enabled: boolean }): Promise<{ keepScreenOn?: boolean }>;
  getDeviceDiagnostics(): Promise<{
    manufacturer?: string;
    model?: string;
    sdkInt?: number;
    release?: string;
    versionName?: string;
    versionCode?: number;
    webviewPackage?: string;
    availableBytes?: number;
  }>;
  checkUpdateEnvironment(): Promise<{
    packageName?: string;
    versionName?: string;
    versionCode?: number;
    signingCertSha256?: string;
    canRequestPackageInstalls?: boolean;
    installerPackageName?: string;
    isPlayStoreInstall?: boolean;
  }>;
  openUnknownAppSourcesSettings(): Promise<{ opened: boolean; canRequestPackageInstalls?: boolean }>;
  openPlayStoreUpdate(): Promise<{ opened: boolean }>;
  startApkDownload(options: {
    url: string;
    fileName?: string;
    expectedSizeBytes?: number;
    allowResume?: boolean;
  }): Promise<{ started: boolean; filePath: string }>;
  pauseApkDownload(): Promise<{ paused: boolean }>;
  cancelApkDownload(): Promise<{ cancelled: boolean }>;
  verifyDownloadedApk(options: {
    filePath: string;
    expectedSha256: string;
    expectedCertSha256: string;
  }): Promise<{
    valid: boolean;
    sha256Match: boolean;
    certMatch: boolean;
    packageMatch: boolean;
    versionAllowed: boolean;
    actualSha256?: string;
    actualCertSha256?: string;
    errorCode?: string;
    reason?: string;
  }>;
  installVerifiedApk(options: {
    filePath: string;
    expectedSha256: string;
    expectedCertSha256: string;
  }): Promise<{
    started: boolean;
    needsPermission: boolean;
    reason?: string;
  }>;
  getFirebaseAppCheckToken(options?: { forceRefresh?: boolean }): Promise<{
    ok: boolean;
    token?: string;
    expireTimeMillis?: number;
    errorCode?: string;
    reason?: string;
  }>;
  addListener(
    eventName: 'updateDownloadProgress',
    listenerFunc: (event: {
      status: string;
      downloadedBytes: number;
      totalBytes: number;
      percent: number;
      filePath?: string;
      errorMessage?: string;
    }) => void,
  ): Promise<{ remove: () => Promise<void> }>;
}

const BornoNative = registerPlugin<BornoNativePluginInterface>('BornoNative');

const API_BASE_KEY = 'bm_android_api_base_url';
const DIAG_STORAGE_KEY = 'bm_mobile_diagnostics_v1';

export interface LocalDiagnosticEntry {
  id: string;
  timestamp: string;
  level: 'error' | 'warn' | 'info';
  category: string;
  message: string;
}

export function isNativeAndroid(): boolean {
  try {
    return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
  } catch {
    return false;
  }
}

export function isPwaStandalone(): boolean {
  try {
    return (
      window.matchMedia('(display-mode: standalone)').matches ||
      Boolean((navigator as Navigator & { standalone?: boolean }).standalone)
    );
  } catch {
    return false;
  }
}

const DEFAULT_HOSTED_ANDROID_API_URL = 'https://bornomotion-backend.onrender.com';

export function getApiBaseUrl(): string {
  try {
    const saved = localStorage.getItem(API_BASE_KEY)?.trim();
    if (saved) return saved.replace(/\/+$/, '');
  } catch {
    // ignore
  }
  const env = (import.meta as { env?: Record<string, string> }).env;
  const envUrl = env?.VITE_API_BASE_URL?.trim();
  if (envUrl) return envUrl.replace(/\/+$/, '');
  if (isNativeAndroid()) {
    const fallbackUrl = env?.VITE_ANDROID_FALLBACK_API_URL?.trim();
    if (fallbackUrl) return fallbackUrl.replace(/\/+$/, '');
    return DEFAULT_HOSTED_ANDROID_API_URL;
  }
  return '';
}

export function hasConfiguredApiBackend(): boolean {
  if (!isNativeAndroid()) return true;
  return Boolean(getApiBaseUrl());
}

export function setCustomApiBaseUrl(url: string): void {
  const cleaned = url.trim().replace(/\/+$/, '');
  try {
    if (!cleaned) localStorage.removeItem(API_BASE_KEY);
    else localStorage.setItem(API_BASE_KEY, cleaned);
  } catch {
    // ignore
  }
}

export function resolveApiUrl(path: string): string {
  if (/^https?:\/\//i.test(path)) return path;
  const base = getApiBaseUrl();
  if (!base) return path;
  return `${base}${path.startsWith('/') ? path : `/${path}`}`;
}

let fetchPatched = false;
export function installNativeApiFetchInterceptor(): void {
  if (fetchPatched || typeof window === 'undefined') return;
  // Never patch window.fetch on standard web runtime unless a custom API base or native Android platform is active
  if (!isNativeAndroid() && !getApiBaseUrl()) return;

  try {
    const desc = Object.getOwnPropertyDescriptor(window, 'fetch');
    if (desc && !desc.configurable && !desc.writable) {
      return;
    }
    const nativeFetch = window.fetch.bind(window);
    const wrappedFetch = (input: RequestInfo | URL, init?: RequestInit) => {
      if (typeof input === 'string' && input.startsWith('/api/')) {
        return nativeFetch(resolveApiUrl(input), init);
      }
      return nativeFetch(input, init);
    };
    if (!desc || desc.configurable) {
      Object.defineProperty(window, 'fetch', {
        value: wrappedFetch,
        writable: true,
        configurable: true,
        enumerable: desc ? desc.enumerable : true,
      });
    } else if (desc.writable) {
      window.fetch = wrappedFetch;
    }
    fetchPatched = true;
  } catch {
    // Non-fatal: browser prevented overriding window.fetch; explicit resolveApiUrl() calls still work
  }
}

/**
 * Fix 1: HTML-JSON guard — সার্ভার JSON-এর বদলে HTML পাতা দিলে (ভুল/অসম্পূর্ণ
 * URL বা APK-তে আপেক্ষিক fetch) res.json() এখন "Unexpected token '<'"-এর
 * বদলে বাংলায় আসল কারণ + ঠিকানা জানায়। main.tsx থেকে একবার চালু হয়।
 */
let htmlJsonGuardInstalled = false;
export function installHtmlJsonGuard(): void {
  if (htmlJsonGuardInstalled || typeof window === 'undefined') return;
  try {
    const proto = Response.prototype as Response & { __bmJsonGuard?: boolean };
    if (proto.__bmJsonGuard) return;
    Response.prototype.json = async function (this: Response): Promise<unknown> {
      const text = await this.text();
      const trimmed = text.trimStart();
      if (trimmed.startsWith('<')) {
        const url = this.url || 'অজানা ঠিকানা';
        throw new Error(
          `সার্ভার JSON-এর বদলে ওয়েব পাতা (HTML) দিয়েছে। ঠিকানা: ${url}। শুরুর অংশ: ${trimmed.slice(0, 80)}`,
        );
      }
      try {
        return JSON.parse(text) as unknown;
      } catch {
        throw new Error(`সার্ভারের উত্তর JSON নয় (ঠিকানা: ${this.url || 'অজানা ঠিকানা'})।`);
      }
    };
    proto.__bmJsonGuard = true;
    htmlJsonGuardInstalled = true;
  } catch {
    // Non-fatal: explicit resolveApiUrl() calls still work
  }
}

export async function fetchWithRetry(
  url: string,
  init?: RequestInit,
  retries = 3,
): Promise<Response> {
  const targetUrl = typeof url === 'string' && url.startsWith('/api/') ? resolveApiUrl(url) : url;
  let lastError: unknown;
  for (let attempt = 0; attempt < retries; attempt++) {
    try {
      const res = await fetch(targetUrl, init);
      if (res.status >= 500 && attempt < retries - 1) {
        await new Promise((r) => setTimeout(r, 600 * (attempt + 1)));
        continue;
      }
      return res;
    } catch (err) {
      lastError = err;
      if (attempt < retries - 1) {
        await new Promise((r) => setTimeout(r, 700 * (attempt + 1)));
      }
    }
  }
  throw lastError instanceof Error ? lastError : new Error('Network request failed.');
}

function redactLocalMessage(msg: string): string {
  return msg
    .replace(/(AIza[0-9A-Za-z_-]{20,}|sk-[0-9A-Za-z_-]{16,}|ghp_[0-9A-Za-z]{20,}|BM[UA]-[A-Z0-9-]{8,})/g, '[REDACTED]')
    .slice(0, 600);
}

export function getLocalDiagnostics(): LocalDiagnosticEntry[] {
  try {
    const raw = localStorage.getItem(DIAG_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function clearLocalDiagnostics(): void {
  try {
    localStorage.removeItem(DIAG_STORAGE_KEY);
  } catch {
    // ignore
  }
}

export function logClientDiagnostic(
  level: 'error' | 'warn' | 'info',
  category: string,
  message: string,
): void {
  const safeMsg = redactLocalMessage(message);
  const entry: LocalDiagnosticEntry = {
    id: `d-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
    timestamp: new Date().toISOString(),
    level,
    category,
    message: safeMsg,
  };
  try {
    const current = getLocalDiagnostics();
    const next = [entry, ...current].slice(0, 80);
    localStorage.setItem(DIAG_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }

  // Best-effort remote reporting (ignore if offline or standalone without backend)
  void fetch(resolveApiUrl('/api/diagnostics'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      platform: isNativeAndroid() ? 'android' : isPwaStandalone() ? 'pwa' : 'web',
      level,
      category,
      message: safeMsg,
    }),
  }).catch(() => {});
}

export function initAndroidRuntime(callbacks: {
  onBackButton: () => boolean;
  onAppBackground?: () => void;
  onAppForeground?: () => void;
}): () => void {
  installNativeApiFetchInterceptor();

  const onWindowError = (event: ErrorEvent) => {
    logClientDiagnostic('error', 'window.error', event.message || 'Unhandled error');
  };
  const onRejection = (event: PromiseRejectionEvent) => {
    const reason =
      event.reason instanceof Error ? event.reason.message : String(event.reason || 'Rejection');
    logClientDiagnostic('error', 'unhandledrejection', reason);
  };
  window.addEventListener('error', onWindowError);
  window.addEventListener('unhandledrejection', onRejection);

  const cleanups: Array<() => void> = [
    () => window.removeEventListener('error', onWindowError),
    () => window.removeEventListener('unhandledrejection', onRejection),
  ];

  if (isNativeAndroid()) {
    void StatusBar.setStyle({ style: Style.Dark }).catch(() => {});
    void StatusBar.setBackgroundColor({ color: '#06140F' }).catch(() => {});
    void StatusBar.setOverlaysWebView({ overlay: false }).catch(() => {});

    const backPromise = CapApp.addListener('backButton', ({ canGoBack }) => {
      const handled = callbacks.onBackButton();
      if (!handled && !canGoBack) {
        void CapApp.minimizeApp();
      } else if (!handled && canGoBack) {
        window.history.back();
      }
    });

    const statePromise = CapApp.addListener('appStateChange', ({ isActive }) => {
      if (!isActive) {
        callbacks.onAppBackground?.();
      } else {
        callbacks.onAppForeground?.();
      }
    });

    const kbdPromise = Keyboard.addListener('keyboardDidShow', () => {
      const active = document.activeElement as HTMLElement | null;
      if (active && (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA' || active.tagName === 'SELECT')) {
        setTimeout(() => {
          active.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }, 80);
      }
    });

    cleanups.push(() => {
      void backPromise.then((h) => h.remove());
      void statePromise.then((h) => h.remove());
      void kbdPromise.then((h) => h.remove());
    });
  } else {
    const onVis = () => {
      if (document.visibilityState === 'hidden') {
        callbacks.onAppBackground?.();
      } else if (document.visibilityState === 'visible') {
        callbacks.onAppForeground?.();
      }
    };
    document.addEventListener('visibilitychange', onVis);
    cleanups.push(() => document.removeEventListener('visibilitychange', onVis));
  }

  return () => {
    cleanups.forEach((fn) => fn());
  };
}

export async function ensureMicPermissionOnDemand(): Promise<boolean> {
  if (!isNativeAndroid()) return true;
  try {
    const res = await BornoNative.checkAndRequestMicPermission();
    return Boolean(res.granted);
  } catch {
    return true;
  }
}

export async function ensureNotificationPermissionOnDemand(): Promise<boolean> {
  if (!isNativeAndroid()) return false;
  try {
    const res = await BornoNative.checkAndRequestNotificationPermission();
    return Boolean(res.granted);
  } catch {
    return false;
  }
}

export async function setKeepScreenOn(enabled: boolean): Promise<void> {
  if (!isNativeAndroid()) return;
  try {
    await BornoNative.setKeepScreenOn({ enabled });
  } catch {
    // ignore
  }
}

export async function getAndroidDeviceDiagnostics() {
  if (!isNativeAndroid()) return null;
  try {
    return await BornoNative.getDeviceDiagnostics();
  } catch {
    return null;
  }
}

export function getBornoNativePlugin(): BornoNativePluginInterface {
  return BornoNative;
}

export async function getNativeFirebaseAppCheckToken(forceRefresh = false): Promise<{
  ok: boolean;
  token?: string;
  expireTimeMillis?: number;
  errorCode?: string;
  reason?: string;
}> {
  if (!isNativeAndroid()) {
    return { ok: false, errorCode: 'not_android', reason: 'Not running on native Android.' };
  }
  try {
    return await BornoNative.getFirebaseAppCheckToken({ forceRefresh });
  } catch (err) {
    return {
      ok: false,
      errorCode: 'native_app_check_error',
      reason: err instanceof Error ? err.message : 'Native Android App Check plugin error.',
    };
  }
}

function inferFileLang(name: string): ProjectFile['language'] {
  const l = name.toLowerCase();
  if (l.endsWith('.tsx')) return 'tsx';
  if (l.endsWith('.jsx')) return 'jsx';
  if (l.endsWith('.ts')) return 'typescript';
  if (l.endsWith('.js') || l.endsWith('.mjs')) return 'javascript';
  if (l.endsWith('.html') || l.endsWith('.htm')) return 'html';
  if (l.endsWith('.css')) return 'css';
  if (l.endsWith('.json')) return 'json';
  if (l.endsWith('.svg')) return 'svg';
  if (l.endsWith('.srt')) return 'srt';
  if (l.endsWith('.md')) return 'markdown';
  if (l.endsWith('.txt')) return 'markdown';
  return 'asset';
}

export function extractReadableTextFromPdfBytes(bytes: Uint8Array): string {
  // Lightweight PDF text stream/literal extractor without heavy native deps
  const decoder = new TextDecoder('latin1');
  const raw = decoder.decode(bytes);
  const matches: string[] = [];
  const tjRegex = /\(([^()\\]{2,200})\)\s*Tj/g;
  let m: RegExpExecArray | null;
  while ((m = tjRegex.exec(raw)) !== null && matches.length < 400) {
    const cleaned = m[1].replace(/[^\x20-\x7E\u0980-\u09FF\u0900-\u097F\u0600-\u06FF\s.,!?:-]/g, '').trim();
    if (cleaned.length > 1) matches.push(cleaned);
  }
  if (matches.length === 0) {
    return '/* PDF attached as studio document; paste script text or ask AI Agent to structure scenes. */';
  }
  return matches.join('\n');
}

function base64ToUint8Array(b64: string): Uint8Array {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return bytes;
}

export async function pickStudioFilesViaNativeSaf(): Promise<ProjectFile[] | null> {
  if (!isNativeAndroid()) return null;
  const result = await BornoNative.pickDocuments({ multiple: true });
  if (result.cancelled || !result.files?.length) return [];

  const collected: ProjectFile[] = [];
  for (const item of result.files) {
    const lower = item.name.toLowerCase();
    if (lower.endsWith('.zip') && item.base64Data) {
      const zip = await JSZip.loadAsync(item.base64Data, { base64: true });
      const entries = Object.values(zip.files).filter((z) => !z.dir);
      for (const entry of entries.slice(0, 60)) {
        if (entry.name.includes('node_modules/') || entry.name.startsWith('__MACOSX')) continue;
        const isText = /\.(tsx|ts|jsx|js|mjs|html|htm|css|json|svg|srt|md|txt)$/i.test(entry.name);
        if (isText) {
          const txt = await entry.async('text');
          collected.push({
            path: entry.name,
            content: txt,
            language: inferFileLang(entry.name),
            sizeBytes: txt.length,
          });
        } else if (/\.(png|jpe?g|webp|gif|mp3|wav|woff2?)$/i.test(entry.name)) {
          const b64 = await entry.async('base64');
          const ext = entry.name.split('.').pop()?.toLowerCase() || 'octet-stream';
          const mime =
            ext === 'png'
              ? 'image/png'
              : ext === 'jpg' || ext === 'jpeg'
                ? 'image/jpeg'
                : ext === 'mp3'
                  ? 'audio/mpeg'
                  : 'application/octet-stream';
          collected.push({
            path: entry.name,
            content: `data:${mime};base64,${b64}`,
            language: 'asset',
            isBinaryDataUrl: true,
            mimeType: mime,
          });
        }
      }
      continue;
    }

    if (lower.endsWith('.pdf') && item.base64Data) {
      const extracted = extractReadableTextFromPdfBytes(base64ToUint8Array(item.base64Data));
      collected.push({
        path: `${item.name}.txt`,
        content: extracted,
        language: 'markdown',
        sizeBytes: extracted.length,
      });
      continue;
    }

    if (item.encoding === 'utf8' && typeof item.textContent === 'string') {
      collected.push({
        path: item.name,
        content: item.textContent,
        language: inferFileLang(item.name),
        sizeBytes: item.size,
      });
    } else if (item.base64Data) {
      collected.push({
        path: item.name,
        content: `data:${item.mimeType};base64,${item.base64Data}`,
        language: 'asset',
        isBinaryDataUrl: true,
        mimeType: item.mimeType,
      });
    }
  }
  return collected;
}

export function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const str = String(reader.result || '');
      resolve(str.includes(',') ? str.split(',')[1] : str);
    };
    reader.onerror = () => reject(new Error('Failed to encode file data.'));
    reader.readAsDataURL(blob);
  });
}

export async function saveExportedFileToDevice(params: {
  blob: Blob;
  fileName: string;
  mimeType: string;
}): Promise<{ savedNatively: boolean; displayPath?: string }> {
  if (isNativeAndroid()) {
    const base64Data = await blobToBase64(params.blob);
    const saved = await BornoNative.saveMediaToDevice({
      fileName: params.fileName,
      mimeType: params.mimeType,
      base64Data,
      subFolder: 'BornoMotion',
    });

    const notifGranted = await ensureNotificationPermissionOnDemand();
    if (notifGranted) {
      void LocalNotifications.schedule({
        notifications: [
          {
            id: Math.floor(Date.now() % 100000),
            title: 'BornoMotion',
            body: `${saved.fileName} (${saved.displayPath})`,
          },
        ],
      }).catch(() => {});
    }
    return { savedNatively: true, displayPath: saved.displayPath };
  }

  const url = URL.createObjectURL(params.blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = params.fileName;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
  return { savedNatively: false };
}

export async function shareExportedFile(params: {
  blob?: Blob;
  fileName?: string;
  title: string;
  text: string;
}): Promise<boolean> {
  if (isNativeAndroid() && params.blob && params.fileName) {
    try {
      const base64Data = await blobToBase64(params.blob);
      const safeName = params.fileName.replace(/[^a-zA-Z0-9._-]/g, '_');
      const writeRes = await Filesystem.writeFile({
        path: safeName,
        data: base64Data,
        directory: Directory.Cache,
      });
      await Share.share({
        title: params.title,
        text: params.text,
        url: writeRes.uri,
        dialogTitle: params.title,
      });
      return true;
    } catch (err) {
      logClientDiagnostic('warn', 'native.share', err instanceof Error ? err.message : 'Share failed');
    }
  }

  if (navigator.share) {
    try {
      if (params.blob && params.fileName && typeof File !== 'undefined') {
        const f = new File([params.blob], params.fileName, { type: params.blob.type || 'application/octet-stream' });
        if ((navigator as Navigator & { canShare?: (d: ShareData) => boolean }).canShare?.({ files: [f] })) {
          await navigator.share({ title: params.title, text: params.text, files: [f] });
          return true;
        }
      }
      await navigator.share({ title: params.title, text: params.text });
      return true;
    } catch {
      return false;
    }
  }
  return false;
}

export async function uploadBlobInChunks(params: {
  blob: Blob;
  fileName: string;
  mimeType: string;
  onProgress?: (pct: number) => void;
}): Promise<string> {
  const base64Full = await blobToBase64(params.blob);
  const chunkSize = 700_000;
  const totalChunks = Math.max(1, Math.ceil(base64Full.length / chunkSize));
  const uploadId = `up-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

  for (let i = 0; i < totalChunks; i++) {
    const slice = base64Full.slice(i * chunkSize, (i + 1) * chunkSize);
    const res = await fetchWithRetry(
      resolveApiUrl('/api/render/upload-chunk'),
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          uploadId,
          chunkIndex: i,
          totalChunks,
          fileName: params.fileName,
          mimeType: params.mimeType,
          chunkBase64: slice,
        }),
      },
      3,
    );
    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      throw new Error(errData.error || `Chunk ${i + 1}/${totalChunks} upload failed.`);
    }
    params.onProgress?.(Math.round(((i + 1) / totalChunks) * 45));
  }
  return uploadId;
}
