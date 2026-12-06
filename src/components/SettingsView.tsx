import React, { useState } from 'react';
import {
  Check,
  CheckCircle2,
  ChevronDown,
  Copy,
  ExternalLink,
  HelpCircle,
  KeyRound,
  Loader2,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  ShieldCheck,
  Sliders,
  Smartphone,
  Trash2,
  Volume2,
} from 'lucide-react';
import { getAppCheckHeaders } from '../firebaseAppCheck';
import type {
  AppSettings,
  BengaliFontFamily,
  ClientLicenseState,
  FeaturePermissions,
  NarrationCredentialsState,
  ProviderConfig,
  ProviderProtocol,
  UILanguage,
} from '../types/bornomotion';
import { t } from '../i18n/translations';
import { AdminLicensePanel, type VerifiedAdminSession } from './AdminLicensePanel';
import { ProviderSelector } from './ui/ProviderSelector';
import { LanguageSelector } from './ui/LanguageSelector';
import { SelectDropdown } from './ui/SelectDropdown';
import { SecretInput } from './ui/SecretInput';
import {
  getOrCreateDeviceInfo,
  revalidateLicenseWithServer,
  saveStoredLicenseState,
} from '../utils/licenseClient';
import {
  clearLocalDiagnostics,
  getAndroidDeviceDiagnostics,
  getApiBaseUrl,
  getLocalDiagnostics,
  isNativeAndroid,
  isPwaStandalone,
  resolveApiUrl,
  setCustomApiBaseUrl,
  type LocalDiagnosticEntry,
} from '../utils/androidBridge';
import {
  checkAppUpdates,
  formatBytes,
  openUpdateModal,
  type ClientUpdateState,
} from '../utils/updateClient';

