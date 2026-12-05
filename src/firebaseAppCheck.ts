import { initializeApp, type FirebaseApp } from 'firebase/app';
import {
  getToken,
  initializeAppCheck,
  ReCaptchaEnterpriseProvider,
  type AppCheck,
} from 'firebase/app-check';
import { Capacitor } from '@capacitor/core';
import firebaseConfig from '../firebase-applet-config.json';

// Lightweight Firebase bootstrap: app + App Check only.
// Auth/Firestore/Functions live in ./firebase so the initial bundle
// (license gate, home shell) does not carry those SDKs.
//
// App Check attestation strategy:
// - Native Android: Play Integrity via @capacitor-firebase/app-check
//   (reCAPTCHA JS is unreliable inside Android WebViews). If the native
//   token cannot be obtained (e.g. sideloaded build rejected by Play
//   Integrity), fall back to the web reCAPTCHA token so the app keeps
//   working instead of hard-failing license activation.
// - Web / PWA / AI Studio preview: reCAPTCHA Enterprise as before.

export const app: FirebaseApp = initializeApp(firebaseConfig);

const isNativeAndroid =
  typeof window !== 'undefined' &&
  Capacitor.isNativePlatform() &&
  Capacitor.getPlatform() === 'android';

let appCheckInstance: AppCheck | null = null;
const configuredSiteKey =
  (import.meta.env.VITE_FIREBASE_APPCHECK_SITE_KEY as string | undefined)?.trim() ||
  firebaseConfig.recaptchaSiteKey?.trim() ||
  '';

if (typeof window !== 'undefined' && configuredSiteKey) {
  try {
    appCheckInstance = initializeAppCheck(app, {
      provider: new ReCaptchaEnterpriseProvider(configuredSiteKey),
      isTokenAutoRefreshEnabled: true,
    });
  } catch (err) {
    console.warn('Firebase App Check initialization skipped:', err);
  }
}

export const appCheck = appCheckInstance;

let lastAppCheckError = '';
let nativeInitPromise: Promise<boolean> | null = null;

export function getAppCheckDiagnostics(): { configured: boolean; initialized: boolean; lastError: string } {
  return {
    configured: isNativeAndroid ? true : Boolean(configuredSiteKey),
    initialized: isNativeAndroid ? nativeInitPromise !== null : Boolean(appCheckInstance),
    lastError: lastAppCheckError,
  };
}

async function getNativeAppCheckToken(): Promise<string | null> {
  try {
    const { FirebaseAppCheck } = await import('@capacitor-firebase/app-check');
    if (!nativeInitPromise) {
      nativeInitPromise = (async () => {
        await FirebaseAppCheck.initialize({ debug: false });
        await FirebaseAppCheck.setTokenAutoRefreshEnabled({ enabled: true }).catch(() => undefined);
        return true;
      })().catch((err) => {
        nativeInitPromise = null;
        throw err;
      });
    }
    await nativeInitPromise;
    let result = await FirebaseAppCheck.getToken({ forceRefresh: false });
    if (!result?.token) {
      result = await FirebaseAppCheck.getToken({ forceRefresh: true });
    }
    return result?.token || null;
  } catch (err) {
    const code = (err as { code?: string })?.code || (err instanceof Error ? err.message : String(err));
    lastAppCheckError = `play-integrity: ${String(code).slice(0, 140)}`;
    console.warn('Play Integrity App Check token unavailable, falling back to reCAPTCHA:', err);
    return null;
  }
}

async function getWebAppCheckToken(): Promise<string | null> {
  if (!appCheckInstance) {
    lastAppCheckError = configuredSiteKey ? 'appcheck-not-initialized' : 'appcheck-site-key-missing';
    return null;
  }
  try {
    let res = await getToken(appCheckInstance, false);
    if (!res?.token) {
      res = await getToken(appCheckInstance, true);
    }
    if (res?.token) return res.token;
    lastAppCheckError = 'appcheck-empty-token';
  } catch (err) {
    const code = (err as { code?: string })?.code || (err instanceof Error ? err.message : String(err));
    lastAppCheckError = String(code).slice(0, 160);
    console.warn('Firebase App Check token unavailable:', err);
    try {
      const res = await getToken(appCheckInstance, true);
      if (res?.token) return res.token;
    } catch {
      // keep first error for diagnostics
    }
    // One delayed retry: on slow/flaky mobile networks the reCAPTCHA token
    // exchange often succeeds a few seconds later.
    await new Promise((resolve) => setTimeout(resolve, 2500));
    try {
      const res = await getToken(appCheckInstance, true);
      if (res?.token) return res.token;
    } catch {
      // keep first error for diagnostics
    }
  }
  return null;
}

export async function getAppCheckHeaders(): Promise<Record<string, string>> {
  if (isNativeAndroid) {
    const nativeToken = await getNativeAppCheckToken();
    if (nativeToken) {
      lastAppCheckError = '';
      return { 'X-Firebase-AppCheck': nativeToken };
    }
    // Native attestation unavailable: fall back to reCAPTCHA so sideloaded
    // or otherwise Play-Integrity-rejected installs can still activate.
    const webToken = await getWebAppCheckToken();
    if (webToken) {
      lastAppCheckError = '';
      return { 'X-Firebase-AppCheck': webToken };
    }
    return {};
  }
  const webToken = await getWebAppCheckToken();
  if (webToken) {
    lastAppCheckError = '';
    return { 'X-Firebase-AppCheck': webToken };
  }
  return {};
}
