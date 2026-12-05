import React, { useRef, useState } from 'react';
import {
  AlertTriangle,
  Globe,
  KeyRound,
  Loader2,
  Server,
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
import {
  activateLegacyLicense,
  isLegacyLicenseKey,
  LegacyLicenseError,
  normalizeLegacyKeyInput,
} from '../utils/legacyLicense';
import {
  getApiBaseUrl,
  hasConfiguredApiBackend,
  isNativeAndroid,
  resolveApiUrl,
  setCustomApiBaseUrl,
} from '../utils/androidBridge';
import { getAppCheckHeaders, getLastAppCheckDiagnostic } from '../firebaseAppCheck';
import { BrandLogo } from './BrandLogo';

interface LicenseGateViewProps {
  lang: UILanguage;
  initialState: ClientLicenseState | null;
  onChangeLang: (lang: UILanguage) => void;
  onActivated: (state: ClientLicenseState) => void;
}

function isSafeBackendUrl(rawUrl: string): boolean {
  const trimmed = rawUrl.trim();
  if (!trimmed) return true;
  try {
    const parsed = new URL(trimmed);
    return (
      parsed.protocol === 'https:' ||
      (parsed.protocol === 'http:' &&
        (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1'))
    );
  } catch {
    return false;
  }
}

export const LicenseGateView: React.FC<LicenseGateViewProps> = ({
  lang,
  initialState,
  onChangeLang,
  onActivated,
}) => {
  const copy = t(lang);
  const formRef = useRef<HTMLFormElement | null>(null);
  const keyInputRef = useRef<HTMLInputElement | null>(null);
  const [licenseKey, setLicenseKey] = useState(initialState?.licenseKey || '');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(() =>
    initialState?.errorCode || initialState?.errorMessage
      ? localizeLicenseError(initialState.errorCode, initialState.errorMessage, lang)
      : null,
  );
  const [errorCode, setErrorCode] = useState<string | undefined>(initialState?.errorCode);
  const [technicalDetail, setTechnicalDetail] = useState<string | null>(
    initialState?.errorCode === 'app_check_required' ? initialState.errorMessage || null : null,
  );
  const [renewalSent, setRenewalSent] = useState(false);

  const nativeAndroid = isNativeAndroid();
  const [showServerConfig, setShowServerConfig] = useState<boolean>(
    () => nativeAndroid && !hasConfiguredApiBackend(),
  );
  const [serverUrlInput, setServerUrlInput] = useState<string>(() => getApiBaseUrl());
  const [serverUrlNotice, setServerUrlNotice] = useState<string | null>(null);

  const { deviceId, deviceLabel } = getOrCreateDeviceInfo();

  const handleSaveServerUrl = () => {
    const trimmed = serverUrlInput.trim();
    if (!isSafeBackendUrl(trimmed)) {
      setServerUrlNotice('HTTPS URL required (e.g. https://your-backend.onrender.com)');
      return;
    }
    setCustomApiBaseUrl(trimmed);
    setServerUrlInput(getApiBaseUrl());
    setServerUrlNotice(copy.license.serverConfigSaved);
    window.setTimeout(() => setServerUrlNotice(null), 2500);
  };

  const handleActivate = async (e: React.FormEvent) => {
    e.preventDefault();
    const rawInput = keyInputRef.current?.value ?? licenseKey;
    const normalizedKey = normalizeLicenseKeyInput(rawInput);
    if (!normalizedKey) {
      setErrorCode('empty');
      setTechnicalDetail(null);
      setErrorMsg(copy.license.emptyKeyError);
      return;
    }
    if (normalizedKey !== licenseKey) {
      setLicenseKey(normalizedKey);
    }
    if (!normalizeLegacyKeyInput(rawInput).startsWith('ABNG')) {
      setErrorCode('invalid');
      setTechnicalDetail(null);
      setErrorMsg('key ঠিক নয়। ABNG-XXXX-XXXX-XXXX ধরনের key দিন।');
      return;
    }
    {
      setBusy(true);
      setErrorMsg(null);
      setErrorCode(undefined);
      setTechnicalDetail(null);
      try {
        const activated = await activateLegacyLicense(rawInput);
        saveStoredLicenseState(activated);
        onActivated(activated);
      } catch (err) {
        const legacyError =
          err instanceof LegacyLicenseError
            ? err
            : new LegacyLicenseError('network', 'যাচাই করা যায়নি। ইন্টারনেট চেক করে আবার চেষ্টা করুন।');
        setErrorCode(
          legacyError.code === 'cancelled'
            ? 'revoked'
            : legacyError.code === 'other_device'
              ? 'already_activated'
              : legacyError.code === 'setup_pending'
                ? 'setup_pending'
                : legacyError.code === 'network'
                  ? 'network'
                  : 'invalid',
        );
        setTechnicalDetail(null);
        setErrorMsg(legacyError.message);
      } finally {
        setBusy(false);
      }
      return;
    }
    if (!hasConfiguredApiBackend()) {
      setErrorCode('network');
      setTechnicalDetail('Backend API URL is not configured for this Android APK build.');
      setErrorMsg(copy.license.networkError);
      setShowServerConfig(true);
      return;
    }
    setBusy(true);
    setErrorMsg(null);
    setErrorCode(undefined);
    setTechnicalDetail(null);
    try {
      const appCheckHeaders = await getAppCheckHeaders();
      const clientDiag = getLastAppCheckDiagnostic();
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
        setTechnicalDetail(`Unexpected non-JSON response (HTTP ${res.status})`);
        setErrorMsg(copy.license.networkError);
        if (nativeAndroid) setShowServerConfig(true);
        return;
      }
      const data = (await res.json()) as ClientLicenseState & {
        error?: string;
        setupStatus?: string;
        appCheckRequired?: boolean;
      };
      if (res.status === 503 || data.setupStatus === 'setup_pending') {
        setErrorCode('setup_pending');
        setTechnicalDetail(data.error || null);
        setErrorMsg(copy.license.setupPendingError);
        return;
      }
      if (!res.ok || !data.activated) {
        const isAppCheckError =
          res.status === 401 || Boolean(data.appCheckRequired) || data.errorCode === 'app_check_required';
        const resolvedCode = isAppCheckError
          ? 'app_check_required'
          : data.errorCode || (res.status >= 500 ? 'network' : 'invalid');
        setErrorCode(resolvedCode);
        const detailParts = [clientDiag, data.errorMessage || data.error].filter(
          (item): item is string => Boolean(item && item.trim()),
        );
        setTechnicalDetail(
          resolvedCode === 'app_check_required' || resolvedCode === 'network'
            ? [...new Set(detailParts)].join(' · ') || null
            : null,
        );
        setErrorMsg(localizeLicenseError(resolvedCode, data.errorMessage || data.error, lang));
        return;
      }
      saveStoredLicenseState(data);
      onActivated(data);
    } catch (err) {
      setErrorCode('network');
      setTechnicalDetail(err instanceof Error ? (err as Error).message : null);
      setErrorMsg(copy.license.networkError);
      if (nativeAndroid) setShowServerConfig(true);
    } finally {
      setBusy(false);
    }
  };

  const handleRequestRenewal = async () => {
    const rawInput = keyInputRef.current?.value ?? licenseKey;
    const normalizedKey = normalizeLicenseKeyInput(rawInput);
    if (!normalizedKey || !hasConfiguredApiBackend()) return;
    try {
      const appCheckHeaders = await getAppCheckHeaders();
      const res = await fetch(resolveApiUrl('/api/license/request-renewal'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...appCheckHeaders },
        body: JSON.stringify({
          licenseKey: normalizedKey,
          deviceId,
          requestedPlan: '30d',
          message: 'Requested renewal from activation screen',
        }),
      });
      if (res.ok) {
        setRenewalSent(true);
      }
    } catch {
      // keep silent; user still sees the original error
    }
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

          <form ref={formRef} onSubmit={handleActivate} className="space-y-3.5 sm:space-y-4">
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
                  onChange={(e) => setLicenseKey(e.target.value)}
                  onBlur={() => {
                    const current = keyInputRef.current?.value ?? licenseKey;
                    const normalized = normalizeLicenseKeyInput(current);
                    if (normalized && normalized !== licenseKey) {
                      setLicenseKey(normalized);
                    }
                  }}
                  autoCapitalize="characters"
                  autoCorrect="off"
                  autoComplete="off"
                  spellCheck={false}
                  placeholder={copy.license.placeholder}
                  className="w-full min-h-[46px] rounded-xl bg-[#06140F] border border-emerald-500/25 focus:border-[#E5B84B] focus:outline-none ps-10 pe-4 text-sm font-mono-tabular uppercase text-[#ECFDF5] tracking-wider placeholder:text-[#63887A]"
                />
              </div>
            </div>

            {errorMsg && (
              <div className="rounded-xl bg-red-950/40 border border-red-500/35 p-3 space-y-1.5">
                <div className="flex items-start gap-2 text-xs text-red-200">
                  <AlertTriangle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <div className="font-semibold text-red-300 uppercase text-[11px]">
                      {errorCode ? errorCode.replace(/_/g, ' ') : 'Error'}
                    </div>
                    <p className="mt-0.5 leading-relaxed">
                      {errorMsg.startsWith('key ') ||
                      errorMsg.startsWith('এই key') ||
                      errorMsg.startsWith('এই ডিভাইসের') ||
                      errorMsg.startsWith('যাচাই করা যায়নি')
                        ? errorMsg
                        : errorCode
                          ? localizeLicenseError(errorCode, errorMsg, lang)
                          : errorMsg}
                    </p>
                    {technicalDetail && (
                      <p className="mt-1 text-[11px] font-mono-tabular text-red-300/80 break-words">
                        {technicalDetail}
                      </p>
                    )}
                  </div>
                </div>
                {false &&
                  (errorCode === 'expired' || errorCode === 'suspended' || errorCode === 'inactive') &&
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
                {normalizeLegacyKeyInput(licenseKey).startsWith('ABNG') && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => formRef.current?.requestSubmit()}
                    className="block text-xs font-semibold text-[#E5B84B] hover:underline cursor-pointer disabled:opacity-50"
                  >
                    আবার যাচাই করুন
                  </button>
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

          {false && nativeAndroid && (
            <div className="space-y-2">
              <button
                type="button"
                onClick={() => setShowServerConfig((prev) => !prev)}
                className="inline-flex items-center gap-1.5 text-[11px] text-[#93B8AA] hover:text-[#E5B84B] cursor-pointer"
              >
                <Server className="w-3.5 h-3.5" />
                <span>{copy.license.serverConfigToggle}</span>
              </button>

              {showServerConfig && (
                <div className="rounded-xl bg-[#06140F] border border-emerald-500/20 p-3 space-y-2">
                  <label className="block text-[11px] text-[#93B8AA]">
                    {copy.mobile.serverUrlLabel}
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="url"
                      value={serverUrlInput}
                      onChange={(e) => setServerUrlInput(e.target.value)}
                      placeholder="https://bornomotion-backend.onrender.com"
                      className="flex-1 min-w-0 min-h-[38px] rounded-lg bg-[#0B1F18] border border-emerald-500/20 px-2.5 text-xs text-[#ECFDF5] focus:outline-none focus:border-[#E5B84B]"
                    />
                    <button
                      type="button"
                      onClick={handleSaveServerUrl}
                      className="min-h-[38px] px-3 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-[#04120C] text-xs font-semibold cursor-pointer shrink-0"
                    >
                      {copy.common.save}
                    </button>
                  </div>
                  {serverUrlNotice && (
                    <p className="text-[11px] text-emerald-300">{serverUrlNotice}</p>
                  )}
                </div>
              )}
            </div>
          )}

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
