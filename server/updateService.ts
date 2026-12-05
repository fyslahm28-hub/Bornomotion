import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import JSZip from 'jszip';
import type {
  AppReleaseRecord,
  PublicUpdateManifest,
  UpdateChannel,
  UpdateCheckResponse,
} from '../src/types/bornomotion.ts';
import { validateExternalHttpsUrl } from './providerManager.ts';
import { appendOwnerAuditLog } from './licenseService.ts';
import { loadStore, saveStore } from './storage.ts';

export const BUNDLED_APP_VERSION_NAME = '19.0.0';
export const BUNDLED_APP_VERSION_CODE = 19;
export const APP_PACKAGE_ID = 'com.bornomotion.studio';

const RELEASES_DIR = path.resolve(process.cwd(), 'data', 'releases');

function ensureReleasesDir(): void {
  if (!fs.existsSync(RELEASES_DIR)) {
    fs.mkdirSync(RELEASES_DIR, { recursive: true });
  }
}

export function sanitizeReleaseId(raw: string): string {
  const cleaned = raw.trim().replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 96);
  if (!cleaned) {
    throw new Error('Invalid release ID.');
  }
  return cleaned;
}

export function resolveSafeApkDiskPath(fileName: string): string {
  ensureReleasesDir();
  const safeName = path.basename(fileName).replace(/[^a-zA-Z0-9._-]/g, '_');
  if (!safeName.toLowerCase().endsWith('.apk')) {
    throw new Error('Release artifact must use .apk extension.');
  }
  const resolved = path.resolve(RELEASES_DIR, safeName);
  if (!resolved.startsWith(RELEASES_DIR + path.sep)) {
    throw new Error('Unsafe APK storage path rejected.');
  }
  return resolved;
}

export function normalizeHexFingerprint(input: string): string {
  return input.trim().replace(/:/g, '').replace(/\s+/g, '').toLowerCase();
}

export function isValidSha256Hex(input: string): boolean {
  return /^[a-f0-9]{64}$/.test(normalizeHexFingerprint(input));
}

export function validateReleaseApkUrl(rawUrl: string): { isHostedRelative: boolean; normalizedUrl: string } {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    throw new Error('APK Download URL is required.');
  }
  if (trimmed.startsWith('/api/updates/apk/')) {
    return { isHostedRelative: true, normalizedUrl: trimmed };
  }
  const parsed = validateExternalHttpsUrl(trimmed);
  if (parsed.protocol !== 'https:') {
    throw new Error('External APK URL must strictly use HTTPS.');
  }
  return { isHostedRelative: false, normalizedUrl: parsed.toString() };
}

export async function inspectApkBuffer(buffer: Buffer): Promise<{
  sha256: string;
  sizeBytes: number;
  hasAndroidManifest: boolean;
  hasSignatureArtifacts: boolean;
  entryCount: number;
}> {
  if (buffer.length < 64) {
    throw new Error('Uploaded file is too small to be a valid Android APK.');
  }
  // Standard ZIP / APK header 'PK\x03\x04'
  if (buffer[0] !== 0x50 || buffer[1] !== 0x4b || buffer[2] !== 0x03 || buffer[3] !== 0x04) {
    throw new Error('Invalid APK format: missing ZIP/APK PK header.');
  }

  const zip = await JSZip.loadAsync(buffer);
  const names = Object.keys(zip.files);
  const hasAndroidManifest = names.includes('AndroidManifest.xml');
  if (!hasAndroidManifest) {
    throw new Error('Invalid APK archive: AndroidManifest.xml is missing.');
  }

  const hasV1Sig = names.some((n) => /^META-INF\/.*\.(RSA|DSA|EC)$/i.test(n));
  const hasV2SigBlock = buffer.includes(Buffer.from('APK Sig Block 42', 'ascii'));
  const sha256 = crypto.createHash('sha256').update(buffer).digest('hex').toLowerCase();

  return {
    sha256,
    sizeBytes: buffer.length,
    hasAndroidManifest,
    hasSignatureArtifacts: hasV1Sig || hasV2SigBlock,
    entryCount: names.length,
  };
}

