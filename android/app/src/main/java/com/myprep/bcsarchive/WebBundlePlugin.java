package com.myprep.bcsarchive;

import android.content.Context;
import android.content.SharedPreferences;
import android.content.pm.PackageInfo;
import android.os.Build;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.BufferedInputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;
import java.util.Locale;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;

@CapacitorPlugin(name = "WebBundle")
public class WebBundlePlugin extends Plugin {

    public static final String PREFS_NAME = "bcs_ota_prefs";
    public static final String KEY_ACTIVE_VERSION = "active_bundle_version";
    public static final String KEY_PENDING_VERIFY = "pending_verify";
    public static final String DIR_WEB_BUNDLE = "web_bundle";
    public static final String DIR_CURRENT = "current";

    private final ExecutorService executor = Executors.newSingleThreadExecutor();

    private SharedPreferences getPrefs() {
        return getContext().getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
    }

    private long getNativeVersionCode() {
        try {
            PackageInfo pi = getContext().getPackageManager().getPackageInfo(getContext().getPackageName(), 0);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                return pi.getLongVersionCode();
            }
            @SuppressWarnings("deprecation")
            long code = pi.versionCode;
            return code;
        } catch (Exception e) {
            return 1L;
        }
    }

    @PluginMethod
    public void getStatus(PluginCall call) {
        SharedPreferences prefs = getPrefs();
        String activeVersion = prefs.getString(KEY_ACTIVE_VERSION, "");
        File currentIndex = new File(new File(new File(getContext().getFilesDir(), DIR_WEB_BUNDLE), DIR_CURRENT), "index.html");
        if (activeVersion != null && !activeVersion.isEmpty() && !currentIndex.exists()) {
            activeVersion = "";
        }
        JSObject ret = new JSObject();
        ret.put("activeVersion", activeVersion == null ? "" : activeVersion);
        ret.put("nativeVersion", getNativeVersionCode());
        ret.put("pendingVerify", prefs.getBoolean(KEY_PENDING_VERIFY, false));
        call.resolve(ret);
    }

    @PluginMethod
    public void confirmBoot(PluginCall call) {
        getPrefs().edit().putBoolean(KEY_PENDING_VERIFY, false).apply();
        call.resolve();
    }

    @PluginMethod
    public void applyNow(PluginCall call) {
        File currentDir = new File(new File(getContext().getFilesDir(), DIR_WEB_BUNDLE), DIR_CURRENT);
        File currentIndex = new File(currentDir, "index.html");
        if (!currentIndex.exists()) {
            call.reject("No staged OTA bundle found.");
            return;
        }
        getPrefs().edit().putBoolean(KEY_PENDING_VERIFY, true).apply();
        getActivity().runOnUiThread(() -> {
            getBridge().setServerBasePath(currentDir.getAbsolutePath());
            getBridge().reload();
            call.resolve();
        });
    }

    @PluginMethod
    public void resetToBuiltin(PluginCall call) {
        getPrefs().edit()
            .remove(KEY_ACTIVE_VERSION)
            .putBoolean(KEY_PENDING_VERIFY, false)
            .apply();
        File rootDir = new File(getContext().getFilesDir(), DIR_WEB_BUNDLE);
        deleteRecursive(rootDir);
        getActivity().runOnUiThread(() -> {
            getBridge().setServerBasePath("public");
            getBridge().reload();
            call.resolve();
        });
    }

    @PluginMethod
    public void installBundle(PluginCall call) {
        final String urlStr = call.getString("url", "");
        final String expectedSha = call.getString("sha256", "").trim().toLowerCase(Locale.US);
        final String version = call.getString("version", "").trim();

        if (urlStr == null || !urlStr.startsWith("https://")) {
            call.reject("Invalid OTA download URL.");
            return;
        }
        if (expectedSha.length() != 64 || version.isEmpty()) {
            call.reject("Invalid OTA metadata.");
            return;
        }

        executor.execute(() -> {
            File bundleRoot = new File(getContext().getFilesDir(), DIR_WEB_BUNDLE);
            File stagingZip = new File(bundleRoot, "staging.zip");
            File stagingDir = new File(bundleRoot, "staging_dir");
            File currentDir = new File(bundleRoot, DIR_CURRENT);
            File backupDir = new File(bundleRoot, "backup_dir");

            try {
                if (!bundleRoot.exists() && !bundleRoot.mkdirs()) {
                    throw new IOException("Could not create web_bundle directory.");
                }
                deleteRecursive(stagingZip);
                deleteRecursive(stagingDir);
                deleteRecursive(backupDir);

                downloadWithRedirects(urlStr, stagingZip, 30000);
                String actualSha = computeSha256(stagingZip);
                if (!expectedSha.equals(actualSha)) {
                    throw new IOException("SHA-256 mismatch for OTA bundle.");
                }

                unzipSafe(stagingZip, stagingDir);
                if (!new File(stagingDir, "index.html").exists()) {
                    throw new IOException("OTA bundle missing index.html.");
                }

                if (currentDir.exists() && !currentDir.renameTo(backupDir)) {
                    deleteRecursive(currentDir);
                }
                if (!stagingDir.renameTo(currentDir)) {
                    if (backupDir.exists()) {
                        backupDir.renameTo(currentDir);
                    }
                    throw new IOException("Failed to commit OTA bundle directory.");
                }
                deleteRecursive(backupDir);
                deleteRecursive(stagingZip);

                getPrefs().edit()
                    .putString(KEY_ACTIVE_VERSION, version)
                    .putBoolean(KEY_PENDING_VERIFY, false)
                    .apply();

                JSObject res = new JSObject();
                res.put("installed", true);
                res.put("version", version);
                call.resolve(res);
            } catch (Exception e) {
                deleteRecursive(stagingZip);
                deleteRecursive(stagingDir);
                call.reject(e.getMessage() != null ? e.getMessage() : "OTA install failed");
            }
        });
    }

    private static void downloadWithRedirects(String urlStr, File dest, int timeoutMs) throws IOException {
        String currentUrl = urlStr;
        for (int hops = 0; hops < 5; hops++) {
            HttpURLConnection conn = (HttpURLConnection) new URL(currentUrl).openConnection();
            conn.setConnectTimeout(timeoutMs);
            conn.setReadTimeout(timeoutMs);
            conn.setInstanceFollowRedirects(false);
            conn.setRequestMethod("GET");
            int code = conn.getResponseCode();
            if (code >= 300 && code < 400) {
                String loc = conn.getHeaderField("Location");
                conn.disconnect();
                if (loc == null || !loc.startsWith("https://")) {
                    throw new IOException("Unsafe redirect during OTA download.");
                }
                currentUrl = loc;
                continue;
            }
            if (code < 200 || code >= 300) {
                conn.disconnect();
                throw new IOException("HTTP " + code + " downloading OTA bundle.");
            }
            try (InputStream in = new BufferedInputStream(conn.getInputStream());
                 FileOutputStream out = new FileOutputStream(dest)) {
                byte[] buf = new byte[16384];
                int n;
                while ((n = in.read(buf)) != -1) {
                    out.write(buf, 0, n);
                }
            } finally {
                conn.disconnect();
            }
            return;
        }
        throw new IOException("Too many redirects downloading OTA bundle.");
    }

    private static String computeSha256(File file) throws Exception {
        MessageDigest md = MessageDigest.getInstance("SHA-256");
        try (InputStream in = new BufferedInputStream(new FileInputStream(file))) {
            byte[] buf = new byte[16384];
            int n;
            while ((n = in.read(buf)) != -1) {
                md.update(buf, 0, n);
            }
        }
        byte[] digest = md.digest();
        StringBuilder sb = new StringBuilder(digest.length * 2);
        for (byte b : digest) {
            sb.append(String.format(Locale.US, "%02x", b & 0xff));
        }
        return sb.toString();
    }

    private static void unzipSafe(File zipFile, File targetDir) throws IOException {
        if (!targetDir.exists() && !targetDir.mkdirs()) {
            throw new IOException("Could not create staging directory.");
        }
        String canonicalRoot = targetDir.getCanonicalPath() + File.separator;
        try (ZipInputStream zis = new ZipInputStream(new BufferedInputStream(new FileInputStream(zipFile)))) {
            ZipEntry entry;
            byte[] buf = new byte[16384];
            while ((entry = zis.getNextEntry()) != null) {
                if (entry.isDirectory()) {
                    zis.closeEntry();
                    continue;
                }
                File outFile = new File(targetDir, entry.getName());
                if (!outFile.getCanonicalPath().startsWith(canonicalRoot)) {
                    throw new IOException("Invalid zip entry path.");
                }
                File parent = outFile.getParentFile();
                if (parent != null && !parent.exists() && !parent.mkdirs()) {
                    throw new IOException("Could not create parent dir.");
                }
                try (FileOutputStream out = new FileOutputStream(outFile)) {
                    int n;
                    while ((n = zis.read(buf)) != -1) {
                        out.write(buf, 0, n);
                    }
                }
                zis.closeEntry();
            }
        }
    }

    public static void deleteRecursive(File target) {
        if (target == null || !target.exists()) return;
        if (target.isDirectory()) {
            File[] children = target.listFiles();
            if (children != null) {
                for (File c : children) {
                    deleteRecursive(c);
                }
            }
        }
        //noinspection ResultOfMethodCallIgnored
        target.delete();
    }
}
