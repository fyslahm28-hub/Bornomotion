import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Bot,
  Check,
  CheckCircle2,
  ChevronDown,
  Copy,
  ExternalLink,
  HelpCircle,
  KeyRound,
  Loader2,
  Play,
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
  AgentErrorDiagnostics,
  AgentReadinessSnapshot,
  AgentRole,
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
import { RouteBoundary } from './RouteBoundary';
import { ProviderSelector } from './ui/ProviderSelector';
import { LanguageSelector } from './ui/LanguageSelector';
import { SelectDropdown } from './ui/SelectDropdown';
import { SecretInput } from './ui/SecretInput';
import { AgentErrorBanner } from './ui/AgentErrorBanner';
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
    loading?: boolean;
    message: string;
  } | null>(null);
  const quickKeyInputRef = React.useRef<HTMLInputElement | null>(null);
  const providerKeyInputRefs = React.useRef<Record<string, HTMLInputElement | null>>({});
  const elKeyInputRef = React.useRef<HTMLInputElement | null>(null);
  const ctKeyInputRef = React.useRef<HTMLInputElement | null>(null);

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
  // Fix 1: সার্ভার স্বাস্থ্য পরীক্ষার অবস্থা।
  const [serverHealth, setServerHealth] = useState<{
    checking: boolean;
    ok: boolean | null;
    message: string;
  }>({ checking: false, ok: null, message: '' });

  const handleCheckServerHealth = async () => {
    const url = resolveApiUrl('/api/health');
    setServerHealth({ checking: true, ok: null, message: 'সার্ভার পরীক্ষা করা হচ্ছে...' });
    const startedAt = Date.now();
    try {
      const controller = new AbortController();
      const timer = window.setTimeout(() => controller.abort(), 15000);
      const res = await fetch(url, { signal: controller.signal, cache: 'no-store' });
      window.clearTimeout(timer);
      const ms = Date.now() - startedAt;
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      setServerHealth({
        checking: false,
        ok: true,
        message: `সার্ভার চালু আছে ✅ (${ms}ms) — ${url}`,
      });
    } catch (err) {
      setServerHealth({
        checking: false,
        ok: false,
        message: `সার্ভার চালু নেই বা সংযোগ হচ্ছে না ❌ — ${url} (${err instanceof Error ? err.message : 'নেটওয়ার্ক ত্রুটি'})`,
      });
    }
  };

  // Live Built-in Agents Readiness & Live Execution Verification
  const [agentReadiness, setAgentReadiness] = useState<AgentReadinessSnapshot | null>(null);
  const [loadingReadiness, setLoadingReadiness] = useState(false);
  const [testAgentRole, setTestAgentRole] = useState<AgentRole>('research');
  const [testingAgent, setTestingAgent] = useState(false);
  const [testAgentResult, setTestAgentResult] = useState<{
    status: 'TASK_RUNNING' | 'TASK_SUCCESS' | 'TASK_FAILED';
    agentName?: string;
    providerName?: string;
    providerId?: string;
    modelId?: string;
    latencyMs?: number;
    failoverAttempted?: boolean;
    output?: string;
    error?: string;
    diagnostics?: AgentErrorDiagnostics | null;
  } | null>(null);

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

  useEffect(() => {
    if (isNativeAndroid()) {
      void getAndroidDeviceDiagnostics().then((info) => {
        if (info) setAndroidDeviceInfo(info);
      });
    }
  }, []);

  const fetchAgentReadiness = useCallback(async () => {
    setLoadingReadiness(true);
    try {
      const res = await fetch(resolveApiUrl('/api/agent/readiness'));
      const raw = await res.text();
      const trimmed = raw.trim();
      if (!res.ok || !trimmed || trimmed.startsWith('<')) return;
      const data = JSON.parse(trimmed) as
        | AgentReadinessSnapshot
        | { readiness?: AgentReadinessSnapshot };
      const snapshot =
        'readiness' in data && data.readiness
          ? data.readiness
          : 'agents' in data && Array.isArray(data.agents)
            ? (data as AgentReadinessSnapshot)
            : null;
      if (snapshot) {
        setAgentReadiness(snapshot);
      }
    } catch {
      // keep previous snapshot if temporarily offline
    } finally {
      setLoadingReadiness(false);
    }
  }, []);

  useEffect(() => {
    if (tab === 'providers') {
      void fetchAgentReadiness();
    }
  }, [tab, providers, settings.primaryProviderId, settings.failoverEnabled, fetchAgentReadiness]);

  const handleRunLiveAgentTest = async () => {
    if (testingAgent) return;
    setTestingAgent(true);
    setTestAgentResult({ status: 'TASK_RUNNING' });
    try {
      const appCheckHeaders = await getAppCheckHeaders();
      const res = await fetch(resolveApiUrl('/api/agent/execute'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...appCheckHeaders },
        body: JSON.stringify({
          agent: testAgentRole,
          prompt:
            'Respond with one short sentence confirming you are online and ready for BornoMotion Studio.',
          providerId: 'auto',
        }),
      });
      const parsed = await safeParseApiResponse(res);
      if (parsed.isHtml) {
        setTestAgentResult({
          status: 'TASK_FAILED',
          error: `Backend returned HTML instead of JSON (HTTP ${res.status}). Check Settings → Global → Server URL (${getApiBaseUrl() || 'not set'}).`,
        });
        return;
      }
      const data = parsed.data;
      if (res.ok && data.ok) {
        setTestAgentResult({
          status: 'TASK_SUCCESS',
          agentName: data.agentName || testAgentRole,
          providerName: data.providerName || data.providerId,
          providerId: data.providerId,
          modelId: data.modelId,
          latencyMs: data.latencyMs,
          failoverAttempted: Boolean(data.failoverAttempted),
          output: String(data.output || '').trim().slice(0, 260),
        });
        void fetchAgentReadiness();
      } else {
        setTestAgentResult({
          status: 'TASK_FAILED',
          error: data.error || `Built-in agent failed (HTTP ${res.status}).`,
          diagnostics: (data.diagnostics as AgentErrorDiagnostics) || null,
        });
      }
    } catch (err) {
      setTestAgentResult({
        status: 'TASK_FAILED',
        error: err instanceof Error ? err.message : 'Built-in agent test request failed.',
      });
    } finally {
      setTestingAgent(false);
    }
  };

  const { deviceId } = getOrCreateDeviceInfo();
  const hasVerifiedAdmin = Boolean(verifiedAdminSession?.token) || licenseState.keyScope === 'admin_grant';

  const updateGlobalSettings = async (patch: Partial<AppSettings>) => {
    if (patch.uiLanguage && onLanguageChanged) {
      onLanguageChanged(patch.uiLanguage);
      return;
    }
    const appCheckHeaders = await getAppCheckHeaders();
    const res = await fetch(resolveApiUrl('/api/settings'), {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', ...appCheckHeaders },
      body: JSON.stringify(patch),
    });
    const data = await res.json();
    if (res.ok && data.settings) onSettingsUpdated(data.settings);
  };

  const safeParseApiResponse = async (
    res: Response,
  ): Promise<{ isHtml: boolean; data: Record<string, any> }> => {
    const rawText = await res.text();
    const trimmed = rawText.trim();
    if (trimmed.startsWith('<!DOCTYPE') || trimmed.startsWith('<html') || trimmed.startsWith('<')) {
      return {
        isHtml: true,
        data: {
          ok: false,
          ready: false,
          error: 'Backend endpoint returned HTML instead of JSON.',
        },
      };
    }
    try {
      const parsed = trimmed ? JSON.parse(trimmed) : {};
      return { isHtml: false, data: parsed };
    } catch {
      return {
        isHtml: false,
        data: {
          ok: false,
          ready: false,
          error: trimmed.slice(0, 200) || `HTTP ${res.status}`,
        },
      };
    }
  };

  const detectProviderIdClient = (rawKey: string, preferredId?: string): string => {
    if (preferredId && preferredId !== 'auto') return preferredId;
    const trimmed = rawKey.trim();
    if (/^fm_(live_|test_)?[0-9A-Za-z_-]{6,}/i.test(trimmed)) return 'freemodel';
    if (/^AIza[0-9A-Za-z_-]{20,}/.test(trimmed)) return 'gemini-server';
    if (/^sk-or-v1-[0-9A-Za-z_-]{16,}/.test(trimmed)) return 'openrouter';
    if (/^gsk_[0-9A-Za-z_-]{16,}/.test(trimmed)) return 'groq';
    if (/^sk-ant-[0-9A-Za-z_-]{16,}/.test(trimmed)) return 'anthropic';
    if (/^csk-[0-9A-Za-z_-]{16,}/.test(trimmed)) return 'cerebras';
    if (/^fw_[0-9A-Za-z_-]{12,}/.test(trimmed)) return 'fireworks';
    if (/^nvapi-[0-9A-Za-z_-]{16,}/.test(trimmed)) return 'nvidia';
    if (/^xai-[0-9A-Za-z_-]{16,}/.test(trimmed)) return 'xai';
    if (/^pplx-[0-9A-Za-z_-]{16,}/.test(trimmed)) return 'perplexity';
    if (/^sk-[0-9A-Za-z_-]{20,}/.test(trimmed)) return 'deepseek';
    return 'openrouter';
  };

  const buildBackendUnreachableMessage = (status?: number): string => {
    const activeBase = getApiBaseUrl();
    const hostHint = activeBase
      ? `Configured Server: ${activeBase}`
      : 'No Backend Server URL configured';
    return `ব্যাকএন্ড সার্ভারের সাথে সংযোগ হয়নি${status ? ` (HTTP ${status})` : ''} — API Key সার্ভারে সেভ বা যাচাই করা যায়নি। Settings → Global → Server URL যাচাই করুন (${hostHint})।`;
  };

  const updateProvider = async (id: string, patch: Partial<ProviderConfig>) => {
    const appCheckHeaders = await getAppCheckHeaders();
    const res = await fetch(resolveApiUrl(`/api/providers/${id}`), {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', ...appCheckHeaders },
      body: JSON.stringify(patch),
    });
    const { data } = await safeParseApiResponse(res);
    if (res.ok && data.providers) {
      onProvidersUpdated(data.providers);
      void fetchAgentReadiness();
    } else if (data.error) {
      setProviderMsg((m) => ({ ...m, [id]: data.error }));
    }
  };

  const handleQuickAutoConnect = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (quickConnecting) return;
    const rawKey = (quickApiKey || quickKeyInputRef.current?.value || '').trim();
    if (!rawKey) {
      setQuickConnectStatus({
        ok: false,
        loading: false,
        message: 'আগে API key দিন (Please enter an API key first).',
      });
      quickKeyInputRef.current?.focus();
      return;
    }

    const targetProviderId = detectProviderIdClient(rawKey, quickProviderId);
    setQuickConnecting(true);
    setQuickConnectStatus({
      ok: true,
      loading: true,
      message:
        'সংযোগ যাচাই হচ্ছে... প্রোভাইডার ও মডেল পরীক্ষা করা হচ্ছে (Verifying connection & live completion on backend...)',
    });
    try {
      const appCheckHeaders = await getAppCheckHeaders();
      let res = await fetch(resolveApiUrl('/api/providers/auto-connect'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...appCheckHeaders },
        body: JSON.stringify({
          apiKey: rawKey,
          providerId: quickProviderId === 'auto' ? undefined : quickProviderId,
        }),
      });
      let parsed = await safeParseApiResponse(res);

      // Compatibility fallback if older backend lacks /api/providers/auto-connect
      if (res.status === 404 && !parsed.isHtml) {
        res = await fetch(resolveApiUrl(`/api/providers/${targetProviderId}/keys`), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...appCheckHeaders },
          body: JSON.stringify({
            apiKey: rawKey,
            label: 'Auto-Connect Key',
          }),
        });
        parsed = await safeParseApiResponse(res);
      }

      if (parsed.isHtml) {
        const msg = buildBackendUnreachableMessage(res.status);
        setQuickConnectStatus({ ok: false, loading: false, message: msg });
        return;
      }

      const data = parsed.data;
      if (data.providers) onProvidersUpdated(data.providers);
      if (data.settings) onSettingsUpdated(data.settings);
      void fetchAgentReadiness();
      setQuickApiKey('');
      if (quickKeyInputRef.current) {
        quickKeyInputRef.current.value = '';
      }
      if (data.result?.providerId) {
        setExpandedProviderId(data.result.providerId);
      }
      if (res.ok && data.ready) {
        const providerName = data.result?.providerName || targetProviderId;
        const modelName = data.result?.selectedModelId || 'auto';
        const modelCount = data.result?.discoveredModels?.length || 1;
        const latency = data.result?.latencyMs || 0;
        setQuickConnectStatus({
          ok: true,
          loading: false,
          message: `সংযুক্ত হয়েছে — ${providerName} · মডেল: ${modelName} (${modelCount}টি মডেল উপলব্ধ, ${latency}ms) · Status: AGENT READY`,
        });
        if (data.result?.providerId) {
          setProviderErrorState((prev) => ({ ...prev, [data.result.providerId]: false }));
          setProviderMsg((m) => ({
            ...m,
            [data.result.providerId]: `সংযুক্ত হয়েছে — ${providerName} · মডেল: ${modelName} (${modelCount}টি মডেল, ${latency}ms) · AGENT READY`,
          }));
        }
      } else {
        const errDetail = data.error || 'Authentication or connection error.';
        const savedSuffix = data.keySaved ? ' (Key সংরক্ষিত আছে — যাচাই ব্যর্থ)' : '';
        setQuickConnectStatus({
          ok: false,
          loading: false,
          message: `সংযোগ ব্যর্থ হয়েছে${savedSuffix}: ${errDetail}`,
        });
        if (data.result?.providerId) {
          setProviderErrorState((prev) => ({ ...prev, [data.result.providerId]: true }));
          setProviderMsg((m) => ({
            ...m,
            [data.result.providerId]: `সংযোগ ব্যর্থ হয়েছে${savedSuffix}: ${errDetail}`,
          }));
        }
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Auto-connect request failed.';
      setQuickConnectStatus({
        ok: false,
        loading: false,
        message: `${buildBackendUnreachableMessage()} (${msg})`,
      });
    } finally {
      setQuickConnecting(false);
    }
  };

  const addProviderKey = async (id: string) => {
    if (connectingKeyId === id) return;
    const keyVal = (newKeyInput[id] || providerKeyInputRefs.current[id]?.value || '').trim();
    if (!keyVal) {
      setProviderErrorState((prev) => ({ ...prev, [id]: true }));
      setProviderMsg((m) => ({
        ...m,
        [id]: 'আগে API key দিন (Please enter an API key first).',
      }));
      providerKeyInputRefs.current[id]?.focus();
      return;
    }
    setConnectingKeyId(id);
    setProviderErrorState((prev) => ({ ...prev, [id]: false }));
    setProviderMsg((m) => ({
      ...m,
      [id]: 'সংযোগ যাচাই হচ্ছে... প্রোভাইডার ও মডেল পরীক্ষা করা হচ্ছে...',
    }));
    try {
      const draftBaseUrl = providerDrafts[id]?.baseUrl;
      const appCheckHeaders = await getAppCheckHeaders();
      const res = await fetch(resolveApiUrl(`/api/providers/${id}/keys`), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...appCheckHeaders },
        body: JSON.stringify({
          apiKey: keyVal,
          baseUrl: draftBaseUrl,
        }),
      });
      const parsed = await safeParseApiResponse(res);

      if (parsed.isHtml) {
        setProviderErrorState((prev) => ({ ...prev, [id]: true }));
        setProviderMsg((m) => ({ ...m, [id]: buildBackendUnreachableMessage(res.status) }));
        return;
      }

      const data = parsed.data;
      if (data.providers) onProvidersUpdated(data.providers);
      if (data.settings) onSettingsUpdated(data.settings);
      void fetchAgentReadiness();
      setNewKeyInput((m) => ({ ...m, [id]: '' }));
      if (providerKeyInputRefs.current[id]) {
        providerKeyInputRefs.current[id]!.value = '';
      }

      if (data.ready) {
        const providerName = data.result?.providerName || id;
        const modelName = data.result?.selectedModelId || '';
        const modelCount = data.result?.discoveredModels?.length || 1;
        const latency = data.result?.latencyMs || 0;
        setProviderErrorState((prev) => ({ ...prev, [id]: false }));
        setProviderMsg((m) => ({
          ...m,
          [id]: `সংযুক্ত হয়েছে — ${providerName} · মডেল: ${modelName} (${modelCount}টি মডেল, ${latency}ms) · AGENT READY`,
        }));
      } else {
        const savedSuffix = data.keySaved ? ' (Key সংরক্ষিত আছে — যাচাই ব্যর্থ)' : '';
        setProviderErrorState((prev) => ({ ...prev, [id]: true }));
        setProviderMsg((m) => ({
          ...m,
          [id]: `সংযোগ ব্যর্থ হয়েছে${savedSuffix}: ${data.error || 'Authentication failed.'}`,
        }));
      }
    } catch (err) {
      setProviderErrorState((prev) => ({ ...prev, [id]: true }));
      setProviderMsg((m) => ({
        ...m,
        [id]: `${buildBackendUnreachableMessage()} (${err instanceof Error ? err.message : 'Network error'})`,
      }));
    } finally {
      setConnectingKeyId(null);
    }
  };

  const deleteProviderKey = async (providerId: string, keyId: string) => {
    const appCheckHeaders = await getAppCheckHeaders();
    const res = await fetch(resolveApiUrl(`/api/providers/${providerId}/keys/${keyId}`), {
      method: 'DELETE',
      headers: { ...appCheckHeaders },
    });
    const { data } = await safeParseApiResponse(res);
    if (res.ok && data.providers) {
      onProvidersUpdated(data.providers);
      void fetchAgentReadiness();
    }
  };

  const handleTestProvider = async (id: string) => {
    const pendingKey = (newKeyInput[id] || providerKeyInputRefs.current[id]?.value || '').trim();
    if (pendingKey) {
      await addProviderKey(id);
      return;
    }
    const targetProvider = providers.find((p) => p.id === id);
    const hasSavedKey =
      Boolean(targetProvider?.serverKeyConfigured) ||
      (targetProvider?.keyPool?.length ?? 0) > 0;
    if (!hasSavedKey) {
      setExpandedProviderId(id);
      setProviderErrorState((prev) => ({ ...prev, [id]: true }));
      setProviderMsg((m) => ({
        ...m,
        [id]: `আগে ${targetProvider?.name || id}-এর API key বক্সে আপনার Key পেস্ট করে সেভ করে সংযোগ করুন চাপুন।`,
      }));
      return;
    }

    setTestingId(id);
    setProviderErrorState((prev) => ({ ...prev, [id]: false }));
    setProviderMsg((m) => ({ ...m, [id]: 'সংযোগ যাচাই হচ্ছে...' }));
    try {
      const appCheckHeaders = await getAppCheckHeaders();
      const res = await fetch(resolveApiUrl(`/api/providers/${id}/test`), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...appCheckHeaders },
        body: JSON.stringify({}),
      });
      const parsed = await safeParseApiResponse(res);
      if (parsed.isHtml) {
        setProviderErrorState((prev) => ({ ...prev, [id]: true }));
        setProviderMsg((m) => ({ ...m, [id]: buildBackendUnreachableMessage(res.status) }));
        return;
      }
      const { data } = parsed;
      if (data.providers) onProvidersUpdated(data.providers);
      if (data.settings) onSettingsUpdated(data.settings);
      void fetchAgentReadiness();
      setProviderErrorState((prev) => ({ ...prev, [id]: !res.ok }));
      setProviderMsg((m) => ({
        ...m,
        [id]: res.ok
          ? `সংযুক্ত হয়েছে (${data.latencyMs}ms): মডেল ${data.modelId} · AGENT READY`
          : data.error || 'Provider verification failed.',
      }));
    } catch (err) {
      setProviderErrorState((prev) => ({ ...prev, [id]: true }));
      setProviderMsg((m) => ({
        ...m,
        [id]: `নেটওয়ার্ক ত্রুটি: ${err instanceof Error ? err.message : 'Verification failed.'}`,
      }));
    } finally {
      setTestingId(null);
    }
  };

  const handleDiscoverModels = async (id: string) => {
    const pendingKey = (newKeyInput[id] || providerKeyInputRefs.current[id]?.value || '').trim();
    if (pendingKey) {
      await addProviderKey(id);
      return;
    }
    const targetProvider = providers.find((p) => p.id === id);
    const hasSavedKey =
      Boolean(targetProvider?.serverKeyConfigured) ||
      (targetProvider?.keyPool?.length ?? 0) > 0;
    if (!hasSavedKey) {
      setProviderErrorState((prev) => ({ ...prev, [id]: true }));
      setProviderMsg((m) => ({
        ...m,
        [id]: `আগে ${targetProvider?.name || id}-এর API key বক্সে আপনার Key পেস্ট করে সেভ করে সংযোগ করুন চাপুন।`,
      }));
      providerKeyInputRefs.current[id]?.focus();
      return;
    }

    setDiscoveringId(id);
    try {
      const appCheckHeaders = await getAppCheckHeaders();
      const res = await fetch(resolveApiUrl(`/api/providers/${id}/models/discover`), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...appCheckHeaders },
        body: JSON.stringify({}),
      });
      const { data } = await safeParseApiResponse(res);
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
    const appCheckHeaders = await getAppCheckHeaders();
    const res = await fetch(resolveApiUrl('/api/providers'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...appCheckHeaders },
      body: JSON.stringify({
        name: customName,
        protocol: customProtocol,
        baseUrl: customBaseUrl,
        apiKey: customApiKey,
      }),
    });
    const { data } = await safeParseApiResponse(res);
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
    const rawKey =
      provider === 'elevenlabs'
        ? (elKey || elKeyInputRef.current?.value || '').trim()
        : (ctKey || ctKeyInputRef.current?.value || '').trim();
    if (!rawKey) {
      setNarrationErr('আগে API key দিন (Please enter an API key first).');
      if (provider === 'elevenlabs') elKeyInputRef.current?.focus();
      else ctKeyInputRef.current?.focus();
      return;
    }
    setConnectingNarration(provider);
    setNarrationMsg('সংযোগ যাচাই হচ্ছে...');
    try {
      const appCheckHeaders = await getAppCheckHeaders();
      const res = await fetch(resolveApiUrl('/api/narration/credentials'), {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', ...appCheckHeaders },
        body: JSON.stringify({ provider, apiKey: rawKey }),
      });
      const data = await res.json();
      if (data.narrationCredentials) {
        onNarrationUpdated(data.narrationCredentials);
      }
      if (data.voices && Array.isArray(data.voices)) {
        setNarrationVoices((v) => ({ ...v, [provider]: data.voices }));
      }
      if (provider === 'elevenlabs') {
        setElKey('');
        if (elKeyInputRef.current) elKeyInputRef.current.value = '';
      } else {
        setCtKey('');
        if (ctKeyInputRef.current) ctKeyInputRef.current.value = '';
      }

      if (data.ok !== false && !data.error) {
        setNarrationErr(null);
        setNarrationMsg(
          `সংযুক্ত হয়েছে — ${provider === 'elevenlabs' ? 'ElevenLabs' : 'Cartesia'} Ready (${data.voices?.length || 0}টি ভয়েস পাওয়া গেছে).`,
        );
      } else {
        setNarrationMsg(null);
        setNarrationErr(
          `সংযোগ ব্যর্থ হয়েছে (Key সংরক্ষিত আছে): ${data.error}`,
        );
      }
    } catch (err) {
      setNarrationMsg(null);
      setNarrationErr(
        `নেটওয়ার্ক ত্রুটি: ${err instanceof Error ? err.message : 'Verification failed.'}`,
      );
    } finally {
      setConnectingNarration(null);
    }
  };

  const testNarrationProvider = async (provider: 'elevenlabs' | 'cartesia') => {
    setNarrationMsg(null);
    setNarrationErr(null);
    setConnectingNarration(provider);
    try {
      const appCheckHeaders = await getAppCheckHeaders();
      const res = await fetch(resolveApiUrl('/api/narration/test'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...appCheckHeaders },
        body: JSON.stringify({ provider }),
      });
      const data = await res.json();
      if (data.narrationCredentials) onNarrationUpdated(data.narrationCredentials);
      if (res.ok) {
        setNarrationVoices((v) => ({ ...v, [provider]: data.voices || [] }));
        setNarrationMsg(
          `সংযুক্ত হয়েছে — ${provider === 'elevenlabs' ? 'ElevenLabs' : 'Cartesia'} Ready (${data.voices?.length || 0} voices available).`,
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
                মডেল সেটআপ লাগবে না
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
                inputRef={quickKeyInputRef}
                value={quickApiKey}
                onChange={(e) => setQuickApiKey(e.target.value)}
                onValueChange={(val) => setQuickApiKey(val)}
                placeholder="এখানে API কী পেস্ট করুন (fm_live_..., AIza..., sk-or-v1-..., gsk_..., sk-...)"
                showLabel={copy.settings.showKeyLabel}
                hideLabel={copy.settings.hideKeyLabel}
              />
              <button
                type="submit"
                disabled={quickConnecting}
                onClick={(e) => {
                  e.preventDefault();
                  void handleQuickAutoConnect();
                }}
                className="min-h-[44px] px-5 rounded-xl bg-[#E5B84B] hover:bg-[#f0c659] active:bg-[#d9aa3e] disabled:opacity-70 text-[#06140F] text-xs font-bold border border-[#FDE68A]/50 shadow-md inline-flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap transition-colors"
              >
                {quickConnecting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin text-[#06140F]" />
                    <span>সংযোগ যাচাই হচ্ছে...</span>
                  </>
                ) : (
                  <>
                    <KeyRound className="w-4 h-4 text-[#06140F]" />
                    <span>সেভ করে সংযোগ করুন</span>
                  </>
                )}
              </button>
            </div>

            {quickConnectStatus && (
              <div
                role="status"
                className={`p-3 rounded-xl border text-xs font-mono-tabular flex items-start gap-2 ${
                  quickConnectStatus.loading
                    ? 'bg-[#102A21] border-[#E5B84B]/40 text-[#FDE68A]'
                    : quickConnectStatus.ok
                      ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                      : 'bg-red-950/60 border-red-500/40 text-red-300'
                }`}
              >
                {quickConnectStatus.loading ? (
                  <Loader2 className="w-4 h-4 animate-spin shrink-0 mt-0.5 text-[#E5B84B]" />
                ) : quickConnectStatus.ok ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-400" />
                ) : null}
                <span>{quickConnectStatus.message}</span>
              </div>
            )}
          </form>

          {/* Fix 1: সার্ভার চালু আছে কিনা পরীক্ষা (/api/health) */}
          <div className="rounded-2xl bg-[#0B1F18] border border-emerald-500/15 p-3.5 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => void handleCheckServerHealth()}
              disabled={serverHealth.checking}
              className="min-h-[40px] inline-flex items-center gap-1.5 px-4 rounded-xl bg-[#102A21] hover:bg-[#15362B] border border-emerald-500/25 text-xs text-emerald-300 font-semibold cursor-pointer disabled:opacity-60"
            >
              {serverHealth.checking && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              সার্ভার চালু আছে কিনা পরীক্ষা
            </button>
            {serverHealth.message && (
              <>
                <span
                  className={`text-xs break-all flex-1 min-w-[200px] ${
                    serverHealth.ok === true
                      ? 'text-emerald-300'
                      : serverHealth.ok === false
                        ? 'text-red-300'
                        : 'text-[#FDE68A]'
                  }`}
                >
                  {serverHealth.message}
                </span>
                {serverHealth.ok === false && (
                  <button
                    type="button"
                    onClick={() => {
                      void navigator.clipboard?.writeText(serverHealth.message).catch(() => undefined);
                    }}
                    className="min-h-[36px] px-3 rounded-lg bg-[#06140F] border border-emerald-500/25 text-xs text-[#93B8AA] cursor-pointer"
                  >
                    ত্রুটি কপি করুন
                  </button>
                )}
              </>
            )}
          </div>

          {/* Primary Routing & Automatic Failover Bar */}
          <div className="rounded-2xl bg-[#0B1F18] border border-emerald-500/15 p-4 flex flex-wrap items-end justify-between gap-4">
            <div className="flex flex-wrap items-end gap-4 flex-1 min-w-[260px]">
              <ProviderSelector
                label={copy.settings.primaryAiProvider}
                value={settings.primaryProviderId}
                providers={providers}
                onChange={(providerId) => updateGlobalSettings({ primaryProviderId: providerId })}
                activeLabel="Connected / Ready"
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
                  const appCheckHeaders = await getAppCheckHeaders();
                  const res = await fetch(resolveApiUrl('/api/providers/reset'), {
                    method: 'POST',
                    headers: { ...appCheckHeaders },
                  });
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

          {/* Live Built-in Agents Readiness & Central Execution Verification */}
          <div className="rounded-2xl bg-[#0B1F18] border border-emerald-500/20 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Bot className="w-4 h-4 text-[#E5B84B] shrink-0" />
                <div>
                  <h3 className="text-xs sm:text-sm font-semibold text-[#ECFDF5]">
                    Built-in Agents Connection & Readiness
                  </h3>
                  <p className="text-[11px] text-[#93B8AA]">
                    {agentReadiness
                      ? `${agentReadiness.readyProvidersCount} active verified provider(s) · ${agentReadiness.agents.filter((a) => a.ready).length}/${agentReadiness.agents.length} agents ready`
                      : 'Checking central provider-to-agent runtime...'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={loadingReadiness}
                onClick={() => void fetchAgentReadiness()}
                className="min-h-[34px] inline-flex items-center gap-1.5 px-3 rounded-lg bg-[#102A21] hover:bg-[#16382C] border border-emerald-500/25 text-[11px] text-emerald-300 cursor-pointer"
              >
                <RefreshCw className={`w-3 h-3 ${loadingReadiness ? 'animate-spin' : ''}`} />
                <span>Refresh Status</span>
              </button>
            </div>

            {agentReadiness && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2">
                {agentReadiness.agents.map((ag) => (
                  <div
                    key={ag.role}
                    className={`rounded-xl p-2.5 border text-[11px] space-y-1 ${
                      ag.ready
                        ? 'bg-[#06140F] border-emerald-500/25'
                        : 'bg-[#06140F]/70 border-red-500/20'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="font-semibold text-[#ECFDF5] truncate">{ag.name}</span>
                      <span
                        className={`px-1.5 py-0.5 rounded text-[9px] font-bold uppercase shrink-0 ${
                          ag.ready
                            ? 'bg-emerald-500/15 text-emerald-300'
                            : 'bg-red-950/60 text-red-300'
                        }`}
                      >
                        {ag.ready ? 'AGENT READY' : 'NOT READY'}
                      </span>
                    </div>
                    <div className="font-mono-tabular text-[10px] text-[#93B8AA] truncate">
                      {ag.ready && ag.selectedProviderName
                        ? `${ag.selectedProviderName} · ${ag.selectedModelId}`
                        : ag.reason || 'No active verified provider'}
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pt-1 border-t border-emerald-500/10">
              <div className="sm:w-56 shrink-0">
                <SelectDropdown<AgentRole>
                  compact
                  ariaLabel="Built-in Agent to Test"
                  value={testAgentRole}
                  onChange={(val) => setTestAgentRole(val)}
                  options={[
                    { value: 'orchestrator', label: 'Orchestrator Agent' },
                    { value: 'research', label: 'Research Agent' },
                    { value: 'script', label: 'Script Agent' },
                    { value: 'storyboard', label: 'Storyboard Agent' },
                    { value: 'coding', label: 'Coding Agent' },
                    { value: 'design', label: 'Design Agent' },
                    { value: 'animation', label: 'Animation Agent' },
                    { value: 'audio', label: 'Audio Agent' },
                    { value: 'debugging', label: 'Debugging Agent' },
                    { value: 'qa', label: 'QA Agent' },
                  ]}
                />
              </div>
              <button
                type="button"
                disabled={testingAgent}
                onClick={() => void handleRunLiveAgentTest()}
                className="min-h-[40px] inline-flex items-center justify-center gap-1.5 px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-60 text-[#04120C] text-xs font-bold cursor-pointer whitespace-nowrap"
              >
                {testingAgent ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Play className="w-3.5 h-3.5 fill-current" />
                )}
                <span>{testingAgent ? 'TASK RUNNING...' : 'Run Live Agent Test'}</span>
              </button>
              {testAgentResult?.status === 'TASK_SUCCESS' && (
                <span className="text-[11px] font-mono-tabular text-emerald-300 truncate">
                  TASK SUCCESS · {testAgentResult.providerName} · {testAgentResult.modelId} (
                  {testAgentResult.latencyMs}ms)
                  {testAgentResult.failoverAttempted ? ' · Failover Used' : ''}
                </span>
              )}
            </div>

            {testAgentResult?.status === 'TASK_SUCCESS' && testAgentResult.output && (
              <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/30 p-3 text-xs text-emerald-100">
                <div className="font-semibold text-emerald-300 text-[11px] mb-1">
                  {testAgentResult.agentName} Output ({testAgentResult.providerName} ·{' '}
                  {testAgentResult.modelId}):
                </div>
                <p className="break-words">{testAgentResult.output}</p>
              </div>
            )}

            {testAgentResult?.status === 'TASK_FAILED' && (
              <AgentErrorBanner
                message={testAgentResult.error}
                diagnostics={testAgentResult.diagnostics}
              />
            )}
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
                onValueChange={(val) => setCustomApiKey(val)}
                placeholder={copy.settings.apiKeyPlaceholder}
                showLabel={copy.settings.showKeyLabel}
                hideLabel={copy.settings.hideKeyLabel}
              />
              {providerMsg.custom && <p className="text-xs text-red-400">{providerMsg.custom}</p>}
              <button
                type="submit"
                className="min-h-[42px] px-4 rounded-xl bg-[#E5B84B] hover:bg-[#f0c659] text-[#06140F] text-xs font-bold cursor-pointer"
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
              const rt = p.runtimeStatus;
              const isConfigured = rt
                ? rt.keySaved && rt.keyDecryptable
                : Boolean(p.serverKeyConfigured) ||
                  p.keyPool.some((k) => k.enabled && k.status !== 'disabled');
              const isAgentReady = rt
                ? rt.agentReady
                : p.enabled && isConfigured && p.health === 'healthy';
              const monogram =
                p.name
                  .trim()
                  .split(/\s+/)
                  .slice(0, 2)
                  .map((w) => w[0] || '')
                  .join('')
                  .toUpperCase() || p.name.slice(0, 2).toUpperCase();

              // Truthful separated provider lifecycle statuses:
              // KEY SAVED != CONNECTION VERIFIED != AGENT READY
              const statusLabel = !p.enabled || rt?.stage === 'DISABLED'
                ? copy.create.disabledTag
                : !isConfigured && (!rt || !rt.keySaved)
                  ? copy.settings.setupNeededTag
                  : rt?.stage === 'CONNECTION_FAILED' || p.health === 'error' || (rt && !rt.keyDecryptable)
                    ? 'Connection Failed'
                    : p.health === 'degraded'
                      ? 'Rate Limited'
                      : isAgentReady
                        ? 'Active · Agent Ready'
                        : rt?.connectionVerified && !rt.modelAvailable
                          ? 'Verified (No Model)'
                          : 'Key Saved (Unverified)';

              const statusBadgeClass = !p.enabled || rt?.stage === 'DISABLED'
                ? 'bg-[#06140F] text-[#7FA697] border-emerald-500/15'
                : !isConfigured && (!rt || !rt.keySaved)
                  ? 'bg-[#E5B84B]/12 text-[#FDE68A] border-[#E5B84B]/30'
                  : rt?.stage === 'CONNECTION_FAILED' || p.health === 'error' || (rt && !rt.keyDecryptable)
                    ? 'bg-red-950/60 text-red-300 border-red-500/30'
                    : isAgentReady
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
                    className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 cursor-pointer hover:bg-[#102A21]/55"
                  >
                    <div className="flex items-start sm:items-center gap-3 min-w-0 flex-1 w-full">
                      <div className="w-9 h-9 rounded-xl bg-[#06140F] border border-emerald-500/25 flex items-center justify-center shrink-0 text-xs font-bold font-mono-tabular text-[#E5B84B]">
                        {monogram}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-semibold text-[#ECFDF5] break-words">
                            {p.name}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-md border text-[10px] font-semibold uppercase tracking-wide whitespace-nowrap ${statusBadgeClass}`}
                          >
                            {statusLabel}
                          </span>
                          {settings.primaryProviderId === p.id && (
                            <span
                              className={`px-2 py-0.5 rounded-md border text-[10px] font-bold whitespace-nowrap ${
                                isAgentReady
                                  ? 'bg-[#E5B84B]/20 border-[#E5B84B]/40 text-[#FDE68A]'
                                  : 'bg-[#102A21] border-emerald-500/20 text-[#93B8AA]'
                              }`}
                            >
                              {isAgentReady ? 'সক্রিয় · প্রধান' : 'প্রধান · যাচাই হয়নি'}
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] font-mono-tabular text-[#93B8AA] break-words mt-1">
                          Auto Model: {p.modelId} · {p.availableModels.length} compatible model(s)
                          {p.lastLatencyMs ? ` · ${p.lastLatencyMs}ms` : ''}
                        </div>
                      </div>
                    </div>

                    <div
                      className="flex items-center justify-between sm:justify-end gap-2.5 shrink-0 w-full sm:w-auto pt-1 sm:pt-0 border-t sm:border-t-0 border-emerald-500/10"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <label className="min-h-[38px] inline-flex items-center gap-1.5 text-xs text-[#ECFDF5] cursor-pointer px-2 rounded-lg hover:bg-[#102A21]">
                        <input
                          type="checkbox"
                          checked={p.enabled}
                          onChange={(e) => updateProvider(p.id, { enabled: e.target.checked })}
                          className="accent-emerald-500"
                        />
                        {copy.settings.enabledLabel}
                      </label>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={testingId === p.id}
                          onClick={() => handleTestProvider(p.id)}
                          className="min-h-[38px] inline-flex items-center gap-1.5 px-3 rounded-xl bg-[#102A21] hover:bg-[#15362B] border border-emerald-500/25 text-xs text-emerald-300 cursor-pointer whitespace-nowrap"
                        >
                          {testingId === p.id && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                          {testingId === p.id ? 'সংযোগ যাচাই হচ্ছে...' : 'সংযোগ যাচাই করুন'}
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
                  </div>

                  {isOpen && (
                    <div className="p-4 pt-3 border-t border-emerald-500/15 space-y-4 text-xs bg-[#091A14]/60">
                      {/* Truthful Separated Lifecycle Status Strip */}
                      {rt && (
                        <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-mono-tabular">
                          {[
                            { label: 'KEY SAVED', ok: rt.keySaved && rt.keyDecryptable },
                            { label: 'CONNECTION VERIFIED', ok: rt.connectionVerified },
                            { label: 'PROVIDER ACTIVE', ok: rt.providerActive },
                            { label: 'MODEL AVAILABLE', ok: rt.modelAvailable },
                            { label: 'AGENT READY', ok: rt.agentReady },
                          ].map((st) => (
                            <span
                              key={st.label}
                              className={`px-2 py-0.5 rounded border ${
                                st.ok
                                  ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-300'
                                  : 'bg-[#06140F] border-emerald-500/10 text-[#63887A]'
                              }`}
                            >
                              {st.ok ? '✓ ' : '○ '}
                              {st.label}
                            </span>
                          ))}
                          {rt.reason && !rt.agentReady && (
                            <span className="text-[11px] text-[#FDE68A] ms-1">· {rt.reason}</span>
                          )}
                        </div>
                      )}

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
                              সার্ভারের Gemini কী চালু আছে (অথবা নিচে নিজের কী দিন)
                            </span>
                          )}
                        </div>

                        {p.keyPool.map((k) => (
                          <div
                            key={k.id}
                            className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-[#06140F] border border-emerald-500/10"
                          >
                            <div className="min-w-0 flex-1">
                              <div className="font-mono-tabular text-[#ECFDF5] break-words">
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
                                    ? 'যাচাই হয়েছে ও প্রস্তুত'
                                    : k.status === 'unverified'
                                      ? 'সেভ হয়েছে (যাচাই হয়নি)'
                                      : k.status}
                                </span>
                              </div>
                              {k.lastError && (
                                <div className="text-[11px] text-red-300 break-words mt-0.5">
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
                            inputRef={(el) => {
                              providerKeyInputRefs.current[p.id] = el;
                            }}
                            value={newKeyInput[p.id] || ''}
                            onChange={(e) => setNewKeyInput((m) => ({ ...m, [p.id]: e.target.value }))}
                            onValueChange={(val) => setNewKeyInput((m) => ({ ...m, [p.id]: val }))}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                void addProviderKey(p.id);
                              }
                            }}
                            placeholder={`${p.name} API কী দিন`}
                            showLabel={copy.settings.showKeyLabel}
                            hideLabel={copy.settings.hideKeyLabel}
                          />
                          <button
                            type="button"
                            disabled={connectingKeyId === p.id}
                            onClick={() => addProviderKey(p.id)}
                            className="min-h-[42px] px-4 rounded-xl bg-[#E5B84B] hover:bg-[#f0c659] active:bg-[#d9aa3e] disabled:opacity-70 text-[#06140F] font-bold border border-[#FDE68A]/50 shadow-md cursor-pointer whitespace-nowrap inline-flex items-center justify-center gap-1.5 transition-colors"
                          >
                            {connectingKeyId === p.id ? (
                              <>
                                <Loader2 className="w-3.5 h-3.5 animate-spin text-[#06140F]" />
                                <span>সংযোগ যাচাই হচ্ছে...</span>
                              </>
                            ) : (
                              <>
                                <KeyRound className="w-3.5 h-3.5 text-[#06140F]" />
                                <span>সেভ করে সংযোগ করুন</span>
                              </>
                            )}
                          </button>
                        </div>
                      </div>

                      {(providerMsg[p.id] || p.lastError) && (
                        <div
                          role="status"
                          className={`p-2.5 rounded-xl border text-xs font-mono-tabular ${
                            connectingKeyId === p.id
                              ? 'bg-[#102A21] border-[#E5B84B]/40 text-[#FDE68A]'
                              : providerErrorState[p.id] || p.health === 'error'
                                ? 'bg-red-950/60 border-red-500/40 text-red-300'
                                : 'bg-emerald-500/15 border-emerald-500/35 text-emerald-300'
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
              inputRef={elKeyInputRef}
              value={elKey}
              onChange={(e) => setElKey(e.target.value)}
              onValueChange={(val) => setElKey(val)}
              placeholder="Paste ElevenLabs API Key (xi-api-key)"
              showLabel={copy.settings.showKeyLabel}
              hideLabel={copy.settings.hideKeyLabel}
            />
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={connectingNarration === 'elevenlabs'}
                onClick={() => saveNarrationCreds('elevenlabs')}
                className="min-h-[40px] px-4 rounded-xl bg-[#E5B84B] hover:bg-[#f0c659] disabled:opacity-70 text-[#06140F] text-xs font-bold border border-[#FDE68A]/50 shadow-md cursor-pointer inline-flex items-center gap-1.5"
              >
                {connectingNarration === 'elevenlabs' ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-[#06140F]" />
                    <span>সংযোগ যাচাই হচ্ছে...</span>
                  </>
                ) : (
                  <span>সেভ করে সংযোগ করুন</span>
                )}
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
              inputRef={ctKeyInputRef}
              value={ctKey}
              onChange={(e) => setCtKey(e.target.value)}
              onValueChange={(val) => setCtKey(val)}
              placeholder="Paste Cartesia API Key"
              showLabel={copy.settings.showKeyLabel}
              hideLabel={copy.settings.hideKeyLabel}
            />
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={connectingNarration === 'cartesia'}
                onClick={() => saveNarrationCreds('cartesia')}
                className="min-h-[40px] px-4 rounded-xl bg-[#E5B84B] hover:bg-[#f0c659] disabled:opacity-70 text-[#06140F] text-xs font-bold border border-[#FDE68A]/50 shadow-md cursor-pointer inline-flex items-center gap-1.5"
              >
                {connectingNarration === 'cartesia' ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-[#06140F]" />
                    <span>সংযোগ যাচাই হচ্ছে...</span>
                  </>
                ) : (
                  <span>সেভ করে সংযোগ করুন</span>
                )}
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
              <RouteBoundary>
              <AdminLicensePanel
                lang={lang}
                keyScope={licenseState.keyScope}
                session={verifiedAdminSession}
                onSessionChange={(next) => {
                  onAdminSessionChange?.(next);
                  if (!next) setLicenseSubView('user');
                }}
              />
              </RouteBoundary>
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