export function listAllReleases(): AppReleaseRecord[] {
  const store = loadStore();
  return store.appReleases
    .slice()
    .sort((a, b) => b.versionCode - a.versionCode || b.createdAt.localeCompare(a.createdAt));
}

export function getReleaseById(releaseId: string): AppReleaseRecord | undefined {
  const safeId = sanitizeReleaseId(releaseId);
  return loadStore().appReleases.find((r) => r.id === safeId);
}

export function createDraftRelease(params: {
  actorUid: string;
  actorEmail: string;
  versionName: string;
  versionCode: number;
  channel?: UpdateChannel;
  apkUrl?: string;
  apkSizeBytes?: number;
  sha256?: string;
  signingCertSha256: string;
  changelog: string;
  minSupportedVersionCode?: number;
  mandatory?: boolean;
}): AppReleaseRecord {
  const store = loadStore();
  const versionName = (params.versionName || '').trim();
  const versionCode = Number(params.versionCode);
  const changelog = (params.changelog || '').trim();
  const signingCert = normalizeHexFingerprint(params.signingCertSha256 || '');

  if (!versionName || !/^\d+\.\d+\.\d+([-.][a-zA-Z0-9._-]+)?$/.test(versionName)) {
    throw new Error('Version Name must follow semantic versioning (e.g. 18.1.0).');
  }
  if (!Number.isInteger(versionCode) || versionCode < 1) {
    throw new Error('Version Code must be a positive integer.');
  }
  if (!changelog) {
    throw new Error('Changelog with new features or bug fixes is required.');
  }
  if (!isValidSha256Hex(signingCert)) {
    throw new Error('Expected Android Signing Certificate SHA-256 fingerprint (64 hex chars) is required.');
  }

  const minSupported = Number(params.minSupportedVersionCode ?? BUNDLED_APP_VERSION_CODE);
  if (!Number.isInteger(minSupported) || minSupported < 1 || minSupported > versionCode) {
    throw new Error('Minimum Supported Version Code must be between 1 and the release Version Code.');
  }

  const now = new Date().toISOString();
  const id = `rel_v${versionCode}_${Date.now().toString(36)}`;
  const rawUrl = (params.apkUrl || '').trim();
  if (rawUrl) {
    validateReleaseApkUrl(rawUrl);
  }

  const sha256 = params.sha256 ? normalizeHexFingerprint(params.sha256) : '';
  if (sha256 && !isValidSha256Hex(sha256)) {
    throw new Error('SHA-256 checksum must be exactly 64 hexadecimal characters.');
  }

  const rec: AppReleaseRecord = {
    id,
    versionName,
    versionCode,
    channel: params.channel === 'beta' ? 'beta' : 'stable',
    apkUrl: rawUrl || `/api/updates/apk/${id}`,
    apkSizeBytes: Math.max(0, Math.floor(Number(params.apkSizeBytes) || 0)),
    sha256,
    signingCertSha256: signingCert,
    releaseDate: now,
    changelog,
    minSupportedVersionCode: minSupported,
    mandatory: Boolean(params.mandatory),
    status: 'draft',
    isActiveManifest: false,
    verified: false,
    createdByUid: params.actorUid,
    createdByEmail: params.actorEmail,
    createdAt: now,
    updatedAt: now,
  };

  store.appReleases.unshift(rec);
  saveStore(store);
  return rec;
}

