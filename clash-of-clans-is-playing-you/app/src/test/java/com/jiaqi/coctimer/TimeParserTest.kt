package com.jiaqi.coctimer

import com.jiaqi.coctimer.detection.TimeParser
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class TimeParserTest {
    @Test
    fun parsesChineseDuration() {
        assertEquals(93_784L, TimeParser.parseSeconds("1天 2小时 3分钟 4秒"))
        assertEquals(3_599L, TimeParser.parseSeconds("59分 59秒"))
        assertEquals(31_680L, TimeParser.parseSeconds("8小时48分钟"))
        assertEquals(39_180L, TimeParser.parseSeconds("10小时53分钟"))
        assertEquals(57_480L, TimeParser.parseSeconds("15小时58分钟"))
    }

    @Test
    fun parsesEnglishAndFullWidthDuration() {
        assertEquals(9_000L, TimeParser.parseSeconds("2h 30m"))
        assertEquals(9_000L, TimeParser.parseSeconds("２小时３０分"))
    }

    @Test
    fun parsesColonDuration() {
        assertEquals(3_723L, TimeParser.parseSeconds("1:02:03"))
        assertEquals(754L, TimeParser.parseSeconds("12:34"))
    }

    @Test
    fun detectsUnitWithoutDigit() {
        assertEquals(true, TimeParser.hasOrphanUnit("天 8小时"))
        assertEquals(true, TimeParser.hasOrphanUnit("1天 小时"))
        assertEquals(false, TimeParser.hasOrphanUnit("1天 8小时"))
        assertEquals(false, TimeParser.hasOrphanUnit("8小时"))
        assertEquals(false, TimeParser.hasOrphanUnit("10小时 41分钟"))
    }

    @Test
    fun refinedRepairKeepsExistingUnits() {
        assertEquals(true, TimeParser.refinedRepairsOrphan("天 8小时", "1天 8小时"))
        assertEquals(true, TimeParser.refinedRepairsOrphan("1天 小时", "1天 1小时"))
        assertEquals(false, TimeParser.refinedRepairsOrphan("天 8小时", "天 9小时"))
        assertEquals(false, TimeParser.refinedRepairsOrphan("8小时", "1天 8小时"))
    }

    @Test
    fun refinedLongerTimeRequiresMatchingLowUnits() {
        assertEquals(true, TimeParser.refinedLongerTimeMatches(3_360L, 39_360L))
        assertEquals(true, TimeParser.refinedLongerTimeMatches(54_000L, 140_400L))
        assertEquals(false, TimeParser.refinedLongerTimeMatches(3_360L, 39_000L))
        assertEquals(false, TimeParser.refinedLongerTimeMatches(39_360L, 3_360L))
    }

    @Test
    fun rejectsTextWithoutTime() {
        assertNull(TimeParser.parseSeconds("建筑工人药水 10倍"))
        assertNull(TimeParser.parseSeconds("加农炮 14级"))
    }
}
