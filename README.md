# BornoMotion

**Owner:** Foysal Ahamad  
**Package ID:** `com.bornomotion.studio`  
**Stack:** React 19 + TypeScript + Vite + Express + Firebase + Capacitor 7 + Gradle 8.11.1 + FFmpeg  

BornoMotion is a mobile-first **Autonomous Code-to-Video AI Studio** featuring universal code import to instant video preview, multi-agent orchestration, unified AI provider management, a 5-language UI (`bn`, `en`, `hi`, `ur`, `ne`), a Firebase-backed License Key & Owner Admin system, PWA support, and native Android integration (Android 10–16).

---

## Key Features

- **Code-to-Video Engine:** Import HTML/CSS/JS, React/TSX, Manim/Python, or ZIP bundles and preview/render into MP4 video (`ffmpeg` H.264/AAC on backend + Canvas/MediaRecorder fallback).
- **Multi-Agent Orchestrator & Unified Providers:** Supports Gemini, OpenAI, Anthropic, and custom providers via secure server-side proxy routes.
- **License Key & Owner Admin Control:** First-launch license activation, multi-plan durations, device tracking, and hidden Owner Admin Portal (`foysalahamad102@gmail.com`) backed by Firebase Auth + Firestore + security rules.
- **Native Android App (`com.bornomotion.studio`):** Capacitor 7 with `BornoNativePlugin` (SAF file picker, scoped `MediaStore` export, runtime permissions, keep-screen-on, and device diagnostics).
- **5-Language Interface:** Full translation parity across Bengali (`bn`), English (`en`), Hindi (`hi`), Urdu (`ur`), and Nepali (`ne`).

---

## Project Structure

```text
├── .github/workflows/
│   ├── ci.yml                  # TypeScript, Firestore rules, i18n parity & Vite PWA build
│   └── android-build.yml       # Debug & Signed Release Android APK build + Artifact upload
├── android/                    # Capacitor 7 Android project (minSdk 29, targetSdk 35, JDK 21)
├── public/                     # PWA icons, manifest assets, and static resources
├── scripts/
│   └── build-android.sh        # Local Android APK build helper script
├── server/                     # Express server routes, license encryption, FFmpeg MP4 renderer
├── src/                        # React 19 TypeScript frontend & Capacitor native bridge
├── BUILD_INSTRUCTIONS.md       # Detailed local Android SDK, keystore & ADB guide
├── capacitor.config.json       # Capacitor configuration
├── firestore.rules             # Firestore security rules
├── server.ts                   # Full-stack Express + Vite server entry point
└── package.json
```

---

## Local Web Development

1. **Install dependencies** (Node.js 22+):
   ```bash
   npm install
   ```

2. **Configure environment variables** (copy `.env.example` to `.env`, never commit `.env`):
   - `GEMINI_API_KEY` — Gemini API key for server-side AI features
   - `APP_URL` — Application base URL
   - `BORNO_ADMIN_PASSCODE` — Secret admin passcode (server-side only)
   - `MASTER_ENCRYPTION_KEY` — Server-side encryption key for license records

3. **Run development server** (port `3000`):
   ```bash
   npm run dev
   ```

4. **Run checks & production build:**
   ```bash
   npm run lint
   npx eslint firestore.rules
   npm run build
   ```

---

## GitHub Actions CI/CD & Android APK Build

BornoMotion includes two non-redundant GitHub Actions workflows:

### 1. CI Verification (`.github/workflows/ci.yml`)
Runs on `push` / `pull_request` (`main`, `master`) and `workflow_dispatch`:
- TypeScript validation (`npm run lint`)
- Firestore rules ESLint check (`npx eslint firestore.rules`)
- 5-language translation key parity (`bn`, `en`, `hi`, `ur`, `ne`)
- Web & PWA production build (`npm run build`)
- Android scaffolding & Git secret hygiene check

### 2. Android APK Build (`.github/workflows/android-build.yml`)
Runs on `push` / `pull_request` (`main`, `master`) and manual `workflow_dispatch` (with selectable `build_type`: `debug`, `both`, or `release`, plus optional `api_base_url`):
- Sets up **Node.js 22**, **Java JDK 21 (Temurin)**, **Android SDK**, and **Gradle**
- Builds Vite web assets (`npm run build`) and runs `npx cap sync android`
- Always builds the **Debug APK** (`./gradlew assembleDebug`), even when release signing secrets are not configured
- Conditionally builds the **Signed Release APK** (`./gradlew assembleRelease`) when signing secrets are configured
- Captures per-stage logs, generates SHA-256 checksums (`build-metadata.json`), cleans up temporary keystores, and writes a Markdown Build Summary

---

## Where to Download Built APKs from GitHub

1. Open your repository on GitHub and click the **Actions** tab.
2. Select **BornoMotion Android APK Build** and open the latest completed workflow run.
3. Scroll down to **Artifacts**:
   - **`bornomotion-debug-apk`** — Contains `BornoMotion-debug.apk` (installable directly on Android 10–16 devices) and `build-metadata.json`.
   - **`bornomotion-release-apk`** — Contains `BornoMotion-release.apk` (present when Release signing secrets are configured) and `build-metadata.json`.
   - **`bornomotion-android-build-logs`** — Contains complete per-stage Gradle and build logs for troubleshooting.

---

## GitHub Secrets for Signed Release APK

Debug APK builds work out of the box with zero secrets. To enable **Signed Release APK** builds in GitHub Actions, add the following in **Settings -> Secrets and variables -> Actions -> Repository secrets**:

| Secret Name | Required For | Description |
| --- | --- | --- |
| `BORNO_KEYSTORE_BASE64` | Release APK | Base64-encoded `.jks` release keystore (`base64 -w 0 bornomotion-release.jks`) |
| `BORNO_KEYSTORE_PASSWORD` | Release APK | Keystore store password |
| `BORNO_KEY_ALIAS` | Release APK | Signing key alias (e.g. `bornomotion`) |
| `BORNO_KEY_PASSWORD` | Release APK | Signing key password |
| `GOOGLE_SERVICES_JSON_BASE64` | Firebase Android (Recommended) | Base64-encoded `android/app/google-services.json` (`base64 -w 0 android/app/google-services.json`) |

Optional Repository Variable (**Settings -> Secrets and variables -> Actions -> Variables**):
- `BORNO_API_BASE_URL` — Default hosted `https://...` backend URL baked into the APK (`VITE_API_BASE_URL`).

---

## Security & Repository Hygiene

- `.gitignore` excludes `.env*`, `data/*.json`, `*.jks`, `*.keystore`, `*.p12`, `android/keystore.properties`, `android/app/google-services.json`, `android/local.properties`, `*serviceAccount*.json`, `build-logs/`, and `build-artifacts/`.
- Workflow scripts disable shell command echoing (`set +x`) when decoding keystores or Firebase configs and delete temporary secret files in an `always()` cleanup step.
- For manual local Android builds, see [`BUILD_INSTRUCTIONS.md`](./BUILD_INSTRUCTIONS.md).