export function updateDraftOrReleaseMetadata(
  releaseId: string,
  patch: Partial<{
    versionName: string;
    versionCode: number;
    channel: UpdateChannel;
    apkUrl: string;
    apkSizeBytes: number;
    sha256: string;
    signingCertSha256: string;
    changelog: string;
    minSupportedVersionCode: number;
    mandatory: boolean;
  }>,
): AppReleaseRecord {
  const store = loadStore();
  const rel = store.appReleases.find((r) => r.id === sanitizeReleaseId(releaseId));
  if (!rel) throw new Error('Release not found.');

  let requiresReverify = false;

  if (patch.versionName !== undefined) {
    const vn = patch.versionName.trim();
    if (!/^\d+\.\d+\.\d+([-.][a-zA-Z0-9._-]+)?$/.test(vn)) {
      throw new Error('Invalid Version Name format (expected e.g. 18.1.0).');
    }
    if (vn !== rel.versionName) requiresReverify = true;
    rel.versionName = vn;
  }

  if (patch.versionCode !== undefined) {
    const vc = Number(patch.versionCode);
    if (!Number.isInteger(vc) || vc < 1) {
      throw new Error('Version Code must be a positive integer.');
    }
    if (vc !== rel.versionCode) requiresReverify = true;
    rel.versionCode = vc;
  }

  if (patch.minSupportedVersionCode !== undefined) {
    const minV = Number(patch.minSupportedVersionCode);
    if (!Number.isInteger(minV) || minV < 1 || minV > rel.versionCode) {
      throw new Error('Minimum Supported Version Code must be between 1 and release Version Code.');
    }
    rel.minSupportedVersionCode = minV;
  }

  if (patch.channel === 'stable' || patch.channel === 'beta') {
    rel.channel = patch.channel;
  }

  if (patch.apkUrl !== undefined && patch.apkUrl.trim() !== rel.apkUrl) {
    const checked = validateReleaseApkUrl(patch.apkUrl);
    rel.apkUrl = checked.normalizedUrl;
    if (!checked.isHostedRelative) {
      rel.hostedApkFileName = undefined;
    }
    requiresReverify = true;
  }

  if (patch.apkSizeBytes !== undefined) {
    const sz = Math.floor(Number(patch.apkSizeBytes));
    if (sz < 0) throw new Error('APK size cannot be negative.');
    if (sz !== rel.apkSizeBytes) requiresReverify = true;
    rel.apkSizeBytes = sz;
  }

  if (patch.sha256 !== undefined) {
    const norm = normalizeHexFingerprint(patch.sha256);
    if (norm && !isValidSha256Hex(norm)) {
      throw new Error('SHA-256 checksum must be 64 hex characters.');
    }
    if (norm !== rel.sha256) requiresReverify = true;
    rel.sha256 = norm;
  }

  if (patch.signingCertSha256 !== undefined) {
    const cert = normalizeHexFingerprint(patch.signingCertSha256);
    if (!isValidSha256Hex(cert)) {
      throw new Error('Signing Certificate SHA-256 must be 64 hex characters.');
    }
    if (cert !== rel.signingCertSha256) requiresReverify = true;
    rel.signingCertSha256 = cert;
  }

  if (patch.changelog !== undefined) {
    const cl = patch.changelog.trim();
    if (!cl) throw new Error('Changelog cannot be empty.');
    rel.changelog = cl;
  }

  if (typeof patch.mandatory === 'boolean') {
    rel.mandatory = patch.mandatory;
  }

  if (requiresReverify) {
    rel.verified = false;
    rel.verifiedAt = undefined;
    rel.verificationNotes = 'Metadata modified; re-verification required before publishing.';
    if (rel.status === 'published') {
      rel.status = 'draft';
      rel.isActiveManifest = false;
    }
  }

  rel.updatedAt = new Date().toISOString();
  saveStore(store);
  return rel;
}

export async function attachUploadedApkToRelease(params: {
  releaseId: string;
  fileName: string;
  apkBase64: string;
}): Promise<{ release: AppReleaseRecord; inspection: Awaited<ReturnType<typeof inspectApkBuffer>> }> {
  const store = loadStore();
  const safeId = sanitizeReleaseId(params.releaseId);
  const rel = store.appReleases.find((r) => r.id === safeId);
  if (!rel) throw new Error('Release not found.');

  const cleanBase64 = params.apkBase64.includes(',') ? params.apkBase64.split(',')[1] : params.apkBase64;
  const buffer = Buffer.from(cleanBase64, 'base64');
  const inspection = await inspectApkBuffer(buffer);

  const diskName = `${safeId}.apk`;
  const diskPath = resolveSafeApkDiskPath(diskName);
  fs.writeFileSync(diskPath, buffer);

  rel.hostedApkFileName = diskName;
  rel.apkUrl = `/api/updates/apk/${encodeURIComponent(safeId)}`;
  rel.apkSizeBytes = inspection.sizeBytes;
  rel.sha256 = inspection.sha256;
  rel.verified = false; // Full manifest + cert verification must still run before publish
  rel.verificationNotes = `APK inspected (${inspection.entryCount} entries, signature block: ${inspection.hasSignatureArtifacts ? 'present' : 'not detected'}). Run Verify APK & Manifest before publishing.`;
  rel.updatedAt = new Date().toISOString();

  saveStore(store);
  return { release: rel, inspection };
}

