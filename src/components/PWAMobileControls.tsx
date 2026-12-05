import React, { useEffect, useState } from 'react';
import { Download, Smartphone, WifiOff, X } from 'lucide-react';
import { Network } from '@capacitor/network';
import type { UILanguage } from '../types/bornomotion';
import { t } from '../i18n/translations';
import { isNativeAndroid, isPwaStandalone } from '../utils/androidBridge';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export const PWAInstallButton: React.FC<{ lang: UILanguage }> = ({ lang }) => {
  const copy = t(lang);
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [showIosGuide, setShowIosGuide] = useState(false);

  const isIos =
    typeof navigator !== 'undefined' &&
    /iPad|iPhone|iPod/.test(navigator.userAgent) &&
    !(window as unknown as { MSStream?: unknown }).MSStream;

  useEffect(() => {
    if (isNativeAndroid() || isPwaStandalone()) return;
    const handler = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  if (isNativeAndroid() || isPwaStandalone()) return null;
  if (!deferredPrompt && !isIos) return null;

  const handleInstall = async () => {
    if (deferredPrompt) {
      await deferredPrompt.prompt();
      const { outcome } = await deferredPrompt.userChoice;
      if (outcome === 'accepted') setDeferredPrompt(null);
      return;
    }
    if (isIos) {
      setShowIosGuide(true);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={handleInstall}
        className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-xs font-medium text-emerald-300 whitespace-nowrap shrink-0 cursor-pointer"
      >
        <Download className="w-3.5 h-3.5" />
        <span className="hidden sm:inline">{copy.mobile.pwaInstall}</span>
      </button>

      {showIosGuide && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-end sm:items-center justify-center p-4 pt-safe pb-safe"
          onClick={() => setShowIosGuide(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-2xl bg-[#0B1F18] border border-emerald-500/25 p-5 space-y-3 shadow-2xl"
          >
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-sm font-semibold text-[#ECFDF5]">
                <Smartphone className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>{copy.mobile.pwaInstall}</span>
              </div>
              <button
                type="button"
                onClick={() => setShowIosGuide(false)}
                aria-label={copy.common.close}
                className="min-w-[44px] min-h-[44px] -me-2 flex items-center justify-center rounded-xl hover:bg-[#102A21] text-[#93B8AA] hover:text-[#ECFDF5] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-[#93B8AA] leading-relaxed">{copy.mobile.pwaInstallIosHint}</p>
          </div>
        </div>
      )}
    </>
  );
};

export const OfflineIndicator: React.FC<{ lang: UILanguage }> = ({ lang }) => {
  const copy = t(lang);
  const [isOffline, setIsOffline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? !navigator.onLine : false,
  );

  useEffect(() => {
    let mounted = true;
    const onOnline = () => {
      if (mounted) setIsOffline(false);
    };
    const onOffline = () => {
      if (mounted) setIsOffline(true);
    };
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);

    void Network.getStatus()
      .then((status) => {
        if (mounted) setIsOffline(!status.connected);
      })
      .catch(() => {});

    const listener = Network.addListener('networkStatusChange', (status) => {
      if (mounted) setIsOffline(!status.connected);
    });

    return () => {
      mounted = false;
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      void listener.then((h) => h.remove());
    };
  }, []);

  if (!isOffline) return null;

  return (
    <div className="bg-amber-950/80 border-b border-[#E5B84B]/30 px-4 py-2 text-xs text-[#FDE68A] flex items-center justify-center gap-2">
      <WifiOff className="w-3.5 h-3.5 shrink-0" />
      <span>{copy.mobile.offlineBanner}</span>
    </div>
  );
};
