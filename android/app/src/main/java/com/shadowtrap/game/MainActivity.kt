package com.shadowtrap.game

import android.annotation.SuppressLint
import android.os.Bundle
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import androidx.webkit.WebViewAssetLoader
import androidx.webkit.WebViewClientCompat
import com.google.android.gms.games.PlayGamesSdk
import com.shadowtrap.game.update.PlayInAppUpdateManager
import com.shadowtrap.game.update.ShadowTrapUpdateBridge
import com.shadowtrap.game.update.UpdateCheckTrigger

/**
 * Production Android host Activity for SHADOW TRAP.
 *
 * - Serves bundled Vite web assets over trusted https://appassets.androidplatform.net
 *   via WebViewAssetLoader so localStorage / IndexedDB saves remain intact across updates.
 * - Preserves Google Play Games Services v2 initialization (PlayGamesSdk.initialize).
 * - Integrates official Google Play In-App Updates (Flexible + Immediate) across
 *   startup (onCreate) and return-to-game (onResume) lifecycles.
 */
class MainActivity : AppCompatActivity() {

    private lateinit var webView: WebView
    private lateinit var updateManager: PlayInAppUpdateManager
    private lateinit var updateBridge: ShadowTrapUpdateBridge
    private var initialCheckDone = false

    private val appUpdateLauncher = registerForActivityResult(
        ActivityResultContracts.StartIntentSenderForResult()
    ) { result ->
        updateManager.onUpdateFlowActivityResult(result.resultCode)
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        // Preserve Google Play Games Services v2 automatic sign-in & achievements/leaderboards
        PlayGamesSdk.initialize(this)

        // Edge-to-edge immersive gaming window
        WindowCompat.setDecorFitsSystemWindows(window, false)
        WindowInsetsControllerCompat(window, window.decorView).apply {
            hide(WindowInsetsCompat.Type.systemBars())
            systemBarsBehavior =
                WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
        }

        val assetLoader = WebViewAssetLoader.Builder()
            .addPathHandler("/assets/", WebViewAssetLoader.AssetsPathHandler(this))
            .build()

        webView = WebView(this).apply {
            settings.javaScriptEnabled = true
            settings.domStorageEnabled = true // Preserves shadow_trap_save_v5 in localStorage
            settings.databaseEnabled = true
            settings.mediaPlaybackRequiresUserGesture = false
            settings.allowFileAccess = false
            settings.allowContentAccess = false
            settings.mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
            settings.cacheMode = WebSettings.LOAD_DEFAULT
            webViewClient = object : WebViewClientCompat() {
                override fun shouldInterceptRequest(
                    view: WebView,
                    request: WebResourceRequest,
                ): WebResourceResponse? {
                    return assetLoader.shouldInterceptRequest(request.url)
                }

                override fun shouldOverrideUrlLoading(
                    view: WebView,
                    request: WebResourceRequest,
                ): Boolean {
                    // Block navigation to untrusted external URLs or direct APK links inside game WebView
                    val url = request.url.toString()
                    return !url.startsWith("${ShadowTrapUpdateBridge.TRUSTED_ASSET_ORIGIN}/")
                }
            }
        }

        updateManager = PlayInAppUpdateManager(
            context = this,
            installedVersionName = BuildConfig.VERSION_NAME,
            installedVersionCode = BuildConfig.VERSION_CODE,
            releaseNotesProvider = { BuildConfig.RELEASE_WHATS_NEW.takeIf { it.isNotBlank() } },
            onSnapshotChanged = { snapshot ->
                if (::updateBridge.isInitialized) {
                    updateBridge.dispatchSnapshotToWeb(snapshot)
                }
            },
        )
        updateManager.attachLauncher(appUpdateLauncher)

        updateBridge = ShadowTrapUpdateBridge(
            webView = webView,
            updateManager = updateManager,
        )
        webView.addJavascriptInterface(updateBridge, ShadowTrapUpdateBridge.JS_INTERFACE_NAME)

        setContentView(webView)
        webView.loadUrl("${ShadowTrapUpdateBridge.TRUSTED_ASSET_ORIGIN}/assets/dist/index.html")

        // Automatic startup update check through Google Play In-App Updates API
        initialCheckDone = true
        updateManager.checkForUpdate(UpdateCheckTrigger.STARTUP, autoLaunchImmediate = true)
    }

    override fun onResume() {
        super.onResume()
        webView.onResume()
        // Automatic update check when returning to the game; immediately resumes interrupted
        // Immediate updates or surfaces completed background Flexible downloads.
        if (initialCheckDone) {
            updateManager.checkForUpdate(UpdateCheckTrigger.RESUME, autoLaunchImmediate = true)
        }
    }

    override fun onPause() {
        webView.onPause()
        super.onPause()
    }

    override fun onDestroy() {
        updateManager.detach()
        webView.removeJavascriptInterface(ShadowTrapUpdateBridge.JS_INTERFACE_NAME)
        webView.destroy()
        super.onDestroy()
    }
}