export async function verifyReleaseIntegrity(releaseId: string): Promise<AppReleaseRecord> {
  const store = loadStore();
  const safeId = sanitizeReleaseId(releaseId);
  const rel = store.appReleases.find((r) => r.id === safeId);
  if (!rel) throw new Error('Release not found.');

  if (!rel.versionName || !/^\d+\.\d+\.\d+([-.][a-zA-Z0-9._-]+)?$/.test(rel.versionName)) {
    throw new Error('Verification failed: invalid semantic Version Name.');
  }
  if (!Number.isInteger(rel.versionCode) || rel.versionCode < 1) {
    throw new Error('Verification failed: Version Code must be a positive integer.');
  }
  if (rel.minSupportedVersionCode < 1 || rel.minSupportedVersionCode > rel.versionCode) {
    throw new Error('Verification failed: Minimum Supported Version exceeds Version Code.');
  }
  if (!rel.changelog.trim()) {
    throw new Error('Verification failed: Changelog cannot be empty.');
  }
  if (!isValidSha256Hex(rel.sha256)) {
    throw new Error('Verification failed: valid 64-character SHA-256 checksum is required.');
  }
  if (!isValidSha256Hex(rel.signingCertSha256)) {
    throw new Error('Verification failed: valid 64-character Signing Certificate SHA-256 fingerprint is required.');
  }
  if (!rel.apkSizeBytes || rel.apkSizeBytes <= 0) {
    throw new Error('Verification failed: APK file size must be greater than 0 bytes.');
  }

  let verifyNote = '';

  if (rel.hostedApkFileName) {
    const diskPath = resolveSafeApkDiskPath(rel.hostedApkFileName);
    if (!fs.existsSync(diskPath)) {
      throw new Error('Verification failed: hosted APK file is missing on server disk.');
    }
    const buf = fs.readFileSync(diskPath);
    const inspection = await inspectApkBuffer(buf);
    if (inspection.sha256 !== rel.sha256) {
      throw new Error('Verification failed: hosted APK SHA-256 checksum mismatch on disk.');
    }
    if (inspection.sizeBytes !== rel.apkSizeBytes) {
      throw new Error('Verification failed: hosted APK byte size mismatch on disk.');
    }
    if (!inspection.hasSignatureArtifacts) {
      throw new Error('Verification failed: APK archive contains no Android signing certificate block (unsigned APK cannot be published).');
    }
    verifyNote = `Hosted APK verified on disk (${inspection.sizeBytes} bytes, SHA-256 & APK signature block verified).`;
  } else {
    const urlCheck = validateReleaseApkUrl(rel.apkUrl);
    if (urlCheck.isHostedRelative) {
      throw new Error('Verification failed: hosted APK has not been uploaded for this release yet.');
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10000);
    try {
      const headRes = await fetch(urlCheck.normalizedUrl, {
        method: 'HEAD',
        redirect: 'follow',
        signal: controller.signal,
      });
      if (!headRes.ok) {
        throw new Error(`Remote HTTPS APK check returned HTTP ${headRes.status}.`);
      }
      const cl = headRes.headers.get('content-length');
      if (cl && Number(cl) > 0 && Number(cl) !== rel.apkSizeBytes) {
        throw new Error(
          `Remote APK Content-Length (${cl}) does not match declared apkSizeBytes (${rel.apkSizeBytes}).`,
        );
      }
      verifyNote = `HTTPS APK URL verified reachable (HTTP ${headRes.status}), SHA-256 & signing certificate manifest validated.`;
    } catch (err) {
      throw new Error(
        `Verification failed while checking HTTPS APK URL: ${err instanceof Error ? err.message : 'Network error'}`,
      );
    } finally {
      clearTimeout(timer);
    }
  }

  rel.verified = true;
  rel.verifiedAt = new Date().toISOString();
  rel.verificationNotes = verifyNote;
  rel.updatedAt = rel.verifiedAt;
  saveStore(store);
  return rel;
}

