# Capacitor & BCS Archive ProGuard / R8 rules
-keepattributes *Annotation*,Signature,InnerClasses,EnclosingMethod

# Keep Capacitor core, bridge, plugins, and WebView JS interfaces
-keep class com.getcapacitor.** { *; }
-keep class com.capacitorjs.** { *; }
-keep @com.getcapacitor.annotation.CapacitorPlugin class * { *; }
-keepclassmembers class * {
    @com.getcapacitor.annotation.PluginMethod <methods>;
    @com.getcapacitor.annotation.PermissionCallback <methods>;
    @com.getcapacitor.annotation.ActivityCallback <methods>;
    @android.webkit.JavascriptInterface <methods>;
}

# Keep app entrypoint
-keep class com.myprep.bcsarchive.** { *; }

# Keep AndroidX SplashScreen & WebKit classes referenced dynamically
-keep class androidx.core.splashscreen.** { *; }
-keep class androidx.webkit.** { *; }

-dontwarn com.getcapacitor.**
-dontwarn com.capacitorjs.**
