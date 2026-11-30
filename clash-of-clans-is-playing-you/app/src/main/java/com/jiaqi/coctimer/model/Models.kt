package com.jiaqi.coctimer.model

import java.util.UUID

const val DEFAULT_ACCOUNT_ID = "default-account"

data class GameAccount(
    val id: String = UUID.randomUUID().toString(),
    val name: String,
    val createdAt: Long = System.currentTimeMillis()
)

enum class World(val label: String) {
    HOME("主世界"),
    BUILDER("建筑大师基地"),
    CAPITAL("部落都城");

    companion object {
        fun fromStored(value: String?): World = entries.firstOrNull { it.name == value } ?: HOME
    }
}

enum class TaskKind(val label: String) {
    BUILDING("建筑升级"),
    RESEARCH("实验研究");

    companion object {
        fun fromStored(value: String?): TaskKind = entries.firstOrNull { it.name == value } ?: BUILDING
    }
}

enum class TimerSemantics {
    UNKNOWN,
    WORK_REMAINING,
    WALL_REMAINING;

    companion object {
        fun fromStored(value: String?): TimerSemantics = entries.firstOrNull { it.name == value } ?: UNKNOWN
    }
}

data class Boost(
    val world: World,
    val kind: TaskKind?,
    val factor: Int,
    val startedAt: Long,
    val endsAt: Long,
    val source: String = "OCR",
    val accountId: String = DEFAULT_ACCOUNT_ID
) {
    fun appliesTo(taskWorld: World, taskKind: TaskKind, at: Long): Boolean =
        at < endsAt && world == taskWorld && (kind == null || kind == taskKind)
}

data class UpgradeTask(
    val id: String = UUID.randomUUID().toString(),
    val world: World,
    val kind: TaskKind,
    val name: String,
    val rawRemainingSeconds: Long,
    val observedAt: Long,
    val finishAt: Long,
    val source: String = "OCR",
    val slot: String = "",
    val confirmedReadings: Int = 1,
    val semantics: TimerSemantics = TimerSemantics.UNKNOWN,
    val rateFactor: Int = 1,
    val alarmEnabled: Boolean = true,
    val accountId: String = DEFAULT_ACCOUNT_ID,
    val missingAfterFinish: Int = 0,
    val pendingName: String? = null,
    val pendingNameReadings: Int = 0,
    val pendingRawSeconds: Long? = null,
    val pendingRawObservedAt: Long = 0,
    val pendingRawReadings: Int = 0
)
