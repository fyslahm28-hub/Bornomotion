# BornoMotion — Android APK & Mobile Build Instructions

**Owner:** Foysal Ahamad  
**Package ID:** `com.bornomotion.studio`  
**Version:** `18.0.0` (`versionCode: 18`)  
**Target Android Support:** Android 10 (`minSdk 29`) to Android 16 (`targetSdk 35`, forward-compatible up to API 36)

---

## 1. Prerequisites

1. **Node.js 22+** and **npm**
2. **Java JDK 21** (`java -version` should report 21.x — required by Capacitor 7)
3. **Android Studio / Android SDK**:
   - Android SDK Platform 35 (or 36)
   - Android SDK Build-Tools 35.0.0+
   - Set `ANDROID_HOME` (or create `android/local.properties` containing `sdk.dir=/path/to/Android/Sdk`)
4. **FFmpeg** on your hosted backend server (for server-side H.264/AAC MP4 transcoding via `/api/render/mp4`).

---

## 2. Firebase Configuration for Android (`google-services.json`)

Release APK builds enforce a safety check requiring `android/app/google-services.json` (excluded from Git via `android/.gitignore`).

1. Open the **Firebase Console** for your BornoMotion Firebase project.
2. Add an **Android app** with package name: `com.bornomotion.studio`.
3. Register your **Debug** and **Release** SHA-1 / SHA-256 fingerprints:
   ```bash
   keytool -list -v -keystore bornomotion-release.jks -alias bornomotion
   ```
4. Download `google-services.json` and place it at:
   ```text
   android/app/google-services.json
   ```

> **Security Note:** Never commit `google-services.json`, service account JSON files, `BORNO_ADMIN_PASSCODE`, `MASTER_ENCRYPTION_KEY`, or keystore passwords into Git or source files.

---

## 3. Generate Release Keystore & Signing Credentials

Create a persistent release keystore (keep this file and passwords safe for all future APK updates):

```bash
keytool -genkeypair -v \
  -keystore bornomotion-release.jks \
  -alias bornomotion \
  -keyalg RSA -keysize 2048 -validity 10000
```

Configure signing via **either** environment variables (recommended for CI):
```bash
export BORNO_KEYSTORE_PATH="/secure/path/bornomotion-release.jks"
export BORNO_KEYSTORE_PASSWORD="YOUR_KEYSTORE_PASSWORD"
export BORNO_KEY_ALIAS="bornomotion"
export BORNO_KEY_PASSWORD="YOUR_KEY_PASSWORD"
```

**Or** create `android/keystore.properties` locally (git-ignored):
```properties
storeFile=/secure/path/bornomotion-release.jks
storePassword=YOUR_KEYSTORE_PASSWORD
keyAlias=bornomotion
keyPassword=YOUR_KEY_PASSWORD
```

---

## 4. Pointing Standalone APK to Your Hosted Backend

When installed on an Android phone outside localhost, configure the backend API URL either:
- **At build time:** set `VITE_API_BASE_URL="https://your-bornomotion-server.example.com"` before running `npm run build && npx cap sync android`, **or**
- **In-app at runtime:** open **Settings -> License, Updates & Support -> Mobile App, Server & Diagnostics** and save your backend URL.

---

## 5. Build Debug & Signed Release APKs

### Option A — Automated Script
```bash
chmod +x scripts/build-android.sh

# Build Debug APK
./scripts/build-android.sh debug

# Build Signed Release APK
./scripts/build-android.sh release
```

### Option B — Manual Commands
```bash
npm run build
npx cap sync android
cd android
./gradlew assembleDebug
./gradlew assembleRelease
```

### Output APK Locations
- **Debug APK:** `android/app/build/outputs/apk/debug/app-debug.apk` (`com.bornomotion.studio.debug`)
- **Signed Release APK:** `android/app/build/outputs/apk/release/app-release.apk` (`com.bornomotion.studio`)

---

## 6. Install & Verify on Android Device (ADB)

```bash
adb devices
adb install -r android/app/build/outputs/apk/debug/app-debug.apk
adb logcat | grep -iE "Capacitor|BornoNative|Chromium"
```
