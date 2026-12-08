import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type {
  AdminUserRecord,
  AppReleaseRecord,
  AppSettings,
  BornoProject,
  ConversationState,
  ConversationSummary,
  LicenseActivityLog,
  LicenseRecord,
  LicenseRenewalRequest,
  NarrationCredentialsState,
  OwnerAuditLog,
  OwnerBootstrapState,
  ProviderConfig,
  ProviderRuntimeStatus,
} from '../src/types/bornomotion.ts';
import {
  DEFAULT_PROVIDERS,
  DEFAULT_SETTINGS,
  createSeedProject,
} from './defaults.ts';
import {
  decryptSecret,
  encryptSecret,
  maskSecret,
  reencryptIfNeeded,
  setNonProductionPreviewVaultKey,
  validateMasterEncryptionKey,
} from './cryptoVault.ts';
import { mirrorLicensesToFirestore } from './licenseFirestore.ts';
import { mirrorProvidersToFirestore } from './providerFirestore.ts';
import { mirrorAppReleasesToFirestore } from './appReleaseFirestore.ts';
import {
  pruneStudioJobList,
  reconcileInterruptedJobs,
  type PersistedStudioJob,
} from './studioJobs.ts';

export interface StoredKeySecret {
  id: string;
  label: string;
  encryptedKey: string;
  priority: number;
  enabled: boolean;
  status: 'unverified' | 'active' | 'rate_limited' | 'auth_error' | 'quota_exceeded' | 'disabled';
  lastUsedAt?: string;
  lastError?: string;
}

