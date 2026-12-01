package com.jiaqi.coctimer.detection

object TimeParser {
    private const val MAX_SECONDS = 365L * 24L * 60L * 60L

    private val unitPattern = Regex(
        "(\\d{1,5})\\s*(天|日|d|小时|時|时|h|分钟|分鐘|分|m|秒钟|秒鐘|秒|s)",
        RegexOption.IGNORE_CASE
    )
    private val colonPattern = Regex("(?<!\\d)(\\d{1,3}):(\\d{1,2})(?::(\\d{1,2}))?(?!\\d)")
    private val unitOnlyPattern = Regex(
        "天|日|小时|小時|分钟|分鐘|秒钟|秒鐘|秒|分|m|h|s",
        RegexOption.IGNORE_CASE
    )

    fun parseSeconds(raw: String): Long? {
        val text = normalize(raw)
        val unitMatches = unitPattern.findAll(text).toList()
        if (unitMatches.isNotEmpty()) {
            var total = 0L
            for (match in unitMatches) {
                val value = match.groupValues[1].toLongOrNull() ?: return null
                val multiplier = when (match.groupValues[2].lowercase()) {
                    "天", "日", "d" -> 86_400L
                    "小时", "時", "时", "h" -> 3_600L
                    "分钟", "分鐘", "分", "m" -> 60L
                    else -> 1L
                }
                if (value > MAX_SECONDS / multiplier) return null
                total += value * multiplier
                if (total > MAX_SECONDS) return null
            }
            return total.takeIf { it > 0L }
        }

        val colon = colonPattern.find(text) ?: return null
        val first = colon.groupValues[1].toLongOrNull() ?: return null
        val second = colon.groupValues[2].toLongOrNull() ?: return null
        val third = colon.groupValues[3].toLongOrNull()
        val total = if (third == null) {
            if (second > 59) return null
            first * 60L + second
        } else {
            if (second > 59 || third > 59) return null
            first * 3_600L + second * 60L + third
        }
        return total.takeIf { it in 1L..MAX_SECONDS }
    }

    fun formatDuration(totalSeconds: Long): String {
        if (totalSeconds <= 0L) return "即将完成"
        var left = totalSeconds
        val days = left / 86_400L
        left %= 86_400L
        val hours = left / 3_600L
        left %= 3_600L
        val minutes = left / 60L
        val seconds = left % 60L
        return when {
            days > 0 -> "${days}天 ${hours}小时"
            hours > 0 -> "${hours}小时 ${minutes}分"
            minutes > 0 -> "${minutes}分 ${seconds}秒"
            else -> "${seconds}秒"
        }
    }

    /**
     * 单位前缺少数字，例如 OCR 只读到“天 8小时”“1天 小时”，这类读数只解析出部分时间，不可信。
     */
    fun hasOrphanUnit(raw: String): Boolean {
        val text = normalize(raw)
        var last = 0
        for (match in unitOnlyPattern.findAll(text)) {
            if (match.range.first < last) continue
            val before = text.substring(last, match.range.first).trim()
            if (before.lastOrNull()?.isDigit() != true) return true
            last = match.range.last + 1
        }
        return false
    }

    /** 放大重读修好了缺数字的单位，且原文本中带数字的单位-值对全部保留。 */
    fun refinedRepairsOrphan(original: String, refined: String): Boolean {
        if (!hasOrphanUnit(original) || hasOrphanUnit(refined)) return false
        val refinedSeconds = parseSeconds(refined) ?: return false
        val originalSeconds = parseSeconds(original) ?: return false
        if (refinedSeconds < originalSeconds) return false
        val refinedPairs = unitPattern.findAll(normalize(refined))
            .map { (it.groupValues[1].toLongOrNull() ?: -1L) to canonicalUnit(it.groupValues[2]) }
            .toSet()
        return unitPattern.findAll(normalize(original)).all { match ->
            val value = match.groupValues[1].toLongOrNull() ?: return@all false
            refinedPairs.contains(value to canonicalUnit(match.groupValues[2]))
        }
    }

    private fun canonicalUnit(unit: String): String = when (unit.lowercase()) {
        "天", "日", "d" -> "d"
        "小时", "時", "时", "h" -> "h"
        "分钟", "分", "m" -> "m"
        else -> "s"
    }

    /** 放大重读只允许补回缺失的高位单位，分钟/秒等低位必须与原读数吻合。 */
    fun refinedLongerTimeMatches(original: Long, refined: Long): Boolean = when {
        refined <= original -> false
        original < 60L -> kotlin.math.abs(original - refined % 60L) <= 8L
        original < 3_600L -> kotlin.math.abs(original - refined % 3_600L) <= 120L
        original < 86_400L -> kotlin.math.abs(original - refined % 86_400L) <= 180L
        else -> false
    }

    private fun normalize(raw: String): String {
        val builder = StringBuilder(raw.length)
        raw.forEach { char ->
            builder.append(
                when (char) {
                    in '０'..'９' -> ('0'.code + (char.code - '０'.code)).toChar()
                    '：' -> ':'
                    else -> char
                }
            )
        }
        return builder.toString()
            .replace("小時", "小时")
            .replace("分鐘", "分钟")
            .replace("秒鐘", "秒钟")
            // “1天 1小时”中的“天”常被 OCR 读成“大/夭/夫/矢”，后面紧跟另一段时间时才纠正。
            .replace(
                Regex(
                    "(?<=\\d)\\s*(夭|大|夫|矢)(?=\\s*\\d{1,3}\\s*" +
                        "(?:天|日|d|小时|小時|時|时|h|分钟|分鐘|分|m|秒钟|秒鐘|秒|s))",
                    RegexOption.IGNORE_CASE
                ),
                "天"
            )
            .replace(Regex("[\\t\\r\\n]"), " ")
            .trim()
    }
}
