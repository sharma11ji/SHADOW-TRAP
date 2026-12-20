package com.shadowtrap.game.update

import android.os.Handler
import android.os.Looper
import android.webkit.JavascriptInterface
import android.webkit.WebView
import org.json.JSONObject
import java.util.UUID
import java.util.concurrent.ConcurrentHashMap

/**
 * Hardened WebView <-> Native Google Play In-App Updates bridge.
 *
 * Security:
 * - Only attached to WebView loading bundled SHADOW TRAP assets from
 *   https://appassets.androidplatform.net.
 * - Verifies WebView origin before accepting or dispatching update commands.
 * - Uses JSONObject.quote(...) when pushing events to JS to prevent script injection.
 */
class ShadowTrapUpdateBridge(
    private val webView: WebView,
    private val updateManager: PlayInAppUpdateManager,
    private val allowedOrigin: String = TRUSTED_ASSET_ORIGIN,
) {
    companion object {
        const val JS_INTERFACE_NAME = "ShadowTrapAndroidUpdates"
        const val TRUSTED_ASSET_ORIGIN = "https://appassets.androidplatform.net"
        private const val SAVE_FLUSH_TIMEOUT_MS = 1800L
    }

    private val mainHandler = Handler(Looper.getMainLooper())
    private val pendingFlushCallbacks = ConcurrentHashMap<String, Runnable>()

    private fun isTrustedOrigin(): Boolean {
        val currentUrl = webView.url ?: return false
        return currentUrl.startsWith("$allowedOrigin/")
    }

    private fun runOnMainIfTrusted(block: () -> Unit) {
        mainHandler.post {
            if (isTrustedOrigin()) {
                block()
            }
        }
    }

    fun dispatchSnapshotToWeb(snapshot: PlayUpdateSnapshot) {
        val quotedPayload = JSONObject.quote(snapshot.toJsonString())
        mainHandler.post {
            if (!isTrustedOrigin()) return@post
            webView.evaluateJavascript(
                "window.__SHADOW_TRAP_ON_PLAY_UPDATE__ && window.__SHADOW_TRAP_ON_PLAY_UPDATE__($quotedPayload);",
                null,
            )
        }
    }

    /**
     * Requests the React game to flush localStorage & cloud saves before restarting to install.
     * Falls back cleanly after SAVE_FLUSH_TIMEOUT_MS so updates never hang indefinitely.
     */
    fun flushWebProgressThen(onFlushed: () -> Unit) {
        val requestId = UUID.randomUUID().toString()
        val finishOnce = Runnable {
            if (pendingFlushCallbacks.remove(requestId) != null) {
                onFlushed()
            }
        }
        pendingFlushCallbacks[requestId] = finishOnce
        mainHandler.postDelayed(finishOnce, SAVE_FLUSH_TIMEOUT_MS)

        val quotedId = JSONObject.quote(requestId)
        mainHandler.post {
            if (!isTrustedOrigin()) {
                finishOnce.run()
                return@post
            }
            webView.evaluateJavascript(
                "if (window.__SHADOW_TRAP_FLUSH_SAVE_FOR_UPDATE__) { window.__SHADOW_TRAP_FLUSH_SAVE_FOR_UPDATE__($quotedId); } else if (window.$JS_INTERFACE_NAME) { window.$JS_INTERFACE_NAME.notifyProgressFlushed($quotedId); }",
                null,
            )
        }
    }

    @JavascriptInterface
    fun getUpdateSnapshotJson(): String {
        return updateManager.getCurrentSnapshot().toJsonString()
    }

    @JavascriptInterface
    fun checkForUpdate(trigger: String?) {
        val parsed = if (trigger == "resume") UpdateCheckTrigger.RESUME else UpdateCheckTrigger.STARTUP
        runOnMainIfTrusted {
            updateManager.checkForUpdate(parsed, autoLaunchImmediate = true)
        }
    }

    @JavascriptInterface
    fun startFlexibleUpdate(): Boolean {
        var started = false
        val latch = java.util.concurrent.CountDownLatch(1)
        mainHandler.post {
            if (isTrustedOrigin()) {
                started = updateManager.startFlexibleUpdate()
            }
            latch.countDown()
        }
        try {
            latch.await(1500, java.util.concurrent.TimeUnit.MILLISECONDS)
        } catch (_: InterruptedException) {
            Thread.currentThread().interrupt()
        }
        return started
    }

    @JavascriptInterface
    fun startImmediateUpdate(): Boolean {
        var started = false
        val latch = java.util.concurrent.CountDownLatch(1)
        mainHandler.post {
            if (isTrustedOrigin()) {
                started = updateManager.startImmediateUpdate()
            }
            latch.countDown()
        }
        try {
            latch.await(1500, java.util.concurrent.TimeUnit.MILLISECONDS)
        } catch (_: InterruptedException) {
            Thread.currentThread().interrupt()
        }
        return started
    }

    @JavascriptInterface
    fun completeFlexibleInstall(): Boolean {
        runOnMainIfTrusted {
            flushWebProgressThen {
                updateManager.completeFlexibleInstall()
            }
        }
        return true
    }

    @JavascriptInterface
    fun dismissFlexibleUpdate(availableVersionCode: Int) {
        if (availableVersionCode <= 0) return
        runOnMainIfTrusted {
            updateManager.dismissFlexibleUpdate(availableVersionCode)
        }
    }

    @JavascriptInterface
    fun notifyProgressFlushed(requestId: String?) {
        if (requestId.isNullOrBlank()) return
        val callback = pendingFlushCallbacks.remove(requestId) ?: return
        mainHandler.post(callback)
    }
}