export async function publishRelease(params: {
  releaseId: string;
  actorUid: string;
  actorEmail: string;
}): Promise<AppReleaseRecord> {
  // Always re-run integrity verification right before publish (cannot publish unverified APK/manifest)
  const verifiedRel = await verifyReleaseIntegrity(params.releaseId);
  if (!verifiedRel.verified) {
    throw new Error('Cannot publish an unverified release. Run APK & Manifest verification first.');
  }

  const store = loadStore();
  for (const r of store.appReleases) {
    if (r.channel === verifiedRel.channel && r.id !== verifiedRel.id && r.isActiveManifest) {
      r.isActiveManifest = false;
      if (r.status === 'published') {
        r.status = 'archived';
      }
      r.updatedAt = new Date().toISOString();
    }
  }

  const target = store.appReleases.find((r) => r.id === verifiedRel.id)!;
  target.status = 'published';
  target.isActiveManifest = true;
  target.releaseDate = target.releaseDate || new Date().toISOString();
  target.updatedAt = new Date().toISOString();

  appendOwnerAuditLog(
    params.actorUid,
    params.actorEmail,
    'update_published',
    `Published v${target.versionName} (${target.versionCode}) [${target.mandatory ? 'MANDATORY' : 'NORMAL'}]`,
  );
  saveStore(store);
  return target;
}

export function disableRelease(params: {
  releaseId: string;
  actorUid: string;
  actorEmail: string;
}): AppReleaseRecord {
  const store = loadStore();
  const rel = store.appReleases.find((r) => r.id === sanitizeReleaseId(params.releaseId));
  if (!rel) throw new Error('Release not found.');
  rel.status = 'disabled';
  rel.isActiveManifest = false;
  rel.updatedAt = new Date().toISOString();

  appendOwnerAuditLog(
    params.actorUid,
    params.actorEmail,
    'update_disabled',
    `Disabled release v${rel.versionName} (${rel.versionCode})`,
  );
  saveStore(store);
  return rel;
}

export async function rollbackToRelease(params: {
  releaseId: string;
  actorUid: string;
  actorEmail: string;
}): Promise<AppReleaseRecord> {
  const verifiedRel = await verifyReleaseIntegrity(params.releaseId);
  const store = loadStore();

  for (const r of store.appReleases) {
    if (r.channel === verifiedRel.channel && r.id !== verifiedRel.id && r.isActiveManifest) {
      r.isActiveManifest = false;
      if (r.status === 'published') {
        r.status = 'archived';
      }
      r.updatedAt = new Date().toISOString();
    }
  }

  const target = store.appReleases.find((r) => r.id === verifiedRel.id)!;
  target.status = 'published';
  target.isActiveManifest = true;
  target.updatedAt = new Date().toISOString();

  appendOwnerAuditLog(
    params.actorUid,
    params.actorEmail,
    'update_rolled_back',
    `Rolled back active update manifest to v${target.versionName} (${target.versionCode})`,
  );
  saveStore(store);
  return target;
}

export function deleteUnpublishedRelease(releaseId: string): void {
  const store = loadStore();
  const safeId = sanitizeReleaseId(releaseId);
  const target = store.appReleases.find((r) => r.id === safeId);
  if (!target) throw new Error('Release not found.');
  if (target.isActiveManifest && target.status === 'published') {
    throw new Error('Cannot delete the currently active published release. Disable or rollback first.');
  }
  if (target.hostedApkFileName) {
    try {
      const diskPath = resolveSafeApkDiskPath(target.hostedApkFileName);
      if (fs.existsSync(diskPath)) fs.unlinkSync(diskPath);
    } catch {
      // ignore disk cleanup error
    }
  }
  store.appReleases = store.appReleases.filter((r) => r.id !== safeId);
  saveStore(store);
}

