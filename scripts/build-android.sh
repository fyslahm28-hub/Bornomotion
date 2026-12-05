#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

echo "=== [1/4] Building Web & PWA Assets (Vite) ==="
npm run build

echo "=== [2/4] Syncing Assets & Plugins to Capacitor Android ==="
npx cap sync android

echo "=== [3/4] Checking Java JDK 21 & Android SDK Environment ==="
if ! command -v java >/dev/null 2>&1; then
  echo "ERROR: Java JDK 21 is not installed or not in PATH."
  echo "Install JDK 21 and Android SDK (API 35/36) before running Gradle."
  exit 2
fi

if [[ -z "${ANDROID_HOME:-}" && -z "${ANDROID_SDK_ROOT:-}" && ! -f "$ROOT_DIR/android/local.properties" ]]; then
  echo "ERROR: Neither ANDROID_HOME, ANDROID_SDK_ROOT, nor android/local.properties is set."
  echo "Set ANDROID_HOME or create android/local.properties with sdk.dir=/path/to/Android/Sdk."
  exit 2
fi

BUILD_MODE="${1:-debug}"

cd "$ROOT_DIR/android"
chmod +x ./gradlew

if [[ "$BUILD_MODE" == "release" ]]; then
  echo "=== [4/4] Building Signed Release APK ==="
  ./gradlew assembleRelease
  APK_PATH="$ROOT_DIR/android/app/build/outputs/apk/release/app-release.apk"
  if [[ -f "$APK_PATH" ]]; then
    echo "SUCCESS: Release APK built at: $APK_PATH"
  else
    echo "WARNING: Gradle finished; inspect android/app/build/outputs/apk/release/"
  fi
elif [[ "$BUILD_MODE" == "all" ]]; then
  echo "=== [4/4] Building Debug & Signed Release APKs ==="
  ./gradlew assembleDebug assembleRelease
  echo "SUCCESS: Debug & Release APKs available under android/app/build/outputs/apk/"
else
  echo "=== [4/4] Building Debug APK ==="
  ./gradlew assembleDebug
  APK_PATH="$ROOT_DIR/android/app/build/outputs/apk/debug/app-debug.apk"
  if [[ -f "$APK_PATH" ]]; then
    echo "SUCCESS: Debug APK built at: $APK_PATH"
  else
    echo "WARNING: Gradle finished; inspect android/app/build/outputs/apk/debug/"
  fi
fi