export interface StoredData {
  schemaVersion: number;
  projects: BornoProject[];
  /** Unified Conversational Agent history — persisted per conversation. */
  conversations: ConversationState[];
  /** Background Studio jobs (plan/project generation) — persisted per device
   * so the phone can resume a job after exiting the app. Same durability as
   * projects: the store file lives on Render's ephemeral disk, so a server
   * restart/redeploy wipes them; jobs left 'running' are reconciled to
   * 'failed' at boot (see reconcileInterruptedStudioJobs). */
  studioJobs: PersistedStudioJob[];
  providers: ProviderConfig[];
  encryptedProviderKeys: Record<string, StoredKeySecret[]>;
  narrationSecrets: {
    elevenlabsEncryptedKey?: string;
    elevenlabsDefaultVoiceId: string;
    elevenlabsDefaultModelId: string;
    elevenlabsStatus: 'unconfigured' | 'verified' | 'error';
    elevenlabsVerifiedAt?: string;
    elevenlabsLastError?: string;
    cartesiaEncryptedKey?: string;
    cartesiaDefaultVoiceId: string;
    cartesiaDefaultModelId: string;
    cartesiaStatus: 'unconfigured' | 'verified' | 'error';
    cartesiaVerifiedAt?: string;
    cartesiaLastError?: string;
  };
  settings: AppSettings;
  admins: AdminUserRecord[];
  licenses: LicenseRecord[];
  licenseLogs: LicenseActivityLog[];
  renewalRequests: LicenseRenewalRequest[];
  ownerBootstrap: OwnerBootstrapState;
  ownerAuditLogs: OwnerAuditLog[];
  appReleases: AppReleaseRecord[];
  adminCredentialHash?: string;
  /** Non-production preview HMAC key persisted in local store so license hashes survive restarts when LICENSE_HMAC_SECRET is unset. Never used in NODE_ENV=production. */
  previewLicenseHmacKey?: string;
  /** Non-production preview token signing key persisted in local store so offline leases/tokens survive restarts. Never used in NODE_ENV=production. */
  previewSigningKey?: string;
  /** Non-production preview AES-256 vault key persisted in local store so encrypted API keys survive dev restarts when MASTER_ENCRYPTION_KEY is unset. Never used in NODE_ENV=production. */
  previewVaultKey?: string;
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const STORE_PATH = path.join(DATA_DIR, 'bornomotion-store.json');
const BACKUP_PATH = path.join(DATA_DIR, 'bornomotion-store.backup.json');

const DESIGNATED_OWNER_EMAIL = 'foysalahamad102@gmail.com';

function createInitialStore(): StoredData {
  return {
    schemaVersion: 3,
    projects: [createSeedProject()],
    providers: structuredClone(DEFAULT_PROVIDERS),
    encryptedProviderKeys: {},
    narrationSecrets: {
      elevenlabsDefaultVoiceId: '21m00Tcm4TlvDq8ikWAM',
      elevenlabsDefaultModelId: 'eleven_multilingual_v2',
      elevenlabsStatus: 'unconfigured',
      cartesiaDefaultVoiceId: 'a0e99841-438c-4a64-b679-ae501e7d6091',
      cartesiaDefaultModelId: 'sonic-2',
      cartesiaStatus: 'unconfigured',
    },
    settings: structuredClone(DEFAULT_SETTINGS),
    admins: [],
    licenses: [],
    licenseLogs: [],
    renewalRequests: [],
    ownerBootstrap: {
      completed: false,
      ownerEmail: DESIGNATED_OWNER_EMAIL,
    },
    ownerAuditLogs: [],
    appReleases: [],
    conversations: [],
    studioJobs: [],
  };
}

let memoryStore: StoredData | null = null;
let memoryStoreMtimeMs = 0;

function ensureDataDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

export function loadStore(): StoredData {
  ensureDataDir();
  if (memoryStore) {
    try {
      if (fs.existsSync(STORE_PATH)) {
        const stat = fs.statSync(STORE_PATH);
        if (stat.mtimeMs === memoryStoreMtimeMs) {
          return memoryStore;
        }
      } else {
        return memoryStore;
      }
    } catch {
      return memoryStore;
    }
  }
  if (fs.existsSync(STORE_PATH)) {
    try {
      const stat = fs.statSync(STORE_PATH);
      const raw = fs.readFileSync(STORE_PATH, 'utf8');
      const parsed = JSON.parse(raw) as StoredData;
      // Ensure new default providers are merged if missing
      const existingIds = new Set(parsed.providers.map((p) => p.id));
      for (const def of DEFAULT_PROVIDERS) {
        if (!existingIds.has(def.id)) {
          parsed.providers.push(structuredClone(def));
        }
      }
      if (!Array.isArray(parsed.admins)) parsed.admins = [];
      if (!Array.isArray(parsed.licenses)) parsed.licenses = [];
      if (!Array.isArray(parsed.licenseLogs)) parsed.licenseLogs = [];
      if (!Array.isArray(parsed.renewalRequests)) parsed.renewalRequests = [];
      if (!Array.isArray(parsed.ownerAuditLogs)) parsed.ownerAuditLogs = [];
      if (!Array.isArray(parsed.appReleases)) parsed.appReleases = [];
      if (!Array.isArray(parsed.conversations)) parsed.conversations = [];
      if (!Array.isArray(parsed.studioJobs)) parsed.studioJobs = [];
      if (!parsed.ownerBootstrap) {
        parsed.ownerBootstrap = {
          completed: false,
          ownerEmail: DESIGNATED_OWNER_EMAIL,
        };
      } else if (
        parsed.ownerBootstrap.ownerEmail === 'fyslahm28@gmail.com'
      ) {
        parsed.ownerBootstrap.ownerEmail = DESIGNATED_OWNER_EMAIL;
        parsed.ownerBootstrap.completed = false;
        delete parsed.ownerBootstrap.ownerUid;
      }
      if (process.env.NODE_ENV !== 'production' && !process.env.MASTER_ENCRYPTION_KEY?.trim()) {
        if (!parsed.previewVaultKey || !/^[0-9a-fA-F]{64}$/.test(parsed.previewVaultKey)) {
          parsed.previewVaultKey = crypto.randomBytes(32).toString('hex');
        }
        setNonProductionPreviewVaultKey(parsed.previewVaultKey);
      }
      memoryStore = parsed;
      memoryStoreMtimeMs = stat.mtimeMs;
      return memoryStore;
    } catch {
      if (fs.existsSync(BACKUP_PATH)) {
        try {
          const backup = JSON.parse(fs.readFileSync(BACKUP_PATH, 'utf8')) as StoredData;
          if (process.env.NODE_ENV !== 'production' && backup.previewVaultKey) {
            setNonProductionPreviewVaultKey(backup.previewVaultKey);
          }
          memoryStore = backup;
          return memoryStore;
        } catch {
          // Fall through to fresh store
        }
      }
    }
  }
  memoryStore = createInitialStore();
  if (process.env.NODE_ENV !== 'production' && !process.env.MASTER_ENCRYPTION_KEY?.trim()) {
    memoryStore.previewVaultKey = crypto.randomBytes(32).toString('hex');
    setNonProductionPreviewVaultKey(memoryStore.previewVaultKey);
  }
  saveStore(memoryStore);
  return memoryStore;
}

export function saveStore(data: StoredData): void {
  ensureDataDir();
  memoryStore = data;
  if (fs.existsSync(STORE_PATH)) {
    try {
      fs.copyFileSync(STORE_PATH, BACKUP_PATH);
    } catch {
      // Ignore backup copy failure on first write
    }
  }
  const tmpPath = `${STORE_PATH}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tmpPath, STORE_PATH);
  try {
    memoryStoreMtimeMs = fs.statSync(STORE_PATH).mtimeMs;
  } catch {
    // ignore
  }
  // Write-through mirror of license data to Firestore when configured, so
  // license records survive restarts on ephemeral filesystems.
  mirrorLicensesToFirestore(data);
  // Write-through mirror of provider configs + encrypted keys to Firestore
  // when configured, so providers survive restarts on ephemeral filesystems.
  mirrorProvidersToFirestore(data);
  // Write-through mirror of published update records to Firestore when
  // configured, so the active update manifest survives restarts on
  // ephemeral filesystems (otherwise every restart wipes the published
  // update and the phone is offered nothing).
  mirrorAppReleasesToFirestore(data);
}

export function computeProviderRuntimeStatus(
  store: StoredData,
  p: ProviderConfig,
): ProviderRuntimeStatus {
  const geminiEnvConfigured =
    (p.id === 'gemini-server' || p.protocol === 'gemini-native' || Boolean(p.isServerManaged)) &&
    Boolean(process.env.GEMINI_API_KEY?.trim());
  const keys = store.encryptedProviderKeys[p.id] ?? [];
  const enabledKeys = keys.filter((k) => k.enabled && k.status !== 'disabled');
  const decryptedEnabledKeys = enabledKeys
    .map((k) => ({ entry: k, plain: decryptSecret(k.encryptedKey) }))
    .filter((item): item is { entry: StoredKeySecret; plain: string } => Boolean(item.plain));

  const keySaved = geminiEnvConfigured || enabledKeys.length > 0;
  const keyDecryptable = geminiEnvConfigured || decryptedEnabledKeys.length > 0;

  if (!keySaved) {
    return {
      keySaved: false,
      keyDecryptable: false,
      connectionVerified: false,
      providerActive: false,
      modelAvailable: Boolean(p.modelId?.trim() || (p.availableModels?.length ?? 0) > 0),
      agentReady: false,
      stage: p.enabled ? 'NO_KEY' : 'DISABLED',
      reason: 'No API key configured for this provider.',
    };
  }

  if (!keyDecryptable) {
    return {
      keySaved: true,
      keyDecryptable: false,
      connectionVerified: false,
      providerActive: false,
      modelAvailable: false,
      agentReady: false,
      stage: 'CONNECTION_FAILED',
      reason:
        'Saved API key could not be decrypted after server restart/key rotation. Please re-enter and verify your API key.',
    };
  }

  const modelAvailable = Boolean(p.modelId?.trim() || (p.availableModels?.length ?? 0) > 0);
  // Rate limiting is transient: a rate_limited key was verified working (it
  // got a 429 while being used), so it still proves a valid key exists.
  // The provider health (healthy vs degraded/error) still gates
  // connectionVerified; without this, a provider whose keys all hit 429
  // once could never become agent-ready again.
  const hasActiveVerifiedKey =
    geminiEnvConfigured ||
    decryptedEnabledKeys.some(
      (k) => k.entry.status === 'active' || k.entry.status === 'rate_limited',
    );
  const connectionVerified = p.health === 'healthy' && hasActiveVerifiedKey;
  const providerActive = Boolean(p.enabled && connectionVerified);
  const agentReady = Boolean(providerActive && modelAvailable);

  if (!p.enabled) {
    return {
      keySaved: true,
      keyDecryptable: true,
      connectionVerified,
      providerActive: false,
      modelAvailable,
      agentReady: false,
      stage: 'DISABLED',
      reason: 'Provider is currently disabled in Provider Manager.',
    };
  }

  if (p.health === 'error') {
    return {
      keySaved: true,
      keyDecryptable: true,
      connectionVerified: false,
      providerActive: false,
      modelAvailable,
      agentReady: false,
      stage: 'CONNECTION_FAILED',
      reason: p.lastError || 'Last connection verification or API call failed.',
    };
  }

  if (!connectionVerified) {
    return {
      keySaved: true,
      keyDecryptable: true,
      connectionVerified: false,
      providerActive: false,
      modelAvailable,
      agentReady: false,
      stage: 'KEY_SAVED',
      reason: 'API key is saved on the server, awaiting live verification.',
    };
  }

  if (!modelAvailable) {
    return {
      keySaved: true,
      keyDecryptable: true,
      connectionVerified: true,
      providerActive: true,
      modelAvailable: false,
      agentReady: false,
      stage: 'PROVIDER_ACTIVE',
      reason: 'Connected, but no compatible generation model is available.',
    };
  }

  return {
    keySaved: true,
    keyDecryptable: true,
    connectionVerified: true,
    providerActive: true,
    modelAvailable: true,
    agentReady: true,
    stage: 'AGENT_READY',
  };
}

export function sanitizeProvidersForClient(store: StoredData): ProviderConfig[] {
  const geminiConfigured = Boolean(process.env.GEMINI_API_KEY?.trim());
  return store.providers
    .slice()
    .sort((a, b) => a.priority - b.priority)
    .map((p) => {
      const keys = store.encryptedProviderKeys[p.id] ?? [];
      const decryptedPool = keys.map((k) => {
        const decrypted = decryptSecret(k.encryptedKey);
        return {
          id: k.id,
          label: k.label,
          maskedKey: decrypted ? maskSecret(decrypted) : '•••• (re-enter)',
          priority: k.priority,
          enabled: k.enabled,
          status: decrypted ? k.status : ('auth_error' as const),
          lastUsedAt: k.lastUsedAt,
          lastError: decrypted
            ? k.lastError
            : 'Saved key could not be decrypted after restart. Please re-enter key.',
          _decryptable: Boolean(decrypted),
        };
      });
      const hasDecryptableUserKey = decryptedPool.some(
        (k) => k.enabled && k.status !== 'disabled' && k._decryptable,
      );
      const runtimeStatus = computeProviderRuntimeStatus(store, p);
      // Never falsely report 'healthy' if stored keys are undecryptable
      const truthfulHealth =
        !runtimeStatus.keyDecryptable && runtimeStatus.keySaved
          ? 'error'
          : !runtimeStatus.keySaved && p.health === 'healthy'
            ? 'unknown'
            : p.health;

      return {
        ...p,
        health: truthfulHealth,
        lastError:
          !runtimeStatus.keyDecryptable && runtimeStatus.keySaved
            ? runtimeStatus.reason
            : p.lastError,
        serverKeyConfigured:
          p.id === 'gemini-server' ? geminiConfigured || hasDecryptableUserKey : undefined,
        runtimeStatus,
        keyPool: decryptedPool.map(({ _decryptable: _ignored, ...rest }) => rest),
      };
    });
}

export function addEncryptedProviderKey(
  providerId: string,
  label: string,
  rawApiKey: string,
  initialStatus: StoredKeySecret['status'] = 'unverified',
): string {
  const store = loadStore();
  const list = store.encryptedProviderKeys[providerId] ?? [];
  const nextPriority = list.length + 1;
  const keyId = `key-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  list.push({
    id: keyId,
    label: label.trim() || `Key #${nextPriority}`,
    encryptedKey: encryptSecret(rawApiKey.trim()),
    priority: nextPriority,
    enabled: true,
    status: initialStatus,
  });
  store.encryptedProviderKeys[providerId] = list;
  saveStore(store);
  return keyId;
}

export function getDecryptedProviderKeys(providerId: string): { id: string; key: string; priority: number }[] {
  const store = loadStore();
  const list = store.encryptedProviderKeys[providerId] ?? [];
  const resolved: { id: string; key: string; priority: number }[] = [];
  for (const item of list.slice().sort((a, b) => a.priority - b.priority)) {
    if (!item.enabled || item.status === 'disabled') continue;
    const dec = decryptSecret(item.encryptedKey);
    if (dec) {
      resolved.push({ id: item.id, key: dec, priority: item.priority });
    }
  }
  return resolved;
}

export function getNarrationCredentialsState(store: StoredData): NarrationCredentialsState {
  const elKey = store.narrationSecrets.elevenlabsEncryptedKey
    ? decryptSecret(store.narrationSecrets.elevenlabsEncryptedKey)
    : null;
  const ctKey = store.narrationSecrets.cartesiaEncryptedKey
    ? decryptSecret(store.narrationSecrets.cartesiaEncryptedKey)
    : null;
  return {
    elevenlabs: {
      configured: Boolean(elKey),
      maskedKey: elKey ? maskSecret(elKey) : '',
      defaultVoiceId: store.narrationSecrets.elevenlabsDefaultVoiceId,
      defaultModelId: store.narrationSecrets.elevenlabsDefaultModelId,
      lastVerifiedAt: store.narrationSecrets.elevenlabsVerifiedAt,
      lastError: store.narrationSecrets.elevenlabsLastError,
      status: store.narrationSecrets.elevenlabsStatus,
    },
    cartesia: {
      configured: Boolean(ctKey),
      maskedKey: ctKey ? maskSecret(ctKey) : '',
      defaultVoiceId: store.narrationSecrets.cartesiaDefaultVoiceId,
      defaultModelId: store.narrationSecrets.cartesiaDefaultModelId,
      lastVerifiedAt: store.narrationSecrets.cartesiaVerifiedAt,
      lastError: store.narrationSecrets.cartesiaLastError,
      status: store.narrationSecrets.cartesiaStatus,
    },
  };
}

export function rotateEncryptedSecretsToActiveKey(): {
  rotatedCount: number;
  failedCount: number;
  activeFingerprint: string;
} {
  const validation = validateMasterEncryptionKey();
  if (!validation.valid) {
    throw new Error(validation.error || 'Active MASTER_ENCRYPTION_KEY is missing or invalid.');
  }

  const store = loadStore();
  let rotatedCount = 0;
  let failedCount = 0;

  for (const providerId of Object.keys(store.encryptedProviderKeys)) {
    const list = store.encryptedProviderKeys[providerId] ?? [];
    for (const entry of list) {
      const res = reencryptIfNeeded(entry.encryptedKey);
      if (res.rotated) {
        entry.encryptedKey = res.updatedPayload;
        rotatedCount++;
      } else if (decryptSecret(entry.encryptedKey) === null) {
        failedCount++;
      }
    }
  }

  if (store.narrationSecrets.elevenlabsEncryptedKey) {
    const res = reencryptIfNeeded(store.narrationSecrets.elevenlabsEncryptedKey);
    if (res.rotated) {
      store.narrationSecrets.elevenlabsEncryptedKey = res.updatedPayload;
      rotatedCount++;
    } else if (decryptSecret(store.narrationSecrets.elevenlabsEncryptedKey) === null) {
      failedCount++;
    }
  }

  if (store.narrationSecrets.cartesiaEncryptedKey) {
    const res = reencryptIfNeeded(store.narrationSecrets.cartesiaEncryptedKey);
    if (res.rotated) {
      store.narrationSecrets.cartesiaEncryptedKey = res.updatedPayload;
      rotatedCount++;
    } else if (decryptSecret(store.narrationSecrets.cartesiaEncryptedKey) === null) {
      failedCount++;
    }
  }

  if (rotatedCount > 0) {
    saveStore(store);
  }

  return {
    rotatedCount,
    failedCount,
    activeFingerprint: validation.activeFingerprint,
  };
}

/**
 * Unified Conversational Agent — conversation persistence.
 * Additive helpers: conversations live alongside projects in the same store.
 */

/** Max conversations kept per device, and max messages kept per conversation. */
export const MAX_CONVERSATIONS_PER_DEVICE = 20;
export const MAX_MESSAGES_PER_CONVERSATION = 100;

/**
 * A conversation is visible to a device when it belongs to that device, or
 * when it predates device scoping (no deviceId — e.g. voice turns), which
 * stay visible to any device that knows their id.
 */
export function isConversationVisibleToDevice(
  conv: ConversationState,
  deviceId?: string,
): boolean {
  if (!conv.deviceId) return true;
  return Boolean(deviceId) && conv.deviceId === deviceId;
}

export function toConversationSummary(conv: ConversationState): ConversationSummary {
  const firstUser = conv.messages.find((m) => m.role === 'user');
  const last = conv.messages[conv.messages.length - 1];
  return {
    id: conv.id,
    title:
      conv.title ||
      firstUser?.content.slice(0, 40).trim() ||
      'নতুন কথোপকথন',
    createdAt: conv.createdAt,
    updatedAt: conv.updatedAt,
    messageCount: conv.messages.length,
    lastSnippet: last ? last.content.slice(0, 80) : '',
    activeProjectId: conv.activeProjectId,
  };
}

/** Newest-first summaries visible to a device, capped for the list UI. */
export function listConversations(deviceId?: string): ConversationSummary[] {
  return loadStore()
    .conversations.map((c, i) => ({ c, i }))
    .filter(({ c }) => isConversationVisibleToDevice(c, deviceId))
    // updatedAt ties (same millisecond) break toward later insertion, so
    // the newest conversation is never the one pruned or listed last.
    .sort((a, b) => b.c.updatedAt.localeCompare(a.c.updatedAt) || b.i - a.i)
    .slice(0, MAX_CONVERSATIONS_PER_DEVICE)
    .map(({ c }) => toConversationSummary(c));
}

export function getConversation(id: string): ConversationState | undefined {
  return loadStore().conversations.find((c) => c.id === id);
}

/**
 * Background Studio jobs — persistence for the phone's resume flow.
 * Writes are best-effort from the caller's side (a failed write must never
 * fail the turn itself); every upsert prunes the list so the store file
 * cannot grow without bound.
 */
export function getPersistedStudioJob(requestId: string): PersistedStudioJob | undefined {
  return loadStore().studioJobs.find((j) => j.requestId === requestId);
}

export function upsertPersistedStudioJob(job: PersistedStudioJob): void {
  const store = loadStore();
  const idx = store.studioJobs.findIndex((j) => j.requestId === job.requestId);
  if (idx >= 0) store.studioJobs[idx] = job;
  else store.studioJobs.push(job);
  store.studioJobs = pruneStudioJobList(store.studioJobs);
  saveStore(store);
}

export function listPersistedStudioJobsByDevice(deviceId: string): PersistedStudioJob[] {
  return pruneStudioJobList(loadStore().studioJobs)
    .filter((j) => j.deviceId === deviceId)
    .slice(0, 10);
}

/** Boot reconciliation: jobs left 'running' by a restart can never finish. */
export function reconcileInterruptedStudioJobs(): number {
  const store = loadStore();
  const { jobs, changed } = reconcileInterruptedJobs(store.studioJobs);
  if (changed > 0) {
    store.studioJobs = jobs;
    saveStore(store);
  }
  return changed;
}

export function upsertConversation(conv: ConversationState): void {
  // Bound store growth: keep only the newest messages per conversation…
  conv.messages = conv.messages.slice(-MAX_MESSAGES_PER_CONVERSATION);
  const store = loadStore();
  const idx = store.conversations.findIndex((c) => c.id === conv.id);
  if (idx >= 0) store.conversations[idx] = conv;
  else store.conversations.push(conv);
  // …and only the newest conversations per device (unscoped legacy ones exempt).
  if (conv.deviceId) {
    const owned = store.conversations
      .map((c, i) => ({ c, i }))
      .filter(({ c }) => c.deviceId === conv.deviceId)
      .sort((a, b) => b.c.updatedAt.localeCompare(a.c.updatedAt) || b.i - a.i);
    const keep = new Set(
      owned.slice(0, MAX_CONVERSATIONS_PER_DEVICE).map(({ c }) => c.id),
    );
    store.conversations = store.conversations.filter(
      (c) => c.deviceId !== conv.deviceId || keep.has(c.id),
    );
  }
  saveStore(store);
}
