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

export async function getAppCheckHeaders(): Promise<Record<string, string>> {
  if (!appCheckInstance) return {};
  try {
    const res = await getToken(appCheckInstance, false);
    if (res?.token) {
      return { 'X-Firebase-AppCheck': res.token };
    }
  } catch (err) {
    console.warn('Firebase App Check token unavailable:', err);
  }
  return {};
}
