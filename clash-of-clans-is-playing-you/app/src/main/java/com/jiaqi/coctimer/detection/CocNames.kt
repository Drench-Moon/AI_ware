package com.jiaqi.coctimer.detection

/**
 * OCR 名称纠错表。
 *
 * 不再为每个误读单独加补丁，而是用可扩展的游戏名称字典做一次统一的近似纠错：
 * 先查显式误读表，再与当前面板类型的名称字典比较，只接受“唯一且只差一个字符”的结果。
 * 这样“训络营 → 训练营”“水瓶 → 圣水瓶”这类新误读都会自动纠正。
 */
object CocNames {
    /** 建筑与英雄面板中的名称。 */
    private val buildingNames = listOf(
        "大本营", "部落城堡", "英雄殿堂", "实验室", "铁匠铺", "宠物屋",
        "金矿", "圣水收集器", "储金罐", "圣水瓶", "暗黑重油钻井", "暗黑重油罐",
        "兵营", "训练营", "暗黑训练营", "法术工厂", "暗黑法术工厂", "建筑工人小屋", "城墙",
        "加农炮", "箭塔", "迫击炮", "防空火箭", "法师塔", "空气炮", "特斯拉电磁塔",
        "炸弹塔", "地狱之塔", "X连弩", "投石炮", "鹰炮",
        "野蛮人之王", "弓箭女皇", "大守护者", "飞盾战神", "亡灵王子"
    )

    /** 军队升级面板中的兵种与法术。 */
    private val armyNames = listOf(
        "野蛮人", "弓箭手", "巨人", "哥布林", "炸弹人", "气球兵", "法师", "天使",
        "飞龙", "皮卡超人", "野猪骑士", "亡灵", "女武神", "石头人", "雷电飞龙",
        "掘地矿工", "雪怪", "猎手", "泰坦", "熔岩猎犬", "亡灵飞龙",
        "疗伤法术", "狂暴法术", "雷电法术", "冰冻法术", "隐形法术", "弹跳法术",
        "急速法术", "毒药法术", "地震法术", "骷髅法术", "蝙蝠法术", "召唤法术", "复活法术"
    )

    /** 已知的固定误读，优先于近似匹配。 */
    private val explicit = mapOf(
        "金p" to "金矿",
        "金护" to "金矿",
        "金尸" to "金矿",
        "伤法术" to "疗伤法术",
        "療傷法術" to "疗伤法术",
        "训络营" to "训练营",
        "训煉营" to "训练营",
        "水瓶" to "圣水瓶",
        "圣水并" to "圣水瓶",
        "聖水瓶" to "圣水瓶",
        // OCR 有时只读到“笑”一个字（英雄殿堂名称残缺）。
        "笑" to "英雄殿堂",
        "英雄圣殿" to "英雄殿堂"
    )

    /**
     * 是否为字典中的标准名称。用于名称合法性判断：像“圣水瓶”“建筑工人小屋”这种
     * 本身含“圣水/工人”等通用词的建筑名，不能因为关键字过滤被误删。
     */
    fun isKnownName(raw: String): Boolean {
        val key = compact(raw.trim())
        if (key.isEmpty()) return false
        return explicit.containsKey(key) || buildingNames.any { it == key } || armyNames.any { it == key }
    }

    /**
     * @param militaryPanel true 表示军队升级面板，false 表示建筑与英雄面板，null 表示未知（两个字典合并）。
     */
    fun correct(raw: String, militaryPanel: Boolean?): String {
        val trimmed = raw.trim()
        val key = compact(trimmed)
        if (key.isEmpty()) return trimmed
        explicit[key]?.let { return it }
        val primary = when (militaryPanel) {
            true -> armyNames
            false -> buildingNames
            null -> buildingNames + armyNames
        }
        if (primary.any { it == key }) return trimmed
        // 只在“唯一且只差一个字符”时纠正，避免把正确的短名称改成另一个长名称。
        val candidates = primary.map { it to distance(key, it) }.filter { it.second <= 1 }
        if (candidates.isEmpty()) return trimmed
        val best = candidates.minByOrNull { it.second } ?: return trimmed
        if (candidates.count { it.second == best.second } != 1) return trimmed
        return best.first
    }

    private fun compact(text: String): String = text.lowercase().replace(Regex("\\s+"), "")

    private fun distance(first: String, second: String): Int {
        if (first == second) return 0
        if (first.isEmpty()) return second.length
        if (second.isEmpty()) return first.length
        var previous = IntArray(second.length + 1) { it }
        var current = IntArray(second.length + 1)
        for (i in 1..first.length) {
            current[0] = i
            for (j in 1..second.length) {
                val cost = if (first[i - 1] == second[j - 1]) 0 else 1
                current[j] = minOf(current[j - 1] + 1, previous[j] + 1, previous[j - 1] + cost)
            }
            val swap = previous
            previous = current
            current = swap
        }
        return previous[second.length]
    }
}
