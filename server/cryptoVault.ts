import crypto from 'crypto';

// Ephemeral per-process 256-bit fallback used ONLY in non-production preview
// before MASTER_ENCRYPTION_KEY is configured in the backend secret manager.
const EPHEMERAL_FALLBACK_KEY = crypto.randomBytes(32);
let persistedPreviewVaultKey: Buffer | null = null;

/**
 * Registers a persisted 256-bit key loaded from the local non-production store
 * so saved provider credentials remain decryptable across dev/preview restarts
 * when MASTER_ENCRYPTION_KEY is not configured. Ignored in NODE_ENV=production.
 */
export function setNonProductionPreviewVaultKey(hexKey?: string | null): void {
  if (process.env.NODE_ENV === 'production') return;
  if (hexKey && /^[0-9a-fA-F]{64}$/.test(hexKey.trim())) {
    persistedPreviewVaultKey = Buffer.from(hexKey.trim(), 'hex');
  }
}

export function getNonProductionFallbackKey(): Buffer {
  return persistedPreviewVaultKey ?? EPHEMERAL_FALLBACK_KEY;
}

export const ENCRYPTION_SCHEME = 'AES-256-GCM (96-bit IV, 128-bit Auth Tag, scrypt/256-bit key)';
export const MIN_PASSPHRASE_LENGTH = 32;

export interface EncryptionValidationResult {
  configured: boolean;
  valid: boolean;
  isProduction: boolean;
  keyFormat: 'hex-256' | 'base64-256' | 'passphrase-scrypt' | 'ephemeral-dev' | 'missing' | 'invalid-length';
  activeFingerprint: string;
  previousKeysCount: number;
  error?: string;
}

/**
 * Derives a strict 32-byte (256-bit) symmetric key from a raw secret string.
 * Supports:
 *  - 64-char hex string (exact 32 raw bytes)
 *  - 44-char base64 string decoding to 32 raw bytes
 *  - Passphrase >= 32 characters (derived via scryptSync with N=16384, r=8, p=1)
 */
function parseAndDerive256BitKey(rawSecret: string): {
  key: Buffer;
  format: 'hex-256' | 'base64-256' | 'passphrase-scrypt';
} {
  const trimmed = rawSecret.trim();

  if (/^[0-9a-fA-F]{64}$/.test(trimmed)) {
    return { key: Buffer.from(trimmed, 'hex'), format: 'hex-256' };
  }

  if (/^[A-Za-z0-9+/]{43}=?$|^[A-Za-z0-9+/]{44}$/.test(trimmed)) {
    const decoded = Buffer.from(trimmed, 'base64');
    if (decoded.length === 32) {
      return { key: decoded, format: 'base64-256' };
    }
  }

  if (trimmed.length >= MIN_PASSPHRASE_LENGTH) {
    const derived = crypto.scryptSync(trimmed, 'bornomotion-aes256gcm-v2-salt', 32, {
      N: 16384,
      r: 8,
      p: 1,
    });
    return { key: derived, format: 'passphrase-scrypt' };
  }

  throw new Error(
    `MASTER_ENCRYPTION_KEY must be at least ${MIN_PASSPHRASE_LENGTH} characters (or 64 hex chars / 32 bytes).`,
  );
}

function getKeyFingerprint(key: Buffer): string {
  return crypto.createHash('sha256').update(key).digest('hex').slice(0, 12);
}

