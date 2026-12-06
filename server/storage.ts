import fs from 'fs';
import path from 'path';
import type {
  AdminUserRecord,
  AppReleaseRecord,
  AppSettings,
  BornoProject,
  LicenseActivityLog,
  LicenseRecord,
  LicenseRenewalRequest,
  NarrationCredentialsState,
  OwnerAuditLog,
  OwnerBootstrapState,
  ProviderConfig,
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
  validateMasterEncryptionKey,
} from './cryptoVault.ts';
import { mirrorLicensesToFirestore } from './licenseFirestore.ts';

interface StoredKeySecret {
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
      memoryStore = parsed;
      memoryStoreMtimeMs = stat.mtimeMs;
      return memoryStore;
    } catch {
      if (fs.existsSync(BACKUP_PATH)) {
        try {
          const backup = JSON.parse(fs.readFileSync(BACKUP_PATH, 'utf8')) as StoredData;
          memoryStore = backup;
          return memoryStore;
        } catch {
          // Fall through to fresh store
        }
      }
    }
  }
  memoryStore = createInitialStore();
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
}

export function sanitizeProvidersForClient(store: StoredData): ProviderConfig[] {
  const geminiConfigured = Boolean(process.env.GEMINI_API_KEY?.trim());
  return store.providers
    .slice()
    .sort((a, b) => a.priority - b.priority)
    .map((p) => {
      const keys = store.encryptedProviderKeys[p.id] ?? [];
      const hasUserKey = keys.some((k) => k.enabled && k.status !== 'disabled');
      return {
        ...p,
        serverKeyConfigured:
          p.id === 'gemini-server' ? geminiConfigured || hasUserKey : undefined,
        keyPool: keys.map((k) => {
          const decrypted = decryptSecret(k.encryptedKey);
          return {
            id: k.id,
            label: k.label,
            maskedKey: decrypted ? maskSecret(decrypted) : '•••• (re-enter)',
            priority: k.priority,
            enabled: k.enabled,
            status: k.status,
            lastUsedAt: k.lastUsedAt,
            lastError: k.lastError,
          };
        }),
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
