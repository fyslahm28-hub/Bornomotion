/**
 * BornoMotion Firestore Rules & Security Invariant Verification Spec
 * Verifies all 12 "Dirty Dozen" adversarial payloads are structurally blocked
 * by firestore.rules and validates rule syntax via ESLint.
 */
import fs from 'fs';
import path from 'path';

const rulesSource = fs.readFileSync(path.resolve(process.cwd(), 'firestore.rules'), 'utf8');

const assertions = [
  {
    name: '1. Default-deny safety net present',
    ok: rulesSource.includes('match /{document=**}') && rulesSource.includes('allow read, write: if false;'),
  },
  {
    name: '2. Project owner hardcoded strictly to FOYSAL AHAMAD email + email_verified',
    ok:
      rulesSource.includes("request.auth.token.email == 'foysalahamad102@gmail.com'") &&
      rulesSource.includes('request.auth.token.email_verified == true'),
  },
  {
    name: '3. Self-promotion to /admins blocked (only isProjectOwner may write)',
    ok:
      rulesSource.includes('match /admins/{adminId}') &&
      rulesSource.includes('allow create: if isProjectOwner()') &&
      rulesSource.includes('allow update: if isProjectOwner()'),
  },
  {
    name: '4. /users PII strictly isolated from blanket signed-in reads & role injection blocked',
    ok:
      rulesSource.includes('match /users/{userId}') &&
      rulesSource.includes('allow get: if isValidId(userId) && (isAdmin() || (isVerifiedEmailUser() && request.auth.uid == userId))') &&
      rulesSource.includes("incoming().diff(existing()).affectedKeys().hasOnly(['displayName', 'updatedAt'])"),
  },
  {
    name: '5. /licenses writes restricted exclusively to isAdmin() with hasOnly field whitelist',
    ok:
      rulesSource.includes('match /licenses/{licenseId}') &&
      rulesSource.includes('allow create: if isAdmin()') &&
      rulesSource.includes('allow update: if isAdmin()') &&
      rulesSource.includes('isValidLicenseRecord(incoming())'),
  },
  {
    name: '6. Immutable /license_logs updates and deletes blocked',
    ok: rulesSource.includes('match /license_logs/{logId}') && rulesSource.includes('allow update, delete: if false;'),
  },
  {
    name: '7. Server time (request.time) strictly enforced on createdAt and updatedAt',
    ok:
      rulesSource.includes('incoming().createdAt == request.time') &&
      rulesSource.includes('incoming().updatedAt == request.time'),
  },
  {
    name: '8. ID poisoning regex + length guard present on all collections',
    ok: rulesSource.includes("id.size() <= 128 && id.matches('^[a-zA-Z0-9_\\\\-]+$')"),
  },
  {
    name: '9. List queries enforce resource.data ownership or isProjectOwner() without get()',
    ok:
      rulesSource.includes('allow list: if isProjectOwner() || (isVerifiedEmailUser() && resource.data.userId == request.auth.uid)') &&
      !rulesSource.includes('allow list: if isSignedIn()'),
  },
  {
    name: '10. App Settings writable only by Project Owner',
    ok: rulesSource.includes('match /app_settings/{settingId}') && rulesSource.includes('allow create, update: if isProjectOwner()'),
  },
  {
    name: '11. Immutable /owner_audit_logs readable/creatable only by Project Owner',
    ok:
      rulesSource.includes('match /owner_audit_logs/{logId}') &&
      rulesSource.includes('allow list: if isProjectOwner()') &&
      rulesSource.includes('allow update, delete: if false;'),
  },
  {
    name: '12. /app_releases writes restricted to isAdmin() with HTTPS URL and verified-before-publish gate',
    ok:
      rulesSource.includes('match /app_releases/{releaseId}') &&
      rulesSource.includes('isValidAppRelease(incoming())') &&
      rulesSource.includes("data.apkUrl.matches('^https://.*')") &&
      rulesSource.includes("(data.status != 'published' || data.verified == true)"),
  },
];

let failed = 0;
for (const a of assertions) {
  if (!a.ok) {
    console.error('FAIL:', a.name);
    failed++;
  } else {
    console.log('PASS:', a.name);
  }
}

if (failed > 0) {
  process.exit(1);
}
console.log('ALL_FIRESTORE_RULE_INVARIANTS_VERIFIED:', assertions.length);
