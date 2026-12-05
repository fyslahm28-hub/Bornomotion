# BornoMotion Server-Side Security & Encryption Specification

## Environment Variables (Zero Code Changes Needed When Adding Secrets)

### Required Backend Secrets (Production Fail-Closed)
- `BORNO_ADMIN_PASSCODE`: Server-side owner passcode (minimum 8 characters, e.g. `openssl rand -base64 24`). Required in production. Must never be committed to source control or exposed to client bundles.
- `MASTER_ENCRYPTION_KEY`: 256-bit master encryption key used to encrypt third-party provider API keys and sensitive vault secrets at rest.
  - Accepted formats:
    1. 64-character hexadecimal string (raw 256-bit key, e.g. `openssl rand -hex 32`)
    2. 44-character base64 string decoding to 32 bytes (e.g. `openssl rand -base64 32`)
    3. Passphrase of at least 32 characters, derived to 256 bits via `scrypt` (`N=16384, r=8, p=1`).
- `LICENSE_HMAC_SECRET`: Server-side HMAC-SHA256 secret (minimum 32 characters, e.g. `openssl rand -hex 32`) for hashing license keys and signing admin/offline lease tokens. Configure the same secret in Firebase Cloud Functions Secret Manager (`firebase functions:secrets:set LICENSE_HMAC_SECRET`).

### Required Firebase App Check Attestation (Production Fail-Closed)
- `VITE_FIREBASE_APPCHECK_SITE_KEY`: Public reCAPTCHA Enterprise site key (set in build env / GitHub Actions vars or `firebase-applet-config.json` `recaptchaSiteKey`).
- In production (`NODE_ENV=production`), backend license and admin endpoints verify the `X-Firebase-AppCheck` token via `firebase-admin/app-check` and block requests if App Check or backend secrets are unconfigured (**no production bypass**).

### Optional Runtime & Rotation Variables
- `MASTER_ENCRYPTION_KEY_PREVIOUS`: Comma-separated previous master key(s) retained temporarily during zero-downtime key rotation.
- `GEMINI_API_KEY`: Server-side Gemini AI key for built-in AI Studio generation.
- `APP_URL`: Hosted HTTPS origin URL for update manifests and links.
- `VITE_USE_CLOUD_FUNCTIONS`: Optional (`'true'` / `'false'`) client build flag.
- `VITE_API_BASE_URL`: Optional hosted HTTPS backend base URL baked into standalone Android APK builds.

## Setup Pending Behavior (No Secrets Hardcoded)

- When any required secret or Firebase App Check site key is missing:
  - **Source Code**: Contains zero hardcoded secrets or fallback literal keys.
  - **Non-Production Preview (`NODE_ENV !== 'production'`)**: Displays clear **Setup Pending** statuses in the Owner Portal and `/api/health`, while using ephemeral in-memory random CSPRNG keys for non-production preview testing.
  - **Production (`NODE_ENV === 'production'`)**: Strictly fails closed (`503 Setup Pending` / `401 App Check required`) — never silently bypasses security without real secrets and App Check.
  - Once real secrets and `VITE_FIREBASE_APPCHECK_SITE_KEY` are supplied in the environment and restarted/rebuilt, all security checks activate automatically with **no code changes**.

## Encryption Scheme

- Cipher: **AES-256-GCM** (`aes-256-gcm`)
- Nonce/IV: Cryptographically random 96-bit (`12`-byte) IV generated per encryption operation.
- Integrity: 128-bit (`16`-byte) GCM authentication tag.
- Envelope Format: `v2:<keyFingerprint12>:<ivBase64>:<authTagBase64>:<ciphertextBase64>`

## Key Rotation Procedure (Zero Data Loss)

1. Generate a new 256-bit key (e.g. `openssl rand -hex 32`).
2. Move the current key into `MASTER_ENCRYPTION_KEY_PREVIOUS`.
3. Set the new key in `MASTER_ENCRYPTION_KEY`.
4. Restart the server or click **Rotate / Re-encrypt Vault** (`POST /api/admin/security/rotate-keys`) in the Owner Admin Dashboard.
5. The server decrypts existing records using the previous key, re-encrypts them under the new active key fingerprint, and preserves all license records, device activations, and audit logs.
6. Once rotation reports `rotatedCount` complete and zero pending legacy keys, `MASTER_ENCRYPTION_KEY_PREVIOUS` can be cleared.
