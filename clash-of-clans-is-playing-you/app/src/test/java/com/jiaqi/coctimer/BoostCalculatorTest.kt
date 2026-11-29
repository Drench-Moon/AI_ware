package com.jiaqi.coctimer

import com.jiaqi.coctimer.detection.BoostCalculator
import com.jiaqi.coctimer.model.Boost
import com.jiaqi.coctimer.model.TaskKind
import com.jiaqi.coctimer.model.TimerSemantics
import com.jiaqi.coctimer.model.World
import org.junit.Assert.assertEquals
import org.junit.Test

class BoostCalculatorTest {
    private val now = 1_800_000_000_000L
    private val builderBoost = Boost(World.HOME, TaskKind.BUILDING, 10, now, now + 3_600_000L)

    @Test
    fun twentyHoursWithTenTimesBoostNeedsElevenHours() {
        val finish = BoostCalculator.estimateFinishAt(now, 20L * 3_600L, builderBoost)
        assertEquals(now + 11L * 3_600_000L, finish)
    }

    @Test
    fun shortUpgradeFinishesInsideBoost() {
        val finish = BoostCalculator.estimateFinishAt(now, 30L * 60L, builderBoost)
        assertEquals(now + 180_000L, finish)
    }

    @Test
    fun wallClockReadingIsNotAcceleratedAgain() {
        val finish = BoostCalculator.estimateFinishAt(
            now,
            600L,
            builderBoost,
            TimerSemantics.WALL_REMAINING
        )
        assertEquals(now + 600_000L, finish)
    }

    @Test
    fun boostsAreIsolatedByAccount() {
        val boosts = listOf(
            builderBoost.copy(accountId = "account-a"),
            builderBoost.copy(accountId = "account-b", factor = 2)
        )
        assertEquals(
            10,
            BoostCalculator.activeBoost(boosts, World.HOME, TaskKind.BUILDING, now, "account-a")?.factor
        )
        assertEquals(
            2,
            BoostCalculator.activeBoost(boosts, World.HOME, TaskKind.BUILDING, now, "account-b")?.factor
        )
    }

    @Test
    fun infersTimerMeaningFromObservedRate() {
        assertEquals(
            TimerSemantics.WORK_REMAINING,
            BoostCalculator.inferSemantics(7_200L, now, 6_900L, now + 30_000L, 10)
        )
        assertEquals(
            TimerSemantics.WALL_REMAINING,
            BoostCalculator.inferSemantics(600L, now, 570L, now + 30_000L, 10)
        )
    }
}
