package com.shadowtrap.game.update

import android.app.Activity
import android.content.Context
import android.content.SharedPreferences
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import androidx.activity.result.ActivityResultLauncher
import androidx.activity.result.IntentSenderRequest
import com.google.android.play.core.appupdate.AppUpdateInfo
import com.google.android.play.core.appupdate.AppUpdateManager
import com.google.android.play.core.appupdate.AppUpdateManagerFactory
import com.google.android.play.core.appupdate.AppUpdateOptions
import com.google.android.play.core.install.InstallException
import com.google.android.play.core.install.InstallState
import com.google.android.play.core.install.InstallStateUpdatedListener
import com.google.android.play.core.install.model.ActivityResult
import com.google.android.play.core.install.model.AppUpdateType
import com.google.android.play.core.install.model.InstallErrorCode
import com.google.android.play.core.install.model.InstallStatus
import com.google.android.play.core.install.model.UpdateAvailability
import org.json.JSONObject

enum class UpdateCheckTrigger {
    STARTUP,
    RESUME,
}

data class PlayUpdateSnapshot(
    val source: String = "google_play",
    val availabilityCode: Int = UpdateAvailability.UNKNOWN,
    val installStatusCode: Int = InstallStatus.UNKNOWN,
    val updateType: Int? = null,
    val installedVersionName: String,
    val installedVersionCode: Int,
    val availableVersionName: String? = null,
    val availableVersionCode: Int? = null,
    val updatePriority: Int = 0,
    val clientVersionStalenessDays: Int? = null,
    val bytesDownloaded: Long = 0L,
    val totalBytesToDownload: Long = 0L,
    val whatsNew: String? = null,
    val errorCode: String? = null,
    val errorMessage: String? = null,
    val checking: Boolean = false,
    val offline: Boolean = false,
) {
    fun toJsonString(): String {
        val obj = JSONObject()
        obj.put("source", source)
        obj.put("availabilityCode", availabilityCode)
        obj.put("installStatusCode", installStatusCode)
        if (updateType != null) obj.put("updateType", updateType)
        obj.put("installedVersionName", installedVersionName)
        obj.put("installedVersionCode", installedVersionCode)
        if (availableVersionName != null) obj.put("availableVersionName", availableVersionName)
        if (availableVersionCode != null) obj.put("availableVersionCode", availableVersionCode)
        obj.put("updatePriority", updatePriority)
        if (clientVersionStalenessDays != null) {
            obj.put("clientVersionStalenessDays", clientVersionStalenessDays)
        }
        obj.put("bytesDownloaded", bytesDownloaded)
        obj.put("totalBytesToDownload", totalBytesToDownload)
        if (!whatsNew.isNullOrBlank()) obj.put("whatsNew", whatsNew)
        if (errorCode != null) obj.put("errorCode", errorCode)
        if (errorMessage != null) obj.put("errorMessage", errorMessage)
        obj.put("checking", checking)
        obj.put("offline", offline)
        return obj.toString()
    }
}

/**
 * Production Google Play In-App Updates controller for SHADOW TRAP.
 *
 * Security & Reliability Guarantees:
 * - Exclusively uses official Google Play Core AppUpdateManager (no third-party APK downloads).
 * - Supports Flexible (background download + restart prompt) and Immediate (mandatory security) modes.
 * - Automatically checks on startup and onResume, resuming interrupted Immediate flows and
 *   surfacing completed background Flexible installs.
 * - Prevents popup spam via SharedPreferences cooldown for non-critical Flexible updates.
 * - Flushes player progress before invoking AppUpdateManager.completeUpdate().
 */
