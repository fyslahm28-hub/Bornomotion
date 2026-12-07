import { createRoot } from 'react-dom/client';
import { Capacitor } from '@capacitor/core';
import App from './App.tsx';
import { FirebaseErrorBoundary } from './components/FirebaseErrorBoundary';
import { installHtmlJsonGuard } from './utils/androidBridge';
import './index.css';

// Fix 1: সার্ভার HTML দিলে res.json() বাংলায় আসল কারণ জানাবে — রেন্ডারের আগেই চালু।
installHtmlJsonGuard();

// Service worker policy: PWA caching is for the web build only. Inside the
// Capacitor Android WebView a precaching service worker serves stale JS
// across app updates, which misreports errors and can break booting.
// On native, unregister any leftover service worker and drop its caches
// once, then reload so the fresh bundle from the APK takes over.
async function setupServiceWorker(): Promise<void> {
  if (!('serviceWorker' in navigator)) return;
  if (Capacitor.isNativePlatform() || import.meta.env.DEV) {
    try {
      const registrations = await navigator.serviceWorker.getRegistrations();
      const hadController = Boolean(navigator.serviceWorker.controller);
      if (registrations.length > 0) {
        await Promise.all(registrations.map((reg) => reg.unregister().catch(() => false)));
      }
      if ('caches' in window) {
        const keys = await caches.keys().catch(() => [] as string[]);
        await Promise.all(keys.map((key) => caches.delete(key).catch(() => false)));
      }
      if (hadController && !sessionStorage.getItem('borno-sw-cleaned')) {
        sessionStorage.setItem('borno-sw-cleaned', '1');
        window.location.reload();
      }
    } catch {
      // Best effort only; the app must still boot.
    }
    return;
  }
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => undefined);
  });
}

void setupServiceWorker();

createRoot(document.getElementById('root')!).render(
  <FirebaseErrorBoundary>
    <App />
  </FirebaseErrorBoundary>,
);
