import type { ClientLicenseState, FeaturePermissions } from '../types/bornomotion';
import { getAppCheckHeaders } from '../firebase';

const DEVICE_ID_KEY = 'bornomotion_device_id_v1';
const LICENSE_STATE_KEY = 'bornomotion_license_state_v1';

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

export async function revalidateLicenseWithServer(): Promise<ClientLicenseState> {
  const stored = loadStoredLicenseState();
  if (!stored || !stored.licenseKey) {
    return { activated: false, licenseKey: '' };
  }
  const { deviceId } = getOrCreateDeviceInfo();

  try {
    const appCheckHeaders = await getAppCheckHeaders();
    const res = await fetch('/api/license/validate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...appCheckHeaders },
      body: JSON.stringify({ licenseKey: stored.licenseKey, deviceId }),
    });
    const data = (await res.json()) as ClientLicenseState;
    if (res.ok && data.activated) {
      const fresh: ClientLicenseState = { ...data, offlineGraceMode: false };
      saveStoredLicenseState(fresh);
      return fresh;
    }
    if (res.status === 403 || res.status === 400) {
      const rejected: ClientLicenseState = {
        activated: false,
        licenseKey: stored.licenseKey,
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
        activated: true,
        offlineGraceMode: true,
      };
      return grace;
    }
    return {
      activated: false,
      licenseKey: stored.licenseKey,
      errorCode: 'network',
      errorMessage:
        'Unable to reach the license server and your temporary offline grace window has expired. Reconnect to revalidate.',
    };
  }
}

export function hasFeaturePermission(
  license: ClientLicenseState | null,
  feature: keyof FeaturePermissions,
): boolean {
  if (!license || !license.activated) return false;
  if (!license.permissions) return true;
  return Boolean(license.permissions[feature]);
}
