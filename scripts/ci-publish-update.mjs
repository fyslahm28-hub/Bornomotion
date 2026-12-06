// CI auto-publish: after a signed release APK build on push to main,
// publish it as an in-app auto-update on the BornoMotion backend.
// Env: APK_PATH, VERSION_NAME, VERSION_CODE, ASSET_URL, COMMIT_SUBJECT,
//      BORNO_ADMIN_PASSCODE, FIREBASE_SERVICE_ACCOUNT_JSON, API_BASE_URL
import fs from 'fs';
import crypto from 'crypto';
import { execFileSync } from 'node:child_process';
import { initializeApp, cert } from 'firebase-admin/app';
import { getAppCheck } from 'firebase-admin/app-check';

const BASE = (process.env.API_BASE_URL || 'https://bornomotion-backend.onrender.com').replace(/\/$/, '');
const apkPath = process.env.APK_PATH;
const versionName = process.env.VERSION_NAME;
const versionCode = Number(process.env.VERSION_CODE);
const assetUrl = process.env.ASSET_URL;
const commitSubject = (process.env.COMMIT_SUBJECT || '').trim();
const SIGNING_CERT_SHA256 = '501f044825751b3e44deef74cc8bbb94ffef7f2eb1081d2333a0e414a72cec79';

if (!apkPath || !versionName || !Number.isInteger(versionCode) || !assetUrl) {
  console.error('Missing APK_PATH / VERSION_NAME / VERSION_CODE / ASSET_URL');
  process.exit(1);
}
if (!process.env.BORNO_ADMIN_PASSCODE || !process.env.FIREBASE_SERVICE_ACCOUNT_JSON) {
  console.error('Missing BORNO_ADMIN_PASSCODE / FIREBASE_SERVICE_ACCOUNT_JSON secrets');
  process.exit(1);
}

const apk = fs.readFileSync(apkPath);
const sha256 = crypto.createHash('sha256').update(apk).digest('hex');
console.log(`APK ${apk.length} bytes sha256=${sha256} version=${versionName} (${versionCode})`);

// Skip only when the server already offers this exact build: a newer
// versionCode, or the same versionCode with the same SHA-256. A plain
// workflow re-run rebuilds the APK (same version, different bytes), so
// "same versionCode" alone must NOT skip — otherwise the manifest keeps
// the old build's SHA while the release asset is the new build (or vice
// versa) and the phone rejects the download as a SHA-256 mismatch.
const manifestRes = await fetch(`${BASE}/api/updates/manifest?currentVersionCode=0&channel=stable`);
const manifest = await manifestRes.json();
console.log('Current latest on server:', manifest.latestVersionName, manifest.latestVersionCode);
const serverLatestCode = Number(manifest.latestVersionCode) || 0;
const serverSha = String(manifest.manifest?.sha256 || '').toLowerCase();
if (serverLatestCode > versionCode) {
  console.log('Server already offers a newer version; nothing to publish.');
  process.exit(0);
}
if (serverLatestCode === versionCode && serverSha && serverSha === sha256) {
  console.log('Server already offers this exact build (same versionCode + SHA-256); nothing to publish.');
  process.exit(0);
}

const sa = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT_JSON);
const app = initializeApp({ credential: cert(sa) }, 'ci-publish');
const { token: appCheckToken } = await getAppCheck(app).createToken('1:406483461111:web:cbf2b3ceb6100272c704f2');

async function call(method, path, body, extraHeaders = {}) {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', 'X-Firebase-AppCheck': appCheckToken, ...extraHeaders },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json;
  try { json = JSON.parse(text); } catch { json = { raw: text.slice(0, 300) }; }
  console.log(method, path, '->', res.status);
  if (!res.ok) throw new Error(`${method} ${path} failed: ${res.status} ${JSON.stringify(json).slice(0, 300)}`);
  return json;
}

const login = await call('POST', '/api/admin/login', { passcode: process.env.BORNO_ADMIN_PASSCODE });
const auth = { Authorization: `Bearer ${login.token}` };

// SHA-256 of the file the phone will actually download. The workflow
// skips `gh release create` when the tag already exists, so on a re-run
// the release asset can be an older rebuild of the same version. The
// manifest SHA must describe the served file, never just the local build.
async function sha256OfUrl(url) {
  const res = await fetch(url, { redirect: 'follow' });
  if (!res.ok) throw new Error(`Asset download failed: HTTP ${res.status} for ${url}`);
  const buf = Buffer.from(await res.arrayBuffer());
  return crypto.createHash('sha256').update(buf).digest('hex');
}

function replaceReleaseAsset() {
  // `gh` and GH_TOKEN come from the workflow step env (the same step
  // already uses `gh release view/create` before this script runs).
  execFileSync('gh', ['release', 'upload', `v${versionName}`, apkPath, '--clobber'], { stdio: 'inherit' });
}

