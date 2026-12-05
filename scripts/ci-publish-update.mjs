// CI auto-publish: after a signed release APK build on push to main,
// publish it as an in-app auto-update on the BornoMotion backend.
// Env: APK_PATH, VERSION_NAME, VERSION_CODE, ASSET_URL, COMMIT_SUBJECT,
//      BORNO_ADMIN_PASSCODE, FIREBASE_SERVICE_ACCOUNT_JSON, API_BASE_URL
import fs from 'fs';
import crypto from 'crypto';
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

// Skip if the server already offers this or a newer version.
const manifestRes = await fetch(`${BASE}/api/updates/manifest?currentVersionCode=0&channel=stable`);
const manifest = await manifestRes.json();
console.log('Current latest on server:', manifest.latestVersionName, manifest.latestVersionCode);
if (Number(manifest.latestVersionCode) >= versionCode) {
  console.log('Server already at >= this versionCode; nothing to publish.');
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

const changelog = commitSubject
  ? `নতুন আপডেট ${versionName}: ${commitSubject}`
  : `নতুন আপডেট ${versionName} এসেছে।`;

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
const releaseId = created.release.id;
console.log('releaseId:', releaseId);

await call('POST', `/api/admin/updates/${releaseId}/verify`, {}, auth);
await call('POST', `/api/admin/updates/${releaseId}/publish`, {}, auth);

const check = await (await fetch(`${BASE}/api/updates/manifest?currentVersionCode=${versionCode - 1}&channel=stable`)).json();
console.log('Manifest after publish:', check.latestVersionName, check.latestVersionCode, 'updateAvailable:', check.updateAvailable);
if (!check.updateAvailable || Number(check.latestVersionCode) !== versionCode) {
  throw new Error('Publish verification failed: manifest does not offer the new version.');
}
console.log('AUTO-UPDATE PUBLISHED:', versionName, versionCode);
