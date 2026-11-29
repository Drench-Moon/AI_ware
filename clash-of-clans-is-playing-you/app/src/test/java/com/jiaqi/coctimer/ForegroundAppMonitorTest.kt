package com.jiaqi.coctimer

import com.jiaqi.coctimer.detection.ForegroundAppMonitor
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class ForegroundAppMonitorTest {
    private val ownPackage = "com.jiaqi.coctimer"

    @Test
    fun allowsAppWindowWhenGameWasTheLatestExternalApp() {
        assertTrue(
            ForegroundAppMonitor.isGameBehindAppWindow(ownPackage, ownPackage, lastGameAt = 200L, lastOtherAt = 100L)
        )
        assertTrue(
            ForegroundAppMonitor.isGameBehindAppWindow(null, ownPackage, lastGameAt = 200L, lastOtherAt = 100L)
        )
    }

    @Test
    fun rejectsAppWindowWhenAnotherAppIsNewerOrForeground() {
        assertFalse(
            ForegroundAppMonitor.isGameBehindAppWindow(ownPackage, ownPackage, lastGameAt = 100L, lastOtherAt = 200L)
        )
        assertFalse(
            ForegroundAppMonitor.isGameBehindAppWindow("com.example.browser", ownPackage, 200L, 100L)
        )
    }

    @Test
    fun rejectsAppWindowWithoutKnownGameActivity() {
        assertFalse(ForegroundAppMonitor.isGameBehindAppWindow(ownPackage, ownPackage, 0L, 0L))
    }
}
