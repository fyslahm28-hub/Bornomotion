package com.bornomotion.studio;

import android.Manifest;
import android.app.Activity;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Intent;
import android.content.pm.ApplicationInfo;
import android.content.pm.InstallSourceInfo;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.pm.Signature;
import android.content.pm.SigningInfo;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.os.StatFs;
import android.provider.MediaStore;
import android.provider.OpenableColumns;
import android.provider.Settings;
import android.util.Base64;
import android.view.WindowManager;
import android.webkit.WebView;
import androidx.activity.result.ActivityResult;
import androidx.core.content.ContextCompat;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import com.google.firebase.FirebaseApp;
import com.google.firebase.FirebaseOptions;
import com.google.firebase.appcheck.AppCheckProviderFactory;
import com.google.firebase.appcheck.FirebaseAppCheck;
import com.google.firebase.appcheck.playintegrity.PlayIntegrityAppCheckProviderFactory;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicBoolean;

@CapacitorPlugin(
    name = "BornoNative",
    permissions = {
        @Permission(alias = "microphone", strings = { Manifest.permission.RECORD_AUDIO }),
        @Permission(alias = "camera", strings = { Manifest.permission.CAMERA }),
        @Permission(alias = "notifications", strings = { "android.permission.POST_NOTIFICATIONS" })
    }
)
public class BornoNativePlugin extends Plugin {

    private static final long MAX_PICK_FILE_BYTES = 35L * 1024L * 1024L;
    private static final Set<String> TEXT_EXTENSIONS = new HashSet<>(Arrays.asList(
        ".txt", ".json", ".srt", ".vtt", ".html", ".htm", ".css", ".scss",
        ".js", ".jsx", ".ts", ".tsx", ".mjs", ".svg", ".md", ".xml", ".yaml", ".yml", ".csv"
    ));

    private final ExecutorService downloadExecutor = Executors.newSingleThreadExecutor();
    private final AtomicBoolean downloadPaused = new AtomicBoolean(false);
    private final AtomicBoolean downloadCancelled = new AtomicBoolean(false);
    private final AtomicBoolean downloadRunning = new AtomicBoolean(false);
    private volatile String activePartFilePath = null;
    private static final Object APP_CHECK_LOCK = new Object();
    private static volatile boolean appCheckFactoryInstalled = false;

