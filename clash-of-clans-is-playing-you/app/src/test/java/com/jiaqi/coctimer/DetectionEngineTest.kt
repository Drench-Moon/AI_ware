package com.jiaqi.coctimer

import com.jiaqi.coctimer.detection.DetectionEngine
import com.jiaqi.coctimer.detection.OcrLine
import com.jiaqi.coctimer.model.TaskKind
import com.jiaqi.coctimer.model.World
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class DetectionEngineTest {
    private val engine = DetectionEngine()
    private val now = 1_800_000_000_000L

    @Test
    fun newTimerNeedsTwoConsistentReadingsBeforeAlarm() {
        val lines = listOf(OcrLine("2小时", 100, 100, 250, 140))
        val first = engine.process(lines, 1_000, 2_000, 1, World.HOME, emptyList(), emptyList(), now)
        assertEquals(1, first.tasks.size)
        assertFalse(first.tasks.single().alarmEnabled)

        val secondLines = listOf(OcrLine("1小时59分57秒", 100, 100, 250, 140))
        val second = engine.process(
            secondLines, 1_000, 2_000, 1, World.HOME,
            first.tasks, first.boosts, now + 3_000L
        )
        assertTrue(second.tasks.single().alarmEnabled)
        assertEquals(now + 7_200_000L, second.tasks.single().finishAt)
    }

    @Test
    fun detectsResearchPotionAndUpdatesResearchTimer() {
        val first = engine.process(
            listOf(
                OcrLine("研究药水 24倍", 10, 10, 300, 45),
                OcrLine("59分 59秒", 20, 55, 220, 90),
                OcrLine("实验室", 100, 300, 260, 340),
                OcrLine("2小时", 100, 400, 250, 440)
            ),
            1_000, 2_000, 1, World.HOME, emptyList(), emptyList(), now
        )
        assertEquals(1, first.boosts.size)
        assertEquals(24, first.boosts.single().factor)
        assertEquals(TaskKind.RESEARCH, first.tasks.single().kind)
        assertEquals(now + 300_000L, first.tasks.single().finishAt)

        val second = engine.process(
            listOf(
                OcrLine("研究药水 24倍", 10, 10, 300, 45),
                OcrLine("59分 54秒", 20, 55, 220, 90),
                OcrLine("实验室", 100, 300, 260, 340),
                OcrLine("1小时58分钟", 100, 400, 250, 440)
            ),
            1_000, 2_000, 1, World.HOME, first.tasks, first.boosts, now + 5_000L
        )
        assertTrue(second.tasks.single().alarmEnabled)
        assertEquals(now + 300_000L, second.tasks.single().finishAt)
    }

    @Test
    fun detectsTwentyFourTimesBuilderPotion() {
        val result = engine.process(
            listOf(
                OcrLine("建筑工人药水 24倍", 10, 10, 300, 45),
                OcrLine("59分 59秒", 20, 55, 220, 90),
                OcrLine("20小时", 100, 400, 250, 440)
            ),
            1_000, 2_000, 1, World.HOME, emptyList(), emptyList(), now
        )
        assertEquals(24, result.boosts.single().factor)
        assertEquals(TaskKind.BUILDING, result.tasks.single().kind)
        assertEquals(now + 3_000_000L, result.tasks.single().finishAt)
    }

    @Test
    fun itemDescriptionAloneDoesNotActivateBoostOrCreateAlarm() {
        val result = engine.process(
            listOf(
                OcrLine("建筑工人药水 10倍", 10, 10, 300, 45),
                OcrLine("1小时", 20, 55, 220, 90)
            ),
            1_000, 2_000, 1, World.HOME, emptyList(), emptyList(), now
        )
        assertTrue(result.boosts.isEmpty())
        assertTrue(result.tasks.isEmpty())
    }

    @Test
    fun identicalTimersRemainSeparatedByAccount() {
        val initialLines = listOf(OcrLine("2小时", 100, 100, 250, 140))
        val accountA = engine.process(
            initialLines, 1_000, 2_000, 1, World.HOME,
            emptyList(), emptyList(), now, accountId = "account-a"
        )
        val accountB = engine.process(
            initialLines, 1_000, 2_000, 1, World.HOME,
            accountA.tasks, accountA.boosts, now, accountId = "account-b"
        )
        assertEquals(2, accountB.tasks.size)
        assertEquals(1, accountB.tasks.count { it.accountId == "account-a" })
        assertEquals(1, accountB.tasks.count { it.accountId == "account-b" })

        val updatedA = engine.process(
            listOf(OcrLine("1小时59分57秒", 100, 100, 250, 140)),
            1_000, 2_000, 1, World.HOME,
            accountB.tasks, accountB.boosts, now + 3_000L, accountId = "account-a"
        )
        assertTrue(updatedA.tasks.single { it.accountId == "account-a" }.alarmEnabled)
        assertFalse(updatedA.tasks.single { it.accountId == "account-b" }.alarmEnabled)
    }

    @Test
    fun separatesBuilderBaseWorld() {
        val result = engine.process(
            listOf(
                OcrLine("建筑大师基地", 10, 10, 300, 45),
                OcrLine("星空实验室", 100, 300, 300, 340),
                OcrLine("30分钟", 100, 400, 250, 440)
            ),
            1_000, 2_000, 0, World.HOME, emptyList(), emptyList(), now
        )
        assertEquals(World.BUILDER, result.tasks.single().world)
        assertEquals(TaskKind.RESEARCH, result.tasks.single().kind)
    }
}