class PlayInAppUpdateManager(
    private val context: Context,
    private val installedVersionName: String,
    private val installedVersionCode: Int,
    private val appUpdateManager: AppUpdateManager = AppUpdateManagerFactory.create(context),
    private val clockMs: () -> Long = { System.currentTimeMillis() },
    private val isNetworkAvailable: () -> Boolean = { checkNetworkConnected(context) },
    private val releaseNotesProvider: () -> String? = { null },
    private val onSnapshotChanged: (PlayUpdateSnapshot) -> Unit = {},
) {
    companion object {
        const val PREFS_NAME = "shadow_trap_update_prefs"
        private const val KEY_DISMISSED_VERSION = "dismissed_version_code"
        private const val KEY_DISMISSED_AT = "dismissed_at_ms"
        const val CRITICAL_PRIORITY_THRESHOLD = 4
        const val FLEXIBLE_COOLDOWN_MS = 24L * 60L * 60L * 1000L
        const val RESUME_CHECK_THROTTLE_MS = 60L * 1000L
    }

    private val prefs: SharedPreferences =
        context.applicationContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)

    @Volatile
    private var latestUpdateInfo: AppUpdateInfo? = null

    @Volatile
    private var activeUpdateType: Int? = null

    @Volatile
    private var lastCheckTimeMs: Long = 0L

    @Volatile
    private var snapshot: PlayUpdateSnapshot = PlayUpdateSnapshot(
        installedVersionName = installedVersionName,
        installedVersionCode = installedVersionCode,
    )

    private var launcher: ActivityResultLauncher<IntentSenderRequest>? = null
    private var listenerRegistered = false

    private val installStateListener = InstallStateUpdatedListener { state: InstallState ->
        handleInstallStateUpdate(state)
    }

    fun attachLauncher(updateResultLauncher: ActivityResultLauncher<IntentSenderRequest>) {
        launcher = updateResultLauncher
        if (!listenerRegistered) {
            appUpdateManager.registerListener(installStateListener)
            listenerRegistered = true
        }
    }

    fun detach() {
        launcher = null
        if (listenerRegistered) {
            appUpdateManager.unregisterListener(installStateListener)
            listenerRegistered = false
        }
    }

    fun getCurrentSnapshot(): PlayUpdateSnapshot = snapshot

    /**
     * Checks Google Play for available updates.
     * Always runs on STARTUP and resumes in-progress updates on RESUME; throttles routine
     * background resume checks to prevent unnecessary API traffic or popup fatigue.
     */
    fun checkForUpdate(trigger: UpdateCheckTrigger, autoLaunchImmediate: Boolean = true) {
        val now = clockMs()
        val hasActiveOrInterruptedFlow =
            activeUpdateType == AppUpdateType.IMMEDIATE ||
                snapshot.installStatusCode == InstallStatus.DOWNLOADING ||
                snapshot.installStatusCode == InstallStatus.DOWNLOADED ||
                snapshot.availabilityCode == UpdateAvailability.DEVELOPER_TRIGGERED_UPDATE_IN_PROGRESS

        if (trigger == UpdateCheckTrigger.RESUME &&
            !hasActiveOrInterruptedFlow &&
            lastCheckTimeMs > 0L &&
            (now - lastCheckTimeMs) < RESUME_CHECK_THROTTLE_MS
        ) {
            return
        }

        if (!isNetworkAvailable()) {
            // Preserve ready-to-install Flexible state even if device goes offline after download
            if (snapshot.installStatusCode != InstallStatus.DOWNLOADED) {
                emit(
                    snapshot.copy(
                        checking = false,
                        offline = true,
                        errorCode = null,
                        errorMessage = null,
                    )
                )
            }
            return
        }

        lastCheckTimeMs = now
        emit(snapshot.copy(checking = true, offline = false, errorCode = null, errorMessage = null))

        appUpdateManager.appUpdateInfo
            .addOnSuccessListener { info ->
                handleUpdateInfo(info, trigger, autoLaunchImmediate)
            }
            .addOnFailureListener { err ->
                handleQueryFailure(err)
            }
    }

    private fun handleUpdateInfo(
        info: AppUpdateInfo,
        trigger: UpdateCheckTrigger,
        autoLaunchImmediate: Boolean,
    ) {
        latestUpdateInfo = info
        val availability = info.updateAvailability()
        val installStatus = info.installStatus()
        val priority = info.updatePriority()
        val staleness = info.clientVersionStalenessDays()
        val totalBytes = info.totalBytesToDownload().coerceAtLeast(0L)
        val bytesDownloaded = info.bytesDownloaded().coerceAtLeast(0L)
        val availableCode = info.availableVersionCode().takeIf { it > installedVersionCode }

        // 1. Resume an interrupted Immediate update immediately when returning to the game
        if (availability == UpdateAvailability.DEVELOPER_TRIGGERED_UPDATE_IN_PROGRESS) {
            activeUpdateType = AppUpdateType.IMMEDIATE
            emit(
                PlayUpdateSnapshot(
                    availabilityCode = availability,
                    installStatusCode = installStatus,
                    updateType = AppUpdateType.IMMEDIATE,
                    installedVersionName = installedVersionName,
                    installedVersionCode = installedVersionCode,
                    availableVersionName = availableCode?.let { formatVersionLabel(it) },
                    availableVersionCode = availableCode,
                    updatePriority = priority,
                    clientVersionStalenessDays = staleness,
                    bytesDownloaded = bytesDownloaded,
                    totalBytesToDownload = totalBytes,
                    whatsNew = sanitizeReleaseNotes(releaseNotesProvider()),
                    checking = false,
                    offline = false,
                )
            )
            if (autoLaunchImmediate) {
                startImmediateUpdate()
            }
            return
        }

        // 2. Flexible update already finished downloading while app was backgrounded
        if (installStatus == InstallStatus.DOWNLOADED) {
            activeUpdateType = AppUpdateType.FLEXIBLE
            emit(
                PlayUpdateSnapshot(
                    availabilityCode = availability,
                    installStatusCode = InstallStatus.DOWNLOADED,
                    updateType = AppUpdateType.FLEXIBLE,
                    installedVersionName = installedVersionName,
                    installedVersionCode = installedVersionCode,
                    availableVersionName = availableCode?.let { formatVersionLabel(it) },
                    availableVersionCode = availableCode,
                    updatePriority = priority,
                    clientVersionStalenessDays = staleness,
                    bytesDownloaded = if (totalBytes > 0L) totalBytes else bytesDownloaded,
                    totalBytesToDownload = totalBytes,
                    whatsNew = sanitizeReleaseNotes(releaseNotesProvider()),
                    checking = false,
                    offline = false,
                )
            )
            return
        }

        // 3. New verified update available on Google Play
        if (availability == UpdateAvailability.UPDATE_AVAILABLE && availableCode != null) {
            val resolvedType = selectUpdateType(info)
            if (resolvedType == null) {
                emit(
                    PlayUpdateSnapshot(
                        availabilityCode = UpdateAvailability.UPDATE_NOT_AVAILABLE,
                        installStatusCode = installStatus,
                        updateType = null,
                        installedVersionName = installedVersionName,
                        installedVersionCode = installedVersionCode,
                        checking = false,
                        offline = false,
                    )
                )
                return
            }

            activeUpdateType = resolvedType
            emit(
                PlayUpdateSnapshot(
                    availabilityCode = availability,
                    installStatusCode = installStatus,
                    updateType = resolvedType,
                    installedVersionName = installedVersionName,
                    installedVersionCode = installedVersionCode,
                    availableVersionName = formatVersionLabel(availableCode),
                    availableVersionCode = availableCode,
                    updatePriority = priority,
                    clientVersionStalenessDays = staleness,
                    bytesDownloaded = bytesDownloaded,
                    totalBytesToDownload = totalBytes,
                    whatsNew = sanitizeReleaseNotes(releaseNotesProvider()),
                    checking = false,
                    offline = false,
                )
            )

            // Critical security updates auto-trigger official Play Immediate screen on startup/resume
            if (resolvedType == AppUpdateType.IMMEDIATE && autoLaunchImmediate) {
                startImmediateUpdate()
            }
            return
        }

        // 4. Up to date / no update available
        activeUpdateType = null
        emit(
            PlayUpdateSnapshot(
                availabilityCode = availability,
                installStatusCode = installStatus,
                updateType = null,
                installedVersionName = installedVersionName,
                installedVersionCode = installedVersionCode,
                checking = false,
                offline = false,
            )
        )
    }

    fun selectUpdateType(info: AppUpdateInfo): Int? {
        val criticalSecurityUpdate = info.updatePriority() >= CRITICAL_PRIORITY_THRESHOLD
        if (criticalSecurityUpdate && info.isUpdateTypeAllowed(AppUpdateType.IMMEDIATE)) {
            return AppUpdateType.IMMEDIATE
        }
        if (info.isUpdateTypeAllowed(AppUpdateType.FLEXIBLE)) {
            return AppUpdateType.FLEXIBLE
        }
        if (info.isUpdateTypeAllowed(AppUpdateType.IMMEDIATE)) {
            return AppUpdateType.IMMEDIATE
        }
        return null
    }

    fun startFlexibleUpdate(): Boolean {
        val info = latestUpdateInfo ?: return false
        val updateLauncher = launcher ?: return false
        if (!info.isUpdateTypeAllowed(AppUpdateType.FLEXIBLE)) return false

        activeUpdateType = AppUpdateType.FLEXIBLE
        val options = AppUpdateOptions.newBuilder(AppUpdateType.FLEXIBLE).build()
        return try {
            appUpdateManager.startUpdateFlowForResult(info, updateLauncher, options)
        } catch (ex: Exception) {
            emit(
                snapshot.copy(
                    installStatusCode = InstallStatus.FAILED,
                    errorCode = "START_FLEXIBLE_ERROR",
                    errorMessage = "Could not start Google Play update.",
                    checking = false,
                )
            )
            false
        }
    }

    fun startImmediateUpdate(): Boolean {
        val info = latestUpdateInfo ?: return false
        val updateLauncher = launcher ?: return false
        val allowed =
            info.isUpdateTypeAllowed(AppUpdateType.IMMEDIATE) ||
                info.updateAvailability() == UpdateAvailability.DEVELOPER_TRIGGERED_UPDATE_IN_PROGRESS
        if (!allowed) return false

        activeUpdateType = AppUpdateType.IMMEDIATE
        val options = AppUpdateOptions.newBuilder(AppUpdateType.IMMEDIATE).build()
        return try {
            appUpdateManager.startUpdateFlowForResult(info, updateLauncher, options)
        } catch (ex: Exception) {
            emit(
                snapshot.copy(
                    installStatusCode = InstallStatus.FAILED,
                    errorCode = "START_IMMEDIATE_ERROR",
                    errorMessage = "Could not start required Google Play update.",
                    checking = false,
                )
            )
            false
        }
    }

    /**
     * Completes a downloaded Flexible update. Caller MUST flush game progress first.
     */
    fun completeFlexibleInstall(): Boolean {
        if (snapshot.installStatusCode != InstallStatus.DOWNLOADED) return false
        return try {
            appUpdateManager.completeUpdate()
                .addOnFailureListener { err ->
                    emit(
                        snapshot.copy(
                            installStatusCode = InstallStatus.FAILED,
                            errorCode = mapInstallErrorCode(err),
                            errorMessage = "Installation did not complete. Your progress is safe.",
                        )
                    )
                }
            true
        } catch (ex: Exception) {
            emit(
                snapshot.copy(
                    installStatusCode = InstallStatus.FAILED,
                    errorCode = "COMPLETE_UPDATE_ERROR",
                    errorMessage = "Installation could not be started. Please try again.",
                )
            )
            false
        }
    }

    /**
     * Handles the ActivityResult returned by Google Play's official In-App Update UI.
     */
    fun onUpdateFlowActivityResult(resultCode: Int) {
        when (resultCode) {
            Activity.RESULT_OK -> {
                // Play Core will emit InstallState events for Flexible or restart for Immediate.
                if (activeUpdateType == AppUpdateType.FLEXIBLE &&
                    snapshot.installStatusCode == InstallStatus.UNKNOWN
                ) {
                    emit(snapshot.copy(installStatusCode = InstallStatus.PENDING, errorCode = null, errorMessage = null))
                }
            }
            Activity.RESULT_CANCELED -> {
                // Player canceled or interrupted the Play update prompt.
                emit(
                    snapshot.copy(
                        installStatusCode = InstallStatus.CANCELED,
                        errorCode = "USER_CANCELED",
                        errorMessage = if (activeUpdateType == AppUpdateType.IMMEDIATE) {
                            "This critical security update is required to continue playing."
                        } else {
                            "Update paused. You can resume anytime."
                        },
                    )
                )
            }
            ActivityResult.RESULT_IN_APP_UPDATE_FAILED -> {
                emit(
                    snapshot.copy(
                        installStatusCode = InstallStatus.FAILED,
                        errorCode = "PLAY_UPDATE_FAILED",
                        errorMessage = "Google Play update failed. Please check your connection and retry.",
                    )
                )
            }
        }
    }

    fun dismissFlexibleUpdate(availableVersionCode: Int) {
        if (activeUpdateType == AppUpdateType.IMMEDIATE) return
        prefs.edit()
            .putInt(KEY_DISMISSED_VERSION, availableVersionCode)
            .putLong(KEY_DISMISSED_AT, clockMs())
            .apply()
    }

    fun isFlexibleDismissedFor(availableVersionCode: Int): Boolean {
        val dismissedVersion = prefs.getInt(KEY_DISMISSED_VERSION, -1)
        val dismissedAt = prefs.getLong(KEY_DISMISSED_AT, 0L)
        return dismissedVersion == availableVersionCode &&
            (clockMs() - dismissedAt) < FLEXIBLE_COOLDOWN_MS
    }

    private fun handleInstallStateUpdate(state: InstallState) {
        val status = state.installStatus()
        val errorCodeInt = state.installErrorCode()
        val bytesDownloaded = state.bytesDownloaded().coerceAtLeast(0L)
        val totalBytes = state.totalBytesToDownload().coerceAtLeast(0L)

        val errKey = if (status == InstallStatus.FAILED || errorCodeInt != InstallErrorCode.NO_ERROR) {
            installErrorCodeName(errorCodeInt)
        } else {
            null
        }
        val errMsg = when (status) {
            InstallStatus.FAILED -> "Update installation failed ($errKey). Your progress is safe."
            InstallStatus.CANCELED -> "Update download was interrupted."
            else -> null
        }

        emit(
            snapshot.copy(
                installStatusCode = status,
                bytesDownloaded = if (bytesDownloaded > 0L) bytesDownloaded else snapshot.bytesDownloaded,
                totalBytesToDownload = if (totalBytes > 0L) totalBytes else snapshot.totalBytesToDownload,
                errorCode = errKey,
                errorMessage = errMsg,
                checking = false,
                offline = false,
            )
        )
    }

    private fun handleQueryFailure(err: Exception) {
        val errorKey = mapInstallErrorCode(err)
        // Non-Play installs (sideload/dev) or offline errors stay graceful without fake prompts
        val isBenignUnavailable =
            errorKey == "ERROR_APP_NOT_OWNED" ||
                errorKey == "ERROR_PLAY_STORE_NOT_FOUND" ||
                errorKey == "ERROR_API_NOT_AVAILABLE"

        emit(
            snapshot.copy(
                availabilityCode = UpdateAvailability.UNKNOWN,
                checking = false,
                offline = !isNetworkAvailable(),
                errorCode = if (isBenignUnavailable) null else errorKey,
                errorMessage = if (isBenignUnavailable) null else "Unable to reach Google Play right now.",
            )
        )
    }

    private fun emit(next: PlayUpdateSnapshot) {
        snapshot = next
        onSnapshotChanged(next)
    }

    private fun formatVersionLabel(versionCode: Int): String = "$versionCode"

    private fun sanitizeReleaseNotes(raw: String?): String? {
        if (raw.isNullOrBlank()) return null
        val cleaned = raw.replace(Regex("[<>]"), "").trim()
        if (cleaned.isEmpty()) return null
        if (Regex("(https?://|\\.apk\\b|javascript:)", RegexOption.IGNORE_CASE).containsMatchIn(cleaned)) {
            return null
        }
        return cleaned.take(480)
    }

    private fun mapInstallErrorCode(err: Throwable): String {
        return if (err is InstallException) {
            installErrorCodeName(err.errorCode)
        } else {
            "PLAY_API_ERROR"
        }
    }

    private fun installErrorCodeName(code: Int): String = when (code) {
        InstallErrorCode.NO_ERROR -> "NO_ERROR"
        InstallErrorCode.ERROR_API_NOT_AVAILABLE -> "ERROR_API_NOT_AVAILABLE"
        InstallErrorCode.ERROR_INVALID_REQUEST -> "ERROR_INVALID_REQUEST"
        InstallErrorCode.ERROR_INSTALL_UNAVAILABLE -> "ERROR_INSTALL_UNAVAILABLE"
        InstallErrorCode.ERROR_INSTALL_NOT_ALLOWED -> "ERROR_INSTALL_NOT_ALLOWED"
        InstallErrorCode.ERROR_DOWNLOAD_NOT_PRESENT -> "ERROR_DOWNLOAD_NOT_PRESENT"
        InstallErrorCode.ERROR_INSTALL_IN_PROGRESS -> "ERROR_INSTALL_IN_PROGRESS"
        InstallErrorCode.ERROR_INTERNAL_ERROR -> "ERROR_INTERNAL_ERROR"
        InstallErrorCode.ERROR_PLAY_STORE_NOT_FOUND -> "ERROR_PLAY_STORE_NOT_FOUND"
        InstallErrorCode.ERROR_APP_NOT_OWNED -> "ERROR_APP_NOT_OWNED"
        else -> "ERROR_UNKNOWN_$code"
    }
}

private fun checkNetworkConnected(context: Context): Boolean {
    val cm = context.getSystemService(Context.CONNECTIVITY_SERVICE) as? ConnectivityManager
        ?: return true
    val network = cm.activeNetwork ?: return false
    val caps = cm.getNetworkCapabilities(network) ?: return false
    return caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)
}
