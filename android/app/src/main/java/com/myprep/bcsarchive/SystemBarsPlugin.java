package com.myprep.bcsarchive;

import android.graphics.Color;
import android.view.View;
import android.view.Window;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "SystemBars")
public class SystemBarsPlugin extends Plugin {

    @PluginMethod
    public void setTheme(PluginCall call) {
        final boolean isDark = Boolean.TRUE.equals(call.getBoolean("dark", false));
        final int bgColor = Color.parseColor(isDark ? "#111318" : "#faf8f4");

        getActivity().runOnUiThread(() -> {
            Window window = getActivity().getWindow();
            if (window != null) {
                window.setStatusBarColor(bgColor);
                window.setNavigationBarColor(bgColor);
                View decorView = window.getDecorView();
                decorView.setBackgroundColor(bgColor);

                WindowInsetsControllerCompat controller =
                    WindowCompat.getInsetsController(window, decorView);
                if (controller != null) {
                    controller.setAppearanceLightStatusBars(!isDark);
                    controller.setAppearanceLightNavigationBars(!isDark);
                }
            }
            View contentView = getActivity().findViewById(android.R.id.content);
            if (contentView != null) {
                contentView.setBackgroundColor(bgColor);
            }
            call.resolve();
        });
    }
}
