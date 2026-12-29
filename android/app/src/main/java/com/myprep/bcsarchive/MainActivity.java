package com.myprep.bcsarchive;

import android.content.Context;
import android.content.SharedPreferences;
import android.content.res.Configuration;
import android.graphics.Color;
import android.os.Bundle;
import android.view.View;
import android.view.Window;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.BridgeWebViewClient;
import java.io.File;
import java.io.IOException;
import java.io.InputStream;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(SystemBarsPlugin.class);
        registerPlugin(WebBundlePlugin.class);
        super.onCreate(savedInstanceState);

        setupOtaBundleIfAvailable();

        int nightModeFlags = getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK;
        boolean isSystemDark = nightModeFlags == Configuration.UI_MODE_NIGHT_YES;
        int initialBg = Color.parseColor(isSystemDark ? "#111318" : "#faf8f4");

        Window window = getWindow();
        if (window != null) {
            window.setStatusBarColor(initialBg);
            window.setNavigationBarColor(initialBg);
            View decorView = window.getDecorView();
            decorView.setBackgroundColor(initialBg);
            WindowInsetsControllerCompat controller =
                WindowCompat.getInsetsController(window, decorView);
            if (controller != null) {
                controller.setAppearanceLightStatusBars(!isSystemDark);
                controller.setAppearanceLightNavigationBars(!isSystemDark);
            }
        }

        View contentView = findViewById(android.R.id.content);
        if (contentView != null) {
            contentView.setBackgroundColor(initialBg);
            ViewCompat.setOnApplyWindowInsetsListener(contentView, (v, windowInsets) -> {
                Insets insets = windowInsets.getInsets(
                    WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout()
                );
                v.setPadding(insets.left, insets.top, insets.right, insets.bottom);
                return WindowInsetsCompat.CONSUMED;
            });
            ViewCompat.requestApplyInsets(contentView);
        }
    }

    private void setupOtaBundleIfAvailable() {
        SharedPreferences prefs = getSharedPreferences(WebBundlePlugin.PREFS_NAME, Context.MODE_PRIVATE);
        String activeVersion = prefs.getString(WebBundlePlugin.KEY_ACTIVE_VERSION, "");
        boolean pendingVerify = prefs.getBoolean(WebBundlePlugin.KEY_PENDING_VERIFY, false);
        File bundleRoot = new File(getFilesDir(), WebBundlePlugin.DIR_WEB_BUNDLE);
        File currentDir = new File(bundleRoot, WebBundlePlugin.DIR_CURRENT);
        File currentIndex = new File(currentDir, "index.html");

        // Boot watchdog: if previous OTA boot failed to call confirmBoot(), revert cleanly to APK assets
        if (pendingVerify) {
            prefs.edit()
                .remove(WebBundlePlugin.KEY_ACTIVE_VERSION)
                .putBoolean(WebBundlePlugin.KEY_PENDING_VERIFY, false)
                .apply();
            WebBundlePlugin.deleteRecursive(bundleRoot);
            return;
        }

        if (activeVersion != null && !activeVersion.isEmpty() && currentIndex.exists()) {
            // Serve /data/* and /images/* from built-in APK assets so OTA bundles stay ~1.2 MB
            getBridge().setWebViewClient(new BridgeWebViewClient(getBridge()) {
                @Override
                public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                    if (request != null && request.getUrl() != null) {
                        String path = request.getUrl().getPath();
                        if (path != null && (path.startsWith("/data/") || path.startsWith("/images/"))) {
                            File localOverride = new File(currentDir, path.substring(1));
                            if (!localOverride.exists()) {
                                try {
                                    InputStream is = getAssets().open("public" + path);
                                    return new WebResourceResponse(guessMimeType(path), "UTF-8", is);
                                } catch (IOException ignored) {
                                    // Fall through to default local server
                                }
                            }
                        }
                    }
                    return super.shouldInterceptRequest(view, request);
                }
            });

            prefs.edit().putBoolean(WebBundlePlugin.KEY_PENDING_VERIFY, true).apply();
            getBridge().setServerBasePath(currentDir.getAbsolutePath());
        }
    }

    private static String guessMimeType(String path) {
        String lower = path.toLowerCase();
        if (lower.endsWith(".json")) return "application/json";
        if (lower.endsWith(".png")) return "image/png";
        if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
        if (lower.endsWith(".webp")) return "image/webp";
        if (lower.endsWith(".svg")) return "image/svg+xml";
        if (lower.endsWith(".emf")) return "application/octet-stream";
        return "application/octet-stream";
    }
}
