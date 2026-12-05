import { initializeApp, type FirebaseApp } from 'firebase/app';
import {
  getToken,
  initializeAppCheck,
  ReCaptchaEnterpriseProvider,
  type AppCheck,
} from 'firebase/app-check';
import firebaseConfig from '../firebase-applet-config.json';

// Lightweight Firebase bootstrap: app + App Check only.
// Auth/Firestore/Functions live in ./firebase so the initial bundle
// (license gate, home shell) does not carry those SDKs.

export const app: FirebaseApp = initializeApp(firebaseConfig);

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

export function getAppCheckDiagnostics(): { configured: boolean; initialized: boolean; lastError: string } {
  return {
    configured: Boolean(configuredSiteKey),
    initialized: Boolean(appCheckInstance),
    lastError: lastAppCheckError,
  };
}

export async function getAppCheckHeaders(): Promise<Record<string, string>> {
  if (!appCheckInstance) {
    lastAppCheckError = configuredSiteKey ? 'appcheck-not-initialized' : 'appcheck-site-key-missing';
    return {};
  }
  try {
    let res = await getToken(appCheckInstance, false);
    if (!res?.token) {
      res = await getToken(appCheckInstance, true);
    }
    if (res?.token) {
      lastAppCheckError = '';
      return { 'X-Firebase-AppCheck': res.token };
    }
    lastAppCheckError = 'appcheck-empty-token';
  } catch (err) {
    const code = (err as { code?: string })?.code || (err instanceof Error ? err.message : String(err));
    lastAppCheckError = String(code).slice(0, 160);
    console.warn('Firebase App Check token unavailable:', err);
    try {
      const res = await getToken(appCheckInstance, true);
      if (res?.token) {
        lastAppCheckError = '';
        return { 'X-Firebase-AppCheck': res.token };
      }
    } catch {
      // keep first error for diagnostics
    }
    // One delayed retry: on slow/flaky mobile networks the reCAPTCHA token
    // exchange often succeeds a few seconds later.
    await new Promise((resolve) => setTimeout(resolve, 2500));
    try {
      const res = await getToken(appCheckInstance, true);
      if (res?.token) {
        lastAppCheckError = '';
        return { 'X-Firebase-AppCheck': res.token };
      }
    } catch {
      // keep first error for diagnostics
    }
  }
  return {};
}