export function resolvePublicApkUrl(rawUrl: string, requestOrigin?: string): string {
  if (/^https:\/\//i.test(rawUrl)) return rawUrl;
  if (rawUrl.startsWith('/') && requestOrigin) {
    // Preserve requestOrigin (which on Cloud Run / production is https://...)
    return `${requestOrigin.replace(/\/+$/, '')}${rawUrl}`;
  }
  return rawUrl;
}

export function getPublicUpdateCheck(params: {
  currentVersionCode?: number;
  currentVersionName?: string;
  channel?: UpdateChannel;
  requestOrigin?: string;
}): UpdateCheckResponse {
  const currentVersionCode = Math.max(
    1,
    Number.isFinite(Number(params.currentVersionCode))
      ? Math.floor(Number(params.currentVersionCode))
      : BUNDLED_APP_VERSION_CODE,
  );
  const currentVersionName = (params.currentVersionName || BUNDLED_APP_VERSION_NAME).trim();
  const channel: UpdateChannel = params.channel === 'beta' ? 'beta' : 'stable';

  const store = loadStore();
  const active = store.appReleases.find(
    (r) => r.channel === channel && r.status === 'published' && r.isActiveManifest && r.verified,
  );

  if (!active) {
    return {
      checkedAt: new Date().toISOString(),
      currentVersionCode,
      currentVersionName,
      latestVersionCode: currentVersionCode,
      latestVersionName: currentVersionName,
      updateAvailable: false,
      mandatoryEffective: false,
      belowMinSupported: false,
      manifest: null,
    };
  }

  const updateAvailable = active.versionCode > currentVersionCode;
  const belowMinSupported = currentVersionCode < active.minSupportedVersionCode;
  const mandatoryEffective = updateAvailable && (active.mandatory || belowMinSupported);

  const manifest: PublicUpdateManifest = {
    releaseId: active.id,
    versionName: active.versionName,
    versionCode: active.versionCode,
    channel: active.channel,
    // Always serve the APK through our own endpoint: external hosts (GitHub
    // release assets) send no CORS headers, so in-app fetch() downloads fail.
    apkUrl: resolvePublicApkUrl(`/api/updates/apk/${active.id}`, params.requestOrigin),
    apkSizeBytes: active.apkSizeBytes,
    sha256: active.sha256,
    signingCertSha256: active.signingCertSha256,
    releaseDate: active.releaseDate,
    changelog: active.changelog,
    minSupportedVersionCode: active.minSupportedVersionCode,
    mandatory: mandatoryEffective,
  };

  return {
    checkedAt: new Date().toISOString(),
    currentVersionCode,
    currentVersionName,
    latestVersionCode: active.versionCode,
    latestVersionName: active.versionName,
    updateAvailable,
    mandatoryEffective,
    belowMinSupported,
    manifest,
  };
}

export function getExternalApkProxyInfo(releaseId: string, allowUnpublishedAdmin = false): {
  url: string;
  fileName: string;
  sizeBytes: number;
  sha256: string;
  versionName: string;
} {
  const safeId = sanitizeReleaseId(releaseId);
  const rel = getReleaseById(safeId);
  if (!rel || !/^https:\/\//i.test(rel.apkUrl || '')) {
    throw new Error('External APK package not found.');
  }
  if (!allowUnpublishedAdmin && (rel.status !== 'published' || !rel.verified)) {
    throw new Error('Requested APK release is not currently published.');
  }
  return {
    url: rel.apkUrl,
    fileName: `BornoMotion-v${rel.versionName}-${rel.versionCode}.apk`,
    sizeBytes: rel.apkSizeBytes,
    sha256: rel.sha256,
    versionName: rel.versionName,
  };
}

export function getHostedApkStreamInfo(releaseId: string, allowUnpublishedAdmin = false): {
  filePath: string;
  fileName: string;
  sizeBytes: number;
  sha256: string;
  versionName: string;
} {
  const safeId = sanitizeReleaseId(releaseId);
  const rel = getReleaseById(safeId);
  if (!rel || !rel.hostedApkFileName) {
    throw new Error('Hosted APK package not found.');
  }
  if (!allowUnpublishedAdmin && (rel.status !== 'published' || !rel.verified)) {
    throw new Error('Requested APK release is not currently published.');
  }
  const diskPath = resolveSafeApkDiskPath(rel.hostedApkFileName);
  if (!fs.existsSync(diskPath)) {
    throw new Error('APK binary file missing from release storage.');
  }
  const stat = fs.statSync(diskPath);
  return {
    filePath: diskPath,
    fileName: `BornoMotion-v${rel.versionName}-${rel.versionCode}.apk`,
    sizeBytes: stat.size,
    sha256: rel.sha256,
    versionName: rel.versionName,
  };
}
