import type { ClientLicenseState, FeaturePermissions } from '../types/bornomotion';
import { getAppCheckHeaders, getLastAppCheckDiagnostic } from '../firebaseAppCheck';
import { hasConfiguredApiBackend, resolveApiUrl } from './androidBridge';
import {
  formatLegacyLicenseKey,
  isLegacyLicenseKey,
  revalidateLegacyLicense,
} from './legacyLicense';

const DEVICE_ID_KEY = 'bornomotion_device_id_v1';
const LICENSE_STATE_KEY = 'bornomotion_license_state_v1';

/**
 * Normalizes a BornoMotion license key (ABNG-..., BMU-... or BMA-...)
 * copied from mobile apps/browsers.
 */
export function normalizeLicenseKeyInput(rawKey: string): string {
  const cleaned = String(rawKey ?? '')
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .replace(/[\u2010-\u2015\u2212]/g, '-')
    .replace(/\s+/g, '')
    .toUpperCase();
  const compact = cleaned.replace(/-/g, '');
  if (isLegacyLicenseKey(compact)) return formatLegacyLicenseKey(compact);
  if (/^(BMU|BMA)[A-F0-9]{16}$/.test(compact)) {
    return `${compact.slice(0, 3)}-${compact.slice(3, 7)}-${compact.slice(7, 11)}-${compact.slice(11, 15)}-${compact.slice(15, 19)}`;
  }
  return cleaned;
}

export function getOrCreateDeviceInfo(): { deviceId: string; deviceLabel: string } {
  let deviceId = localStorage.getItem(DEVICE_ID_KEY);
  if (!deviceId) {
    const rand = Math.random().toString(36).slice(2, 10).toUpperCase();
    deviceId = `DEV-${Date.now().toString(36).toUpperCase()}-${rand}`;
    localStorage.setItem(DEVICE_ID_KEY, deviceId);
  }
  const platform = navigator.platform || 'Web';
  const screenInfo = `${window.innerWidth}x${window.innerHeight}`;
  const deviceLabel = `${platform} (${screenInfo})`;
  return { deviceId, deviceLabel };
}

export function loadStoredLicenseState(): ClientLicenseState | null {
  try {
    const raw = localStorage.getItem(LICENSE_STATE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as ClientLicenseState;
  } catch {
    return null;
  }
}

export function saveStoredLicenseState(state: ClientLicenseState | null): void {
  if (!state) {
    localStorage.removeItem(LICENSE_STATE_KEY);
    return;
  }
  localStorage.setItem(LICENSE_STATE_KEY, JSON.stringify(state));
}

export function isOfflineLeaseStillValid(state: ClientLicenseState | null): boolean {
  if (!state || !state.activated || !state.offlineLeaseToken || !state.offlineLeaseUntil) {
    return false;
  }
  const now = Date.now();
  const leaseEnd = new Date(state.offlineLeaseUntil).getTime();
  if (Number.isNaN(leaseEnd) || leaseEnd <= now) {
    return false;
  }
  if (state.expiresAt) {
    const expEnd = new Date(state.expiresAt).getTime();
    if (!Number.isNaN(expEnd) && expEnd <= now) {
      return false;
    }
  }
  return true;
}

async function dormantRevalidateLicenseWithServer(): Promise<ClientLicenseState> {
  const stored = loadStoredLicenseState();
  if (!stored || !stored.licenseKey) {
    return { activated: false, licenseKey: '' };
  }
  if (stored.licenseKind === 'legacy-abng' || isLegacyLicenseKey(stored.licenseKey)) {
    const fresh = await revalidateLegacyLicense(stored);
    saveStoredLicenseState(fresh);
    return fresh;
  }
  const normalizedKey = normalizeLicenseKeyInput(stored.licenseKey);
  const { deviceId } = getOrCreateDeviceInfo();

  try {
    if (!hasConfiguredApiBackend()) {
      throw new Error('Android backend API URL is not configured.');
    }
    const appCheckHeaders = await getAppCheckHeaders();
    // Generous timeout: a sleeping free-tier server can take ~50s to wake.
    // The UI no longer blocks on this call, but it must never hang forever.
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 60000);
    let res: Response;
    try {
      res = await fetch(resolveApiUrl('/api/license/validate'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...appCheckHeaders },
        body: JSON.stringify({ licenseKey: normalizedKey, deviceId }),
        signal: controller.signal,
      });
    } finally {
      window.clearTimeout(timeout);
    }
    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) {
      throw new Error(`Unexpected non-JSON response (${res.status})`);
    }
    const data = (await res.json()) as ClientLicenseState & {
      error?: string;
      appCheckRequired?: boolean;
    };
    if (res.ok && data.activated) {
      const fresh: ClientLicenseState = { ...data, licenseKey: data.licenseKey || normalizedKey, offlineGraceMode: false };
      saveStoredLicenseState(fresh);
      return fresh;
    }
    if (res.status === 401 || data.appCheckRequired) {
      if (isOfflineLeaseStillValid(stored)) {
        return {
          ...stored,
          licenseKey: stored.licenseKey,
          activated: true,
          offlineGraceMode: true,
        };
      }
      return {
        activated: false,
        licenseKey: normalizedKey,
        errorCode: 'app_check_required',
        errorMessage:
          data.error ||
          getLastAppCheckDiagnostic() ||
          'Firebase App Check attestation is required.',
      };
    }
    if (res.status === 403 || res.status === 400) {
      const rejected: ClientLicenseState = {
        activated: false,
        licenseKey: normalizedKey,
        status: data.status,
        expiresAt: data.expiresAt,
        errorCode: data.errorCode || 'invalid',
        errorMessage: data.errorMessage || 'License is no longer active.',
      };
      saveStoredLicenseState(rejected);
      return rejected;
    }
    // 5xx temporary server error -> check offline lease
    throw new Error(`HTTP ${res.status}`);
  } catch {
    if (isOfflineLeaseStillValid(stored)) {
      const grace: ClientLicenseState = {
        ...stored,
        licenseKey: stored.licenseKey,
        activated: true,
        offlineGraceMode: true,
      };
      return grace;
    }
    return {
      activated: false,
      licenseKey: normalizedKey,
      errorCode: 'network',
      errorMessage:
        'Unable to reach the license server and your temporary offline grace window has expired. Reconnect to revalidate.',
    };
  }
}

export async function revalidateLicenseWithServer(): Promise<ClientLicenseState> {
  const stored = loadStoredLicenseState();
  if (!stored || !stored.licenseKey) return { activated: false, licenseKey: '' };
  if (stored.licenseKind === 'legacy-abng' || isLegacyLicenseKey(stored.licenseKey)) {
    const fresh = await revalidateLegacyLicense(stored);
    saveStoredLicenseState(fresh);
    return fresh;
  }
  // BMU/BMA server licence code dormant; current keys are not migrated/reused.
  void dormantRevalidateLicenseWithServer;
  const rejected: ClientLicenseState = {
    activated: false,
    licenseKey: '',
    errorCode: 'invalid',
    errorMessage: 'key ঠিক নয়। ABNG-XXXX-XXXX-XXXX ধরনের key দিন।',
  };
  saveStoredLicenseState(rejected);
  return rejected;
}

export function hasFeaturePermission(
  license: ClientLicenseState | null,
  feature: keyof FeaturePermissions,
): boolean {
  if (!license || !license.activated) return false;
  if (!license.permissions) return true;
  return Boolean(license.permissions[feature]);
}
