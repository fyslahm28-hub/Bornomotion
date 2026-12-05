// CI helper: safely materialize android/app/google-services.json from
// GOOGLE_SERVICES_JSON_BASE64 (accepting raw JSON, double-encoded JSON,
// line-numbered JSON copy-pastes, or standard/URL-safe base64) or confirm
// an existing checked-in android/app/google-services.json is valid.
import fs from 'fs';

const TARGET_PATH = 'android/app/google-services.json';
const rawSecret = (process.env.GOOGLE_SERVICES_JSON_BASE64 || '').replace(/^\uFEFF/, '').trim();

function isValidGoogleServices(parsed) {
  return Boolean(
    parsed &&
      typeof parsed === 'object' &&
      parsed.project_info &&
      typeof parsed.project_info.project_id === 'string' &&
      Array.isArray(parsed.client) &&
      parsed.client.length > 0,
  );
}

function tryParseGoogleServices(candidateText) {
  if (!candidateText) return null;
  const trimmed = candidateText.replace(/^\uFEFF/, '').trim();
  const attempts = [trimmed];

  // Handle editor/viewer copy-pastes that include leading line numbers like "1: {"
  const withoutLineNumbers = trimmed
    .split(/\r?\n/)
    .map((line) => line.replace(/^\s*\d+\s*:\s?/, ''))
    .join('\n')
    .trim();
  if (withoutLineNumbers !== trimmed) {
    attempts.push(withoutLineNumbers);
  }

  for (const attempt of attempts) {
    try {
      const parsed = JSON.parse(attempt);
      if (typeof parsed === 'string') {
        const inner = JSON.parse(parsed);
        if (isValidGoogleServices(inner)) {
          return JSON.stringify(inner, null, 2) + '\n';
        }
      }
      if (isValidGoogleServices(parsed)) {
        return JSON.stringify(parsed, null, 2) + '\n';
      }
    } catch {
      // try next format
    }
  }
  return null;
}

function decodeSecretToValidJson(input) {
  if (!input) return null;

  // 1. Direct JSON / double-encoded JSON / line-numbered JSON
  const direct = tryParseGoogleServices(input);
  if (direct) return direct;

  // 2. Base64 (standard or URL-safe)
  const compact = input.replace(/\s+/g, '').replace(/-/g, '+').replace(/_/g, '/');
  if (compact.length >= 16) {
    const padded = compact + '='.repeat((4 - (compact.length % 4)) % 4);
    try {
      const decoded = Buffer.from(padded, 'base64').toString('utf8');
      const fromB64 = tryParseGoogleServices(decoded);
      if (fromB64) return fromB64;
    } catch {
      // ignore invalid base64
    }
  }

  return null;
}

function hasValidExistingFile() {
  if (!fs.existsSync(TARGET_PATH)) return false;
  try {
    const existingText = fs.readFileSync(TARGET_PATH, 'utf8');
    return Boolean(tryParseGoogleServices(existingText));
  } catch {
    return false;
  }
}

if (rawSecret) {
  const validJson = decodeSecretToValidJson(rawSecret);
  if (validJson) {
    fs.writeFileSync(TARGET_PATH, validJson, { mode: 0o600 });
    console.log('android/app/google-services.json configured from GitHub Secret.');
    process.exit(0);
  }

  if (hasValidExistingFile()) {
    console.log(
      '::warning::GOOGLE_SERVICES_JSON_BASE64 secret could not be parsed as valid google-services.json; keeping existing android/app/google-services.json from repository.',
    );
    process.exit(0);
  }

  console.error(
    `::error::GOOGLE_SERVICES_JSON_BASE64 secret (length=${rawSecret.length}) is not valid google-services.json or base64-encoded JSON. Re-paste the full google-services.json file contents or base64 in GitHub Repository Secrets.`,
  );
  process.exit(1);
}

if (hasValidExistingFile()) {
  console.log('android/app/google-services.json present and valid in repository.');
  process.exit(0);
}

console.log(
  '::warning::GOOGLE_SERVICES_JSON_BASE64 secret not configured and android/app/google-services.json not found. Play Integrity App Check will fail until configured.',
);
process.exit(2);
