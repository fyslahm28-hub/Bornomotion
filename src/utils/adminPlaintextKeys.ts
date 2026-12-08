/**
 * Device-local store for licence plaintext keys — admin panel, copy-anytime.
 *
 * Foysal's choice (2026-12-08): plaintext keys stay on HIS phone only.
 * The server stores only the SHA-256 hash + masked key, and the Firestore
 * mirror strips plaintext before sync — this store never talks to the
 * server or Firestore, so a key generated here can be copied again any
 * time from the keys list on this device, and is gone if the device's
 * app data is cleared. That is the intended trade-off, not a bug.
 *
 * Storage convention matches the app's other device-scoped data
 * (src/utils/licenseClient.ts): one namespaced `bornomotion_*_v1` key,
 * JSON object, every access guarded so corrupt or unavailable storage
 * degrades to "nothing stored" instead of throwing.
 */

const ADMIN_PLAINTEXT_KEYS_KEY = 'bornomotion_admin_plaintext_keys_v1';

export type AdminPlaintextKeyMap = Record<string, string>;

function readStored(): AdminPlaintextKeyMap {
  try {
    if (typeof localStorage === 'undefined') return {};
    const raw = localStorage.getItem(ADMIN_PLAINTEXT_KEYS_KEY);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const out: AdminPlaintextKeyMap = {};
    for (const [id, value] of Object.entries(parsed as Record<string, unknown>)) {
      if (typeof id === 'string' && id && typeof value === 'string' && value) {
        out[id] = value;
      }
    }
    return out;
  } catch {
    return {};
  }
}

function writeStored(map: AdminPlaintextKeyMap): void {
  try {
    if (typeof localStorage === 'undefined') return;
    if (Object.keys(map).length === 0) {
      localStorage.removeItem(ADMIN_PLAINTEXT_KEYS_KEY);
      return;
    }
    localStorage.setItem(ADMIN_PLAINTEXT_KEYS_KEY, JSON.stringify(map));
  } catch {
    // Storage full or unavailable — the plaintext is simply not kept
    // on this device. Never throw from the admin panel for this.
  }
}

/** All plaintext keys kept on this device, keyed by licence id. */
export function loadAdminPlaintextKeys(): AdminPlaintextKeyMap {
  return readStored();
}

/** The stored plaintext key for one licence, or null when this device never saved it. */
export function getAdminPlaintextKey(licenseId: string): string | null {
  if (!licenseId) return null;
  return readStored()[licenseId] ?? null;
}

/**
 * Save generated plaintext keys on this device (merges with what is
 * already stored — generating a new batch never wipes older keys).
 * Only the bare id → plaintext string pair is ever written; no licence
 * record object, and nothing is sent anywhere.
 */
export function saveAdminPlaintextKeys(
  entries: Array<{ id: string; plaintextKey: string }>,
): AdminPlaintextKeyMap {
  const next = readStored();
  for (const entry of entries) {
    if (entry && typeof entry.id === 'string' && entry.id && typeof entry.plaintextKey === 'string' && entry.plaintextKey) {
      next[entry.id] = entry.plaintextKey;
    }
  }
  writeStored(next);
  return next;
}

/** Drop one licence's stored plaintext (used when the licence is deleted). */
export function removeAdminPlaintextKey(licenseId: string): AdminPlaintextKeyMap {
  const next = readStored();
  delete next[licenseId];
  writeStored(next);
  return next;
}

/** Drop every stored plaintext key on this device. */
export function clearAdminPlaintextKeys(): void {
  writeStored({});
}
