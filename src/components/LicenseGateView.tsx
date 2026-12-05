import React, { useRef, useState } from 'react';
import {
  AlertTriangle,
  Globe,
  KeyRound,
  Loader2,
} from 'lucide-react';
import type { ClientLicenseState, UILanguage } from '../types/bornomotion';
import {
  LANGUAGE_OPTIONS,
  localizeLicenseError,
  t,
} from '../i18n/translations';
import {
  getOrCreateDeviceInfo,
  normalizeLicenseKeyInput,
  saveStoredLicenseState,
} from '../utils/licenseClient';
import { hasConfiguredApiBackend, resolveApiUrl } from '../utils/androidBridge';
import { getAppCheckDiagnostics, getAppCheckHeaders } from '../firebaseAppCheck';
import { BrandLogo } from './BrandLogo';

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
  const keyInputRef = useRef<HTMLInputElement | null>(null);

  const { deviceId, deviceLabel } = getOrCreateDeviceInfo();

  const handleActivate = async (e: React.FormEvent) => {
    e.preventDefault();
    // Read the field's live DOM value as well as state: a paste that did not
    // sync into React state must never look like an empty field.
    const rawKey = keyInputRef.current?.value ?? licenseKey;
    const normalizedKey = normalizeLicenseKeyInput(rawKey);
    if (!normalizedKey) {
      setErrorCode('empty');
      setErrorMsg(copy.license.emptyKeyError);
      keyInputRef.current?.focus();
      return;
    }
    if (normalizedKey !== licenseKey) {
      setLicenseKey(normalizedKey);
    }
    if (!hasConfiguredApiBackend()) {
      setErrorCode('network');
      setErrorMsg(copy.license.networkError);
      return;
    }
    setBusy(true);
    setErrorMsg(null);
    setErrorCode(undefined);
    try {
      const appCheckHeaders = await getAppCheckHeaders();
      const res = await fetch(resolveApiUrl('/api/license/activate'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...appCheckHeaders },
        body: JSON.stringify({
          licenseKey: normalizedKey,
          deviceId,
          deviceLabel,
        }),
      });
      const contentType = res.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) {
        setErrorCode('network');
        setErrorMsg(copy.license.networkError);
        return;
      }
      const data = (await res.json()) as ClientLicenseState & { error?: string; setupStatus?: string; appCheckRequired?: boolean };
      if (res.status === 503 || data.setupStatus === 'setup_pending') {
        setErrorCode('setup_pending');
        setErrorMsg(copy.license.setupPendingError);
        return;
      }
      if (!res.ok || !data.activated) {
        const resolvedCode = data.errorCode || (res.status >= 500 ? 'network' : 'invalid');
        setErrorCode(resolvedCode);
        let message = localizeLicenseError(resolvedCode, data.errorMessage || data.error, lang);
        if ((resolvedCode as string) === 'appcheck_required' || data.appCheckRequired) {
          const diag = getAppCheckDiagnostics();
          message += ` [AppCheck: configured=${diag.configured} initialized=${diag.initialized} error=${diag.lastError || 'none'}]`;
        }
        setErrorMsg(message);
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
    const normalizedKey = normalizeLicenseKeyInput(licenseKey);
    if (!normalizedKey || !hasConfiguredApiBackend()) return;
    const appCheckHeaders = await getAppCheckHeaders();
    await fetch(resolveApiUrl('/api/license/request-renewal'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...appCheckHeaders },
      body: JSON.stringify({
        licenseKey: normalizedKey,
        deviceId,
        requestedPlan: '30d',
        message: 'Requested renewal from activation screen',
      }),
    });
    setRenewalSent(true);
  };

  return (
    <div className="flex-1 w-full flex flex-col min-h-0 bg-[#06140F] text-[#ECFDF5] px-3.5 py-2.5 sm:px-8 sm:py-5">
      <header className="max-w-5xl w-full mx-auto flex items-center justify-between gap-2.5 shrink-0 py-1">
        <BrandLogo size="sm" showTagline tagline={copy.tagline} />
        <div className="relative inline-flex items-center shrink-0">
          <Globe className="w-3.5 h-3.5 text-[#E5B84B] absolute start-2.5 pointer-events-none" />
          <select
            value={lang}
            aria-label={copy.settings.interfaceLanguage}
            onChange={(e) => onChangeLang(e.target.value as UILanguage)}
            className="min-h-[36px] ps-7 pe-2.5 py-1 rounded-xl bg-[#0B1F18] hover:bg-[#102A21] border border-emerald-500/20 hover:border-[#E5B84B]/35 text-xs font-medium text-[#ECFDF5] cursor-pointer focus:outline-none focus:border-[#E5B84B]"
          >
            {LANGUAGE_OPTIONS.map((opt) => (
              <option key={opt.code} value={opt.code}>
                {opt.nativeName}
              </option>
            ))}
          </select>
        </div>
      </header>

      <main className="max-w-5xl w-full mx-auto flex-1 min-h-0 overflow-y-auto flex flex-col py-2.5 sm:py-5">
        <div className="my-auto max-w-md sm:max-w-lg w-full mx-auto rounded-2xl bg-[#0B1F18] border border-[#E5B84B]/22 p-5 sm:p-7 space-y-4 sm:space-y-5">
          <div className="text-center">
            <BrandLogo layout="stacked" size="md" />
            <p className="mt-2.5 text-xs font-semibold tracking-wide text-[#E5B84B]">
              {copy.license.badge}
            </p>
            <h1 className="mt-1 text-lg sm:text-2xl font-bold text-[#ECFDF5] headline-balance">
              {copy.license.title}
            </h1>
            <p className="mt-1.5 text-xs sm:text-sm text-[#93B8AA] leading-relaxed">
              {copy.license.subtitle}
            </p>
          </div>

          <form onSubmit={handleActivate} className="space-y-3.5 sm:space-y-4">
            <div>
              <label className="block text-xs font-medium text-[#ECFDF5]/90 mb-1.5">
                {copy.license.keyLabel}
              </label>
              <div className="relative">
                <KeyRound className="w-4 h-4 text-[#E5B84B]/80 absolute start-3.5 top-1/2 -translate-y-1/2" />
                <input
                  ref={keyInputRef}
                  type="text"
                  value={licenseKey}
                  onChange={(e) => {
                    setLicenseKey(e.target.value.toUpperCase());
                    if (errorMsg) setErrorMsg(null);
                    if (errorCode) setErrorCode(undefined);
                  }}
                  placeholder={copy.license.placeholder}
                  className="w-full min-h-[46px] rounded-xl bg-[#06140F] border border-emerald-500/25 focus:border-[#E5B84B] focus:outline-none ps-10 pe-4 text-sm font-mono-tabular text-[#ECFDF5] tracking-wider placeholder:text-[#63887A]"
                />
              </div>
            </div>

            {errorMsg && (
              <div className="rounded-xl bg-red-950/40 border border-red-500/35 p-3 space-y-1.5">
                <div className="flex items-start gap-2 text-xs text-red-200">
                  <AlertTriangle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                  <div>
                    <div className="font-semibold text-red-300 uppercase text-[11px]">
                      {errorCode ? errorCode.replace(/_/g, ' ') : 'Error'}
                    </div>
                    <p className="mt-0.5 leading-relaxed">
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
              className="w-full min-h-[46px] sm:min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-60 text-[#04120C] font-semibold text-sm transition-colors cursor-pointer"
            >
              {busy && <Loader2 className="w-4 h-4 animate-spin" />}
              {busy ? copy.license.activatingBtn : copy.license.activateBtn}
            </button>
          </form>

          <div className="pt-3 border-t border-emerald-500/12 text-[11px] font-mono-tabular text-[#7FA697] flex flex-wrap items-center justify-between gap-1.5">
            <span className="truncate max-w-full">
              {copy.license.deviceIdLabel}: {deviceId}
            </span>
            <span className="truncate max-w-full">{deviceLabel}</span>
          </div>
        </div>
      </main>

      <footer className="max-w-5xl w-full mx-auto shrink-0 pt-2 pb-1 text-center text-[11px] sm:text-xs text-[#7FA697]">
        {copy.license.footerText}
      </footer>
    </div>
  );
};