interface SettingsViewProps {
  lang: UILanguage;
  settings: AppSettings;
  providers: ProviderConfig[];
  narrationCredentials: NarrationCredentialsState;
  licenseState: ClientLicenseState;
  updateState?: ClientUpdateState;
  verifiedAdminSession?: VerifiedAdminSession | null;
  onAdminSessionChange?: (session: VerifiedAdminSession | null) => void;
  onLanguageChanged?: (lang: UILanguage) => void;
  onSettingsUpdated: (settings: AppSettings) => void;
  onProvidersUpdated: (providers: ProviderConfig[]) => void;
  onNarrationUpdated: (creds: NarrationCredentialsState) => void;
  onLicenseUpdated: (state: ClientLicenseState) => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  lang,
  settings,
  providers,
  narrationCredentials,
  licenseState,
  updateState,
  verifiedAdminSession,
  onAdminSessionChange,
  onLanguageChanged,
  onSettingsUpdated,
  onProvidersUpdated,
  onNarrationUpdated,
  onLicenseUpdated,
}) => {
  const copy = t(lang);
  const [tab, setTab] = useState<'global' | 'providers' | 'narration' | 'license'>('providers');

  // Provider Manager states
  const [expandedProviderId, setExpandedProviderId] = useState<string>('gemini-server');
  const [quickApiKey, setQuickApiKey] = useState('');
  const [quickProviderId, setQuickProviderId] = useState<string>('auto');
  const [quickConnecting, setQuickConnecting] = useState(false);
  const [quickConnectStatus, setQuickConnectStatus] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);

  const [providerDrafts, setProviderDrafts] = useState<
    Record<string, { baseUrl?: string }>
  >({});
  const [savingProviderId, setSavingProviderId] = useState<string | null>(null);
  const [newKeyInput, setNewKeyInput] = useState<Record<string, string>>({});
  const [connectingKeyId, setConnectingKeyId] = useState<string | null>(null);
  const [providerMsg, setProviderMsg] = useState<Record<string, string>>({});
  const [providerErrorState, setProviderErrorState] = useState<Record<string, boolean>>({});
  const [testingId, setTestingId] = useState<string | null>(null);
  const [discoveringId, setDiscoveringId] = useState<string | null>(null);

  // Add Custom Provider modal/inline (for exceptional custom endpoints)
  const [showAddCustom, setShowAddCustom] = useState(false);
  const [customName, setCustomName] = useState('');
  const [customProtocol, setCustomProtocol] = useState<ProviderProtocol>('openai-compatible');
  const [customBaseUrl, setCustomBaseUrl] = useState('');
  const [customApiKey, setCustomApiKey] = useState('');

  // Narration credentials (API-Key-Only auto-connect)
  const [elKey, setElKey] = useState('');
  const [ctKey, setCtKey] = useState('');
  const [connectingNarration, setConnectingNarration] = useState<'elevenlabs' | 'cartesia' | null>(null);
  const [narrationVoices, setNarrationVoices] = useState<Record<string, Array<{ id: string; name: string }>>>({});
  const [narrationMsg, setNarrationMsg] = useState<string | null>(null);
  const [narrationErr, setNarrationErr] = useState<string | null>(null);

  // User License Dashboard (Admin sub-view is ONLY exposed when verifiedAdminSession is active)
  const [licenseSubView, setLicenseSubView] = useState<'user' | 'admin'>('user');
  const [copiedLicKey, setCopiedLicKey] = useState(false);
  const [renewalMsg, setRenewalMsg] = useState<string | null>(null);
  const [checkingUpdates, setCheckingUpdates] = useState(false);
  const [serverUrlInput, setServerUrlInput] = useState<string>(() => getApiBaseUrl());
  const [serverUrlSavedMsg, setServerUrlSavedMsg] = useState<string | null>(null);
  const [diagEntries, setDiagEntries] = useState<LocalDiagnosticEntry[]>(() => getLocalDiagnostics());
  const [androidDeviceInfo, setAndroidDeviceInfo] = useState<{
    manufacturer?: string;
    model?: string;
    sdkInt?: number;
    release?: string;
    versionName?: string;
    versionCode?: number;
  } | null>(null);

  React.useEffect(() => {
    if (isNativeAndroid()) {
      void getAndroidDeviceDiagnostics().then((info) => {
        if (info) setAndroidDeviceInfo(info);
      });
    }
  }, []);

  const { deviceId } = getOrCreateDeviceInfo();
  const hasVerifiedAdmin = Boolean(verifiedAdminSession?.token) || licenseState.keyScope === 'admin_grant';

  const updateGlobalSettings = async (patch: Partial<AppSettings>) => {
    if (patch.uiLanguage && onLanguageChanged) {
      onLanguageChanged(patch.uiLanguage);
      return;
    }
    const res = await fetch('/api/settings', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    const data = await res.json();
    if (res.ok && data.settings) onSettingsUpdated(data.settings);
  };

  const updateProvider = async (id: string, patch: Partial<ProviderConfig>) => {
    const res = await fetch(`/api/providers/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    const data = await res.json();
    if (res.ok && data.providers) onProvidersUpdated(data.providers);
    else if (data.error) setProviderMsg((m) => ({ ...m, [id]: data.error }));
  };

  const handleQuickAutoConnect = async (e: React.FormEvent) => {
    e.preventDefault();
    const rawKey = quickApiKey.trim();
    if (!rawKey) return;
    setQuickConnecting(true);
    setQuickConnectStatus(null);
    try {
      const res = await fetch('/api/providers/auto-connect', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          apiKey: rawKey,
          providerId: quickProviderId === 'auto' ? undefined : quickProviderId,
        }),
      });
      const data = await res.json();
      if (data.providers) onProvidersUpdated(data.providers);
      if (data.settings) onSettingsUpdated(data.settings);
      setQuickApiKey('');
      if (data.result?.providerId) {
        setExpandedProviderId(data.result.providerId);
      }
      if (res.ok && data.ready) {
        setQuickConnectStatus({
          ok: true,
          message: `Ready: Connected to ${data.result.providerName} · Auto-selected model ${data.result.selectedModelId} (${data.result.discoveredModels?.length || 1} models available, ${data.result.latencyMs || 0}ms).`,
        });
      } else {
        setQuickConnectStatus({
          ok: false,
          message: `Key saved securely, but connection failed: ${data.error || 'Authentication error'}`,
        });
      }
    } catch (err) {
      setQuickConnectStatus({
        ok: false,
        message: err instanceof Error ? err.message : 'Auto-connect request failed.',
      });
    } finally {
      setQuickConnecting(false);
    }
  };

  const addProviderKey = async (id: string) => {
    const keyVal = newKeyInput[id]?.trim();
    if (!keyVal) return;
    setConnectingKeyId(id);
    setProviderMsg((m) => ({ ...m, [id]: '' }));
    try {
      const draftBaseUrl = providerDrafts[id]?.baseUrl;
      const res = await fetch(`/api/providers/${id}/keys`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          apiKey: keyVal,
          baseUrl: draftBaseUrl,
        }),
      });
      const data = await res.json();
      if (data.providers) onProvidersUpdated(data.providers);
      if (data.settings) onSettingsUpdated(data.settings);
      setNewKeyInput((m) => ({ ...m, [id]: '' }));

      if (data.ready) {
        setProviderErrorState((prev) => ({ ...prev, [id]: false }));
        setProviderMsg((m) => ({
          ...m,
          [id]: `Ready · Verified ${data.result?.selectedModelId || ''} (${data.result?.discoveredModels?.length || 1} models discovered, ${data.result?.latencyMs || 0}ms)`,
        }));
      } else {
        setProviderErrorState((prev) => ({ ...prev, [id]: true }));
        setProviderMsg((m) => ({
          ...m,
          [id]: `Key saved securely · Connection failed: ${data.error || 'Authentication failed.'}`,
        }));
      }
    } finally {
      setConnectingKeyId(null);
    }
  };

  const deleteProviderKey = async (providerId: string, keyId: string) => {
    const res = await fetch(`/api/providers/${providerId}/keys/${keyId}`, { method: 'DELETE' });
    const data = await res.json();
    if (res.ok && data.providers) onProvidersUpdated(data.providers);
  };

  const handleTestProvider = async (id: string) => {
    setTestingId(id);
    setProviderMsg((m) => ({ ...m, [id]: '' }));
    try {
      const res = await fetch(`/api/providers/${id}/test`, { method: 'POST' });
      const data = await res.json();
      if (data.providers) onProvidersUpdated(data.providers);
      if (data.settings) onSettingsUpdated(data.settings);
      setProviderErrorState((prev) => ({ ...prev, [id]: !res.ok }));
      setProviderMsg((m) => ({
        ...m,
        [id]: res.ok
          ? `Ready (${data.latencyMs}ms): Auto-selected ${data.modelId}`
          : data.error || 'Provider verification failed.',
      }));
    } finally {
      setTestingId(null);
    }
  };

  const handleDiscoverModels = async (id: string) => {
    setDiscoveringId(id);
    try {
      const res = await fetch(`/api/providers/${id}/models/discover`, { method: 'POST' });
      const data = await res.json();
      if (data.providers) onProvidersUpdated(data.providers);
      setProviderErrorState((prev) => ({ ...prev, [id]: !res.ok }));
      setProviderMsg((m) => ({
        ...m,
        [id]: res.ok
          ? `Discovered ${data.models?.length || 0} compatible models`
          : data.error || 'Model discovery failed.',
      }));
    } finally {
      setDiscoveringId(null);
    }
  };

  const handleAddCustomProvider = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/providers', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: customName,
        protocol: customProtocol,
        baseUrl: customBaseUrl,
        apiKey: customApiKey,
      }),
    });
    const data = await res.json();
    if (res.ok && data.providers) {
      onProvidersUpdated(data.providers);
      setShowAddCustom(false);
      setCustomName('');
      setCustomBaseUrl('');
      setCustomApiKey('');
    } else {
      setProviderMsg((m) => ({ ...m, custom: data.error || 'Failed to add provider.' }));
    }
  };

  const saveNarrationCreds = async (provider: 'elevenlabs' | 'cartesia') => {
    setNarrationMsg(null);
    setNarrationErr(null);
    setConnectingNarration(provider);
    try {
      const res = await fetch('/api/narration/credentials', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(
          provider === 'elevenlabs'
            ? { provider, apiKey: elKey || undefined }
            : { provider, apiKey: ctKey || undefined },
        ),
      });
      const data = await res.json();
      if (data.narrationCredentials) {
        onNarrationUpdated(data.narrationCredentials);
      }
      if (data.voices && Array.isArray(data.voices)) {
        setNarrationVoices((v) => ({ ...v, [provider]: data.voices }));
      }
      if (provider === 'elevenlabs') setElKey('');
      else setCtKey('');

      if (data.ok !== false && !data.error) {
        setNarrationMsg(
          `${provider === 'elevenlabs' ? 'ElevenLabs' : 'Cartesia'} Ready: API key verified & default voice/model selected automatically (${data.voices?.length || 0} voices discovered).`,
        );
      } else {
        setNarrationErr(
          `Key saved securely, but verification failed: ${data.error}`,
        );
      }
    } finally {
      setConnectingNarration(null);
    }
  };

  const testNarrationProvider = async (provider: 'elevenlabs' | 'cartesia') => {
    setNarrationMsg(null);
    setNarrationErr(null);
    setConnectingNarration(provider);
    try {
      const res = await fetch('/api/narration/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ provider }),
      });
      const data = await res.json();
      if (data.narrationCredentials) onNarrationUpdated(data.narrationCredentials);
      if (res.ok) {
        setNarrationVoices((v) => ({ ...v, [provider]: data.voices || [] }));
        setNarrationMsg(
          `${provider === 'elevenlabs' ? 'ElevenLabs' : 'Cartesia'} Ready: Verified (${data.voices?.length || 0} voices available).`,
        );
      } else {
        setNarrationErr(data.error || `${provider} verification failed.`);
      }
    } finally {
      setConnectingNarration(null);
    }
  };

  const handleDeactivateDevice = async () => {
    if (licenseState.licenseKind !== 'legacy-abng') {
      const appCheckHeaders = await getAppCheckHeaders();
      await fetch(resolveApiUrl('/api/license/deactivate'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...appCheckHeaders },
        body: JSON.stringify({ licenseKey: licenseState.licenseKey, deviceId }),
      });
    }
    saveStoredLicenseState(null);
    onLicenseUpdated({ activated: false, licenseKey: '' });
  };

  const handleRequestRenewal = async () => {
    const appCheckHeaders = await getAppCheckHeaders();
    const res = await fetch(resolveApiUrl('/api/license/request-renewal'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...appCheckHeaders },
      body: JSON.stringify({
        licenseKey: licenseState.licenseKey,
        deviceId,
        requestedPlan: '30d',
        message: 'Renewal requested from User License Dashboard',
      }),
    });
    if (res.ok) {
      setRenewalMsg(copy.license.renewalSentAdmin);
    }
  };

  return (
    <div className="space-y-5 sm:space-y-6 max-w-5xl mx-auto">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-bold text-[#ECFDF5]">{copy.settings.title}</h1>
        <span className="text-xs font-mono-tabular text-[#7FA697]">
          {copy.settings.lastUsedAi}: {settings.lastUsedProviderId}
        </span>
      </div>

      {/* Settings Tabs (No Admin label visible to regular users) */}
      <div className="flex flex-wrap gap-1.5 p-1 rounded-xl bg-[#0B1F18] border border-emerald-500/15">
        {[
          { id: 'providers', label: copy.settings.providersTab, icon: KeyRound },
          { id: 'narration', label: copy.settings.narrationTab, icon: Volume2 },
          { id: 'global', label: copy.settings.globalTab, icon: Sliders },
          { id: 'license', label: copy.settings.licenseTab, icon: ShieldCheck },
        ].map((tb) => {
          const Icon = tb.icon;
          return (
            <button
              key={tb.id}
              type="button"
              onClick={() => setTab(tb.id as typeof tab)}
              className={`min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                tab === tb.id
                  ? 'bg-[#102A21] text-emerald-300 border border-emerald-500/30'
                  : 'text-[#93B8AA] hover:text-[#ECFDF5]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {tb.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: API-KEY-ONLY AUTO-CONNECT PROVIDER SYSTEM */}
      {tab === 'providers' && (
        <div className="space-y-4">
          {/* Quick One-Step API Key Auto-Connect Card */}
          <form
            onSubmit={handleQuickAutoConnect}
            className="rounded-2xl bg-[#0B1F18] border border-emerald-500/25 p-4 sm:p-5 space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-[#ECFDF5]">
                  API Key Auto-Connect
                </h2>
                <p className="text-xs text-[#93B8AA] mt-0.5">
                  শুধু API Key দিন — সিস্টেম স্বয়ংক্রিয়ভাবে প্রোভাইডার চিনবে, কানেকশন যাচাই করবে, মডেল ডিসকভার করবে এবং সবচেয়ে উপযুক্ত মডেল সিলেক্ট করবে।
                </p>
              </div>
              <span className="px-2.5 py-1 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-[11px] font-semibold text-emerald-300">
                Zero Model Config Required
              </span>
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5">
              <div className="sm:w-64 shrink-0">
                <SelectDropdown<string>
                  value={quickProviderId}
                  onChange={(val) => setQuickProviderId(val)}
                  ariaLabel="Target Provider"
                  options={[
                    { value: 'auto', label: 'Auto-Detect Provider from Key' },
                    ...providers.map((p) => ({
                      value: p.id,
                      label: p.name,
                    })),
                  ]}
                />
              </div>
              <SecretInput
                wrapperClassName="flex-1"
                value={quickApiKey}
                onChange={(e) => setQuickApiKey(e.target.value)}
                placeholder="Paste your API Key here (AIza..., sk-or-v1-..., gsk_..., sk-ant-..., etc.)"
                showLabel={copy.settings.showKeyLabel}
                hideLabel={copy.settings.hideKeyLabel}
              />
              <button
                type="submit"
                disabled={quickConnecting || !quickApiKey.trim()}
                className="min-h-[42px] px-5 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-[#04120C] text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
              >
                {quickConnecting ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <KeyRound className="w-4 h-4" />
                )}
                <span>Save & Auto-Connect</span>
              </button>
            </div>

            {quickConnectStatus && (
              <div
                className={`p-3 rounded-xl border text-xs font-mono-tabular ${
                  quickConnectStatus.ok
                    ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                    : 'bg-red-950/50 border-red-500/30 text-red-300'
                }`}
              >
                {quickConnectStatus.message}
              </div>
            )}
          </form>

          {/* Primary Routing & Automatic Failover Bar */}
          <div className="rounded-2xl bg-[#0B1F18] border border-emerald-500/15 p-4 flex flex-wrap items-end justify-between gap-4">
            <div className="flex flex-wrap items-end gap-4 flex-1 min-w-[260px]">
              <ProviderSelector
                label={copy.settings.primaryAiProvider}
                value={settings.primaryProviderId}
                providers={providers}
                onChange={(providerId) => updateGlobalSettings({ primaryProviderId: providerId })}
                activeLabel="Ready"
                configuredLabel="Saved (Unverified)"
                setupNeededLabel={copy.settings.setupNeededTag}
                disabledLabel={copy.create.disabledTag}
                className="w-full sm:w-80"
              />
              <label className="min-h-[44px] inline-flex items-center gap-2 text-xs text-[#ECFDF5] cursor-pointer px-1">
                <input
                  type="checkbox"
                  checked={settings.failoverEnabled}
                  onChange={(e) => updateGlobalSettings({ failoverEnabled: e.target.checked })}
                  className="accent-emerald-500"
                />
                {copy.settings.autoFailoverLabel}
              </label>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowAddCustom((v) => !v)}
                className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 rounded-xl bg-[#102A21] border border-emerald-500/25 text-emerald-300 text-xs font-semibold cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                {copy.settings.addCustomBtn}
              </button>
              <button
                type="button"
                onClick={async () => {
                  const res = await fetch('/api/providers/reset', { method: 'POST' });
                  const data = await res.json();
                  if (res.ok) {
                    onProvidersUpdated(data.providers);
                    onSettingsUpdated(data.settings);
                  }
                }}
                className="min-h-[38px] inline-flex items-center gap-1.5 px-3 rounded-xl bg-[#102A21] text-xs text-[#E5B84B] cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                {copy.settings.resetDefaultsBtn}
              </button>
            </div>
          </div>

          {showAddCustom && (
            <form
              onSubmit={handleAddCustomProvider}
              className="rounded-2xl bg-[#0B1F18] border border-emerald-400/35 p-5 space-y-3"
            >
              <div>
                <h3 className="text-sm font-semibold text-[#ECFDF5]">{copy.settings.addCustomTitle}</h3>
                <p className="text-xs text-[#93B8AA] mt-0.5">
                  Exceptional requirement: Self-hosted or private proxy gateways require their custom HTTPS endpoint URL in addition to the API key. Standard providers do not need this.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <input
                  type="text"
                  required
                  value={customName}
                  onChange={(e) => setCustomName(e.target.value)}
                  placeholder={copy.settings.providerNamePlaceholder}
                  className="min-h-[42px] rounded-xl bg-[#06140F] border border-emerald-500/20 px-3 text-xs text-[#ECFDF5]"
                />
                <SelectDropdown<ProviderProtocol>
                  value={customProtocol}
                  onChange={(val) => setCustomProtocol(val)}
                  ariaLabel="Protocol"
                  options={[
                    { value: 'openai-compatible', label: 'OpenAI-Compatible' },
                    { value: 'anthropic-compatible', label: 'Anthropic-Compatible' },
                    { value: 'custom', label: 'Custom' },
                  ]}
                />
                <input
                  type="url"
                  required
                  value={customBaseUrl}
                  onChange={(e) => setCustomBaseUrl(e.target.value)}
                  placeholder="https://api.example.com/v1"
                  className="min-h-[42px] rounded-xl bg-[#06140F] border border-emerald-500/20 px-3 text-xs text-[#ECFDF5]"
                />
              </div>
              <SecretInput
                value={customApiKey}
                onChange={(e) => setCustomApiKey(e.target.value)}
                placeholder={copy.settings.apiKeyPlaceholder}
                showLabel={copy.settings.showKeyLabel}
                hideLabel={copy.settings.hideKeyLabel}
              />
              {providerMsg.custom && <p className="text-xs text-red-400">{providerMsg.custom}</p>}
              <button
                type="submit"
                className="min-h-[42px] px-4 rounded-xl bg-emerald-500 text-[#04120C] text-xs font-semibold cursor-pointer"
              >
                {copy.settings.saveProviderBtn}
              </button>
            </form>
          )}

          {/* Provider List */}
          <div className="space-y-3">
            {providers.map((p) => {
              const isOpen = expandedProviderId === p.id;
              const draft = providerDrafts[p.id];
              const currentBaseUrl = draft?.baseUrl ?? p.baseUrl;
              const isCustomEndpointProvider =
                p.id === 'custom-gateway' || p.protocol === 'custom';
              const isConfigured =
                Boolean(p.serverKeyConfigured) ||
                p.keyPool.some((k) => k.enabled && k.status !== 'disabled');
              const monogram =
                p.name
                  .trim()
                  .split(/\s+/)
                  .slice(0, 2)
                  .map((w) => w[0] || '')
                  .join('')
                  .toUpperCase() || p.name.slice(0, 2).toUpperCase();

              // Strict Part A behavior:
              // - Saving a key does not mean it is connected.
              // - A provider is Ready ONLY after verification passes (health === 'healthy').
              const statusLabel = !p.enabled
                ? copy.create.disabledTag
                : !isConfigured
                  ? copy.settings.setupNeededTag
                  : p.health === 'error'
                    ? 'Connection Failed'
                    : p.health === 'degraded'
                      ? 'Rate Limited'
                      : p.health === 'healthy'
                        ? 'Ready'
                        : 'Saved (Unverified)';

              const statusBadgeClass = !p.enabled
                ? 'bg-[#06140F] text-[#7FA697] border-emerald-500/15'
                : !isConfigured
                  ? 'bg-[#E5B84B]/12 text-[#FDE68A] border-[#E5B84B]/30'
                  : p.health === 'error'
                    ? 'bg-red-950/60 text-red-300 border-red-500/30'
                    : p.health === 'healthy'
                      ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35'
                      : 'bg-[#E5B84B]/15 text-[#FDE68A] border-[#E5B84B]/35';

              return (
                <div
                  key={p.id}
                  className={`rounded-2xl bg-[#0B1F18] border transition-colors overflow-hidden ${
                    isOpen ? 'border-emerald-400/35' : 'border-emerald-500/15'
                  }`}
                >
                  <div
                    onClick={() => setExpandedProviderId(isOpen ? '' : p.id)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setExpandedProviderId(isOpen ? '' : p.id);
                      }
                    }}
                    className="p-4 flex flex-wrap items-center justify-between gap-3 cursor-pointer hover:bg-[#102A21]/55"
                  >
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <div className="w-9 h-9 rounded-xl bg-[#06140F] border border-emerald-500/25 flex items-center justify-center shrink-0 text-xs font-bold font-mono-tabular text-[#E5B84B]">
                        {monogram}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-semibold text-[#ECFDF5] truncate">
                            {p.name}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-md border text-[10px] font-semibold uppercase tracking-wide ${statusBadgeClass}`}
                          >
                            {statusLabel}
                          </span>
                          {settings.primaryProviderId === p.id && (
                            <span className="px-2 py-0.5 rounded-md bg-[#E5B84B]/15 border border-[#E5B84B]/30 text-[10px] font-semibold text-[#E5B84B]">
                              Primary
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] font-mono-tabular text-[#93B8AA] truncate mt-0.5">
                          Auto Model: {p.modelId} · {p.availableModels.length} compatible model(s)
                          {p.lastLatencyMs ? ` · ${p.lastLatencyMs}ms` : ''}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2.5 shrink-0" onClick={(e) => e.stopPropagation()}>
                      <label className="min-h-[38px] inline-flex items-center gap-1.5 text-xs text-[#ECFDF5] cursor-pointer px-2 rounded-lg hover:bg-[#102A21]">
                        <input
                          type="checkbox"
                          checked={p.enabled}
                          onChange={(e) => updateProvider(p.id, { enabled: e.target.checked })}
                          className="accent-emerald-500"
                        />
                        {copy.settings.enabledLabel}
                      </label>
                      <button
                        type="button"
                        disabled={testingId === p.id}
                        onClick={() => handleTestProvider(p.id)}
                        className="min-h-[38px] inline-flex items-center gap-1.5 px-3 rounded-xl bg-[#102A21] hover:bg-[#15362B] border border-emerald-500/25 text-xs text-emerald-300 cursor-pointer"
                      >
                        {testingId === p.id && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                        Verify Connection
                      </button>
                      <button
                        type="button"
                        aria-label={isOpen ? 'Collapse provider' : 'Expand provider'}
                        onClick={() => setExpandedProviderId(isOpen ? '' : p.id)}
                        className="min-w-[38px] min-h-[38px] flex items-center justify-center rounded-xl text-[#93B8AA] hover:text-[#ECFDF5] hover:bg-[#102A21] cursor-pointer"
                      >
                        <ChevronDown
                          className={`w-4 h-4 transition-transform duration-150 ${
                            isOpen ? 'rotate-180 text-[#E5B84B]' : ''
                          }`}
                        />
                      </button>
                    </div>
                  </div>

                  {isOpen && (
                    <div className="p-4 pt-3 border-t border-emerald-500/15 space-y-4 text-xs bg-[#091A14]/60">
                      {/* Verified Automatic Model & Capability Summary */}
                      <div className="rounded-xl bg-[#06140F] border border-emerald-500/15 p-3 flex flex-wrap items-center justify-between gap-3">
                        <div className="space-y-1">
                          <div className="text-[11px] text-[#93B8AA]">
                            Internal Auto-Selected Model:{' '}
                            <span className="font-mono-tabular font-semibold text-emerald-300">
                              {p.modelId}
                            </span>{' '}
                            ({p.availableModels.length} discovered models in automatic failover pool)
                          </div>
                          <div className="text-[11px] text-[#93B8AA]">
                            {copy.settings.capabilitiesLabel}:{' '}
                            {[
                              p.capabilities.text && 'Text',
                              p.capabilities.jsonOutput && 'Structured JSON',
                              p.capabilities.reasoning && 'Reasoning',
                              p.capabilities.toolCalling && 'Tool Calling',
                              p.capabilities.vision && 'Vision',
                              p.capabilities.imageAudioVideo && 'Multimodal Audio/Video',
                            ]
                              .filter(Boolean)
                              .join(' · ')}{' '}
                            · {(p.capabilities.contextLength / 1000).toFixed(0)}K Context
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            disabled={discoveringId === p.id}
                            onClick={() => handleDiscoverModels(p.id)}
                            className="min-h-[34px] inline-flex items-center gap-1.5 px-3 rounded-lg bg-[#102A21] hover:bg-[#16382C] border border-emerald-500/20 text-[11px] text-emerald-300 cursor-pointer"
                          >
                            <RefreshCw
                              className={`w-3 h-3 ${discoveringId === p.id ? 'animate-spin' : ''}`}
                            />
                            <span>Refresh Models</span>
                          </button>
                          {p.docsUrl && (
                            <a
                              href={p.docsUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 text-emerald-400 hover:underline text-[11px]"
                            >
                              {copy.settings.officialDocs} <ExternalLink className="w-3 h-3" />
                            </a>
                          )}
                        </div>
                      </div>

                      {/* Exceptional Requirement: Only shown when provider is a custom/self-hosted gateway */}
                      {isCustomEndpointProvider && (
                        <div className="rounded-xl bg-[#06140F] border border-[#E5B84B]/30 p-3 space-y-2">
                          <div className="text-[11px] text-[#FDE68A] font-medium">
                            Exceptional Requirement (Custom Gateway Only): Because this provider connects to a self-hosted or custom proxy server, provide your HTTPS gateway endpoint URL below.
                          </div>
                          <div className="flex flex-col sm:flex-row gap-2">
                            <input
                              type="url"
                              value={currentBaseUrl}
                              onChange={(e) =>
                                setProviderDrafts((prev) => ({
                                  ...prev,
                                  [p.id]: { baseUrl: e.target.value },
                                }))
                              }
                              placeholder="https://your-gateway.example.com/v1"
                              className="flex-1 min-h-[40px] rounded-xl bg-[#0B1F18] border border-emerald-500/20 px-3 text-xs text-[#ECFDF5]"
                            />
                            <button
                              type="button"
                              disabled={savingProviderId === p.id || currentBaseUrl === p.baseUrl}
                              onClick={async () => {
                                setSavingProviderId(p.id);
                                try {
                                  await updateProvider(p.id, { baseUrl: currentBaseUrl });
                                } finally {
                                  setSavingProviderId(null);
                                }
                              }}
                              className="min-h-[40px] px-3.5 rounded-xl bg-emerald-500 text-[#04120C] text-xs font-semibold cursor-pointer disabled:opacity-45"
                            >
                              Save Endpoint
                            </button>
                          </div>
                        </div>
                      )}

                      {/* API Key Entry & Saved Key Pool (Available on ALL providers including Gemini) */}
                      <div className="space-y-2.5 pt-1">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="text-[11px] font-semibold text-[#ECFDF5]">
                            API Key ({p.keyPool.length} saved)
                          </div>
                          {p.isServerManaged && p.serverKeyConfigured && p.keyPool.length === 0 && (
                            <span className="text-[11px] text-emerald-400">
                              Server environment Gemini key active (or enter your own key below)
                            </span>
                          )}
                        </div>

                        {p.keyPool.map((k) => (
                          <div
                            key={k.id}
                            className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-[#06140F] border border-emerald-500/10"
                          >
                            <div className="min-w-0 flex-1">
                              <div className="font-mono-tabular text-[#ECFDF5] truncate">
                                {k.label}: {k.maskedKey} ·{' '}
                                <span
                                  className={
                                    k.status === 'active'
                                      ? 'text-emerald-400'
                                      : k.status === 'unverified'
                                        ? 'text-[#FDE68A]'
                                        : 'text-red-400'
                                  }
                                >
                                  {k.status === 'active'
                                    ? 'verified & ready'
                                    : k.status === 'unverified'
                                      ? 'saved (unverified)'
                                      : k.status}
                                </span>
                              </div>
                              {k.lastError && (
                                <div className="text-[11px] text-red-300 truncate mt-0.5">
                                  {k.lastError}
                                </div>
                              )}
                            </div>
                            <button
                              type="button"
                              onClick={() => deleteProviderKey(p.id, k.id)}
                              aria-label="Delete key"
                              className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-[#93B8AA] hover:text-red-400 hover:bg-red-950/40 cursor-pointer shrink-0"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ))}

                        <div className="flex flex-col sm:flex-row gap-2">
                          <SecretInput
                            wrapperClassName="flex-1"
                            value={newKeyInput[p.id] || ''}
                            onChange={(e) => setNewKeyInput((m) => ({ ...m, [p.id]: e.target.value }))}
                            placeholder={`Enter ${p.name} API Key`}
                            showLabel={copy.settings.showKeyLabel}
                            hideLabel={copy.settings.hideKeyLabel}
                          />
                          <button
                            type="button"
                            disabled={connectingKeyId === p.id || !newKeyInput[p.id]?.trim()}
                            onClick={() => addProviderKey(p.id)}
                            className="min-h-[42px] px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-[#04120C] font-semibold cursor-pointer whitespace-nowrap inline-flex items-center justify-center gap-1.5"
                          >
                            {connectingKeyId === p.id && (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            )}
                            <span>Save & Auto-Connect</span>
                          </button>
                        </div>
                      </div>

                      {(providerMsg[p.id] || p.lastError) && (
                        <div
                          className={`p-2.5 rounded-xl border text-xs font-mono-tabular ${
                            providerErrorState[p.id] || p.health === 'error'
                              ? 'bg-red-950/50 border-red-500/30 text-red-300'
                              : 'bg-[#06140F] border-emerald-500/20 text-emerald-300'
                          }`}
                        >
                          {providerMsg[p.id] || `${p.lastErrorClass || 'Error'}: ${p.lastError}`}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 2: VOICE & NARRATION SERVICES (API-KEY-ONLY AUTO-CONNECT) */}
      {tab === 'narration' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-2xl bg-[#0B1F18] border border-emerald-500/15 p-5 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-semibold text-[#ECFDF5]">{copy.settings.elevenLabsTitle}</h2>
                <span
                  className={`px-2 py-0.5 rounded-md border text-[10px] font-semibold uppercase ${
                    narrationCredentials.elevenlabs.status === 'verified'
                      ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                      : narrationCredentials.elevenlabs.status === 'error'
                        ? 'bg-red-950/60 text-red-300 border-red-500/30'
                        : narrationCredentials.elevenlabs.configured
                          ? 'bg-[#E5B84B]/15 text-[#FDE68A] border-[#E5B84B]/30'
                          : 'bg-[#06140F] text-[#7FA697] border-emerald-500/15'
                  }`}
                >
                  {narrationCredentials.elevenlabs.status === 'verified'
                    ? 'Ready'
                    : narrationCredentials.elevenlabs.status === 'error'
                      ? 'Connection Failed'
                      : narrationCredentials.elevenlabs.configured
                        ? 'Saved (Unverified)'
                        : 'Key Needed'}
                </span>
              </div>
              <a
                href="https://elevenlabs.io/docs/overview/intro/"
                target="_blank"
                rel="noreferrer"
                className="text-xs text-emerald-400 inline-flex items-center gap-1"
              >
                {copy.settings.docsLabel} <ExternalLink className="w-3 h-3" />
              </a>
            </div>
            <div className="text-xs text-[#93B8AA] font-mono-tabular">
              Auto Model: {narrationCredentials.elevenlabs.defaultModelId || 'eleven_multilingual_v2'}
              {narrationCredentials.elevenlabs.maskedKey &&
                ` · Key: ${narrationCredentials.elevenlabs.maskedKey}`}
            </div>
            {narrationCredentials.elevenlabs.lastError && (
              <div className="p-2.5 rounded-xl bg-red-950/50 border border-red-500/30 text-xs text-red-300 font-mono-tabular">
                {narrationCredentials.elevenlabs.lastError}
              </div>
            )}
            <SecretInput
              value={elKey}
              onChange={(e) => setElKey(e.target.value)}
              placeholder="Paste ElevenLabs API Key (xi-api-key)"
              showLabel={copy.settings.showKeyLabel}
              hideLabel={copy.settings.hideKeyLabel}
            />
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={connectingNarration === 'elevenlabs' || !elKey.trim()}
                onClick={() => saveNarrationCreds('elevenlabs')}
                className="min-h-[40px] px-4 rounded-xl bg-emerald-500 disabled:opacity-50 text-[#04120C] text-xs font-semibold cursor-pointer inline-flex items-center gap-1.5"
              >
                {connectingNarration === 'elevenlabs' && (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                )}
                <span>Save & Auto-Connect</span>
              </button>
              <button
                type="button"
                disabled={connectingNarration === 'elevenlabs'}
                onClick={() => testNarrationProvider('elevenlabs')}
                className="min-h-[40px] px-4 rounded-xl bg-[#102A21] text-xs text-emerald-300 cursor-pointer"
              >
                Verify & Discover Voices
              </button>
            </div>
          </div>

          <div className="rounded-2xl bg-[#0B1F18] border border-emerald-500/15 p-5 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-semibold text-[#ECFDF5]">{copy.settings.cartesiaTitle}</h2>
                <span
                  className={`px-2 py-0.5 rounded-md border text-[10px] font-semibold uppercase ${
                    narrationCredentials.cartesia.status === 'verified'
                      ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                      : narrationCredentials.cartesia.status === 'error'
                        ? 'bg-red-950/60 text-red-300 border-red-500/30'
                        : narrationCredentials.cartesia.configured
                          ? 'bg-[#E5B84B]/15 text-[#FDE68A] border-[#E5B84B]/30'
                          : 'bg-[#06140F] text-[#7FA697] border-emerald-500/15'
                  }`}
                >
                  {narrationCredentials.cartesia.status === 'verified'
                    ? 'Ready'
                    : narrationCredentials.cartesia.status === 'error'
                      ? 'Connection Failed'
                      : narrationCredentials.cartesia.configured
                        ? 'Saved (Unverified)'
                        : 'Key Needed'}
                </span>
              </div>
              <a
                href="https://docs.cartesia.ai/"
                target="_blank"
                rel="noreferrer"
                className="text-xs text-emerald-400 inline-flex items-center gap-1"
              >
                {copy.settings.docsLabel} <ExternalLink className="w-3 h-3" />
              </a>
            </div>
            <div className="text-xs text-[#93B8AA] font-mono-tabular">
              Auto Model: {narrationCredentials.cartesia.defaultModelId || 'sonic-2'}
              {narrationCredentials.cartesia.maskedKey &&
                ` · Key: ${narrationCredentials.cartesia.maskedKey}`}
            </div>
            {narrationCredentials.cartesia.lastError && (
              <div className="p-2.5 rounded-xl bg-red-950/50 border border-red-500/30 text-xs text-red-300 font-mono-tabular">
                {narrationCredentials.cartesia.lastError}
              </div>
            )}
            <SecretInput
              value={ctKey}
              onChange={(e) => setCtKey(e.target.value)}
              placeholder="Paste Cartesia API Key"
              showLabel={copy.settings.showKeyLabel}
              hideLabel={copy.settings.hideKeyLabel}
            />
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={connectingNarration === 'cartesia' || !ctKey.trim()}
                onClick={() => saveNarrationCreds('cartesia')}
                className="min-h-[40px] px-4 rounded-xl bg-emerald-500 disabled:opacity-50 text-[#04120C] text-xs font-semibold cursor-pointer inline-flex items-center gap-1.5"
              >
                {connectingNarration === 'cartesia' && (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                )}
                <span>Save & Auto-Connect</span>
              </button>
              <button
                type="button"
                disabled={connectingNarration === 'cartesia'}
                onClick={() => testNarrationProvider('cartesia')}
                className="min-h-[40px] px-4 rounded-xl bg-[#102A21] text-xs text-emerald-300 cursor-pointer"
              >
                Verify & Discover Voices
              </button>
            </div>
          </div>

          {narrationErr && (
            <div className="md:col-span-2 rounded-xl bg-red-950/50 border border-red-500/30 p-3 text-xs text-red-300 font-mono-tabular">
              {narrationErr}
            </div>
          )}

          {narrationMsg && (
            <div className="md:col-span-2 rounded-xl bg-[#0B1F18] border border-emerald-500/25 p-3 text-xs text-emerald-300">
              {narrationMsg}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: GLOBAL & TYPOGRAPHY SETTINGS */}
      {tab === 'global' && (
        <div className="rounded-2xl bg-[#0B1F18] border border-emerald-500/15 p-5 space-y-5">
          <h2 className="text-base font-semibold text-[#ECFDF5]">{copy.settings.globalTab}</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <LanguageSelector
              label={copy.settings.interfaceLanguage}
              value={settings.uiLanguage}
              align="start"
              onChange={(nextLang) => updateGlobalSettings({ uiLanguage: nextLang })}
            />
            <SelectDropdown<BengaliFontFamily>
              label={copy.settings.bengaliFont}
              value={settings.preferredBengaliFont}
              onChange={(font) => updateGlobalSettings({ preferredBengaliFont: font })}
              options={[
                { value: 'Noto Sans Bengali', label: 'Noto Sans Bengali', sublabel: 'Clean standard Bengali UI & video font' },
                { value: 'Hind Siliguri', label: 'Hind Siliguri', sublabel: 'Modern geometric headline face' },
                { value: 'Anek Bangla', label: 'Anek Bangla', sublabel: 'Contemporary variable display typography' },
                { value: 'Tiro Bangla', label: 'Tiro Bangla', sublabel: 'Classical editorial serif' },
              ]}
            />
          </div>
          <label className="flex items-center gap-2.5 text-sm text-[#ECFDF5] cursor-pointer">
            <input
              type="checkbox"
              checked={settings.autoRepairOnImportError}
              onChange={(e) => updateGlobalSettings({ autoRepairOnImportError: e.target.checked })}
              className="accent-emerald-500"
            />
            <span>{copy.settings.autoRepairLabel}</span>
          </label>

          <div className="rounded-xl bg-[#06140F] border border-[#E5B84B]/18 p-4 space-y-1.5">
            <div className="text-[11px] font-mono-tabular text-[#E5B84B]">
              {settings.preferredBengaliFont} · {lang.toUpperCase()}
            </div>
            <div className="text-base sm:text-lg font-bold text-[#ECFDF5] bm-heading">
              {copy.home.heroTitle}
            </div>
            <p className="text-xs sm:text-sm text-[#93B8AA] leading-relaxed">
              {copy.tagline} — বাংলা · English · हिन्दी · اردو · नेपाली
            </p>
          </div>
        </div>
      )}

      {/* TAB 4: USER LICENSE DASHBOARD + UPDATES & HELP (Admin only visible when already verified in memory) */}
      {tab === 'license' && (
        <div className="space-y-5">
          {hasVerifiedAdmin && (
            <div className="flex items-center gap-2 p-1 rounded-xl bg-[#0B1F18] border border-emerald-500/15 w-fit">
              <button
                type="button"
                onClick={() => setLicenseSubView('user')}
                className={`min-h-[36px] px-4 rounded-lg text-xs font-medium cursor-pointer ${
                  licenseSubView === 'user' ? 'bg-[#102A21] text-emerald-300' : 'text-[#93B8AA]'
                }`}
              >
                {copy.license.dashboardTitle}
              </button>
              <button
                type="button"
                onClick={() => setLicenseSubView('admin')}
                className={`min-h-[36px] px-4 rounded-lg text-xs font-medium cursor-pointer ${
                  licenseSubView === 'admin' ? 'bg-[#102A21] text-[#E5B84B]' : 'text-[#93B8AA]'
                }`}
              >
                {copy.owner.portalTitle}
              </button>
            </div>
          )}

          {hasVerifiedAdmin && licenseSubView === 'admin' ? (
            <div className="rounded-2xl bg-[#0B1F18] border border-emerald-500/15 p-5">
              <AdminLicensePanel
                lang={lang}
                keyScope={licenseState.keyScope}
                session={verifiedAdminSession}
                onSessionChange={(next) => {
                  onAdminSessionChange?.(next);
                  if (!next) setLicenseSubView('user');
                }}
              />
            </div>
          ) : (
            <div className="space-y-4">
              <div className="rounded-2xl bg-[#0B1F18] border border-emerald-500/15 p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                      <h2 className="text-base font-semibold text-[#ECFDF5]">
                        {copy.license.dashboardTitle} · {licenseState.plan?.toUpperCase()}
                      </h2>
                    </div>
                    <p className="text-xs text-[#93B8AA] mt-1 font-mono-tabular">
                      {copy.license.expiresLabel}:{' '}
                      {licenseState.expiresAt
                        ? new Date(licenseState.expiresAt).toLocaleString()
                        : copy.common.lifetime}
                      {licenseState.offlineGraceMode && ` · ${copy.license.offlineLeaseLabel}`}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={async () => {
                        const fresh = await revalidateLicenseWithServer();
                        onLicenseUpdated(fresh);
                      }}
                      className="min-h-[36px] inline-flex items-center gap-1.5 px-3 rounded-lg bg-[#102A21] text-xs text-emerald-300 cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" /> {copy.license.revalidateBtn}
                    </button>
                    <button
                      type="button"
                      onClick={handleDeactivateDevice}
                      className="min-h-[36px] px-3 rounded-lg bg-red-950/60 text-xs text-red-300 cursor-pointer"
                    >
                      {copy.license.deactivateBtn}
                    </button>
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-[#06140F] border border-emerald-500/15 flex items-center justify-between gap-2 text-xs font-mono-tabular">
                  <span className="text-[#ECFDF5]">{licenseState.licenseKey}</span>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(licenseState.licenseKey);
                      setCopiedLicKey(true);
                      setTimeout(() => setCopiedLicKey(false), 1500);
                    }}
                    className="inline-flex items-center gap-1 text-emerald-400 cursor-pointer"
                  >
                    {copiedLicKey ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    {copiedLicKey ? copy.common.copied : copy.license.copyKeyBtn}
                  </button>
                </div>

                {licenseState.permissions && (
                  <div>
                    <div className="text-xs font-semibold text-[#ECFDF5] mb-2">
                      {copy.license.permittedModulesTitle}
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                      {Object.entries(licenseState.permissions).map(([k, allowed]) => {
                        const label =
                          copy.common.featureLabels[k as keyof FeaturePermissions] || k;
                        return (
                          <div
                            key={k}
                            className={`p-2 rounded-lg bg-[#06140F] border ${
                              allowed
                                ? 'border-emerald-500/20 text-emerald-300'
                                : 'border-red-500/20 text-red-400'
                            }`}
                          >
                            {allowed ? '✓' : '✕'} {label}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {licenseState.devices && (
                  <div className="space-y-1.5">
                    <div className="text-xs font-semibold text-[#ECFDF5]">
                      {copy.license.registeredDevicesTitle} ({licenseState.devices.length}/
                      {licenseState.maxDevices})
                    </div>
                    {licenseState.devices.map((d) => (
                      <div
                        key={d.deviceId}
                        className="text-xs font-mono-tabular text-[#93B8AA] flex justify-between"
                      >
                        <span>
                          {d.deviceLabel} (
                          {d.deviceId === deviceId ? copy.common.thisDevice : d.deviceId})
                        </span>
                        <span>{new Date(d.lastSeenAt).toLocaleDateString()}</span>
                      </div>
                    ))}
                  </div>
                )}

                {false && (
                <div className="pt-3 border-t border-emerald-500/10 flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={handleRequestRenewal}
                    className="min-h-[38px] px-4 rounded-xl bg-[#E5B84B] text-[#06140F] text-xs font-semibold cursor-pointer"
                  >
                    {copy.license.requestRenewalAction}
                  </button>
                  {renewalMsg && <span className="text-xs text-emerald-300">{renewalMsg}</span>}
                </div>
                )}
              </div>

              {/* Update Check, Help & About */}
              <div className="rounded-2xl bg-[#0B1F18] border border-emerald-500/15 p-5 space-y-3 text-xs text-[#93B8AA]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 font-semibold text-[#ECFDF5]">
                    <HelpCircle className="w-4 h-4 text-emerald-400" />
                    <span>{copy.license.aboutTitle}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    {updateState?.checkResult?.updateAvailable && (
                      <button
                        type="button"
                        onClick={() => openUpdateModal()}
                        className="px-3 py-1.5 rounded-lg bg-emerald-500 text-[#04120C] font-semibold cursor-pointer"
                      >
                        v{updateState.checkResult.latestVersionName} ({updateState.progress.status === 'downloading' ? `${updateState.progress.percent}%` : copy.updates.downloadNow})
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={checkingUpdates}
                      onClick={async () => {
                        setCheckingUpdates(true);
                        try {
                          await checkAppUpdates({ silent: false, openModalIfAvailable: true });
                        } finally {
                          setCheckingUpdates(false);
                        }
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#102A21] text-emerald-300 cursor-pointer disabled:opacity-60"
                    >
                      {checkingUpdates && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                      <span>{copy.license.checkUpdatesBtn}</span>
                    </button>
                  </div>
                </div>

                {checkingUpdates && (
                  <p className="text-emerald-300">{copy.updates.checkingStatus}</p>
                )}

                {!checkingUpdates && updateState?.lastErrorCode === 'offline' && (
                  <p className="text-red-300">{copy.updates.errorOffline}</p>
                )}

                {!checkingUpdates && updateState?.checkResult && !updateState.checkResult.updateAvailable && !updateState.lastErrorCode && (
                  <p className="text-emerald-300">
                    {copy.updates.upToDate} (v{updateState.environment.versionName} · Build {updateState.environment.versionCode})
                  </p>
                )}

                {!checkingUpdates && updateState?.checkResult?.updateAvailable && updateState.manifest && (
                  <div className="rounded-xl bg-[#06140F] border border-emerald-500/20 p-3 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="font-semibold text-[#E5B84B]">
                        {copy.updates.dialogTitle}: v{updateState.manifest.versionName} ({formatBytes(updateState.manifest.apkSizeBytes)})
                      </div>
                      <div className="text-[11px] text-[#93B8AA] mt-0.5 line-clamp-2">
                        {updateState.manifest.changelog}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => openUpdateModal()}
                      className="px-3 py-1.5 rounded-lg bg-[#E5B84B] text-[#06140F] font-semibold cursor-pointer"
                    >
                      {copy.common.open}
                    </button>
                  </div>
                )}

                <p>{copy.license.aboutBody}</p>
              </div>

              {/* Mobile App, Server & Sanitized Diagnostics */}
              <div className="rounded-2xl bg-[#0B1F18] border border-emerald-500/15 p-5 space-y-4 text-xs text-[#93B8AA]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 font-semibold text-[#ECFDF5]">
                    <Smartphone className="w-4 h-4 text-emerald-400" />
                    <span>{copy.mobile.diagnosticsTitle}</span>
                  </div>
                  <span className="font-mono-tabular text-[11px] text-emerald-300">
                    {copy.mobile.appVersionLabel}: {androidDeviceInfo?.versionName || '19.0.0'}
                    {androidDeviceInfo?.versionCode ? ` (${androidDeviceInfo.versionCode})` : ''}{' '}
                    · {isNativeAndroid() ? 'Android APK' : isPwaStandalone() ? 'PWA' : 'Web'}
                  </span>
                </div>

                <p>{copy.mobile.diagnosticsDesc}</p>

                {androidDeviceInfo && (
                  <div className="p-2.5 rounded-xl bg-[#06140F] border border-emerald-500/10 font-mono-tabular text-[11px] text-emerald-200">
                    {androidDeviceInfo.manufacturer} {androidDeviceInfo.model} · Android {androidDeviceInfo.release} (API {androidDeviceInfo.sdkInt})
                  </div>
                )}

                <div className="space-y-2">
                  <label className="block text-[11px] text-[#93B8AA]">
                    {copy.mobile.serverUrlLabel}
                  </label>
                  <div className="flex flex-wrap gap-2">
                    <input
                      type="url"
                      value={serverUrlInput}
                      onChange={(e) => setServerUrlInput(e.target.value)}
                      placeholder="https://studio.example.com"
                      className="flex-1 min-h-[38px] rounded-xl bg-[#06140F] border border-emerald-500/20 px-3 text-xs text-[#ECFDF5]"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        setCustomApiBaseUrl(serverUrlInput);
                        setServerUrlSavedMsg(copy.mobile.serverUrlSaved);
                        setTimeout(() => setServerUrlSavedMsg(null), 2000);
                      }}
                      className="min-h-[38px] px-4 rounded-xl bg-emerald-500 text-[#04120C] font-semibold cursor-pointer"
                    >
                      {copy.common.save}
                    </button>
                  </div>
                  {serverUrlSavedMsg && <span className="text-emerald-300">{serverUrlSavedMsg}</span>}
                </div>

                <div className="pt-2 border-t border-emerald-500/10 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-mono-tabular text-[#ECFDF5]">
                      Logs ({diagEntries.length})
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard.writeText(JSON.stringify(diagEntries, null, 2));
                        }}
                        className="px-2.5 py-1 rounded-lg bg-[#102A21] text-emerald-300 cursor-pointer"
                      >
                        {copy.mobile.copyLogsBtn}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          clearLocalDiagnostics();
                          setDiagEntries([]);
                        }}
                        className="px-2.5 py-1 rounded-lg bg-[#102A21] text-red-300 cursor-pointer"
                      >
                        {copy.mobile.clearLogsBtn}
                      </button>
                    </div>
                  </div>
                  {diagEntries.length === 0 ? (
                    <div className="p-2.5 rounded-xl bg-[#06140F] text-[#63887A]">
                      {copy.mobile.noLogsYet}
                    </div>
                  ) : (
                    <div className="max-h-40 overflow-y-auto space-y-1.5 font-mono-tabular text-[11px]">
                      {diagEntries.slice(0, 20).map((entry) => (
                        <div key={entry.id} className="p-2 rounded-lg bg-[#06140F] border border-emerald-500/10">
                          <span className="text-[#E5B84B]">[{entry.level}] {entry.category}</span>{' '}
                          <span className="text-[#63887A]">{new Date(entry.timestamp).toLocaleTimeString()}</span>
                          <div className="text-[#ECFDF5] break-all mt-0.5">{entry.message}</div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