export function validateMasterEncryptionKey(): EncryptionValidationResult {
  const isProduction = process.env.NODE_ENV === 'production';
  const raw = process.env.MASTER_ENCRYPTION_KEY?.trim() ?? '';
  const prevRawList = (process.env.MASTER_ENCRYPTION_KEY_PREVIOUS ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  if (!raw) {
    const devKey = getNonProductionFallbackKey();
    return {
      configured: false,
      valid: !isProduction,
      isProduction,
      keyFormat: isProduction ? 'missing' : 'ephemeral-dev',
      activeFingerprint: isProduction ? 'unconfigured' : getKeyFingerprint(devKey),
      previousKeysCount: prevRawList.length,
      error: isProduction
        ? 'Server configuration error: MASTER_ENCRYPTION_KEY is missing in backend environment.'
        : 'Development mode: MASTER_ENCRYPTION_KEY not set in secrets; using local preview vault key.',
    };
  }

  try {
    const { key, format } = parseAndDerive256BitKey(raw);
    return {
      configured: true,
      valid: true,
      isProduction,
      keyFormat: format,
      activeFingerprint: getKeyFingerprint(key),
      previousKeysCount: prevRawList.length,
    };
  } catch (err) {
    return {
      configured: true,
      valid: false,
      isProduction,
      keyFormat: 'invalid-length',
      activeFingerprint: 'invalid',
      previousKeysCount: prevRawList.length,
      error: err instanceof Error ? err.message : 'Invalid MASTER_ENCRYPTION_KEY.',
    };
  }
}

function getActiveVaultKey(): Buffer {
  const validation = validateMasterEncryptionKey();
  if (!validation.valid) {
    throw new Error(validation.error || 'MASTER_ENCRYPTION_KEY is invalid or missing.');
  }
  const raw = process.env.MASTER_ENCRYPTION_KEY?.trim();
  if (!raw) {
    return getNonProductionFallbackKey();
  }
  return parseAndDerive256BitKey(raw).key;
}

function getDecryptionKeyRing(): Array<{ key: Buffer; fingerprint: string }> {
  const ring: Array<{ key: Buffer; fingerprint: string }> = [];
  const rawActive = process.env.MASTER_ENCRYPTION_KEY?.trim();
  if (rawActive) {
    try {
      const { key } = parseAndDerive256BitKey(rawActive);
      ring.push({ key, fingerprint: getKeyFingerprint(key) });
    } catch {
      // Invalid active key
    }
  } else if (process.env.NODE_ENV !== 'production') {
    if (persistedPreviewVaultKey) {
      ring.push({
        key: persistedPreviewVaultKey,
        fingerprint: getKeyFingerprint(persistedPreviewVaultKey),
      });
    }
    const ephFp = getKeyFingerprint(EPHEMERAL_FALLBACK_KEY);
    if (!ring.some((r) => r.fingerprint === ephFp)) {
      ring.push({
        key: EPHEMERAL_FALLBACK_KEY,
        fingerprint: ephFp,
      });
    }
  }

  const prevList = (process.env.MASTER_ENCRYPTION_KEY_PREVIOUS ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  for (const prev of prevList) {
    try {
      const { key } = parseAndDerive256BitKey(prev);
      const fp = getKeyFingerprint(key);
      if (!ring.some((r) => r.fingerprint === fp)) {
        ring.push({ key, fingerprint: fp });
      }
    } catch {
      // Ignore malformed previous key entry
    }
  }

  return ring;
}

export function isPersistentVaultConfigured(): boolean {
  const v = validateMasterEncryptionKey();
  return v.configured && v.valid;
}

export function encryptSecret(plaintext: string): string {
  const key = getActiveVaultKey();
  const fp = getKeyFingerprint(key);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `v2:${fp}:${iv.toString('base64')}:${tag.toString('base64')}:${encrypted.toString('base64')}`;
}

export function decryptSecret(payload: string): string | null {
  const parts = payload.split(':');
  let targetFp: string | null = null;
  let ivB64 = '';
  let tagB64 = '';
  let dataB64 = '';

  if (parts.length === 5 && parts[0] === 'v2') {
    [, targetFp, ivB64, tagB64, dataB64] = parts;
  } else if (parts.length === 3) {
    // Legacy v1 format: iv:tag:ciphertext
    [ivB64, tagB64, dataB64] = parts;
  } else {
    return null;
  }

  const ring = getDecryptionKeyRing();
  // Prioritize matching fingerprint if present
  const ordered = targetFp
    ? [...ring.filter((r) => r.fingerprint === targetFp), ...ring.filter((r) => r.fingerprint !== targetFp)]
    : ring;

  for (const candidate of ordered) {
    try {
      const decipher = crypto.createDecipheriv(
        'aes-256-gcm',
        candidate.key,
        Buffer.from(ivB64, 'base64'),
      );
      decipher.setAuthTag(Buffer.from(tagB64, 'base64'));
      const decrypted = Buffer.concat([
        decipher.update(Buffer.from(dataB64, 'base64')),
        decipher.final(),
      ]);
      return decrypted.toString('utf8');
    } catch {
      // Try next key in ring (supports key rotation)
    }
  }
  return null;
}

export function needsReencryption(payload: string): boolean {
  const v = validateMasterEncryptionKey();
  if (!v.configured || !v.valid) return false;
  const parts = payload.split(':');
  if (parts.length !== 5 || parts[0] !== 'v2') return true;
  return parts[1] !== v.activeFingerprint;
}

export function reencryptIfNeeded(payload: string): { updatedPayload: string; rotated: boolean } {
  if (!needsReencryption(payload)) {
    return { updatedPayload: payload, rotated: false };
  }
  const plaintext = decryptSecret(payload);
  if (plaintext === null) {
    return { updatedPayload: payload, rotated: false };
  }
  return { updatedPayload: encryptSecret(plaintext), rotated: true };
}

export function maskSecret(secret: string): string {
  const trimmed = secret.trim();
  if (!trimmed) return '';
  if (trimmed.length <= 8) return '••••••••';
  return `${trimmed.slice(0, 4)}••••${trimmed.slice(-4)}`;
}

export function redactSecretsFromText(text: string): string {
  return text
    .replace(/AIza[0-9A-Za-z\-_]{20,}/g, '[REDACTED_KEY]')
    .replace(/sk-(?:or-v1-|ant-)?[0-9A-Za-z\-_]{16,}/g, '[REDACTED_KEY]')
    .replace(/fm_(?:live_|test_)?[0-9A-Za-z\-_]{6,}/gi, '[REDACTED_KEY]')
    .replace(/(?:gsk_|csk-|fw_|nvapi-|xai-|pplx-|r8_|hf_)[0-9A-Za-z\-_]{12,}/gi, '[REDACTED_KEY]')
    .replace(/ghp_[0-9A-Za-z]{20,}/g, '[REDACTED_TOKEN]')
    .replace(/Bearer\s+[0-9A-Za-z\-._~+/]+=*/gi, 'Bearer [REDACTED]')
    .replace(/x-api-key\s*[:=]\s*[0-9A-Za-z\-._~+/]+=*/gi, 'x-api-key: [REDACTED]');
}
