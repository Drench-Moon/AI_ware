package com.jiaqi.coctimer

import com.jiaqi.coctimer.update.UpdateChecker
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class UpdateCheckerTest {
    @Test
    fun comparesMajorMinorAndPatchVersions() {
        assertTrue(UpdateChecker.compareVersions("1.0.0", "0.9.9") > 0)
        assertTrue(UpdateChecker.compareVersions("0.4.0", "0.3.9") > 0)
        assertTrue(UpdateChecker.compareVersions("0.3.1", "0.3.0") > 0)
        assertTrue(UpdateChecker.compareVersions("0.3.0", "0.3.1") < 0)
    }

    @Test
    fun handlesMissingSegmentsAndPureHarmonyOsSuffix() {
        assertEquals(0, UpdateChecker.compareVersions("0.3", "0.3.0"))
        assertEquals(0, UpdateChecker.compareVersions("v0.3.0-pure-harmonyos", "0.3.0"))
    }

    @Test
    fun rejectsInvalidVersion() {
        var rejected = false
        try {
            UpdateChecker.compareVersions("not-a-version", "0.3.0")
        } catch (_: IllegalArgumentException) {
            rejected = true
        }
        assertTrue(rejected)
    }
}
