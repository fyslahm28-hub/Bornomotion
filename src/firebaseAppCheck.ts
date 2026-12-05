import { initializeApp, type FirebaseApp } from 'firebase/app';
import {
  getToken,
  initializeAppCheck,
  ReCaptchaEnterpriseProvider,
  type AppCheck,
} from 'firebase/app-check';
import firebaseConfig from '../firebase-applet-config.json';
import {
  getNativeFirebaseAppCheckToken,
  isNativeAndroid,
  resolveApiUrl,
} from './utils/androidBridge';

// Lightweight Firebase bootstrap: app + App Check only.
// Auth/Firestore/Functions live in ./firebase so the initial bundle
// (license gate, home shell) does not carry those SDKs.

export const app: FirebaseApp = initializeApp(firebaseConfig);

let appCheckInstance: AppCheck | null = null;
let lastAppCheckDiagnostic: string | null = null;
let dynamicSiteKeyLookup: Promise<AppCheck | null> | null = null;

const buildTimeSiteKey =
  (import.meta.env.VITE_FIREBASE_APPCHECK_SITE_KEY as string | undefined)?.trim() ||
  firebaseConfig.recaptchaSiteKey?.trim() ||
  '';

function initWebAppCheckWithKey(siteKey: string): AppCheck | null {
  if (typeof window === 'undefined' || isNativeAndroid() || !siteKey) return null;
  if (appCheckInstance) return appCheckInstance;
  try {
    appCheckInstance = initializeAppCheck(app, {
      provider: new ReCaptchaEnterpriseProvider(siteKey),
      isTokenAutoRefreshEnabled: true,
    });
    return appCheckInstance;
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    lastAppCheckDiagnostic = `Web App Check init failed: ${msg}`;
    console.warn('Firebase App Check initialization skipped:', err);
    return null;
  }
}

if (typeof window !== 'undefined' && !isNativeAndroid() && buildTimeSiteKey) {
  initWebAppCheckWithKey(buildTimeSiteKey);
}

export const appCheck = appCheckInstance;

export function getLastAppCheckDiagnostic(): string | null {
  return lastAppCheckDiagnostic;
}

async function ensureWebAppCheckInstance(): Promise<AppCheck | null> {
  if (appCheckInstance) return appCheckInstance;
  if (isNativeAndroid()) return null;
  if (buildTimeSiteKey) return initWebAppCheckWithKey(buildTimeSiteKey);
  if (dynamicSiteKeyLookup) return dynamicSiteKeyLookup;

  dynamicSiteKeyLookup = (async () => {
    try {
      const res = await fetch(resolveApiUrl('/api/health'));
      if (!res.ok) return null;
      const data = (await res.json()) as { appCheckSiteKey?: string };
      const runtimeKey = data.appCheckSiteKey?.trim();
      if (!runtimeKey) {
        lastAppCheckDiagnostic = 'reCAPTCHA Enterprise site key is not configured.';
        return null;
      }
      return initWebAppCheckWithKey(runtimeKey);
    } catch {
      return null;
    }
  })();

  return dynamicSiteKeyLookup;
}

function withTimeout<T>(promise: Promise<T>, ms: number, timeoutMessage: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = window.setTimeout(() => reject(new Error(timeoutMessage)), ms);
    promise.then(
      (val) => {
        window.clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        window.clearTimeout(timer);
        reject(err);
      },
    );
  });
}

export async function getAppCheckHeaders(): Promise<Record<string, string>> {
  lastAppCheckDiagnostic = null;

  // Native Android APK: obtain Firebase App Check token via Play Integrity (no reCAPTCHA WebView checks)
  if (isNativeAndroid()) {
    try {
      const nativeRes = await withTimeout(
        getNativeFirebaseAppCheckToken(false),
        12000,
        'Android Play Integrity App Check request timed out.',
      );
      if (nativeRes.ok && nativeRes.token) {
        return { 'X-Firebase-AppCheck': nativeRes.token };
      }
      lastAppCheckDiagnostic =
        nativeRes.reason || nativeRes.errorCode || 'Android Play Integrity App Check token unavailable.';
      console.warn('Android Firebase App Check token unavailable:', lastAppCheckDiagnostic);
    } catch (err) {
      lastAppCheckDiagnostic = err instanceof Error ? err.message : 'Android App Check error.';
      console.warn('Android Firebase App Check failed:', lastAppCheckDiagnostic);
    }
    return {};
  }

  // Web / PWA: use Firebase Web App Check (reCAPTCHA Enterprise)
  const instance = await ensureWebAppCheckInstance();
  if (!instance) {
    if (!lastAppCheckDiagnostic) {
      lastAppCheckDiagnostic = 'Web App Check site key (VITE_FIREBASE_APPCHECK_SITE_KEY) is not configured.';
    }
    return {};
  }

  try {
    const res = await withTimeout(
      getToken(instance, false),
      12000,
      'Web reCAPTCHA App Check token request timed out.',
    );
    if (res?.token) {
      return { 'X-Firebase-AppCheck': res.token };
    }
    lastAppCheckDiagnostic = 'Empty Firebase App Check token returned.';
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    lastAppCheckDiagnostic = `Web App Check token unavailable (${msg}). Ensure this domain is allowlisted in Google Cloud reCAPTCHA Enterprise.`;
    console.warn('Firebase App Check token unavailable:', err);
  }
  return {};
}
