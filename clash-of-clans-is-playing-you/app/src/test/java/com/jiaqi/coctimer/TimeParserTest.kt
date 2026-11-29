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
    fun rejectsTextWithoutTime() {
        assertNull(TimeParser.parseSeconds("建筑工人药水 10倍"))
        assertNull(TimeParser.parseSeconds("加农炮 14级"))
    }
}
