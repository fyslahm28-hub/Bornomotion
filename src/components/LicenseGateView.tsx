import React, { useState } from 'react';
import {
  AlertTriangle,
  Globe,
  KeyRound,
  Loader2,
  Sparkles,
} from 'lucide-react';
import type { ClientLicenseState, UILanguage } from '../types/bornomotion';
import {
  LANGUAGE_OPTIONS,
  localizeLicenseError,
  t,
} from '../i18n/translations';
import { getOrCreateDeviceInfo, saveStoredLicenseState } from '../utils/licenseClient';
import { getAppCheckHeaders } from '../firebase';

interface LicenseGateViewProps {
  lang: UILanguage;
  initialState: ClientLicenseState | null;
  onChangeLang: (lang: UILanguage) => void;
  onActivated: (state: ClientLicenseState) => void;
}

export const LicenseGateView: React.FC<LicenseGateViewProps> = ({
  lang,
  initialState,
  onChangeLang,
  onActivated,
}) => {
  const copy = t(lang);
  const [licenseKey, setLicenseKey] = useState(initialState?.licenseKey || '');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(() =>
    initialState?.errorCode || initialState?.errorMessage
      ? localizeLicenseError(initialState.errorCode, initialState.errorMessage, lang)
      : null,
  );
  const [errorCode, setErrorCode] = useState<string | undefined>(initialState?.errorCode);
  const [renewalSent, setRenewalSent] = useState(false);

  const { deviceId, deviceLabel } = getOrCreateDeviceInfo();

  const handleActivate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!licenseKey.trim()) {
      setErrorCode('invalid');
      setErrorMsg(copy.license.emptyKeyError);
      return;
    }
    setBusy(true);
    setErrorMsg(null);
    setErrorCode(undefined);
    try {
      const appCheckHeaders = await getAppCheckHeaders();
      const res = await fetch('/api/license/activate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...appCheckHeaders },
        body: JSON.stringify({
          licenseKey: licenseKey.trim(),
          deviceId,
          deviceLabel,
        }),
      });
      const data = (await res.json()) as ClientLicenseState & { error?: string; setupStatus?: string };
      if (res.status === 503 || data.setupStatus === 'setup_pending') {
        setErrorCode('setup_pending');
        setErrorMsg(copy.license.setupPendingError);
        return;
      }
      if (!res.ok || !data.activated) {
        setErrorCode(data.errorCode);
        setErrorMsg(localizeLicenseError(data.errorCode, data.errorMessage || data.error, lang));
        return;
      }
      saveStoredLicenseState(data);
      onActivated(data);
    } catch {
      setErrorCode('network');
      setErrorMsg(copy.license.networkError);
    } finally {
      setBusy(false);
    }
  };

  const handleRequestRenewal = async () => {
    if (!licenseKey.trim()) return;
    const appCheckHeaders = await getAppCheckHeaders();
    await fetch('/api/license/request-renewal', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...appCheckHeaders },
      body: JSON.stringify({
        licenseKey: licenseKey.trim(),
        deviceId,
        requestedPlan: '30d',
        message: 'Requested renewal from activation screen',
      }),
    });
    setRenewalSent(true);
  };

  return (
    <div className="min-h-screen bg-[#06140F] text-[#ECFDF5] flex flex-col justify-between p-4 sm:p-8">
      <header className="max-w-5xl w-full mx-auto flex items-center justify-between gap-4">
        <div className="text-lg font-bold tracking-tight text-[#ECFDF5]">{copy.brand}</div>
        <div className="flex items-center gap-2">
          <div className="relative inline-flex items-center">
            <Globe className="w-3.5 h-3.5 text-emerald-300 absolute start-3 pointer-events-none" />
            <select
              value={lang}
              aria-label={copy.settings.interfaceLanguage}
              onChange={(e) => onChangeLang(e.target.value as UILanguage)}
              className="min-h-[36px] ps-8 pe-3 rounded-xl bg-[#0B1F18] border border-emerald-500/20 text-xs text-emerald-300 cursor-pointer focus:outline-none focus:border-emerald-400"
            >
              {LANGUAGE_OPTIONS.map((opt) => (
                <option key={opt.code} value={opt.code}>
                  {opt.nativeName}
                </option>
              ))}
            </select>
          </div>
        </div>
      </header>

      <main className="max-w-5xl w-full mx-auto my-8">
        <div className="max-w-lg mx-auto rounded-2xl bg-[#0B1F18] border border-emerald-500/20 p-6 sm:p-8 space-y-6">
          <div>
            <div className="inline-flex items-center gap-2 text-xs font-medium text-[#E5B84B] mb-2">
              <Sparkles className="w-3.5 h-3.5" />
              <span>{copy.license.badge}</span>
            </div>
            <h1 className="text-2xl font-bold text-[#ECFDF5] headline-balance">
              {copy.license.title}
            </h1>
            <p className="mt-2 text-xs sm:text-sm text-[#93B8AA] leading-relaxed">
              {copy.license.subtitle}
            </p>
          </div>

          <form onSubmit={handleActivate} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-[#93B8AA] mb-1.5">
                {copy.license.keyLabel}
              </label>
              <div className="relative">
                <KeyRound className="w-4 h-4 text-[#7FA697] absolute start-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={licenseKey}
                  onChange={(e) => setLicenseKey(e.target.value.toUpperCase())}
                  placeholder={copy.license.placeholder}
                  className="w-full min-h-[46px] rounded-xl bg-[#06140F] border border-emerald-500/25 focus:border-emerald-400 focus:outline-none ps-10 pe-4 text-sm font-mono-tabular text-[#ECFDF5] tracking-wider"
                />
              </div>
            </div>

            {errorMsg && (
              <div className="rounded-xl bg-red-950/40 border border-red-500/35 p-3.5 space-y-2">
                <div className="flex items-start gap-2 text-xs text-red-200">
                  <AlertTriangle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                  <div>
                    <div className="font-semibold text-red-300 uppercase text-[11px]">
                      {errorCode ? errorCode.replace(/_/g, ' ') : 'Error'}
                    </div>
                    <p className="mt-0.5">
                      {errorCode ? localizeLicenseError(errorCode, errorMsg, lang) : errorMsg}
                    </p>
                  </div>
                </div>
                {(errorCode === 'expired' || errorCode === 'suspended' || errorCode === 'inactive') &&
                  !renewalSent && (
                    <button
                      type="button"
                      onClick={handleRequestRenewal}
                      className="text-xs font-medium text-[#E5B84B] hover:underline cursor-pointer"
                    >
                      {copy.license.requestRenewalBtn}
                    </button>
                  )}
                {renewalSent && (
                  <p className="text-xs text-emerald-300">{copy.license.renewalSent}</p>
                )}
              </div>
            )}

            <button
              type="submit"
              disabled={busy}
              className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-60 text-[#04120C] font-semibold text-sm transition-colors cursor-pointer"
            >
              {busy && <Loader2 className="w-4 h-4 animate-spin" />}
              {busy ? copy.license.activatingBtn : copy.license.activateBtn}
            </button>
          </form>

          <div className="pt-4 border-t border-emerald-500/10 text-[11px] font-mono-tabular text-[#7FA697] flex flex-wrap justify-between gap-2">
            <span>
              {copy.license.deviceIdLabel}: {deviceId}
            </span>
            <span>{deviceLabel}</span>
          </div>
        </div>
      </main>

      <footer className="max-w-5xl w-full mx-auto text-center text-xs text-[#63887A]">
        {copy.license.footerText}
      </footer>
    </div>
  );
};
