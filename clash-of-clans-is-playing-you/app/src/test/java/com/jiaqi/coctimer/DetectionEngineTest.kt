package com.jiaqi.coctimer

import com.jiaqi.coctimer.detection.CocNames
import com.jiaqi.coctimer.detection.DetectionEngine
import com.jiaqi.coctimer.detection.OcrLine
import com.jiaqi.coctimer.model.TaskKind
import com.jiaqi.coctimer.model.UpgradeTask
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
        val lines = listOf(
            OcrLine("建筑与英雄", 2_250, 20, 2_510, 70),
            OcrLine("箭塔", 1_980, 120, 2_100, 175),
            OcrLine("2小时", 2_500, 130, 2_700, 175),
            OcrLine("建议升级", 2_260, 1_180, 2_400, 1_230)
        )
        val first = engine.process(lines, 2_832, 1_280, 1, World.HOME, emptyList(), emptyList(), now)
        assertEquals(1, first.tasks.size)
        assertFalse(first.tasks.single().alarmEnabled)

        val secondLines = listOf(
            OcrLine("建筑与英雄", 2_250, 20, 2_510, 70),
            OcrLine("箭塔", 1_980, 120, 2_100, 175),
            OcrLine("1小时59分57秒", 2_500, 130, 2_700, 175),
            OcrLine("建议升级", 2_260, 1_180, 2_400, 1_230)
        )
        val second = engine.process(
            secondLines, 2_832, 1_280, 1, World.HOME,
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
                OcrLine("实验室 · 正在研究", 1_980, 260, 2_250, 310),
                OcrLine("飞龙", 1_980, 320, 2_080, 375),
                OcrLine("2小时", 2_500, 330, 2_700, 375)
            ),
            2_832, 1_280, 1, World.HOME, emptyList(), emptyList(), now
        )
        assertEquals(1, first.boosts.size)
        assertEquals(24, first.boosts.single().factor)
        assertEquals(TaskKind.RESEARCH, first.tasks.single().kind)
        assertEquals("飞龙", first.tasks.single().name)
        assertEquals(now + 300_000L, first.tasks.single().finishAt)

        val second = engine.process(
            listOf(
                OcrLine("研究药水 24倍", 10, 10, 300, 45),
                OcrLine("59分 54秒", 20, 55, 220, 90),
                OcrLine("实验室 · 正在研究", 1_980, 260, 2_250, 310),
                OcrLine("飞龙", 1_980, 320, 2_080, 375),
                OcrLine("1小时58分钟", 2_500, 330, 2_700, 375)
            ),
            2_832, 1_280, 1, World.HOME, first.tasks, first.boosts, now + 5_000L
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
                OcrLine("建筑与英雄", 2_250, 20, 2_510, 70),
                OcrLine("箭塔", 1_980, 120, 2_100, 175),
                OcrLine("20小时", 2_500, 130, 2_700, 175),
                OcrLine("建议升级", 2_260, 1_180, 2_400, 1_230)
            ),
            2_832, 1_280, 1, World.HOME, emptyList(), emptyList(), now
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
        fun panelLines(remaining: String) = listOf(
            OcrLine("建筑与英雄", 2_250, 20, 2_510, 70),
            OcrLine("箭塔", 1_980, 120, 2_100, 175),
            OcrLine(remaining, 2_500, 130, 2_700, 175),
            OcrLine("建议升级", 2_260, 1_180, 2_400, 1_230)
        )
        val accountA = engine.process(
            panelLines("2小时"), 2_832, 1_280, 1, World.HOME,
            emptyList(), emptyList(), now, accountId = "account-a"
        )
        val accountB = engine.process(
            panelLines("2小时"), 2_832, 1_280, 1, World.HOME,
            accountA.tasks, accountA.boosts, now, accountId = "account-b"
        )
        assertEquals(2, accountB.tasks.size)
        assertEquals(1, accountB.tasks.count { it.accountId == "account-a" })
        assertEquals(1, accountB.tasks.count { it.accountId == "account-b" })

        val updatedA = engine.process(
            panelLines("1小时59分57秒"), 2_832, 1_280, 1, World.HOME,
            accountB.tasks, accountB.boosts, now + 3_000L, accountId = "account-a"
        )
        assertTrue(updatedA.tasks.single { it.accountId == "account-a" }.alarmEnabled)
        assertFalse(updatedA.tasks.single { it.accountId == "account-b" }.alarmEnabled)
    }

    @Test
    fun separatesBuilderBaseWorld() {
        val result = engine.process(
            listOf(
                OcrLine("建筑大师基地", 100, 10, 300, 45),
                OcrLine("建筑与英雄", 2_250, 20, 2_510, 70),
                OcrLine("星空实验室", 1_980, 120, 2_250, 175),
                OcrLine("30分钟", 2_500, 130, 2_700, 175),
                OcrLine("建议升级", 2_260, 1_180, 2_400, 1_230)
            ),
            2_832, 1_280, 0, World.HOME, emptyList(), emptyList(), now
        )
        assertEquals(World.BUILDER, result.tasks.single().world)
        // 建筑与英雄面板里的“星空实验室”是建筑升级，不是实验室研究。
        assertEquals(TaskKind.BUILDING, result.tasks.single().kind)
    }

    @Test
    fun activeBuildingPanelExcludesSuggestionsAndOwnAppText() {
        val lines = listOf(
            OcrLine("建筑与英雄", 2_250, 20, 2_510, 70),
            OcrLine("暗黑重油钻井", 1_980, 120, 2_220, 175),
            OcrLine("7小时51分钟", 2_500, 130, 2_700, 175),
            OcrLine("暗黑训练营", 1_980, 210, 2_220, 265),
            OcrLine("9小时56分钟", 2_500, 220, 2_700, 265),
            OcrLine("储金罐", 1_980, 300, 2_100, 355),
            OcrLine("10小时3分钟", 2_500, 310, 2_700, 355),
            OcrLine("暗黑重油罐", 1_980, 390, 2_220, 445),
            OcrLine("15小时1分钟", 2_500, 400, 2_700, 445),
            OcrLine("9小时56分钟", 1_050, 390, 1_250, 435),
            OcrLine("建议升级", 2_260, 550, 2_400, 610),
            OcrLine("野蛮人之王", 2_080, 630, 2_300, 685),
            OcrLine("8小时", 2_550, 640, 2_680, 685),
            OcrLine("7小时20分钟", 2_500, 790, 2_700, 835),
            OcrLine("Game plays you", 1_300, 270, 1_550, 310),
            OcrLine("建筑大师基地", 1_300, 320, 1_500, 360),
            OcrLine("剩余3天0小时", 1_300, 370, 1_550, 410),
            OcrLine("闹钟 11-30 17:46:35 · OCR", 1_300, 420, 1_650, 460)
        )
        val result = engine.process(lines, 2_832, 1_280, 0, World.BUILDER, emptyList(), emptyList(), now)
        assertEquals(4, result.tasks.size)
        assertEquals(World.HOME, result.world)
        assertEquals(
            setOf("暗黑重油钻井", "暗黑训练营", "储金罐", "暗黑重油罐"),
            result.tasks.mapTo(mutableSetOf()) { it.name }
        )
        assertTrue(result.tasks.none { it.alarmEnabled })
    }

    @Test
    fun rightPanelIsIgnoredWhenActiveSectionCannotBeConfirmed() {
        val result = engine.process(
            listOf(
                OcrLine("建筑与英雄", 2_250, 20, 2_510, 70),
                OcrLine("箭塔 x 2", 2_080, 150, 2_300, 205),
                OcrLine("3小时31分钟", 2_500, 160, 2_700, 205),
                OcrLine("80 000", 2_500, 220, 2_650, 265),
                OcrLine("迫击炮 x 2", 2_080, 300, 2_300, 355),
                OcrLine("1小时57分钟", 2_500, 310, 2_700, 355)
            ),
            2_832, 1_280, 1, World.HOME, emptyList(), emptyList(), now
        )
        assertTrue(result.tasks.isEmpty())
    }

    @Test
    fun ownAppTextCannotCreateTimersOrSwitchWorld() {
        val result = engine.process(
            listOf(
                OcrLine("Game plays you", 100, 10, 400, 50),
                OcrLine("建筑大师基地", 100, 60, 300, 100),
                OcrLine("建筑升级 · 待复核", 100, 110, 400, 150),
                OcrLine("剩余3天0小时", 100, 160, 350, 200),
                OcrLine("当前没有记录到加速状态", 100, 210, 500, 250)
            ),
            1_000, 2_000, 0, World.HOME, emptyList(), emptyList(), now
        )
        assertTrue(result.tasks.isEmpty())
        assertEquals(World.HOME, result.world)
    }

    @Test
    fun researchOptionsWithoutActiveEvidenceAreIgnored() {
        val result = engine.process(
            listOf(
                OcrLine("实验室", 1_980, 20, 2_100, 70),
                OcrLine("弓箭手", 1_980, 120, 2_150, 170),
                OcrLine("12小时", 2_500, 125, 2_650, 170),
                OcrLine("野蛮人", 1_980, 220, 2_150, 270),
                OcrLine("1天", 2_500, 225, 2_650, 270)
            ),
            2_832, 1_280, 1, World.HOME, emptyList(), emptyList(), now
        )
        assertTrue(result.tasks.isEmpty())
    }

    @Test
    fun activeResearchWithEvidenceIsAccepted() {
        val result = engine.process(
            listOf(
                OcrLine("实验室 · 正在研究", 1_980, 100, 2_250, 150),
                OcrLine("飞龙", 1_980, 160, 2_080, 215),
                OcrLine("剩余时间 2小时", 2_400, 165, 2_700, 215)
            ),
            2_832, 1_280, 1, World.HOME, emptyList(), emptyList(), now
        )
        assertEquals(1, result.tasks.size)
        assertEquals(TaskKind.RESEARCH, result.tasks.single().kind)
        assertEquals(7_200L, result.tasks.single().rawRemainingSeconds)
    }

    @Test
    fun abnormalCandidateCountRejectsWholeFrame() {
        val lines = listOf(OcrLine("建筑与英雄", 2_250, 20, 2_510, 70)) +
            (1..11).flatMap { index ->
                listOf(
                    OcrLine("箭塔${'A' + index - 1}", 1_980, index * 90, 2_180, index * 90 + 55),
                    OcrLine("${index}小时", 2_500, index * 90 + 10, 2_650, index * 90 + 55)
                )
            } +
            OcrLine("建议升级", 2_260, 1_180, 2_400, 1_230)
        val result = engine.process(lines, 2_832, 1_280, 1, World.HOME, emptyList(), emptyList(), now)
        assertTrue(result.tasks.isEmpty())
    }

    @Test
    fun stalePendingOcrTaskIsRemovedWhenItDisappears() {
        val first = engine.process(
            listOf(
                OcrLine("建筑与英雄", 2_250, 20, 2_510, 70),
                OcrLine("箭塔", 1_980, 120, 2_100, 175),
                OcrLine("2小时", 2_500, 130, 2_700, 175),
                OcrLine("建议升级", 2_260, 1_180, 2_400, 1_230)
            ),
            2_832, 1_280, 1, World.HOME, emptyList(), emptyList(), now
        )
        val second = engine.process(
            emptyList(), 2_832, 1_280, 1, World.HOME, first.tasks, first.boosts, now + 90_001L
        )
        assertTrue(second.tasks.isEmpty())
    }

    @Test
    fun militaryPanelAcceptsOnlyActiveResearchAndReturnsToHomeWorld() {
        val result = engine.process(
            listOf(
                OcrLine("军队升级", 2_250, 20, 2_510, 70),
                OcrLine("飞龙", 1_980, 120, 2_080, 175),
                OcrLine("11小时3分钟", 2_500, 130, 2_700, 175),
                OcrLine("建议升级", 2_260, 220, 2_400, 270),
                OcrLine("亡灵", 1_980, 300, 2_080, 355),
                OcrLine("6小时54分钟", 2_500, 310, 2_700, 355),
                OcrLine("巨人", 1_980, 400, 2_080, 455),
                OcrLine("5小时59分钟", 2_500, 410, 2_700, 455),
                OcrLine("其他升级", 2_260, 510, 2_400, 560),
                OcrLine("疗伤法术", 1_980, 610, 2_180, 665),
                OcrLine("3小时", 2_500, 620, 2_700, 665)
            ),
            2_832, 1_280, 0, World.BUILDER, emptyList(), emptyList(), now
        )
        assertEquals(World.HOME, result.world)
        assertEquals(1, result.tasks.size)
        assertEquals("飞龙", result.tasks.single().name)
        assertEquals(TaskKind.RESEARCH, result.tasks.single().kind)
        assertEquals(39_780L, result.tasks.single().rawRemainingSeconds)
    }

    @Test
    fun militaryPanelUsesOtherUpgradesAsCutoffWhenSuggestionHeaderIsMissing() {
        val result = engine.process(
            listOf(
                OcrLine("军队升级", 2_250, 20, 2_510, 70),
                OcrLine("飞龙", 1_980, 120, 2_080, 175),
                OcrLine("11小时3分钟", 2_500, 130, 2_700, 175),
                OcrLine("其他升级", 2_260, 220, 2_400, 270),
                OcrLine("巨人", 1_980, 300, 2_080, 355),
                OcrLine("5小时59分钟", 2_500, 310, 2_700, 355)
            ),
            2_832, 1_280, 0, World.HOME, emptyList(), emptyList(), now
        )
        assertEquals(listOf("飞龙"), result.tasks.map { it.name })
    }

    @Test
    fun healingSpellMissingFirstCharacterIsCorrected() {
        val result = engine.process(
            listOf(
                OcrLine("军队升级", 2_250, 20, 2_510, 70),
                OcrLine("伤法术", 1_980, 120, 2_150, 175),
                OcrLine("3小时", 2_500, 130, 2_700, 175),
                OcrLine("建议升级", 2_260, 220, 2_400, 270)
            ),
            2_832, 1_280, 0, World.HOME, emptyList(), emptyList(), now
        )
        assertEquals("疗伤法术", result.tasks.single().name)
    }

    @Test
    fun detectsClanCapitalFromScreenEvidence() {
        val result = engine.process(
            listOf(
                OcrLine("部落都城 · 都城之巅", 100, 20, 500, 70),
                OcrLine("2小时", 100, 400, 250, 440)
            ),
            1_000, 2_000, 0, World.BUILDER, emptyList(), emptyList(), now
        )
        assertEquals(World.CAPITAL, result.world)
        assertTrue(result.tasks.isEmpty())
    }

    @Test
    fun buildingPanelListShowsUpgradeCostNotCountdown() {
        val result = engine.process(
            listOf(
                OcrLine("建筑与英雄", 2_250, 20, 2_510, 70),
                OcrLine("小队训练营", 1_980, 90, 2_180, 145),
                OcrLine("11秒", 2_500, 100, 2_650, 145),
                OcrLine("兵营", 1_980, 160, 2_080, 215),
                OcrLine("21秒", 2_500, 170, 2_650, 215),
                OcrLine("郡城堡垒", 1_980, 230, 2_180, 285),
                OcrLine("7小时17分31秒", 2_420, 240, 2_700, 285),
                OcrLine("工人空闲中", 2_260, 330, 2_420, 380),
                OcrLine("建议升级", 2_260, 420, 2_400, 470),
                OcrLine("兽人之王", 1_980, 500, 2_180, 555),
                OcrLine("5 000", 2_500, 500, 2_650, 545),
                OcrLine("暗黑法术工厂", 1_980, 580, 2_180, 635),
                OcrLine("260 000", 2_480, 580, 2_650, 625),
                OcrLine("6小时13分钟", 2_420, 640, 2_700, 685),
                OcrLine("金矿", 1_050, 600, 1_200, 645),
                OcrLine("7小时17分钟", 1_050, 650, 1_260, 695),
                OcrLine("329 960", 2_480, 700, 2_650, 745)
            ),
            2_832, 1_280, 0, World.HOME, emptyList(), emptyList(), now
        )
        assertEquals(
            setOf("小队训练营", "兵营", "郡城堡垒"),
            result.tasks.mapTo(mutableSetOf()) { it.name }
        )
    }

    @Test
    fun villageMapBubbleTimersAreIgnored() {
        val result = engine.process(
            listOf(
                OcrLine("7小时17分钟", 200, 300, 400, 345),
                OcrLine("1天6小时11分钟", 250, 400, 480, 445),
                OcrLine("主世界", 100, 500, 250, 545)
            ),
            1_024, 600, 0, World.BUILDER, emptyList(), emptyList(), now
        )
        assertTrue(result.tasks.isEmpty())
        assertEquals(World.HOME, result.world)
    }

    @Test
    fun battleCountdownIsNeverAnUpgradeTimer() {
        val result = engine.process(
            listOf(
                OcrLine("建筑与英雄", 2_250, 20, 2_510, 70),
                OcrLine("离战斗结束还有", 2_300, 90, 2_520, 135),
                OcrLine("2分8秒", 2_550, 140, 2_700, 185),
                OcrLine("建议升级", 2_260, 1_180, 2_400, 1_230)
            ),
            2_832, 1_280, 0, World.HOME, emptyList(), emptyList(), now
        )
        assertTrue(result.tasks.isEmpty())
    }

    @Test
    fun armyCampNameContainingTrainingKeywordIsAccepted() {
        val result = engine.process(
            listOf(
                OcrLine("建筑与英雄", 2_250, 20, 2_510, 70),
                OcrLine("小队训练营", 1_980, 120, 2_200, 175),
                OcrLine("1小时12分钟", 2_500, 130, 2_700, 175),
                OcrLine("建议升级", 2_260, 1_180, 2_400, 1_230)
            ),
            2_832, 1_280, 0, World.HOME, emptyList(), emptyList(), now
        )
        assertEquals("小队训练营", result.tasks.single().name)
    }

    @Test
    fun resourceBarAndReinforcementCountdownAreNotPanelTimers() {
        val result = engine.process(
            listOf(
                OcrLine("2 515 9A", 1_180, 30, 1_330, 70),
                OcrLine("建筑和英雄", 1_440, 20, 1_870, 60),
                OcrLine("箭塔", 1_440, 85, 1_560, 130),
                OcrLine("1小时50分钟", 1_780, 85, 1_960, 130),
                OcrLine("金矿", 1_440, 140, 1_520, 185),
                OcrLine("4小时47分钟", 1_780, 140, 1_960, 185),
                OcrLine("防空火箭", 1_440, 250, 1_600, 295),
                OcrLine("10小时25分钟", 1_770, 250, 1_960, 295),
                OcrLine("4小时38分钟", 1_240, 370, 1_360, 410),
                OcrLine("建议升级", 1_500, 445, 1_820, 490)
            ),
            2_000, 881, 0, World.HOME, emptyList(), emptyList(), now
        )
        assertEquals(
            mapOf("箭塔" to 6_600L, "金矿" to 17_220L, "防空火箭" to 37_500L),
            result.tasks.associate { it.name to it.rawRemainingSeconds }
        )
    }

    @Test
    fun digitHeavyNameIsRejected() {
        val result = engine.process(
            listOf(
                OcrLine("建筑和英雄", 1_440, 20, 1_870, 60),
                OcrLine("25159A", 1_440, 85, 1_600, 130),
                OcrLine("49分55秒", 1_780, 85, 1_960, 130),
                OcrLine("建议升级", 1_500, 445, 1_820, 490)
            ),
            2_000, 881, 0, World.HOME, emptyList(), emptyList(), now
        )
        assertTrue(result.tasks.isEmpty())
    }

    @Test
    fun buildingPanelActiveRowsAboveWorkerButtonsAreDetectedExactly() {
        val result = engine.process(
            buildingPanelScreenshotLines(), 2_000, 881, 0, World.HOME, emptyList(), emptyList(), now
        )
        assertEquals(
            mapOf(
                "储金罐" to 39_120L,
                "兵营" to 42_600L,
                "训练营" to 147_600L,
                "大本营" to 169_200L
            ),
            result.tasks.associate { it.name to it.rawRemainingSeconds }
        )
    }

    @Test
    fun staleWrongTimerWithSameNameIsCorrectedByNewReading() {
        val staleBarracks = UpgradeTask(
            id = "old-bing", world = World.HOME, kind = TaskKind.BUILDING, name = "兵营",
            rawRemainingSeconds = 3, observedAt = now - 200_000, finishAt = now - 197_000,
            source = "OCR", slot = "old-slot-1", alarmEnabled = true
        )
        val staleGoldStorage = UpgradeTask(
            id = "old-chu", world = World.HOME, kind = TaskKind.BUILDING, name = "储金罐",
            rawRemainingSeconds = 3_120, observedAt = now - 200_000, finishAt = now - 196_880,
            source = "OCR", slot = "old-slot-2", alarmEnabled = true
        )
        val result = engine.process(
            buildingPanelScreenshotLines(), 2_000, 881, 0, World.HOME,
            listOf(staleBarracks, staleGoldStorage), emptyList(), now
        )
        assertEquals(4, result.tasks.size)
        assertEquals(42_600L, result.tasks.first { it.name == "兵营" }.rawRemainingSeconds)
        assertEquals(39_120L, result.tasks.first { it.name == "储金罐" }.rawRemainingSeconds)
        assertTrue(result.tasks.first { it.name == "兵营" }.alarmEnabled)
    }

    private fun buildingPanelScreenshotLines(): List<OcrLine> = listOf(
        OcrLine("89 572", 1_200, 20, 1_340, 60),
        OcrLine("建筑和英雄", 1_580, 20, 1_920, 70),
        OcrLine("储金罐", 1_440, 90, 1_540, 130),
        OcrLine("10小时52分钟", 1_850, 90, 1_990, 130),
        OcrLine("兵营", 1_440, 145, 1_510, 185),
        OcrLine("11小时50分钟", 1_850, 145, 1_990, 185),
        OcrLine("训练营", 1_440, 200, 1_560, 240),
        OcrLine("1天17小时", 1_880, 200, 1_990, 240),
        OcrLine("大本营", 1_440, 255, 1_540, 295),
        OcrLine("1天23小时", 1_880, 255, 1_990, 295),
        OcrLine("临时工人未激活", 1_480, 320, 1_700, 360),
        OcrLine("排队建造未激活", 1_720, 320, 1_980, 360),
        OcrLine("建议升级", 1_760, 395, 1_880, 435),
        OcrLine("野蛮人之王", 1_480, 470, 1_620, 510),
        OcrLine("2小时", 1_900, 470, 1_960, 510),
        OcrLine("5 000", 1_860, 520, 1_960, 560),
        OcrLine("37秒", 1_900, 590, 1_960, 630),
        OcrLine("300", 1_880, 640, 1_960, 680),
        OcrLine("1天 23小时", 300, 400, 460, 440)
    )

    @Test
    fun landscapePanelWithLevelBadgesKeepsAllActiveRows() {
        val result = engine.process(
            listOf(
                OcrLine("建筑和英雄", 820, 12, 950, 40),
                OcrLine("10", 690, 58, 715, 80),
                OcrLine("储金罐", 725, 58, 790, 82),
                OcrLine("9小时18分钟", 905, 58, 995, 82),
                OcrLine("10", 690, 96, 715, 118),
                OcrLine("兵营", 725, 96, 775, 120),
                OcrLine("10小时16分钟", 890, 96, 995, 120),
                OcrLine("15", 690, 134, 715, 156),
                OcrLine("训练营", 725, 134, 790, 158),
                OcrLine("1天", 880, 134, 910, 158),
                OcrLine("15小时", 915, 134, 995, 158),
                OcrLine("22", 690, 172, 715, 194),
                OcrLine("大本营", 725, 172, 790, 196),
                OcrLine("1天", 880, 172, 910, 196),
                OcrLine("22小时", 915, 172, 995, 196),
                OcrLine("临时工人未激活", 730, 215, 850, 240),
                OcrLine("排队建造未激活", 860, 215, 995, 240),
                OcrLine("建议升级", 860, 255, 950, 280),
                OcrLine("野蛮人之王", 730, 300, 830, 324),
                OcrLine("2小时", 930, 300, 995, 324),
                OcrLine("5 000", 930, 330, 995, 354)
            ),
            1_024, 460, 0, World.HOME, emptyList(), emptyList(), now
        )
        assertEquals(
            mapOf(
                "储金罐" to 33_480L,
                "兵营" to 36_960L,
                "训练营" to 140_400L,
                "大本营" to 165_600L
            ),
            result.tasks.associate { it.name to it.rawRemainingSeconds }
        )
    }

    @Test
    fun leadingDayDigitMisreadAsLetterIsRecovered() {
        val result = engine.process(
            listOf(
                OcrLine("建筑和英雄", 820, 12, 950, 40),
                OcrLine("训练营", 725, 134, 790, 158),
                OcrLine("l天22小时", 880, 134, 995, 158),
                OcrLine("建议升级", 860, 255, 950, 280)
            ),
            1_024, 460, 0, World.HOME, emptyList(), emptyList(), now
        )
        assertEquals(165_600L, result.tasks.single().rawRemainingSeconds)
    }

    @Test
    fun panelIsDetectedWhenTitleIsTruncated() {
        val result = engine.process(
            listOf(
                OcrLine("建筑和英", 820, 12, 950, 40),
                OcrLine("金矿", 725, 58, 775, 82),
                OcrLine("2小时9分钟", 905, 58, 995, 82),
                OcrLine("防空火箭", 725, 134, 820, 158),
                OcrLine("5小时15分钟", 890, 134, 995, 158),
                OcrLine("建议升级", 860, 255, 950, 280),
                OcrLine("野蛮人之王", 730, 300, 830, 324),
                OcrLine("8小时", 930, 300, 995, 324)
            ),
            1_024, 460, 0, World.HOME, emptyList(), emptyList(), now
        )
        assertEquals(
            mapOf("金矿" to 7_740L, "防空火箭" to 18_900L),
            result.tasks.associate { it.name to it.rawRemainingSeconds }
        )
    }

    @Test
    fun closeButtonAloneConfirmsPanelAndKeepsOnlyTopProgressRows() {
        val result = engine.process(
            listOf(
                OcrLine("X", 988, 14, 1_006, 38),
                OcrLine("金矿", 725, 58, 775, 82),
                OcrLine("2小时9分钟", 905, 58, 995, 82),
                OcrLine("防空火箭", 725, 134, 820, 158),
                OcrLine("5小时15分钟", 890, 134, 995, 158),
                OcrLine("野蛮人之王", 730, 300, 830, 324),
                OcrLine("8小时", 930, 300, 995, 324),
                OcrLine("圣水收集器", 730, 350, 830, 374),
                OcrLine("7小时20分钟", 890, 350, 995, 374)
            ),
            1_024, 460, 0, World.HOME, emptyList(), emptyList(), now
        )
        assertEquals(
            mapOf("金矿" to 7_740L, "防空火箭" to 18_900L),
            result.tasks.associate { it.name to it.rawRemainingSeconds }
        )
    }

    @Test
    fun splitHourAndMinuteFragmentsMergeIntoFullTimer() {
        val result = engine.process(
            listOf(
                OcrLine("建筑和英雄", 820, 12, 950, 40),
                OcrLine("金矿", 725, 58, 775, 82),
                OcrLine("1小时", 870, 56, 906, 84),
                OcrLine("16分钟", 958, 60, 998, 84),
                OcrLine("金矿", 725, 100, 775, 124),
                OcrLine("1小时", 870, 100, 906, 124),
                OcrLine("23分钟", 958, 100, 998, 124),
                OcrLine("防空火箭", 725, 142, 820, 166),
                OcrLine("4小时", 870, 142, 910, 166),
                OcrLine("22分钟", 958, 142, 998, 166),
                OcrLine("法师塔", 725, 184, 790, 208),
                OcrLine("9小时", 870, 184, 906, 208),
                OcrLine("7分钟", 958, 184, 998, 208),
                OcrLine("建议升级", 860, 250, 950, 275),
                OcrLine("野蛮人之王", 730, 300, 830, 324),
                OcrLine("8小时", 930, 300, 995, 324)
            ),
            1_024, 460, 0, World.HOME, emptyList(), emptyList(), now
        )
        assertEquals(4, result.tasks.size)
        val pairs = result.tasks.map { it.name to it.rawRemainingSeconds }
        assertTrue(pairs.containsAll(listOf("金矿" to 4_560L, "金矿" to 4_980L, "防空火箭" to 15_720L, "法师塔" to 32_820L)))
    }

    @Test
    fun timerRowWithoutItsOwnNameIsNotLabeledByAdjacentRow() {
        val result = engine.process(
            listOf(
                OcrLine("建筑和英雄", 820, 12, 950, 40),
                OcrLine("金矿", 725, 58, 775, 82),
                OcrLine("1小时16分钟", 905, 58, 995, 82),
                OcrLine("4小时22分钟", 905, 100, 995, 124),
                OcrLine("法师塔", 725, 142, 790, 166),
                OcrLine("9小时7分钟", 905, 142, 995, 166),
                OcrLine("建议升级", 860, 250, 950, 275)
            ),
            1_024, 460, 0, World.HOME, emptyList(), emptyList(), now
        )
        assertEquals(2, result.tasks.size)
        val pairs = result.tasks.map { it.name to it.rawRemainingSeconds }
        assertTrue(pairs.contains("金矿" to 4_560L))
        assertTrue(pairs.contains("法师塔" to 32_820L))
        assertFalse(pairs.any { it.first == "法师塔" && it.second == 15_720L })
    }

    @Test
    fun fourRowsKeepIdentityWhenCoordinatesNamesAndHourFragmentsChange() {
        val first = engine.process(
            listOf(
                OcrLine("建筑与英雄", 2_250, 20, 2_510, 70),
                OcrLine("金矿", 1_980, 120, 2_100, 165),
                OcrLine("2小时10分钟", 2_500, 125, 2_700, 170),
                OcrLine("金矿", 1_980, 205, 2_100, 250),
                OcrLine("2小时37分钟", 2_500, 210, 2_700, 255),
                OcrLine("法师塔", 1_980, 290, 2_150, 335),
                OcrLine("4小时10分钟", 2_500, 295, 2_700, 340),
                OcrLine("储金罐", 1_980, 375, 2_150, 420),
                OcrLine("10小时28分钟", 2_500, 380, 2_700, 425),
                OcrLine("建议升级", 2_260, 1_180, 2_400, 1_230)
            ),
            2_832, 1_280, 1, World.HOME, emptyList(), emptyList(), now
        )
        assertEquals(4, first.tasks.size)

        val second = engine.process(
            listOf(
                OcrLine("建筑与英雄", 2_253, 23, 2_513, 73),
                OcrLine("金矿", 1_983, 125, 2_103, 170),
                OcrLine("2小时10分钟", 2_503, 130, 2_703, 175),
                OcrLine("金P", 1_983, 210, 2_103, 255),
                OcrLine("2小时37分钟", 2_503, 215, 2_703, 260),
                OcrLine("储金罐", 1_983, 295, 2_153, 340),
                OcrLine("4小时10分钟", 2_503, 300, 2_703, 345),
                OcrLine("储金罐", 1_983, 380, 2_153, 425),
                OcrLine("28分钟", 2_560, 385, 2_703, 430),
                OcrLine("建议升级", 2_260, 1_180, 2_400, 1_230)
            ),
            2_832, 1_280, 1, World.HOME, first.tasks, emptyList(), now + 2_500
        )
        assertEquals(4, second.tasks.size)
        val rows = second.tasks.associateBy { it.slot }
        assertEquals("金矿", rows.getValue("panel:1").name)
        assertEquals("金矿", rows.getValue("panel:2").name)
        assertEquals("法师塔", rows.getValue("panel:3").name)
        assertEquals(15_000L, rows.getValue("panel:3").rawRemainingSeconds)
        assertEquals("储金罐", rows.getValue("panel:4").name)
        assertEquals(37_678L, rows.getValue("panel:4").rawRemainingSeconds)
        assertEquals(0, second.tasks.count { it.name == "储金罐" && it.rawRemainingSeconds == 15_000L })
    }

    @Test
    fun bareHourPrefixIsRestoredForStorageTimer() {
        val result = engine.process(
            listOf(
                OcrLine("建筑与英雄", 2_250, 20, 2_510, 70),
                OcrLine("储金罐", 1_980, 120, 2_150, 170),
                OcrLine("10", 2_500, 130, 2_540, 175),
                OcrLine("56分钟", 2_560, 130, 2_700, 175),
                OcrLine("建议升级", 2_260, 1_180, 2_400, 1_230)
            ),
            2_832, 1_280, 1, World.HOME, emptyList(), emptyList(), now
        )
        assertEquals(1, result.tasks.size)
        assertEquals("储金罐", result.tasks.single().name)
        assertEquals(39_360L, result.tasks.single().rawRemainingSeconds)
    }

    @Test
    fun bareDayPrefixIsRestoredBeforeHourFragment() {
        val result = engine.process(
            listOf(
                OcrLine("建筑与英雄", 2_250, 20, 2_510, 70),
                OcrLine("训练营", 1_980, 120, 2_150, 170),
                OcrLine("1", 2_500, 130, 2_540, 175),
                OcrLine("15小时", 2_560, 130, 2_700, 175),
                OcrLine("建议升级", 2_260, 1_180, 2_400, 1_230)
            ),
            2_832, 1_280, 1, World.HOME, emptyList(), emptyList(), now
        )
        assertEquals(140_400L, result.tasks.single().rawRemainingSeconds)
    }

    @Test
    fun minuteOnlyReadingDoesNotEraseConfirmedHours() {
        val old = confirmedTask("storage", "储金罐", 39_360)
        val result = engine.process(
            listOf(
                OcrLine("建筑与英雄", 2_250, 20, 2_510, 70),
                OcrLine("储金罐", 1_980, 120, 2_150, 170),
                OcrLine("56分钟", 2_560, 130, 2_700, 175),
                OcrLine("建议升级", 2_260, 1_180, 2_400, 1_230)
            ),
            2_832, 1_280, 1, World.HOME, listOf(old), emptyList(), now
        )
        assertEquals(39_360L, result.tasks.single().rawRemainingSeconds)
        assertEquals(null, result.tasks.single().pendingRawSeconds)
    }

    @Test
    fun militaryPanelResearchGetsAlarmAfterTwoConsistentReadings() {
        val lines = listOf(
            OcrLine("军队升级", 2_250, 20, 2_510, 70),
            OcrLine("狂暴法术", 1_980, 120, 2_180, 170),
            OcrLine("4小时1分钟", 2_500, 130, 2_700, 175),
            OcrLine("建议升级", 2_260, 215, 2_400, 260),
            OcrLine("野猪骑士", 1_980, 285, 2_180, 330),
            OcrLine("10小时", 2_500, 285, 2_700, 330),
            OcrLine("其他升级", 2_260, 500, 2_400, 545),
            OcrLine("法师", 1_980, 580, 2_100, 625),
            OcrLine("14小时28分钟", 2_500, 580, 2_700, 625)
        )
        val first = engine.process(lines, 2_832, 1_280, 1, World.HOME, emptyList(), emptyList(), now)
        assertEquals(1, first.tasks.size)
        assertEquals("狂暴法术", first.tasks.single().name)
        assertEquals(TaskKind.RESEARCH, first.tasks.single().kind)
        assertEquals(14_460L, first.tasks.single().rawRemainingSeconds)
        assertFalse(first.tasks.single().alarmEnabled)

        val second = engine.process(lines, 2_832, 1_280, 1, World.HOME, first.tasks, emptyList(), now + 2_500)
        assertEquals(1, second.tasks.size)
        assertEquals(2, second.tasks.single().confirmedReadings)
        assertTrue(second.tasks.single().alarmEnabled)
    }

    @Test
    fun researchAtOldBuildingSlotIsNotDiscarded() {
        val oldBuilding = confirmedTask("air", "防空火箭", 2_640).copy(slot = "11:1")
        val result = engine.process(
            listOf(
                OcrLine("军队升级", 2_250, 20, 2_510, 70),
                OcrLine("狂暴法术", 1_980, 120, 2_180, 170),
                OcrLine("4小时1分钟", 2_500, 130, 2_700, 175),
                OcrLine("建议升级", 2_260, 215, 2_400, 260)
            ),
            2_832, 1_280, 1, World.HOME, listOf(oldBuilding), emptyList(), now
        )
        assertEquals(2, result.tasks.size)
        assertTrue(result.tasks.any { it.name == "防空火箭" && it.kind == TaskKind.BUILDING })
        assertTrue(result.tasks.any {
            it.name == "狂暴法术" && it.kind == TaskKind.RESEARCH && it.rawRemainingSeconds == 14_460L
        })
    }

    @Test
    fun confirmedWrongNameIsCorrectedOnlyAfterTwoConsistentReadings() {
        val lines = listOf(
            OcrLine("建筑与英雄", 2_250, 20, 2_510, 70),
            OcrLine("金矿", 1_980, 120, 2_100, 170),
            OcrLine("3小时56分钟", 2_500, 130, 2_700, 175),
            OcrLine("建议升级", 2_260, 1_180, 2_400, 1_230)
        )
        val old = confirmedTask("row", "法师塔", 14_160).copy(slot = "panel:1")
        val first = engine.process(lines, 2_832, 1_280, 1, World.HOME, listOf(old), emptyList(), now)
        assertEquals("法师塔", first.tasks.single().name)
        assertEquals("金矿", first.tasks.single().pendingName)
        assertEquals(1, first.tasks.single().pendingNameReadings)

        val second = engine.process(lines, 2_832, 1_280, 1, World.HOME, first.tasks, emptyList(), now + 2_500)
        assertEquals("金矿", second.tasks.single().name)
        assertEquals(null, second.tasks.single().pendingName)
        assertEquals(0, second.tasks.single().pendingNameReadings)
    }

    @Test
    fun sameRowWithDifferentFontBoxesIsStillDetected() {
        val result = engine.process(
            listOf(
                OcrLine("建筑与英雄", 2_250, 20, 2_510, 70),
                OcrLine("防空火箭", 1_980, 120, 2_180, 180),
                OcrLine("2小时35分钟", 2_500, 110, 2_700, 138),
                OcrLine("建议升级", 2_260, 1_180, 2_400, 1_230)
            ),
            2_832, 1_280, 1, World.HOME, emptyList(), emptyList(), now
        )
        assertEquals(1, result.tasks.size)
        assertEquals("防空火箭", result.tasks.single().name)
        assertEquals(9_300L, result.tasks.single().rawRemainingSeconds)
    }

    @Test
    fun oneTallNameBoxCannotNameTwoAdjacentTimers() {
        val result = engine.process(
            listOf(
                OcrLine("建筑与英雄", 2_250, 20, 2_510, 70),
                OcrLine("法师塔", 1_980, 200, 2_150, 280),
                OcrLine("5小时45分钟", 2_500, 190, 2_700, 220),
                OcrLine("7小时46分钟", 2_500, 250, 2_800, 280),
                OcrLine("建议升级", 2_260, 1_180, 2_400, 1_230)
            ),
            2_832, 1_280, 1, World.HOME, emptyList(), emptyList(), now
        )
        assertEquals(1, result.tasks.size)
        assertEquals("法师塔", result.tasks.single().name)
        assertEquals(27_960L, result.tasks.single().rawRemainingSeconds)
    }

    @Test
    fun confirmedTaskIsNotOverwrittenBySingleBadFrame() {
        val confirmed = UpgradeTask(
            id = "wizard", world = World.HOME, kind = TaskKind.BUILDING, name = "法师塔",
            rawRemainingSeconds = 27_960, observedAt = now, finishAt = now + 27_960_000,
            slot = "11:1", confirmedReadings = 3, alarmEnabled = true
        )
        val result = engine.process(
            listOf(
                OcrLine("建筑与英雄", 2_250, 20, 2_510, 70),
                OcrLine("法师塔", 1_980, 120, 2_150, 175),
                OcrLine("5小时45分钟", 2_500, 130, 2_700, 175),
                OcrLine("建议升级", 2_260, 1_180, 2_400, 1_230)
            ),
            2_832, 1_280, 1, World.HOME, listOf(confirmed), emptyList(), now
        )
        assertEquals(1, result.tasks.size)
        assertEquals(27_960L, result.tasks.single().rawRemainingSeconds)
        assertEquals(3, result.tasks.single().confirmedReadings)
        assertTrue(result.diagnostics.contains("冲突"))
    }

    @Test
    fun consistentNewTimeCorrectsConfirmedTaskOnSecondFrame() {
        val old = confirmedTask("air-defense", "防空火箭", 176)
        val first = engine.process(
            listOf(
                OcrLine("建筑与英雄", 2_250, 20, 2_510, 70),
                OcrLine("防空火箭", 1_980, 120, 2_180, 170),
                OcrLine("13分钟2秒", 2_500, 130, 2_700, 175),
                OcrLine("建议升级", 2_260, 1_180, 2_400, 1_230)
            ),
            2_832, 1_280, 1, World.HOME, listOf(old), emptyList(), now
        )
        assertEquals(176L, first.tasks.single().rawRemainingSeconds)
        assertEquals(782L, first.tasks.single().pendingRawSeconds)
        assertEquals(1, first.tasks.single().pendingRawReadings)

        val second = engine.process(
            listOf(
                OcrLine("建筑与英雄", 2_250, 20, 2_510, 70),
                OcrLine("防空火箭", 1_980, 120, 2_180, 170),
                OcrLine("12分钟59秒", 2_500, 130, 2_700, 175),
                OcrLine("建议升级", 2_260, 1_180, 2_400, 1_230)
            ),
            2_832, 1_280, 1, World.HOME, first.tasks, emptyList(), now + 2_500
        )
        assertEquals(779L, second.tasks.single().rawRemainingSeconds)
        assertEquals(null, second.tasks.single().pendingRawSeconds)
        assertEquals(0, second.tasks.single().pendingRawReadings)
        assertTrue(second.tasks.single().alarmEnabled)
    }

    @Test
    fun normalCountdownDecreaseStillUpdatesConfirmedTask() {
        val confirmed = UpgradeTask(
            id = "tower", world = World.HOME, kind = TaskKind.BUILDING, name = "箭塔",
            rawRemainingSeconds = 7_205, observedAt = now - 5_000, finishAt = now + 7_200_000,
            slot = "11:1", confirmedReadings = 2, alarmEnabled = true
        )
        val result = engine.process(
            listOf(
                OcrLine("建筑与英雄", 2_250, 20, 2_510, 70),
                OcrLine("箭塔", 1_980, 120, 2_100, 175),
                OcrLine("2小时", 2_500, 130, 2_700, 175),
                OcrLine("建议升级", 2_260, 1_180, 2_400, 1_230)
            ),
            2_832, 1_280, 1, World.HOME, listOf(confirmed), emptyList(), now
        )
        assertEquals(7_200L, result.tasks.single().rawRemainingSeconds)
        assertEquals(3, result.tasks.single().confirmedReadings)
    }

    @Test
    fun wrongNameWithConflictingTimeCannotDuplicateConfirmedTasks() {
        val old = listOf(
            confirmedTask("gold-fast", "金矿", 139),
            confirmedTask("air", "防空火箭", 10_860),
            confirmedTask("gold-slow", "金矿", 20_700),
            confirmedTask("wizard", "法师塔", 27_960)
        )
        val result = engine.process(
            listOf(
                OcrLine("建筑与英雄", 2_250, 20, 2_510, 70),
                OcrLine("金矿", 1_980, 120, 2_100, 165),
                OcrLine("2分钟19秒", 2_500, 120, 2_700, 165),
                OcrLine("防空火箭", 1_980, 220, 2_180, 265),
                OcrLine("3小时1分钟", 2_500, 220, 2_700, 265),
                OcrLine("法师塔", 1_980, 320, 2_150, 365),
                OcrLine("5小时45分钟", 2_500, 320, 2_700, 365),
                OcrLine("法师塔", 1_980, 420, 2_150, 465),
                OcrLine("7小时46分钟", 2_500, 420, 2_700, 465),
                OcrLine("建议升级", 2_260, 1_180, 2_400, 1_230)
            ),
            2_832, 1_280, 1, World.HOME, old, emptyList(), now
        )
        assertEquals(4, result.tasks.size)
        assertEquals(1, result.tasks.count { it.name == "法师塔" })
        assertEquals(27_960L, result.tasks.single { it.name == "法师塔" }.rawRemainingSeconds)
        assertTrue(result.tasks.any { it.name == "金矿" && it.rawRemainingSeconds == 20_700L })
    }

    private fun confirmedTask(id: String, name: String, seconds: Long) = UpgradeTask(
        id = id, world = World.HOME, kind = TaskKind.BUILDING, name = name,
        rawRemainingSeconds = seconds, observedAt = now, finishAt = now + seconds * 1_000,
        slot = "old-$id", confirmedReadings = 3, alarmEnabled = true
    )

    @Test
    fun orphanUnitReadingKeepsConfirmedDayTimer() {
        val old = UpgradeTask(
            id = "town-hall", world = World.HOME, kind = TaskKind.BUILDING, name = "大本营",
            rawRemainingSeconds = 115_200, observedAt = now, finishAt = now + 115_200_000,
            slot = "panel:1", confirmedReadings = 3, alarmEnabled = true
        )
        val result = engine.process(
            listOf(
                OcrLine("建筑与英雄", 2_250, 20, 2_510, 70),
                OcrLine("大本营", 1_980, 300, 2_100, 345),
                OcrLine("天 8小时", 2_010, 302, 2_200, 347),
                OcrLine("建议升级", 2_260, 1_180, 2_400, 1_230)
            ),
            2_832, 1_280, 1, World.HOME, listOf(old), emptyList(), now
        )
        assertEquals(1, result.tasks.size)
        assertEquals(115_200L, result.tasks.single().rawRemainingSeconds)
    }

    @Test
    fun orphanUnitReadingWithoutExistingTaskCreatesNothing() {
        val result = engine.process(
            listOf(
                OcrLine("建筑与英雄", 2_250, 20, 2_510, 70),
                OcrLine("大本营", 1_980, 300, 2_100, 345),
                OcrLine("天 8小时", 2_010, 302, 2_200, 347),
                OcrLine("建议升级", 2_260, 1_180, 2_400, 1_230)
            ),
            2_832, 1_280, 1, World.HOME, emptyList(), emptyList(), now
        )
        assertEquals(0, result.tasks.size)
    }

    @Test
    fun commonOcrNameVariantsAreCorrectedByDictionary() {
        assertEquals("训练营", CocNames.correct("训络营", false))
        assertEquals("圣水瓶", CocNames.correct("水瓶", false))
        assertEquals("金矿", CocNames.correct("金P", false))
        assertEquals("防空火箭", CocNames.correct("防空火简", false))
        assertEquals("疗伤法术", CocNames.correct("伤法术", true))
        assertEquals("狂暴法术", CocNames.correct("狂暴法木", true))
        // 兵种“法师”在军队面板必须保持原样，不能被纠成建筑“法师塔”。
        assertEquals("法师", CocNames.correct("法师", true))
        assertEquals("法师塔", CocNames.correct("法师", false))
        // 名字差得较远时不做猜测，避免把正确名称改成别的项目。
        assertEquals("部落都城 · 都城之巅", CocNames.correct("部落都城 · 都城之巅", null))
        assertEquals("兽人之王", CocNames.correct("兽人之王", false))
        assertEquals("小队训练营", CocNames.correct("小队训练营", false))
        // 英雄殿堂被读成单个“笑”字时恢复完整名称。
        assertEquals("英雄殿堂", CocNames.correct("笑", false))
        assertEquals("英雄殿堂", CocNames.correct("英雄圣殿", false))
        assertEquals("英雄殿堂", CocNames.correct("英雄殴堂", false))
    }

    @Test
    fun buildingPanelWithLabRowKeepsAllRowsAsBuildingUpgrades() {
        val result = engine.process(
            listOf(
                OcrLine("建筑与英雄", 2_250, 20, 2_510, 70),
                OcrLine("实验室", 1_980, 120, 2_100, 175),
                OcrLine("4天 17小时", 2_500, 122, 2_700, 177),
                OcrLine("兵营", 1_980, 205, 2_100, 260),
                OcrLine("1天 4小时", 2_500, 207, 2_700, 262),
                OcrLine("铁匠铺", 1_980, 290, 2_100, 345),
                OcrLine("1天 7小时", 2_500, 292, 2_700, 347),
                OcrLine("英雄殿堂", 1_980, 375, 2_150, 430),
                OcrLine("2天 3小时", 2_500, 377, 2_700, 432),
                OcrLine("建议升级", 2_260, 1_180, 2_400, 1_230)
            ),
            2_832, 1_280, 1, World.HOME, emptyList(), emptyList(), now
        )
        assertEquals(4, result.tasks.size)
        assertTrue(result.tasks.all { it.kind == TaskKind.BUILDING })
        assertEquals(
            mapOf(
                "实验室" to 406_800L,
                "兵营" to 100_800L,
                "铁匠铺" to 111_600L,
                "英雄殿堂" to 183_600L
            ),
            result.tasks.associate { it.name to it.rawRemainingSeconds }
        )
    }

    @Test
    fun samePanelRowWithDifferentNameAndTimeDoesNotReuseOldTask() {
        val old = UpgradeTask(
            id = "wrong-row", world = World.HOME, kind = TaskKind.BUILDING, name = "法师塔",
            rawRemainingSeconds = 15_000, observedAt = now, finishAt = now + 15_000_000,
            slot = "panel:3", confirmedReadings = 3, alarmEnabled = true
        )
        val result = engine.process(
            listOf(
                OcrLine("建筑与英雄", 2_250, 20, 2_510, 70),
                OcrLine("金矿", 1_980, 280, 2_100, 325),
                OcrLine("2小时10分钟", 2_280, 282, 2_450, 327),
                OcrLine("建议升级", 2_260, 1_180, 2_400, 1_230)
            ),
            2_832, 1_280, 1, World.HOME, listOf(old), emptyList(), now
        )
        // 行号恰好重合但名称与时间都对不上，不能把新行的时间算到旧项目上。
        assertEquals(15_000L, result.tasks.single { it.id == "wrong-row" }.rawRemainingSeconds)
        assertEquals(7_800L, result.tasks.single { it.name == "金矿" }.rawRemainingSeconds)
    }

    @Test
    fun ocrNameVariantsTrainingsAndElixirStorageAreCorrected() {
        val result = engine.process(
            listOf(
                OcrLine("建筑与英雄", 2_250, 20, 2_510, 70),
                OcrLine("训络营", 1_980, 120, 2_150, 165),
                OcrLine("1天 1小时", 2_280, 122, 2_450, 167),
                OcrLine("水瓶", 1_980, 205, 2_100, 250),
                OcrLine("10小时 41分钟", 2_280, 207, 2_450, 252),
                OcrLine("建议升级", 2_260, 1_180, 2_400, 1_230)
            ),
            2_832, 1_280, 1, World.HOME, emptyList(), emptyList(), now
        )
        assertEquals(2, result.tasks.size)
        val training = result.tasks.single { it.name == "训练营" }
        assertEquals(90_000L, training.rawRemainingSeconds)
        val storage = result.tasks.single { it.name == "圣水瓶" }
        assertEquals(38_460L, storage.rawRemainingSeconds)
    }

    @Test
    fun completedTaskNeedsTwoConfirmedGameAbsencesBeforeRemoval() {
        val completed = UpgradeTask(
            world = World.HOME,
            kind = TaskKind.BUILDING,
            name = "箭塔",
            rawRemainingSeconds = 1,
            observedAt = now - 10_000L,
            finishAt = now - 5_000L,
            alarmEnabled = true
        )
        val noOcr = engine.process(
            emptyList(), 1_000, 2_000, 0, World.HOME, listOf(completed), emptyList(), now
        )
        assertEquals(1, noOcr.tasks.size)
        assertEquals(0, noOcr.tasks.single().missingAfterFinish)

        val gameWithoutOldTimer = listOf(OcrLine("主世界", 100, 20, 300, 70))
        val firstAbsence = engine.process(
            gameWithoutOldTimer, 1_000, 2_000, 0, World.HOME, noOcr.tasks, emptyList(), now + 3_000L
        )
        assertEquals(1, firstAbsence.tasks.size)
        assertEquals(1, firstAbsence.tasks.single().missingAfterFinish)

        val secondAbsence = engine.process(
            gameWithoutOldTimer, 1_000, 2_000, 0, World.HOME,
            firstAbsence.tasks, emptyList(), now + 6_000L
        )
        assertTrue(secondAbsence.tasks.isEmpty())
    }

    @Test
    fun standardNamesContainingResourceWordsAreNotFiltered() {
        val result = engine.process(
            listOf(
                OcrLine("建筑与英雄", 2_250, 20, 2_510, 70),
                OcrLine("圣水瓶", 1_980, 120, 2_100, 175),
                OcrLine("3小时 25分钟", 2_500, 122, 2_700, 177),
                OcrLine("建筑工人小屋", 1_980, 205, 2_250, 260),
                OcrLine("1小时", 2_500, 207, 2_700, 262),
                OcrLine("建议升级", 2_260, 1_180, 2_400, 1_230)
            ),
            2_832, 1_280, 1, World.HOME, emptyList(), emptyList(), now
        )
        assertEquals(
            mapOf("圣水瓶" to 12_300L, "建筑工人小屋" to 3_600L),
            result.tasks.associate { it.name to it.rawRemainingSeconds }
        )
    }

    @Test
    fun dayAndHourFragmentsFarApartAreStillCombined() {
        val result = engine.process(
            listOf(
                OcrLine("建筑与英雄", 2_250, 20, 2_510, 70),
                OcrLine("大本营", 1_980, 520, 2_100, 575),
                OcrLine("1天", 2_270, 522, 2_330, 572),
                OcrLine("1小时", 2_620, 522, 2_740, 572),
                OcrLine("建议升级", 2_260, 1_180, 2_400, 1_230)
            ),
            2_832, 1_280, 1, World.HOME, emptyList(), emptyList(), now
        )
        assertEquals(1, result.tasks.size)
        assertEquals("大本营", result.tasks.single().name)
        assertEquals(90_000L, result.tasks.single().rawRemainingSeconds)
    }

    @Test
    fun misreadDayCharacterStillProducesFullDayTimer() {
        val result = engine.process(
            listOf(
                OcrLine("建筑与英雄", 2_250, 20, 2_510, 70),
                OcrLine("大本营", 1_980, 520, 2_100, 575),
                OcrLine("1大", 2_280, 522, 2_340, 572),
                OcrLine("1小时", 2_400, 522, 2_520, 572),
                OcrLine("建议升级", 2_260, 1_180, 2_400, 1_230)
            ),
            2_832, 1_280, 1, World.HOME, emptyList(), emptyList(), now
        )
        assertEquals(1, result.tasks.size)
        assertEquals(90_000L, result.tasks.single().rawRemainingSeconds)
    }

    @Test
    fun nameAndTimeMergedIntoOneLineIsAccepted() {
        val result = engine.process(
            listOf(
                OcrLine("建筑与英雄", 2_250, 20, 2_510, 70),
                OcrLine("圣水瓶3小时25分钟", 1_980, 120, 2_700, 175),
                OcrLine("建议升级", 2_260, 1_180, 2_400, 1_230)
            ),
            2_832, 1_280, 1, World.HOME, emptyList(), emptyList(), now
        )
        assertEquals(1, result.tasks.size)
        assertEquals("圣水瓶", result.tasks.single().name)
        assertEquals(12_300L, result.tasks.single().rawRemainingSeconds)
    }
}
