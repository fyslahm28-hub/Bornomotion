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
  const [providerDrafts, setProviderDrafts] = useState<
    Record<string, { baseUrl?: string; modelId?: string; priority?: number }>
  >({});
  const [savingProviderId, setSavingProviderId] = useState<string | null>(null);
  const [newKeyInput, setNewKeyInput] = useState<Record<string, string>>({});
  const [newKeyLabel, setNewKeyLabel] = useState<Record<string, string>>({});
  const [providerMsg, setProviderMsg] = useState<Record<string, string>>({});
  const [testingId, setTestingId] = useState<string | null>(null);
  const [discoveringId, setDiscoveringId] = useState<string | null>(null);

  // Add Custom Provider modal/inline
  const [showAddCustom, setShowAddCustom] = useState(false);
  const [customName, setCustomName] = useState('');
  const [customProtocol, setCustomProtocol] = useState<ProviderProtocol>('openai-compatible');
  const [customBaseUrl, setCustomBaseUrl] = useState('');
  const [customModelId, setCustomModelId] = useState('');
  const [customApiKey, setCustomApiKey] = useState('');

  // Narration credentials
  const [elKey, setElKey] = useState('');
  const [elVoice, setElVoice] = useState(narrationCredentials.elevenlabs.defaultVoiceId);
  const [elModel, setElModel] = useState(narrationCredentials.elevenlabs.defaultModelId);
  const [ctKey, setCtKey] = useState('');
  const [ctVoice, setCtVoice] = useState(narrationCredentials.cartesia.defaultVoiceId);
  const [ctModel, setCtModel] = useState(narrationCredentials.cartesia.defaultModelId);
  const [narrationVoices, setNarrationVoices] = useState<Record<string, Array<{ id: string; name: string }>>>({});
  const [narrationMsg, setNarrationMsg] = useState<string | null>(null);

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

  const saveProviderDraft = async (provider: ProviderConfig) => {
    const draft = providerDrafts[provider.id];
    if (!draft) return;
    setSavingProviderId(provider.id);
    try {
      await updateProvider(provider.id, {
        ...(draft.baseUrl !== undefined ? { baseUrl: draft.baseUrl } : {}),
        ...(draft.modelId !== undefined ? { modelId: draft.modelId } : {}),
        ...(draft.priority !== undefined ? { priority: draft.priority } : {}),
      });
      setProviderDrafts((prev) => {
        const next = { ...prev };
        delete next[provider.id];
        return next;
      });
      setProviderMsg((m) => ({ ...m, [provider.id]: copy.editor.savedNotice }));
    } finally {
      setSavingProviderId(null);
    }
  };

  const addProviderKey = async (id: string) => {
    const keyVal = newKeyInput[id]?.trim();
    if (!keyVal) return;
    const res = await fetch(`/api/providers/${id}/keys`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        label: newKeyLabel[id] || 'API Key',
        apiKey: keyVal,
      }),
    });
    const data = await res.json();
    if (res.ok && data.providers) {
      onProvidersUpdated(data.providers);
      setNewKeyInput((m) => ({ ...m, [id]: '' }));
      setNewKeyLabel((m) => ({ ...m, [id]: '' }));
      setProviderMsg((m) => ({ ...m, [id]: 'OK' }));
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
      setProviderMsg((m) => ({
        ...m,
        [id]: res.ok
          ? `OK (${data.latencyMs}ms): ${data.reply}`
          : data.error || 'Provider test failed.',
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
      setProviderMsg((m) => ({
        ...m,
        [id]: res.ok
          ? `${data.models?.length || 0} models`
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
        modelId: customModelId,
        apiKey: customApiKey,
      }),
    });
    const data = await res.json();
    if (res.ok && data.providers) {
      onProvidersUpdated(data.providers);
      setShowAddCustom(false);
      setCustomName('');
      setCustomBaseUrl('');
      setCustomModelId('');
      setCustomApiKey('');
    } else {
      setProviderMsg((m) => ({ ...m, custom: data.error || 'Failed to add provider.' }));
    }
  };

  const saveNarrationCreds = async (provider: 'elevenlabs' | 'cartesia') => {
    setNarrationMsg(null);
    const res = await fetch('/api/narration/credentials', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(
        provider === 'elevenlabs'
          ? { provider, apiKey: elKey || undefined, defaultVoiceId: elVoice, defaultModelId: elModel }
          : { provider, apiKey: ctKey || undefined, defaultVoiceId: ctVoice, defaultModelId: ctModel },
      ),
    });
    const data = await res.json();
    if (res.ok) {
      onNarrationUpdated(data.narrationCredentials);
      if (provider === 'elevenlabs') setElKey('');
      else setCtKey('');
      setNarrationMsg(`${provider}: ${copy.common.save}`);
    }
  };

  const testNarrationProvider = async (provider: 'elevenlabs' | 'cartesia') => {
    setNarrationMsg(null);
    const res = await fetch('/api/narration/test', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ provider }),
    });
    const data = await res.json();
    if (data.narrationCredentials) onNarrationUpdated(data.narrationCredentials);
    if (res.ok) {
      setNarrationVoices((v) => ({ ...v, [provider]: data.voices || [] }));
      setNarrationMsg(`${provider}: ${data.voices?.length || 0} voices`);
    } else {
      setNarrationMsg(data.error || `${provider} verification failed.`);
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

      {/* TAB 1: UNIFIED PROVIDER MANAGER */}
      {tab === 'providers' && (
        <div className="space-y-4">
          <div className="rounded-2xl bg-[#0B1F18] border border-emerald-500/15 p-4 flex flex-wrap items-end justify-between gap-4">
            <div className="flex flex-wrap items-end gap-4 flex-1 min-w-[260px]">
              <ProviderSelector
                label={copy.settings.primaryAiProvider}
                value={settings.primaryProviderId}
                providers={providers}
                onChange={(providerId) => updateGlobalSettings({ primaryProviderId: providerId })}
                activeLabel={copy.settings.activeTag}
                configuredLabel={copy.settings.configuredTag}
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
                className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 rounded-xl bg-emerald-500 text-[#04120C] text-xs font-semibold cursor-pointer"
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
              <h3 className="text-sm font-semibold text-[#ECFDF5]">{copy.settings.addCustomTitle}</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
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
                <input
                  type="text"
                  required
                  value={customModelId}
                  onChange={(e) => setCustomModelId(e.target.value)}
                  placeholder={copy.settings.modelIdPlaceholder}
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
              const currentModelId = draft?.modelId ?? p.modelId;
              const currentPriority = draft?.priority ?? p.priority;
              const hasDraftChanges =
                Boolean(draft) &&
                (currentBaseUrl !== p.baseUrl ||
                  currentModelId !== p.modelId ||
                  currentPriority !== p.priority);
              const isConfigured = p.isServerManaged
                ? Boolean(p.serverKeyConfigured)
                : p.keyPool.some((k) => k.enabled && k.status !== 'disabled');
              const monogram =
                p.name
                  .trim()
                  .split(/\s+/)
                  .slice(0, 2)
                  .map((w) => w[0] || '')
                  .join('')
                  .toUpperCase() || p.name.slice(0, 2).toUpperCase();
              const statusLabel = !p.enabled
                ? copy.create.disabledTag
                : !isConfigured
                  ? copy.settings.setupNeededTag
                  : p.health === 'error'
                    ? 'Error'
                    : p.health === 'healthy'
                      ? copy.settings.activeTag
                      : copy.settings.configuredTag;
              const statusBadgeClass = !p.enabled
                ? 'bg-[#06140F] text-[#7FA697] border-emerald-500/15'
                : !isConfigured
                  ? 'bg-[#E5B84B]/12 text-[#FDE68A] border-[#E5B84B]/30'
                  : p.health === 'error'
                    ? 'bg-red-950/60 text-red-300 border-red-500/30'
                    : 'bg-emerald-500/12 text-emerald-300 border-emerald-500/30';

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
                          {currentModelId} · #{p.priority}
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
                        {copy.settings.testBtn}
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
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[#93B8AA]">
                        <span>
                          {copy.settings.capabilitiesLabel}:{' '}
                          {[
                            p.capabilities.text && 'Text',
                            p.capabilities.vision && 'Vision',
                            p.capabilities.toolCalling && 'Tools',
                            p.capabilities.jsonOutput && 'JSON',
                            p.capabilities.reasoning && 'Reasoning',
                          ]
                            .filter(Boolean)
                            .join(' · ')}{' '}
                          · {(p.capabilities.contextLength / 1000).toFixed(0)}K
                        </span>
                        {p.docsUrl && (
                          <a
                            href={p.docsUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-emerald-400 hover:underline"
                          >
                            {copy.settings.officialDocs} <ExternalLink className="w-3 h-3" />
                          </a>
                        )}
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div>
                          <label className="block text-[11px] text-[#93B8AA] mb-1">
                            {copy.settings.baseUrl}
                          </label>
                          <input
                            type="url"
                            disabled={p.isServerManaged}
                            value={currentBaseUrl}
                            onChange={(e) =>
                              setProviderDrafts((prev) => ({
                                ...prev,
                                [p.id]: { ...prev[p.id], baseUrl: e.target.value },
                              }))
                            }
                            className="w-full min-h-[42px] rounded-xl bg-[#06140F] border border-emerald-500/20 px-3 text-xs text-[#ECFDF5] disabled:opacity-60"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] text-[#93B8AA] mb-1">
                            {copy.settings.activeModelId}
                          </label>
                          <input
                            type="text"
                            value={currentModelId}
                            onChange={(e) =>
                              setProviderDrafts((prev) => ({
                                ...prev,
                                [p.id]: { ...prev[p.id], modelId: e.target.value },
                              }))
                            }
                            className="w-full min-h-[42px] rounded-xl bg-[#06140F] border border-emerald-500/20 px-3 text-xs font-mono-tabular text-[#ECFDF5]"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] text-[#93B8AA] mb-1">
                            {copy.settings.failoverPriority}
                          </label>
                          <input
                            type="number"
                            min={1}
                            max={50}
                            value={currentPriority}
                            onChange={(e) =>
                              setProviderDrafts((prev) => ({
                                ...prev,
                                [p.id]: { ...prev[p.id], priority: Number(e.target.value) || 1 },
                              }))
                            }
                            className="w-full min-h-[42px] rounded-xl bg-[#06140F] border border-emerald-500/20 px-3 text-xs font-mono-tabular text-[#ECFDF5]"
                          />
                        </div>
                      </div>

                      {p.availableModels.length > 0 && (
                        <SelectDropdown<string>
                          compact
                          label={copy.settings.selectDiscoveredModel}
                          value={
                            p.availableModels.includes(currentModelId)
                              ? currentModelId
                              : p.availableModels[0]
                          }
                          onChange={(modelId) => {
                            setProviderDrafts((prev) => ({
                              ...prev,
                              [p.id]: { ...prev[p.id], modelId },
                            }));
                            void updateProvider(p.id, { modelId });
                          }}
                          options={p.availableModels.map((m) => ({
                            value: m,
                            label: m,
                          }))}
                        />
                      )}

                      {/* Separated Save, Test, and Discover actions */}
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <button
                          type="button"
                          disabled={savingProviderId === p.id || !hasDraftChanges}
                          onClick={() => saveProviderDraft(p)}
                          className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-45 text-[#04120C] text-xs font-semibold cursor-pointer"
                        >
                          {savingProviderId === p.id ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Save className="w-3.5 h-3.5" />
                          )}
                          <span>{copy.settings.saveProviderChangesBtn}</span>
                        </button>
                        <button
                          type="button"
                          disabled={discoveringId === p.id}
                          onClick={() => handleDiscoverModels(p.id)}
                          className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 rounded-xl bg-[#102A21] hover:bg-[#16382C] border border-emerald-500/20 text-xs text-emerald-300 cursor-pointer"
                        >
                          <RefreshCw
                            className={`w-3.5 h-3.5 ${discoveringId === p.id ? 'animate-spin' : ''}`}
                          />
                          <span>{copy.settings.discoverModelsBtn}</span>
                        </button>
                        <button
                          type="button"
                          disabled={testingId === p.id}
                          onClick={() => handleTestProvider(p.id)}
                          className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 rounded-xl bg-[#102A21] hover:bg-[#16382C] border border-[#E5B84B]/25 text-xs text-[#E5B84B] cursor-pointer"
                        >
                          {testingId === p.id && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                          <span>{copy.settings.testBtn}</span>
                        </button>
                      </div>

                      {p.isServerManaged ? (
                        <div className="rounded-xl bg-[#06140F] border border-emerald-500/15 p-3 text-xs text-[#93B8AA]">
                          {p.serverKeyConfigured ? (
                            <span className="text-emerald-400">{copy.settings.serverKeyConfigured}</span>
                          ) : (
                            <span className="text-[#E5B84B]">{copy.settings.serverKeyMissing}</span>
                          )}
                        </div>
                      ) : (
                        <div className="space-y-2.5 pt-2 border-t border-emerald-500/10">
                          <div className="text-[11px] font-semibold text-[#ECFDF5]">
                            {copy.settings.keyPoolTitle} ({p.keyPool.length})
                          </div>
                          {p.keyPool.map((k) => (
                            <div
                              key={k.id}
                              className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-[#06140F] border border-emerald-500/10"
                            >
                              <span className="font-mono-tabular text-[#ECFDF5] truncate">
                                {k.label}: {k.maskedKey} ·{' '}
                                <span className={k.status === 'active' ? 'text-emerald-400' : 'text-red-400'}>
                                  {k.status}
                                </span>
                              </span>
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
                            <input
                              type="text"
                              value={newKeyLabel[p.id] || ''}
                              onChange={(e) => setNewKeyLabel((m) => ({ ...m, [p.id]: e.target.value }))}
                              placeholder={copy.settings.keyLabelPlaceholder}
                              className="sm:w-36 min-h-[42px] rounded-xl bg-[#06140F] border border-emerald-500/20 px-3 text-xs text-[#ECFDF5]"
                            />
                            <SecretInput
                              wrapperClassName="flex-1"
                              value={newKeyInput[p.id] || ''}
                              onChange={(e) => setNewKeyInput((m) => ({ ...m, [p.id]: e.target.value }))}
                              placeholder={copy.settings.pasteKeyPlaceholder}
                              showLabel={copy.settings.showKeyLabel}
                              hideLabel={copy.settings.hideKeyLabel}
                            />
                            <button
                              type="button"
                              onClick={() => addProviderKey(p.id)}
                              className="min-h-[42px] px-4 rounded-xl bg-emerald-500 text-[#04120C] font-semibold cursor-pointer whitespace-nowrap"
                            >
                              {copy.settings.saveEncryptedKeyBtn}
                            </button>
                          </div>
                        </div>
                      )}

                      {(providerMsg[p.id] || p.lastError) && (
                        <div className="p-2.5 rounded-xl bg-[#06140F] text-xs font-mono-tabular text-emerald-300">
                          {providerMsg[p.id] || `${p.lastErrorClass}: ${p.lastError}`}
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

      {/* TAB 2: VOICE & NARRATION SERVICES */}
      {tab === 'narration' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-2xl bg-[#0B1F18] border border-emerald-500/15 p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-[#ECFDF5]">{copy.settings.elevenLabsTitle}</h2>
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
              {copy.settings.statusLabel}: {narrationCredentials.elevenlabs.status}{' '}
              {narrationCredentials.elevenlabs.maskedKey && `(${narrationCredentials.elevenlabs.maskedKey})`}
            </div>
            <SecretInput
              value={elKey}
              onChange={(e) => setElKey(e.target.value)}
              placeholder="ElevenLabs API Key (xi-api-key)"
              showLabel={copy.settings.showKeyLabel}
              hideLabel={copy.settings.hideKeyLabel}
            />
            <input
              type="text"
              value={elVoice}
              onChange={(e) => setElVoice(e.target.value)}
              placeholder={copy.settings.voiceIdPlaceholder}
              className="w-full min-h-[42px] rounded-xl bg-[#06140F] border border-emerald-500/20 px-3 text-xs text-[#ECFDF5]"
            />
            <input
              type="text"
              value={elModel}
              onChange={(e) => setElModel(e.target.value)}
              placeholder="Model ID (eleven_multilingual_v2)"
              className="w-full min-h-[42px] rounded-xl bg-[#06140F] border border-emerald-500/20 px-3 text-xs text-[#ECFDF5]"
            />
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => saveNarrationCreds('elevenlabs')}
                className="min-h-[40px] px-4 rounded-xl bg-emerald-500 text-[#04120C] text-xs font-semibold cursor-pointer"
              >
                {copy.settings.saveKeyBtn}
              </button>
              <button
                type="button"
                onClick={() => testNarrationProvider('elevenlabs')}
                className="min-h-[40px] px-4 rounded-xl bg-[#102A21] text-xs text-emerald-300 cursor-pointer"
              >
                {copy.settings.testFetchVoicesBtn}
              </button>
            </div>
            {narrationVoices.elevenlabs && narrationVoices.elevenlabs.length > 0 && (
              <SelectDropdown<string>
                compact
                ariaLabel="ElevenLabs voice"
                value={elVoice}
                onChange={(val) => setElVoice(val)}
                options={narrationVoices.elevenlabs.map((v) => ({
                  value: v.id,
                  label: v.name,
                  sublabel: v.id,
                }))}
              />
            )}
          </div>

          <div className="rounded-2xl bg-[#0B1F18] border border-emerald-500/15 p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-[#ECFDF5]">{copy.settings.cartesiaTitle}</h2>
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
              {copy.settings.statusLabel}: {narrationCredentials.cartesia.status}{' '}
              {narrationCredentials.cartesia.maskedKey && `(${narrationCredentials.cartesia.maskedKey})`}
            </div>
            <SecretInput
              value={ctKey}
              onChange={(e) => setCtKey(e.target.value)}
              placeholder="Cartesia API Key"
              showLabel={copy.settings.showKeyLabel}
              hideLabel={copy.settings.hideKeyLabel}
            />
            <input
              type="text"
              value={ctVoice}
              onChange={(e) => setCtVoice(e.target.value)}
              placeholder={copy.settings.voiceIdPlaceholder}
              className="w-full min-h-[42px] rounded-xl bg-[#06140F] border border-emerald-500/20 px-3 text-xs text-[#ECFDF5]"
            />
            <input
              type="text"
              value={ctModel}
              onChange={(e) => setCtModel(e.target.value)}
              placeholder="Model ID (sonic-2)"
              className="w-full min-h-[42px] rounded-xl bg-[#06140F] border border-emerald-500/20 px-3 text-xs text-[#ECFDF5]"
            />
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => saveNarrationCreds('cartesia')}
                className="min-h-[40px] px-4 rounded-xl bg-emerald-500 text-[#04120C] text-xs font-semibold cursor-pointer"
              >
                {copy.settings.saveKeyBtn}
              </button>
              <button
                type="button"
                onClick={() => testNarrationProvider('cartesia')}
                className="min-h-[40px] px-4 rounded-xl bg-[#102A21] text-xs text-emerald-300 cursor-pointer"
              >
                {copy.settings.testFetchVoicesBtn}
              </button>
            </div>
            {narrationVoices.cartesia && narrationVoices.cartesia.length > 0 && (
              <SelectDropdown<string>
                compact
                ariaLabel="Cartesia voice"
                value={ctVoice}
                onChange={(val) => setCtVoice(val)}
                options={narrationVoices.cartesia.map((v) => ({
                  value: v.id,
                  label: v.name,
                  sublabel: v.id,
                }))}
              />
            )}
          </div>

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
