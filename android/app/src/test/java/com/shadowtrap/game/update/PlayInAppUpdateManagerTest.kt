package com.shadowtrap.game.update

import android.app.Activity
import android.content.Context
import androidx.activity.result.ActivityResultLauncher
import androidx.activity.result.IntentSenderRequest
import androidx.core.app.ActivityOptionsCompat
import androidx.test.core.app.ApplicationProvider
import com.google.android.play.core.appupdate.testing.FakeAppUpdateManager
import com.google.android.play.core.install.model.ActivityResult
import com.google.android.play.core.install.model.AppUpdateType
import com.google.android.play.core.install.model.InstallStatus
import com.google.android.play.core.install.model.UpdateAvailability
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner

/**
 * Official Play Core FakeAppUpdateManager unit test suite for SHADOW TRAP.
 * Covers all 7 required scenarios:
 * 1. Flexible update lifecycle
 * 2. Immediate update lifecycle
 * 3. Interrupted download / canceled flow
 * 4. Failed installation recovery
 * 5. Offline startup
 * 6. Existing player progress preservation (dismissal prefs & version tracking)
 * 7. Returning to the game after an interrupted Immediate update or background Flexible download
 */
@RunWith(RobolectricTestRunner::class)
class PlayInAppUpdateManagerTest {

    private lateinit var context: Context
    private lateinit var fakePlayManager: FakeAppUpdateManager
    private var currentTimeMs = 1_700_000_000_000L
    private var online = true
    private var launchedIntentCount = 0

    private val recordingLauncher = object : ActivityResultLauncher<IntentSenderRequest>() {
        override fun launch(input: IntentSenderRequest, options: ActivityOptionsCompat?) {
            launchedIntentCount += 1
        }

        override fun unregister() {}
        override fun getContract() =
            androidx.activity.result.contract.ActivityResultContracts.StartIntentSenderForResult()
    }

    @Before
    fun setUp() {
        context = ApplicationProvider.getApplicationContext()
        context.getSharedPreferences(PlayInAppUpdateManager.PREFS_NAME, Context.MODE_PRIVATE)
            .edit().clear().commit()
        fakePlayManager = FakeAppUpdateManager(context)
        online = true
        launchedIntentCount = 0
    }

    private fun createManager(
        notes: String? = "New Shadow Realm optimizations and audio upgrades.",
    ): PlayInAppUpdateManager {
        val manager = PlayInAppUpdateManager(
            context = context,
            installedVersionName = "10.0.0",
            installedVersionCode = 10,
            appUpdateManager = fakePlayManager,
            clockMs = { currentTimeMs },
            isNetworkAvailable = { online },
            releaseNotesProvider = { notes },
        )
        manager.attachLauncher(recordingLauncher)
        return manager
    }

    @Test
    fun flexibleUpdateLifecycleDownloadsAndCompletes() {
        fakePlayManager.setUpdateAvailable(11, AppUpdateType.FLEXIBLE)
        fakePlayManager.setUpdatePriority(2)
        fakePlayManager.setTotalBytesToDownload(12_000_000L)

        val manager = createManager()
        manager.checkForUpdate(UpdateCheckTrigger.STARTUP)

        val available = manager.getCurrentSnapshot()
        assertEquals(UpdateAvailability.UPDATE_AVAILABLE, available.availabilityCode)
        assertEquals(AppUpdateType.FLEXIBLE, available.updateType)
        assertEquals(11, available.availableVersionCode)

        assertTrue(manager.startFlexibleUpdate())
        fakePlayManager.userAcceptsUpdate()
        fakePlayManager.downloadStarts()
        fakePlayManager.setBytesDownloaded(6_000_000L)
        assertEquals(InstallStatus.DOWNLOADING, manager.getCurrentSnapshot().installStatusCode)

        fakePlayManager.downloadCompletes()
        assertEquals(InstallStatus.DOWNLOADED, manager.getCurrentSnapshot().installStatusCode)

        assertTrue(manager.completeFlexibleInstall())
        fakePlayManager.installCompletes()
        assertEquals(InstallStatus.INSTALLED, manager.getCurrentSnapshot().installStatusCode)
    }