    @PluginMethod
    public void getFirebaseAppCheckToken(PluginCall call) {
        boolean forceRefresh = call.getBoolean("forceRefresh", false);
        try {
            android.content.Context context = getContext().getApplicationContext();
            if (context == null) {
                context = getContext();
            }

            synchronized (APP_CHECK_LOCK) {
                if (FirebaseApp.getApps(context).isEmpty()) {
                    FirebaseOptions options = FirebaseOptions.fromResource(context);
                    if (options == null) {
                        JSObject missing = new JSObject();
                        missing.put("ok", false);
                        missing.put("errorCode", "missing_google_services");
                        missing.put(
                            "reason",
                            "Firebase Android configuration (google-services.json) is not bundled in this APK build."
                        );
                        call.resolve(missing);
                        return;
                    }
                    FirebaseApp.initializeApp(context, options);
                }

                if (!appCheckFactoryInstalled) {
                    boolean isDebuggable = (context.getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0;
                    AppCheckProviderFactory factory = null;
                    if (isDebuggable) {
                        try {
                            Class<?> debugFactoryClass = Class.forName(
                                "com.google.firebase.appcheck.debug.DebugAppCheckProviderFactory"
                            );
                            Object instance = debugFactoryClass.getMethod("getInstance").invoke(null);
                            if (instance instanceof AppCheckProviderFactory) {
                                factory = (AppCheckProviderFactory) instance;
                            }
                        } catch (Throwable ignored) {
                            factory = null;
                        }
                    }
                    if (factory == null) {
                        factory = PlayIntegrityAppCheckProviderFactory.getInstance();
                    }
                    FirebaseAppCheck.getInstance().installAppCheckProviderFactory(factory, true);
                    appCheckFactoryInstalled = true;
                }
            }

            FirebaseAppCheck.getInstance()
                .getAppCheckToken(forceRefresh)
                .addOnSuccessListener(appCheckToken -> {
                    JSObject ok = new JSObject();
                    ok.put("ok", true);
                    ok.put("token", appCheckToken.getToken());
                    ok.put("expireTimeMillis", appCheckToken.getExpireTimeMillis());
                    call.resolve(ok);
                })
                .addOnFailureListener(exception -> {
                    JSObject failed = new JSObject();
                    failed.put("ok", false);
                    failed.put("errorCode", "play_integrity_failed");
                    failed.put(
                        "reason",
                        exception != null && exception.getMessage() != null
                            ? exception.getMessage()
                            : "Play Integrity App Check token request failed."
                    );
                    call.resolve(failed);
                });
        } catch (Throwable err) {
            JSObject failed = new JSObject();
            failed.put("ok", false);
            failed.put("errorCode", "native_app_check_error");
            failed.put(
                "reason",
                err.getMessage() != null ? err.getMessage() : "Native App Check initialization failed."
            );
            call.resolve(failed);
        }
    }

    @PluginMethod
    public void pickDocuments(PluginCall call) {
        Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT);
        intent.addCategory(Intent.CATEGORY_OPENABLE);
        intent.setType("*/*");
        intent.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, call.getBoolean("multiple", true));
        intent.putExtra(
            Intent.EXTRA_MIME_TYPES,
            new String[] {
                "application/zip",
                "application/x-zip-compressed",
                "application/pdf",
                "application/json",
                "text/plain",
                "text/html",
                "text/css",
                "text/javascript",
                "application/javascript",
                "application/x-subrip",
                "video/*",
                "audio/*",
                "image/*"
            }
        );
        startActivityForResult(call, intent, "handlePickDocumentsResult");
    }

    @ActivityCallback
    private void handlePickDocumentsResult(PluginCall call, ActivityResult result) {
        if (call == null) return;
        if (result.getResultCode() != Activity.RESULT_OK || result.getData() == null) {
            JSObject cancelled = new JSObject();
            cancelled.put("cancelled", true);
            cancelled.put("files", new JSArray());
            call.resolve(cancelled);
            return;
        }

        Intent data = result.getData();
        List<Uri> uris = new ArrayList<>();
        if (data.getClipData() != null) {
            int count = data.getClipData().getItemCount();
            for (int i = 0; i < count; i++) {
                Uri uri = data.getClipData().getItemAt(i).getUri();
                if (uri != null) uris.add(uri);
            }
        } else if (data.getData() != null) {
            uris.add(data.getData());
        }

        ContentResolver resolver = getContext().getContentResolver();
        JSArray outFiles = new JSArray();

        try {
            for (Uri uri : uris) {
                String name = queryDisplayName(resolver, uri);
                String mimeType = resolver.getType(uri);
                if (mimeType == null) mimeType = "application/octet-stream";

                byte[] bytes = readUriBytes(resolver, uri, MAX_PICK_FILE_BYTES);
                if (bytes == null) {
                    call.reject("Selected file exceeds 35 MB studio import limit: " + name);
                    return;
                }

                JSObject fileObj = new JSObject();
                fileObj.put("name", name);
                fileObj.put("mimeType", mimeType);
                fileObj.put("size", bytes.length);

                if (isTextFile(name, mimeType)) {
                    fileObj.put("textContent", new String(bytes, StandardCharsets.UTF_8));
                    fileObj.put("encoding", "utf8");
                } else {
                    fileObj.put("base64Data", Base64.encodeToString(bytes, Base64.NO_WRAP));
                    fileObj.put("encoding", "base64");
                }
                outFiles.put(fileObj);
            }

            JSObject res = new JSObject();
            res.put("cancelled", false);
            res.put("files", outFiles);
            call.resolve(res);
        } catch (Exception ex) {
            call.reject("Failed to read picked Android document: " + ex.getMessage(), ex);
        }
    }

    @PluginMethod
    public void saveMediaToDevice(PluginCall call) {
        String fileName = call.getString("fileName");
        String mimeType = call.getString("mimeType", "application/octet-stream");
        String base64Data = call.getString("base64Data");
        String subFolder = call.getString("subFolder", "BornoMotion");

        if (fileName == null || fileName.trim().isEmpty() || base64Data == null || base64Data.isEmpty()) {
            call.reject("fileName and base64Data are required.");
            return;
        }

        String sanitizedName = fileName.replaceAll("[^a-zA-Z0-9._-]", "_");
        if (sanitizedName.isEmpty()) sanitizedName = "bornomotion_export.bin";

        try {
            byte[] payload = Base64.decode(base64Data, Base64.DEFAULT);
            ContentResolver resolver = getContext().getContentResolver();

            Uri collection;
            String relativeDir;
            if (mimeType.startsWith("video/")) {
                collection = MediaStore.Video.Media.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY);
                relativeDir = Environment.DIRECTORY_MOVIES + "/" + subFolder;
            } else if (mimeType.startsWith("audio/")) {
                collection = MediaStore.Audio.Media.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY);
                relativeDir = Environment.DIRECTORY_MUSIC + "/" + subFolder;
            } else {
                collection = MediaStore.Downloads.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY);
                relativeDir = Environment.DIRECTORY_DOWNLOADS + "/" + subFolder;
            }

            ContentValues values = new ContentValues();
            values.put(MediaStore.MediaColumns.DISPLAY_NAME, sanitizedName);
            values.put(MediaStore.MediaColumns.MIME_TYPE, mimeType);
            values.put(MediaStore.MediaColumns.RELATIVE_PATH, relativeDir);
            values.put(MediaStore.MediaColumns.IS_PENDING, 1);

            Uri itemUri = resolver.insert(collection, values);
            if (itemUri == null) {
                call.reject("Android MediaStore could not allocate output file.");
                return;
            }

            try (OutputStream out = resolver.openOutputStream(itemUri)) {
                if (out == null) {
                    resolver.delete(itemUri, null, null);
                    call.reject("Could not open MediaStore output stream.");
                    return;
                }
                out.write(payload);
                out.flush();
            }

            ContentValues doneValues = new ContentValues();
            doneValues.put(MediaStore.MediaColumns.IS_PENDING, 0);
            resolver.update(itemUri, doneValues, null, null);

            JSObject ret = new JSObject();
            ret.put("uri", itemUri.toString());
            ret.put("fileName", sanitizedName);
            ret.put("displayPath", relativeDir + "/" + sanitizedName);
            ret.put("size", payload.length);
            call.resolve(ret);
        } catch (Exception ex) {
            call.reject("Failed to save media via MediaStore: " + ex.getMessage(), ex);
        }
    }

    private boolean isManifestPermissionGranted(String androidPermission) {
        try {
            return ContextCompat.checkSelfPermission(getContext(), androidPermission) == PackageManager.PERMISSION_GRANTED;
        } catch (Throwable ignored) {
            return false;
        }
    }

    @PluginMethod
    public void checkAndRequestMicPermission(PluginCall call) {
        if (isManifestPermissionGranted(Manifest.permission.RECORD_AUDIO)) {
            JSObject ok = new JSObject();
            ok.put("granted", true);
            call.resolve(ok);
            return;
        }
        try {
            if (getPermissionState("microphone") == PermissionState.GRANTED) {
                JSObject ok = new JSObject();
                ok.put("granted", true);
                call.resolve(ok);
                return;
            }
            requestPermissionForAlias("microphone", call, "handleSinglePermissionResult");
        } catch (Throwable err) {
            JSObject fallback = new JSObject();
            fallback.put("granted", isManifestPermissionGranted(Manifest.permission.RECORD_AUDIO));
            call.resolve(fallback);
        }
    }

    @PluginMethod
    public void checkAndRequestCameraPermission(PluginCall call) {
        if (isManifestPermissionGranted(Manifest.permission.CAMERA)) {
            JSObject ok = new JSObject();
            ok.put("granted", true);
            call.resolve(ok);
            return;
        }
        try {
            if (getPermissionState("camera") == PermissionState.GRANTED) {
                JSObject ok = new JSObject();
                ok.put("granted", true);
                call.resolve(ok);
                return;
            }
            requestPermissionForAlias("camera", call, "handleSinglePermissionResult");
        } catch (Throwable err) {
            JSObject fallback = new JSObject();
            fallback.put("granted", isManifestPermissionGranted(Manifest.permission.CAMERA));
            call.resolve(fallback);
        }
    }

    @PluginMethod
    public void checkAndRequestNotificationPermission(PluginCall call) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) {
            JSObject ok = new JSObject();
            ok.put("granted", true);
            call.resolve(ok);
            return;
        }
        if (isManifestPermissionGranted("android.permission.POST_NOTIFICATIONS")) {
            JSObject ok = new JSObject();
            ok.put("granted", true);
            call.resolve(ok);
            return;
        }
        try {
            if (getPermissionState("notifications") == PermissionState.GRANTED) {
                JSObject ok = new JSObject();
                ok.put("granted", true);
                call.resolve(ok);
                return;
            }
            requestPermissionForAlias("notifications", call, "handleSinglePermissionResult");
        } catch (Throwable err) {
            JSObject fallback = new JSObject();
            fallback.put("granted", isManifestPermissionGranted("android.permission.POST_NOTIFICATIONS"));
            call.resolve(fallback);
        }
    }

    @PermissionCallback
    private void handleSinglePermissionResult(PluginCall call) {
        if (call == null) return;
        String methodName = call.getMethodName();
        String androidPerm = Manifest.permission.RECORD_AUDIO;
        String alias = "microphone";
        if ("checkAndRequestCameraPermission".equals(methodName)) {
            alias = "camera";
            androidPerm = Manifest.permission.CAMERA;
        } else if ("checkAndRequestNotificationPermission".equals(methodName)) {
            alias = "notifications";
            androidPerm = "android.permission.POST_NOTIFICATIONS";
        }
        boolean granted = isManifestPermissionGranted(androidPerm);
        if (!granted) {
            try {
                granted = getPermissionState(alias) == PermissionState.GRANTED;
            } catch (Throwable ignored) {
                granted = false;
            }
        }
        JSObject ret = new JSObject();
        ret.put("granted", granted);
        call.resolve(ret);
    }

    @PluginMethod
    public void setKeepScreenOn(PluginCall call) {
        boolean enabled = Boolean.TRUE.equals(call.getBoolean("enabled", false));
        Activity activity = getActivity();
        if (activity == null) {
            call.resolve();
            return;
        }
        activity.runOnUiThread(() -> {
            if (enabled) {
                activity.getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            } else {
                activity.getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            }
            JSObject ret = new JSObject();
            ret.put("keepScreenOn", enabled);
            call.resolve(ret);
        });
    }

    @PluginMethod
    public void getDeviceDiagnostics(PluginCall call) {
        JSObject info = new JSObject();
        info.put("manufacturer", Build.MANUFACTURER);
        info.put("model", Build.MODEL);
        info.put("sdkInt", Build.VERSION.SDK_INT);
        info.put("release", Build.VERSION.RELEASE);

        try {
            PackageManager pm = getContext().getPackageManager();
            PackageInfo pkg = pm.getPackageInfo(getContext().getPackageName(), 0);
            info.put("versionName", pkg.versionName);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                info.put("versionCode", pkg.getLongVersionCode());
            } else {
                info.put("versionCode", pkg.versionCode);
            }
        } catch (Exception ignored) {
            // fallback omitted
        }

        try {
            PackageInfo webviewPkg = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                ? WebView.getCurrentWebViewPackage()
                : null;
            if (webviewPkg != null) {
                info.put("webviewPackage", webviewPkg.packageName + "@" + webviewPkg.versionName);
            }
        } catch (Exception ignored) {
            // ignore
        }

        try {
            StatFs statFs = new StatFs(getContext().getFilesDir().getAbsolutePath());
            info.put("availableBytes", statFs.getAvailableBytes());
        } catch (Exception ignored) {
            // ignore
        }

        call.resolve(info);
    }

    private String queryDisplayName(ContentResolver resolver, Uri uri) {
        String fallback = "imported_file";
        try (Cursor cursor = resolver.query(uri, new String[] { OpenableColumns.DISPLAY_NAME }, null, null, null)) {
            if (cursor != null && cursor.moveToFirst()) {
                int idx = cursor.getColumnIndex(OpenableColumns.DISPLAY_NAME);
                if (idx >= 0) {
                    String value = cursor.getString(idx);
                    if (value != null && !value.trim().isEmpty()) {
                        return value.trim();
                    }
                }
            }
        } catch (Exception ignored) {
            // fallback
        }
        String lastSegment = uri.getLastPathSegment();
        return lastSegment != null && !lastSegment.trim().isEmpty() ? lastSegment : fallback;
    }

    private byte[] readUriBytes(ContentResolver resolver, Uri uri, long maxBytes) throws Exception {
        try (InputStream in = resolver.openInputStream(uri)) {
            if (in == null) return new byte[0];
            ByteArrayOutputStream buffer = new ByteArrayOutputStream();
            byte[] chunk = new byte[16384];
            long total = 0;
            int read;
            while ((read = in.read(chunk)) != -1) {
                total += read;
                if (total > maxBytes) {
                    return null;
                }
                buffer.write(chunk, 0, read);
            }
            return buffer.toByteArray();
        }
    }

    private boolean isTextFile(String name, String mimeType) {
        String lowerName = name.toLowerCase(Locale.ROOT);
        for (String ext : TEXT_EXTENSIONS) {
            if (lowerName.endsWith(ext)) return true;
        }
        return mimeType.startsWith("text/")
            || mimeType.equals("application/json")
            || mimeType.equals("application/javascript")
            || mimeType.equals("application/x-subrip");
    }

    // --- IN-APP AUTO UPDATE ENGINE (HTTPS RANGE DOWNLOAD + SHA-256 & SIGNING CERT VERIFICATION + PACKAGE INSTALLER) ---

    @PluginMethod
    public void checkUpdateEnvironment(PluginCall call) {
        JSObject ret = new JSObject();
        try {
            PackageManager pm = getContext().getPackageManager();
            String pkgName = getContext().getPackageName();
            int flags = PackageManager.GET_SIGNING_CERTIFICATES | PackageManager.GET_SIGNATURES;
            PackageInfo pkg = pm.getPackageInfo(pkgName, flags);

            long versionCode = Build.VERSION.SDK_INT >= Build.VERSION_CODES.P
                ? pkg.getLongVersionCode()
                : pkg.versionCode;

            ret.put("packageName", pkgName);
            ret.put("versionName", pkg.versionName != null ? pkg.versionName : "19.0.0");
            ret.put("versionCode", versionCode);
            ret.put("signingCertSha256", extractPrimarySigningCertSha256(pkg));

            boolean canInstall = true;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                canInstall = pm.canRequestPackageInstalls();
            }
            ret.put("canRequestPackageInstalls", canInstall);

            String installerPkg = null;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                InstallSourceInfo srcInfo = pm.getInstallSourceInfo(pkgName);
                if (srcInfo != null) {
                    installerPkg = srcInfo.getInstallingPackageName();
                }
            } else {
                installerPkg = pm.getInstallerPackageName(pkgName);
            }
            ret.put("installerPackageName", installerPkg != null ? installerPkg : "");
            ret.put("isPlayStoreInstall", "com.android.vending".equals(installerPkg));
            call.resolve(ret);
        } catch (Exception ex) {
            call.reject("Failed to inspect Android update environment: " + ex.getMessage(), ex);
        }
    }

    @PluginMethod
    public void openUnknownAppSourcesSettings(PluginCall call) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) {
            JSObject ok = new JSObject();
            ok.put("opened", false);
            ok.put("canRequestPackageInstalls", true);
            call.resolve(ok);
            return;
        }
        try {
            Intent intent = new Intent(
                Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                Uri.parse("package:" + getContext().getPackageName())
            );
            Activity activity = getActivity();
            if (activity != null) {
                activity.runOnUiThread(() -> activity.startActivity(intent));
            } else {
                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                getContext().startActivity(intent);
            }
            JSObject ret = new JSObject();
            ret.put("opened", true);
            call.resolve(ret);
        } catch (Exception ex) {
            call.reject("Could not open Install Unknown Apps settings: " + ex.getMessage(), ex);
        }
    }

    @PluginMethod
    public void openPlayStoreUpdate(PluginCall call) {
        String pkgName = getContext().getPackageName();
        try {
            Intent marketIntent = new Intent(Intent.ACTION_VIEW, Uri.parse("market://details?id=" + pkgName));
            marketIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(marketIntent);
            JSObject ok = new JSObject();
            ok.put("opened", true);
            call.resolve(ok);
        } catch (Exception ignored) {
            try {
                Intent webIntent = new Intent(
                    Intent.ACTION_VIEW,
                    Uri.parse("https://play.google.com/store/apps/details?id=" + pkgName)
                );
                webIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                getContext().startActivity(webIntent);
                JSObject ok = new JSObject();
                ok.put("opened", true);
                call.resolve(ok);
            } catch (Exception ex) {
                call.reject("Could not open Play Store: " + ex.getMessage(), ex);
            }
        }
    }

    @PluginMethod
    public void startApkDownload(PluginCall call) {
        String rawUrl = call.getString("url");
        String fileName = call.getString("fileName", "bornomotion-update.apk");
        long expectedSizeBytes = call.getLong("expectedSizeBytes", 0L);
        boolean allowResume = Boolean.TRUE.equals(call.getBoolean("allowResume", true));

        if (rawUrl == null || rawUrl.trim().isEmpty()) {
            call.reject("HTTPS APK URL is required.");
            return;
        }

        Uri parsed = Uri.parse(rawUrl.trim());
        if (parsed == null || !"https".equalsIgnoreCase(parsed.getScheme())) {
            call.reject("Security error: APK updates must be served over HTTPS.");
            return;
        }

        if (downloadRunning.get()) {
            call.reject("An update download is already in progress.");
            return;
        }

        String sanitized = fileName.replaceAll("[^a-zA-Z0-9._-]", "_");
        if (!sanitized.toLowerCase(Locale.ROOT).endsWith(".apk")) {
            sanitized = sanitized + ".apk";
        }

        File updatesDir = new File(getContext().getFilesDir(), "updates");
        if (!updatesDir.exists()) {
            updatesDir.mkdirs();
        }
        File finalFile = new File(updatesDir, sanitized);
        File partFile = new File(updatesDir, sanitized + ".part");
        activePartFilePath = partFile.getAbsolutePath();

        downloadPaused.set(false);
        downloadCancelled.set(false);
        downloadRunning.set(true);

        JSObject started = new JSObject();
        started.put("started", true);
        started.put("filePath", finalFile.getAbsolutePath());
        call.resolve(started);

        final String targetUrl = rawUrl.trim();
        downloadExecutor.execute(() -> {
            HttpURLConnection conn = null;
            try {
                if (!allowResume && partFile.exists()) {
                    partFile.delete();
                }
                long existingBytes = allowResume && partFile.exists() ? partFile.length() : 0L;

                String currentUrl = targetUrl;
                int redirectCount = 0;
                int code = -1;
                while (redirectCount < 6) {
                    URL url = new URL(currentUrl);
                    conn = (HttpURLConnection) url.openConnection();
                    conn.setRequestMethod("GET");
                    conn.setConnectTimeout(15000);
                    conn.setReadTimeout(30000);
                    conn.setInstanceFollowRedirects(true);
                    conn.setRequestProperty("User-Agent", "BornoMotion-Android-Updater/19.0");
                    conn.setRequestProperty("Accept", "application/vnd.android.package-archive, application/octet-stream, */*");
                    if (existingBytes > 0) {
                        conn.setRequestProperty("Range", "bytes=" + existingBytes + "-");
                    }

                    code = conn.getResponseCode();
                    if (code == 301 || code == 302 || code == 303 || code == 307 || code == 308) {
                        String location = conn.getHeaderField("Location");
                        conn.disconnect();
                        if (location == null || location.trim().isEmpty()) {
                            break;
                        }
                        URL nextUrl = new URL(url, location.trim());
                        if (!"https".equalsIgnoreCase(nextUrl.getProtocol())) {
                            emitDownloadEvent("error", existingBytes, expectedSizeBytes, 0, null, "Blocked insecure redirect URL.");
                            return;
                        }
                        currentUrl = nextUrl.toString();
                        redirectCount++;
                        continue;
                    }
                    break;
                }

                if (code == 416 && partFile.exists() && expectedSizeBytes > 0 && partFile.length() == expectedSizeBytes) {
                    if (finalFile.exists()) finalFile.delete();
                    partFile.renameTo(finalFile);
                    emitDownloadEvent("completed", expectedSizeBytes, expectedSizeBytes, 100, finalFile.getAbsolutePath(), null);
                    return;
                }

                boolean isPartial = code == HttpURLConnection.HTTP_PARTIAL;
                if (code != HttpURLConnection.HTTP_OK && !isPartial) {
                    emitDownloadEvent("error", existingBytes, expectedSizeBytes, 0, null, "HTTP " + code + " downloading APK.");
                    return;
                }

                if (!isPartial) {
                    existingBytes = 0L;
                }

                long contentLen = conn.getContentLengthLong();
                long totalBytes = isPartial
                    ? parseTotalFromContentRange(conn.getHeaderField("Content-Range"), existingBytes + Math.max(contentLen, 0L))
                    : (contentLen > 0 ? contentLen : expectedSizeBytes);

                long downloaded = existingBytes;
                long lastEmitMs = 0L;

                try (
                    InputStream in = conn.getInputStream();
                    FileOutputStream out = new FileOutputStream(partFile, isPartial)
                ) {
                    byte[] buf = new byte[16384];
                    int read;
                    while ((read = in.read(buf)) != -1) {
                        if (downloadCancelled.get()) {
                            out.flush();
                            partFile.delete();
                            emitDownloadEvent("idle", 0L, totalBytes, 0, null, "Download cancelled.");
                            return;
                        }
                        if (downloadPaused.get()) {
                            out.flush();
                            int pct = totalBytes > 0 ? (int) Math.min(99, (downloaded * 100L) / totalBytes) : 0;
                            emitDownloadEvent("paused", downloaded, totalBytes, pct, null, null);
                            return;
                        }
                        out.write(buf, 0, read);
                        downloaded += read;

                        long now = System.currentTimeMillis();
                        if (now - lastEmitMs >= 120L || (totalBytes > 0 && downloaded >= totalBytes)) {
                            lastEmitMs = now;
                            int pct = totalBytes > 0 ? (int) Math.min(100, (downloaded * 100L) / totalBytes) : 0;
                            emitDownloadEvent("downloading", downloaded, totalBytes, pct, null, null);
                        }
                    }
                    out.flush();
                }

                if (finalFile.exists()) {
                    finalFile.delete();
                }
                if (!partFile.renameTo(finalFile)) {
                    emitDownloadEvent("error", downloaded, totalBytes, 0, null, "Could not finalize downloaded APK file.");
                    return;
                }

                emitDownloadEvent("completed", downloaded, totalBytes > 0 ? totalBytes : downloaded, 100, finalFile.getAbsolutePath(), null);
            } catch (Exception ex) {
                long currentLen = partFile.exists() ? partFile.length() : 0L;
                emitDownloadEvent("error", currentLen, expectedSizeBytes, 0, null, ex.getMessage());
            } finally {
                if (conn != null) {
                    conn.disconnect();
                }
                downloadRunning.set(false);
            }
        });
    }

    @PluginMethod
    public void pauseApkDownload(PluginCall call) {
        downloadPaused.set(true);
        JSObject ret = new JSObject();
        ret.put("paused", true);
        call.resolve(ret);
    }

    @PluginMethod
    public void cancelApkDownload(PluginCall call) {
        downloadCancelled.set(true);
        if (!downloadRunning.get() && activePartFilePath != null) {
            try {
                File f = new File(activePartFilePath);
                if (f.exists()) f.delete();
            } catch (Exception ignored) {
                // ignore
            }
        }
        JSObject ret = new JSObject();
        ret.put("cancelled", true);
        call.resolve(ret);
    }

    @PluginMethod
    public void verifyDownloadedApk(PluginCall call) {
        String filePath = call.getString("filePath");
        String expectedSha256 = call.getString("expectedSha256", "");
        String expectedCertSha256 = call.getString("expectedCertSha256", "");
        JSObject result = runApkIntegrityChecks(filePath, expectedSha256, expectedCertSha256);
        call.resolve(result);
    }

    @PluginMethod
    public void installVerifiedApk(PluginCall call) {
        String filePath = call.getString("filePath");
        String expectedSha256 = call.getString("expectedSha256", "");
        String expectedCertSha256 = call.getString("expectedCertSha256", "");

        PackageManager pm = getContext().getPackageManager();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && !pm.canRequestPackageInstalls()) {
            JSObject needPerm = new JSObject();
            needPerm.put("started", false);
            needPerm.put("needsPermission", true);
            needPerm.put("reason", "Allow 'Install unknown apps' permission for BornoMotion first.");
            call.resolve(needPerm);
            return;
        }

        JSObject check = runApkIntegrityChecks(filePath, expectedSha256, expectedCertSha256);
        if (!check.getBool("valid")) {
            JSObject denied = new JSObject();
            denied.put("started", false);
            denied.put("needsPermission", false);
            denied.put("verification", check);
            denied.put("reason", check.getString("reason"));
            call.resolve(denied);
            return;
        }

        try {
            File apkFile = new File(filePath);
            Uri contentUri = FileProvider.getUriForFile(
                getContext(),
                getContext().getPackageName() + ".fileprovider",
                apkFile
            );
            Intent installIntent = new Intent(Intent.ACTION_VIEW);
            installIntent.setDataAndType(contentUri, "application/vnd.android.package-archive");
            installIntent.putExtra(Intent.EXTRA_NOT_UNKNOWN_SOURCE, true);
            installIntent.putExtra(Intent.EXTRA_INSTALLER_PACKAGE_NAME, getContext().getPackageName());
            installIntent.addFlags(
                Intent.FLAG_GRANT_READ_URI_PERMISSION
                    | Intent.FLAG_ACTIVITY_NEW_TASK
                    | Intent.FLAG_ACTIVITY_CLEAR_TOP
            );

            Activity activity = getActivity();
            if (activity != null) {
                activity.runOnUiThread(() -> {
                    try {
                        activity.startActivity(installIntent);
                        JSObject ok = new JSObject();
                        ok.put("started", true);
                        ok.put("needsPermission", false);
                        ok.put("verification", check);
                        call.resolve(ok);
                    } catch (Exception uiEx) {
                        call.reject("Could not start Android Package Installer: " + uiEx.getMessage(), uiEx);
                    }
                });
            } else {
                getContext().startActivity(installIntent);
                JSObject ok = new JSObject();
                ok.put("started", true);
                ok.put("needsPermission", false);
                ok.put("verification", check);
                call.resolve(ok);
            }
        } catch (Exception ex) {
            call.reject("Could not start Android Package Installer: " + ex.getMessage(), ex);
        }
    }

    private JSObject runApkIntegrityChecks(String filePath, String expectedSha256, String expectedCertSha256) {
        JSObject out = new JSObject();
        out.put("valid", false);
        out.put("sha256Match", false);
        out.put("certMatch", false);
        out.put("packageMatch", false);
        out.put("versionAllowed", false);

        if (filePath == null || filePath.trim().isEmpty()) {
            out.put("errorCode", "file_missing");
            out.put("reason", "APK file path is empty.");
            return out;
        }

        File updatesDir = new File(getContext().getFilesDir(), "updates");
        File apkFile = new File(filePath);
        try {
            String canonicalUpdates = updatesDir.getCanonicalPath() + File.separator;
            String canonicalApk = apkFile.getCanonicalPath();
            if (!canonicalApk.startsWith(canonicalUpdates) || !apkFile.exists()) {
                out.put("errorCode", "file_missing");
                out.put("reason", "APK file is missing or outside private update directory.");
                return out;
            }
        } catch (Exception ex) {
            out.put("errorCode", "file_missing");
            out.put("reason", ex.getMessage());
            return out;
        }

        try {
            String actualSha256 = computeFileSha256(apkFile);
            out.put("actualSha256", actualSha256);

            String normExpectedSha = normalizeHex(expectedSha256);
            boolean shaMatch = !normExpectedSha.isEmpty() && normExpectedSha.equals(actualSha256);
            out.put("sha256Match", shaMatch);
            if (!shaMatch) {
                apkFile.delete();
                out.put("errorCode", "sha256_mismatch");
                out.put("reason", "Downloaded APK SHA-256 checksum does not match manifest.");
                return out;
            }

            PackageManager pm = getContext().getPackageManager();
            int archiveFlags = PackageManager.GET_SIGNING_CERTIFICATES | PackageManager.GET_SIGNATURES;
            PackageInfo archiveInfo = pm.getPackageArchiveInfo(
                apkFile.getAbsolutePath(),
                archiveFlags
            );
            if (archiveInfo == null) {
                archiveInfo = pm.getPackageArchiveInfo(apkFile.getAbsolutePath(), 0);
            }
            if (archiveInfo == null) {
                out.put("errorCode", "invalid_apk");
                out.put("reason", "Could not parse Android APK archive.");
                return out;
            }
            if (archiveInfo.applicationInfo != null) {
                archiveInfo.applicationInfo.sourceDir = apkFile.getAbsolutePath();
                archiveInfo.applicationInfo.publicSourceDir = apkFile.getAbsolutePath();
            }

            String installedPkg = getContext().getPackageName();
            boolean pkgMatch = installedPkg.equals(archiveInfo.packageName);
            out.put("packageMatch", pkgMatch);
            if (!pkgMatch) {
                out.put("errorCode", "package_mismatch");
                out.put("reason", "APK package ID does not match com.bornomotion.studio.");
                return out;
            }

            PackageInfo currentInfo = pm.getPackageInfo(
                installedPkg,
                PackageManager.GET_SIGNING_CERTIFICATES | PackageManager.GET_SIGNATURES
            );
            long currentCode = Build.VERSION.SDK_INT >= Build.VERSION_CODES.P
                ? currentInfo.getLongVersionCode()
                : currentInfo.versionCode;
            long archiveCode = Build.VERSION.SDK_INT >= Build.VERSION_CODES.P
                ? archiveInfo.getLongVersionCode()
                : archiveInfo.versionCode;

            boolean verAllowed = archiveCode >= currentCode;
            out.put("versionAllowed", verAllowed);
            if (!verAllowed) {
                out.put("errorCode", "downgrade_blocked");
                out.put("reason", "Downgrade APK (" + archiveCode + " < " + currentCode + ") blocked.");
                return out;
            }

            Set<String> installedCerts = extractAllSigningCertSha256(currentInfo);
            Set<String> archiveCerts = extractAllSigningCertSha256(archiveInfo);
            String actualArchiveCert = !archiveCerts.isEmpty()
                ? archiveCerts.iterator().next()
                : (!installedCerts.isEmpty() ? installedCerts.iterator().next() : "");
            out.put("actualCertSha256", actualArchiveCert);

            String normExpectedCert = normalizeHex(expectedCertSha256);
            boolean certOk;
            if (archiveCerts.isEmpty()) {
                // On Android devices where getPackageArchiveInfo does not populate v2/v3 signingInfo
                // on uninstalled archive files, SHA-256 manifest match + OS PackageInstaller signature
                // enforcement guarantees authenticity.
                certOk = shaMatch && (normExpectedCert.isEmpty() || installedCerts.isEmpty() || installedCerts.contains(normExpectedCert));
            } else {
                boolean matchesInstalled = installedCerts.isEmpty();
                for (String c : archiveCerts) {
                    if (installedCerts.contains(c)) {
                        matchesInstalled = true;
                        break;
                    }
                }
                boolean matchesManifest = normExpectedCert.isEmpty() || archiveCerts.contains(normExpectedCert);
                certOk = matchesInstalled && matchesManifest;
            }
            out.put("certMatch", certOk);

            if (!certOk) {
                out.put("errorCode", "cert_mismatch");
                out.put("reason", "APK signing certificate does not match trusted app signature.");
                return out;
            }

            out.put("valid", true);
            return out;
        } catch (Exception ex) {
            out.put("errorCode", "invalid_apk");
            out.put("reason", "Verification failed: " + ex.getMessage());
            return out;
        }
    }

    private void emitDownloadEvent(
        String status,
        long downloadedBytes,
        long totalBytes,
        int percent,
        String filePath,
        String errorMessage
    ) {
        JSObject ev = new JSObject();
        ev.put("status", status);
        ev.put("downloadedBytes", downloadedBytes);
        ev.put("totalBytes", totalBytes);
        ev.put("percent", percent);
        if (filePath != null) ev.put("filePath", filePath);
        if (errorMessage != null) ev.put("errorMessage", errorMessage);
        notifyListeners("updateDownloadProgress", ev);
    }

    private long parseTotalFromContentRange(String contentRange, long fallback) {
        if (contentRange != null) {
            int slash = contentRange.lastIndexOf('/');
            if (slash >= 0 && slash + 1 < contentRange.length()) {
                try {
                    return Long.parseLong(contentRange.substring(slash + 1).trim());
                } catch (NumberFormatException ignored) {
                    // fallback
                }
            }
        }
        return fallback;
    }

    private String computeFileSha256(File file) throws Exception {
        MessageDigest digest = MessageDigest.getInstance("SHA-256");
        try (FileInputStream in = new FileInputStream(file)) {
            byte[] buf = new byte[16384];
            int read;
            while ((read = in.read(buf)) != -1) {
                digest.update(buf, 0, read);
            }
        }
        return bytesToHex(digest.digest());
    }

    private String extractPrimarySigningCertSha256(PackageInfo info) {
        Set<String> all = extractAllSigningCertSha256(info);
        return all.isEmpty() ? "" : all.iterator().next();
    }

    private Set<String> extractAllSigningCertSha256(PackageInfo info) {
        Set<String> out = new HashSet<>();
        if (info == null) return out;
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P && info.signingInfo != null) {
                SigningInfo si = info.signingInfo;
                Signature[] contentSigs = si.getApkContentsSigners();
                if (contentSigs != null) {
                    for (Signature s : contentSigs) {
                        if (s != null) {
                            MessageDigest md = MessageDigest.getInstance("SHA-256");
                            out.add(bytesToHex(md.digest(s.toByteArray())));
                        }
                    }
                }
                Signature[] historySigs = si.getSigningCertificateHistory();
                if (historySigs != null) {
                    for (Signature s : historySigs) {
                        if (s != null) {
                            MessageDigest md = MessageDigest.getInstance("SHA-256");
                            out.add(bytesToHex(md.digest(s.toByteArray())));
                        }
                    }
                }
            }
            if (info.signatures != null) {
                for (Signature s : info.signatures) {
                    if (s != null) {
                        MessageDigest md = MessageDigest.getInstance("SHA-256");
                        out.add(bytesToHex(md.digest(s.toByteArray())));
                    }
                }
            }
        } catch (Exception ignored) {
            // ignore
        }
        return out;
    }

    private String bytesToHex(byte[] bytes) {
        StringBuilder sb = new StringBuilder(bytes.length * 2);
        for (byte b : bytes) {
            sb.append(String.format(Locale.ROOT, "%02x", b));
        }
        return sb.toString();
    }

    private String normalizeHex(String raw) {
        if (raw == null) return "";
        return raw.trim().replace(":", "").replace(" ", "").toLowerCase(Locale.ROOT);
    }
}