// Make sure the file the phone will actually download IS this build.
// The workflow skips `gh release create` when the tag already exists, so
// on a re-run the release asset can be an older rebuild of the same
// version. Publishing the new SHA while the old file is still served
// recreates the SHA-256 mismatch on the phone. Used in BOTH the
// same-version and fresh-version paths: a wiped server takes the fresh
// path (no existing record), and without this check the new SHA is
// published against the stale asset — exactly what happened to v19.0.61
// (manifest 45c3607e…, served file d87f3d8b…, the original build).
async function ensureServedAssetMatches() {
  let servedSha = null;
  try {
    servedSha = await sha256OfUrl(assetUrl);
    console.log('Served asset SHA-256:', servedSha);
  } catch (err) {
    console.log('Could not download the current release asset:', err.message);
  }
  if (servedSha !== sha256) {
    console.log('Served asset does not match the built APK; replacing the release asset...');
    replaceReleaseAsset();
    servedSha = await sha256OfUrl(assetUrl);
    console.log('Served asset SHA-256 after re-upload:', servedSha);
    if (servedSha !== sha256) {
      throw new Error('Release asset still does not match the built APK after re-upload; refusing to publish a mismatched SHA-256.');
    }
  }
}

const changelog = commitSubject
  ? `নতুন আপডেট ${versionName}: ${commitSubject}`
  : `নতুন আপডেট ${versionName} এসেছে।`;

// Reuse the existing server record for this version when one exists
// (re-run / same-version rebuild); otherwise create a fresh draft.
const allReleases = await call('GET', '/api/admin/updates', undefined, auth);
const candidates = (allReleases.releases || []).filter(
  (r) => Number(r.versionCode) === versionCode && r.channel === 'stable',
);
const existing = candidates.find((r) => r.isActiveManifest && r.status === 'published')
  || candidates.sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')))[0];

let releaseId;
if (existing) {
  releaseId = existing.id;
  console.log(`Existing server release for ${versionName} (${versionCode}): ${releaseId} (status ${existing.status})`);
  await ensureServedAssetMatches();
  // PUT flips a published release back to draft/unverified, so the
  // verify + publish calls below are required (publishRelease
  // re-verifies anyway).
  const updated = await call('PUT', `/api/admin/updates/${releaseId}`, {
    sha256,
    apkSizeBytes: apk.length,
  }, auth);
  console.log('Updated release:', updated.release.id, 'status:', updated.release.status);
} else {
  // Fresh path (no server record — e.g. the server was wiped by a
  // restart): the GitHub release may still exist with a STALE asset from
  // an earlier build of this same version, so reconcile the asset BEFORE
  // creating the record that advertises the new SHA.
  await ensureServedAssetMatches();
  const created = await call('POST', '/api/admin/updates', {
    versionName,
    versionCode,
    channel: 'stable',
    apkUrl: assetUrl,
    apkSizeBytes: apk.length,
    sha256,
    signingCertSha256: SIGNING_CERT_SHA256,
    changelog,
    minSupportedVersionCode: 1,
    mandatory: false,
  }, auth);
  releaseId = created.release.id;
  console.log('releaseId:', releaseId);
}

await call('POST', `/api/admin/updates/${releaseId}/verify`, {}, auth);
await call('POST', `/api/admin/updates/${releaseId}/publish`, {}, auth);

const check = await (await fetch(`${BASE}/api/updates/manifest?currentVersionCode=${versionCode - 1}&channel=stable`)).json();
console.log('Manifest after publish:', check.latestVersionName, check.latestVersionCode, 'updateAvailable:', check.updateAvailable, 'sha256:', check.manifest?.sha256);
if (!check.updateAvailable || Number(check.latestVersionCode) !== versionCode || String(check.manifest?.sha256 || '').toLowerCase() !== sha256) {
  throw new Error('Publish verification failed: manifest does not offer the new version with the built APK SHA-256.');
}
// End-to-end proof: the bytes the phone actually downloads through the
// server's own /api/updates/apk endpoint (which redirects to the release
// asset when no APK is hosted on the server disk) must hash to the
// manifest SHA. The manifest check above only proves the server ADVERTISES
// the right hash; a stale/cached asset can still be served underneath it
// (v19.0.61: manifest 45c3607e… while the served file was d87f3d8b…).
// If the served bytes do not match, fail LOUDLY here instead of leaving
// a mismatched update published for phones to reject.
const servedApkRes = await fetch(`${BASE}/api/updates/apk/${releaseId}`, { redirect: 'follow' });
if (!servedApkRes.ok) {
  throw new Error(`Served APK download failed: HTTP ${servedApkRes.status} for /api/updates/apk/${releaseId}; refusing to leave a published update whose file cannot be downloaded.`);
}
const servedApkBuf = Buffer.from(await servedApkRes.arrayBuffer());
const servedApkSha = crypto.createHash('sha256').update(servedApkBuf).digest('hex');
console.log('Served APK SHA-256 (via /api/updates/apk):', servedApkSha, `(${servedApkBuf.length} bytes)`);
if (servedApkSha !== sha256) {
  throw new Error(`Served APK hash ${servedApkSha} does not match manifest SHA-256 ${sha256}; refusing to leave a mismatched update published.`);
}
console.log('AUTO-UPDATE PUBLISHED:', versionName, versionCode);