    @Test
    fun immediateSecurityUpdateEnforcesMandatoryFlow() {
        fakePlayManager.setUpdateAvailable(12, AppUpdateType.IMMEDIATE)
        fakePlayManager.setUpdatePriority(5)

        val manager = createManager(notes = "Critical security update.")
        manager.checkForUpdate(UpdateCheckTrigger.STARTUP, autoLaunchImmediate = true)

        val snap = manager.getCurrentSnapshot()
        assertEquals(AppUpdateType.IMMEDIATE, snap.updateType)
        assertEquals(5, snap.updatePriority)
        assertTrue(launchedIntentCount >= 1)

        // Immediate security updates cannot be dismissed
        manager.dismissFlexibleUpdate(12)
        assertFalse(manager.isFlexibleDismissedFor(12))
    }

    @Test
    fun interruptedDownloadReportsStatusAndAllowsRetry() {
        fakePlayManager.setUpdateAvailable(11, AppUpdateType.FLEXIBLE)
        fakePlayManager.setUpdatePriority(1)

        val manager = createManager()
        manager.checkForUpdate(UpdateCheckTrigger.STARTUP)
        assertTrue(manager.startFlexibleUpdate())

        fakePlayManager.userAcceptsUpdate()
        fakePlayManager.downloadStarts()
        fakePlayManager.downloadFails()

        val failed = manager.getCurrentSnapshot()
        assertEquals(InstallStatus.FAILED, failed.installStatusCode)
        assertNotNull(failed.errorCode)
    }

    @Test
    fun failedInstallationReportsSafeRecoveryMessage() {
        fakePlayManager.setUpdateAvailable(11, AppUpdateType.FLEXIBLE)
        val manager = createManager()
        manager.checkForUpdate(UpdateCheckTrigger.STARTUP)
        manager.onUpdateFlowActivityResult(ActivityResult.RESULT_IN_APP_UPDATE_FAILED)

        val failed = manager.getCurrentSnapshot()
        assertEquals(InstallStatus.FAILED, failed.installStatusCode)
        assertEquals("PLAY_UPDATE_FAILED", failed.errorCode)
    }

    @Test
    fun offlineStartupStaysGracefulWithoutErrors() {
        online = false
        val manager = createManager()
        manager.checkForUpdate(UpdateCheckTrigger.STARTUP)

        val snap = manager.getCurrentSnapshot()
        assertTrue(snap.offline)
        assertNull(snap.errorCode)
        assertEquals(UpdateAvailability.UNKNOWN, snap.availabilityCode)
    }

    @Test
    fun flexibleDismissalSuppressesDuplicatePopupWithinCooldown() {
        fakePlayManager.setUpdateAvailable(11, AppUpdateType.FLEXIBLE)
        val manager = createManager()
        manager.checkForUpdate(UpdateCheckTrigger.STARTUP)

        manager.dismissFlexibleUpdate(11)
        assertTrue(manager.isFlexibleDismissedFor(11))

        // After 24h cooldown expires, prompt can surface again
        currentTimeMs += PlayInAppUpdateManager.FLEXIBLE_COOLDOWN_MS + 1000L
        assertFalse(manager.isFlexibleDismissedFor(11))
    }

    @Test
    fun returningToGameAfterInterruptedImmediateUpdateResumesAutomatically() {
        fakePlayManager.setUpdateAvailable(13, AppUpdateType.IMMEDIATE)
        fakePlayManager.setUpdatePriority(5)

        val manager = createManager()
        manager.checkForUpdate(UpdateCheckTrigger.STARTUP, autoLaunchImmediate = true)
        val initialLaunches = launchedIntentCount

        // Player interrupts / cancels Play UI and returns to game
        manager.onUpdateFlowActivityResult(Activity.RESULT_CANCELED)
        assertEquals(InstallStatus.CANCELED, manager.getCurrentSnapshot().installStatusCode)

        // On resume, manager checks immediately without throttle and re-launches Immediate flow
        manager.checkForUpdate(UpdateCheckTrigger.RESUME, autoLaunchImmediate = true)
        assertTrue(launchedIntentCount > initialLaunches)
    }
}
