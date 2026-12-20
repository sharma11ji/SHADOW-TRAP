# Preserve @JavascriptInterface methods for SHADOW TRAP Play Update bridge
-keepclassmembers class com.shadowtrap.game.update.ShadowTrapUpdateBridge {
    @android.webkit.JavascriptInterface <methods>;
}

# Preserve Google Play Core In-App Updates & Play Games Services v2 classes
-keep class com.google.android.play.core.appupdate.** { *; }
-keep class com.google.android.play.core.install.** { *; }
-keep class com.google.android.gms.games.** { *; }
