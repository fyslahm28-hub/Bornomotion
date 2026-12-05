# BornoMotion — Android APK & Mobile Build and Verification Report

**Project Owner:** Foysal Ahamad  
**Package ID:** `com.bornomotion.studio`  
**Debug Package ID:** `com.bornomotion.studio.debug`  
**Version:** `18.0.0` (`versionCode: 18`)  
**Supported Android Range:** Android 10 (`minSdk 29`) to Android 16 (`targetSdk 35`, forward-compatible API 36)

---

## 1. Architecture Summary

BornoMotion has been packaged as a native-capable **Capacitor 7 Android Studio Project** alongside an installable **PWA (Service Worker + Web App Manifest)** and a **server-side FFmpeg H.264/AAC MP4 Transcoder**.

### Key Modules Delivered
- **Android Native Project (`/android/`):**
  - `capacitor.config.json`: Dark Emerald scheme (`#06140F`), HTTPS Android scheme (`https://app.bornomotion.local`), `StatusBar`, `Keyboard` (`adjustResize`), `LocalNotifications`.
  - `android/app/src/main/AndroidManifest.xml`: Least-privilege permissions (`INTERNET`, `ACCESS_NETWORK_STATE`, optional `RECORD_AUDIO`, optional `CAMERA`, Android 13+ `POST_NOTIFICATIONS`, `WAKE_LOCK`), zero legacy broad storage permissions (`WRITE_EXTERNAL_STORAGE`/`MANAGE_EXTERNAL_STORAGE` omitted), `supportsRtl="true"`, `enableOnBackInvokedCallback="true"`, `adjustResize`, `usesCleartextTraffic="false"`, and `FileProvider`.
  - `android/app/src/main/java/com/bornomotion/studio/BornoNativePlugin.java`:
    - **SAF Multi-File Picker (`pickDocuments`)**: `ACTION_OPEN_DOCUMENT` supporting `.zip`, `.pdf`, `.txt`, `.html`, `.css`, `.js`, `.tsx`, `.jsx`, `.json`, `.srt`, images, audio, and video without requesting broad storage access.
    - **Scoped `MediaStore` Export (`saveMediaToDevice`)**: Writes `.mp4` to `Movies/BornoMotion`, audio to `Music/BornoMotion`, and `.zip`/`.srt` to `Downloads/BornoMotion` using `MediaStore` API 29+.
    - **On-Demand Runtime Permissions**: Microphone (`RECORD_AUDIO`), Camera (`CAMERA`), and Android 13+ Notifications (`POST_NOTIFICATIONS`) prompted only when invoked.
    - **Render Wake Lock (`setKeepScreenOn`)**: Keeps screen awake during active exports.
    - **Device Diagnostics (`getDeviceDiagnostics`)**: Reports SDK level, device model, WebView package, app version, and free storage bytes.
  - `android/app/src/main/java/com/bornomotion/studio/MainActivity.java`: Registers `BornoNativePlugin`, applies Dark Emerald status/navigation bar styling, and hardens WebView settings.
  - `android/app/build.gradle`: Debug suffix `.debug`, v1–v4 Release signing via `BORNO_KEYSTORE_*` env vars or git-ignored `android/keystore.properties`, ProGuard R8 (`minifyEnabled true`), and release build guards for signing key and `android/app/google-services.json`.
  - Adaptive launcher mipmaps (`mdpi`–`xxxhdpi`), monochrome vector notification icon (`ic_stat_bornomotion.xml`), and Dark Emerald splash screens generated from the official BornoMotion icon asset.
- **Mobile Runtime & UX (`src/utils/androidBridge.ts`, `src/components/PWAMobileControls.tsx`):**
  - Hardware Back Button navigation stack (`Owner Portal -> Editor -> Active Nav -> Home -> Minimize`).
  - App background auto-save (`appStateChange` / `visibilitychange`).
  - Soft-keyboard `keyboardDidShow` auto-scroll (`scroll-margin-bottom: 120px`) and safe-area insets (`.pt-safe`, `.pb-safe`).
  - Sanitized client crash/error diagnostic buffer + `/api/diagnostics` reporting + Settings diagnostics viewer & backend URL config.
  - Full 5-language parity across Bangla (`bn` default), English (`en`), Hindi (`hi`), Urdu (`ur` RTL), and Nepali (`ne`) (`348` keys per language).
- **Backend MP4 Renderer & Chunked Uploads (`server/renderService.ts`, `server.ts`):**
  - `POST /api/render/upload-chunk` (resilient mobile chunk upload with retry)
  - `POST /api/render/mp4`, `GET /api/render/:jobId`, `GET /api/render/:jobId/download` (`ffmpeg` H.264 `yuv420p` + AAC audio + optional SRT track, `+faststart` mobile streaming compatible)
  - `POST /api/diagnostics` & `GET /api/admin/diagnostics` (with secret redaction).

---

## 2. Verification Matrix (Strictly Observed Results)

| Check | Status | Notes |
| --- | --- | --- |
| TypeScript & Linting (`tsc --noEmit`) | **PASSED** | Zero compiler or type errors |
| Production Vite & PWA Build (`npm run build`) | **PASSED** | 19 precache entries, `dist/sw.js`, `dist/manifest.webmanifest` generated |
| Capacitor Sync (`npx cap sync android`) | **PASSED** | All 7 Capacitor plugins & built web assets synced into `android/app/src/main/assets` |
| 5-Language i18n Key Parity (`bn/en/hi/ur/ne`) | **PASSED** | 348 keys verified per language (`missing: 0`, `extra: 0`) |
| Live Chunked Upload + FFmpeg H.264/AAC MP4 Render (`/api/render/mp4`) | **PASSED** | Generated 720x1280 `.webm` -> uploaded in 2 chunks -> transcoded via `ffmpeg 4.4.2` to `video/mp4` (`18,332` bytes), verified via `ffprobe` (`h264`, `yuv420p`, `aac`) |
| Diagnostics Secret Redaction (`POST /api/diagnostics`) | **PASSED** | Confirmed API-key patterns redacted (`[REDACTED_KEY]`) before persistence |
| Gradle APK Compilation (`./gradlew assembleDebug` / `assembleRelease`) | **NOT RUN (Environment Limitation)** | `java`, `gradle`, `adb`, and Android SDK are not installed in this container |
| Physical Android Device / Emulator Testing (Android 10–16) | **NOT RUN (Environment Limitation)** | Requires external Android SDK/JDK build host or CI runner (see `BUILD_INSTRUCTIONS.md`) |

---

## 3. External Prerequisites Before Building Signed Release APK

1. Run on a workstation/CI runner with **Java JDK 17+** and **Android SDK (API 35/36)**.
2. Place Firebase `google-services.json` (with Debug & Release SHA-1/SHA-256 registered for `com.bornomotion.studio`) at `android/app/google-services.json`.
3. Provide a Release `.jks` keystore via `BORNO_KEYSTORE_*` environment variables or `android/keystore.properties`.
4. Run `./scripts/build-android.sh release` (or `./scripts/build-android.sh debug` for testing).
5. Point standalone APKs to your hosted BornoMotion server via `VITE_API_BASE_URL` at build time or inside **Settings -> Mobile App, Server & Diagnostics**.
