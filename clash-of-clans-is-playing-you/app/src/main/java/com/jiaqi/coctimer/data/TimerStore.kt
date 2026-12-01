package com.jiaqi.coctimer.data

import android.content.Context
import com.jiaqi.coctimer.model.Boost
import com.jiaqi.coctimer.model.DEFAULT_ACCOUNT_ID
import com.jiaqi.coctimer.model.GameAccount
import com.jiaqi.coctimer.model.TaskKind
import com.jiaqi.coctimer.model.TimerSemantics
import com.jiaqi.coctimer.model.UpgradeTask
import com.jiaqi.coctimer.model.World
import org.json.JSONArray
import org.json.JSONObject

class TimerStore(context: Context) {
    private val appContext = context.applicationContext
    private val prefs = appContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)

    @Synchronized
    fun accounts(): List<GameAccount> {
        val stored = readAccounts().sortedBy { it.createdAt }
        if (stored.isNotEmpty()) return stored
        val default = GameAccount(id = DEFAULT_ACCOUNT_ID, name = "账号 1", createdAt = 0L)
        saveAccounts(listOf(default))
        return listOf(default)
    }

    fun activeAccount(): GameAccount {
        val list = accounts()
        return list.firstOrNull { it.id == activeAccountId } ?: list.first().also { activeAccountId = it.id }
    }

    fun accountName(accountId: String): String =
        accounts().firstOrNull { it.id == accountId }?.name ?: "未命名账号"

    var activeAccountId: String
        get() = prefs.getString(KEY_ACTIVE_ACCOUNT, DEFAULT_ACCOUNT_ID) ?: DEFAULT_ACCOUNT_ID
        set(value) = prefs.edit().putString(KEY_ACTIVE_ACCOUNT, value).apply()

    @Synchronized
    fun addAccount(name: String): GameAccount {
        val account = GameAccount(name = name.trim())
        saveAccounts(readAccounts().ifEmpty { listOf(GameAccount(id = DEFAULT_ACCOUNT_ID, name = "账号 1", createdAt = 0L)) } + account)
        activeAccountId = account.id
        return account
    }

    @Synchronized
    fun renameAccount(id: String, name: String) {
        saveAccounts(accounts().map { if (it.id == id) it.copy(name = name.trim()) else it })
    }

    @Synchronized
    fun deleteAccount(id: String): Boolean {
        val current = accounts()
        if (current.size <= 1 || current.none { it.id == id }) return false
        saveTasks(readTasks().filterNot { it.accountId == id })
        saveBoosts(readBoosts().filterNot { it.accountId == id })
        val remaining = current.filterNot { it.id == id }
        saveAccounts(remaining)
        if (activeAccountId == id) activeAccountId = remaining.first().id
        return true
    }

    private fun readAccounts(): List<GameAccount> {
        val result = mutableListOf<GameAccount>()
        val array = runCatching { JSONArray(prefs.getString(KEY_ACCOUNTS, "[]")) }.getOrNull() ?: return result
        for (index in 0 until array.length()) {
            val item = array.optJSONObject(index) ?: continue
            val id = item.optString("id").takeIf { it.isNotBlank() } ?: continue
            val name = item.optString("name").trim().takeIf { it.isNotEmpty() } ?: continue
            result += GameAccount(id, name, item.optLong("createdAt", index.toLong()))
        }
        return result
    }

    @Synchronized
    private fun saveAccounts(accounts: List<GameAccount>) {
        prefs.edit().putString(KEY_ACCOUNTS, JSONArray().apply {
            accounts.forEach { account ->
                put(JSONObject().apply {
                    put("id", account.id)
                    put("name", account.name)
                    put("createdAt", account.createdAt)
                })
            }
        }.toString()).apply()
    }

    @Synchronized
    fun tasks(): List<UpgradeTask> = readTasks().sortedBy { it.finishAt }

    @Synchronized
    fun boosts(): List<Boost> = readBoosts()

    @Synchronized
    fun saveTasks(tasks: List<UpgradeTask>) {
        prefs.edit().putString(KEY_TASKS, JSONArray().apply {
            tasks.forEach { put(taskToJson(it)) }
        }.toString()).apply()
    }

    @Synchronized
    fun saveBoosts(boosts: List<Boost>) {
        prefs.edit().putString(KEY_BOOSTS, JSONArray().apply {
            boosts.forEach { boost ->
                put(JSONObject().apply {
                    put("world", boost.world.name)
                    put("kind", boost.kind?.name ?: "")
                    put("factor", boost.factor)
                    put("startedAt", boost.startedAt)
                    put("endsAt", boost.endsAt)
                    put("source", boost.source)
                    put("accountId", boost.accountId)
                })
            }
        }.toString()).apply()
    }

    @Synchronized
    fun saveDetection(tasks: List<UpgradeTask>, boosts: List<Boost>) {
        prefs.edit()
            .putString(KEY_TASKS, JSONArray().apply { tasks.forEach { put(taskToJson(it)) } }.toString())
            .putString(KEY_BOOSTS, JSONArray().apply {
                boosts.forEach { boost ->
                    put(JSONObject().apply {
                        put("world", boost.world.name)
                        put("kind", boost.kind?.name ?: "")
                        put("factor", boost.factor)
                        put("startedAt", boost.startedAt)
                        put("endsAt", boost.endsAt)
                        put("source", boost.source)
                    put("accountId", boost.accountId)
                    })
                }
            }.toString())
            .apply()
    }

    @Synchronized
    fun deleteTask(id: String) {
        saveTasks(readTasks().filterNot { it.id == id })
    }

    fun task(id: String?): UpgradeTask? = tasks().firstOrNull { it.id == id }

    var masterEnabled: Boolean
        get() = prefs.getBoolean(KEY_MASTER_ENABLED, false)
        set(value) = prefs.edit().putBoolean(KEY_MASTER_ENABLED, value).apply()

    var captureActive: Boolean
        get() = prefs.getBoolean(KEY_CAPTURE_ACTIVE, false)
        set(value) = prefs.edit().putBoolean(KEY_CAPTURE_ACTIVE, value).apply()

    var worldMode: Int
        get() = prefs.getInt(KEY_WORLD_MODE, 0)
        set(value) = prefs.edit().putInt(KEY_WORLD_MODE, value).apply()

    var diagnostics: String
        get() = prefs.getString(KEY_DIAGNOSTICS, "尚未识别。开启后返回游戏，并打开能看到倒计时的界面。") ?: ""
        set(value) = prefs.edit().putString(KEY_DIAGNOSTICS, value.take(5_000)).apply()

    var lastUpdateCheckAt: Long
        get() = prefs.getLong(KEY_LAST_UPDATE_CHECK, 0L)
        set(value) = prefs.edit().putLong(KEY_LAST_UPDATE_CHECK, value).apply()

    @Synchronized
    fun resetLegacyOcrTasks(): List<UpgradeTask> {
        if (prefs.getBoolean(KEY_STRICT_OCR_RESET, false)) return emptyList()
        val existing = readTasks()
        val removed = existing.filter { it.source.startsWith("OCR") }
        saveTasks(existing.filterNot { it.source.startsWith("OCR") })
        prefs.edit().putBoolean(KEY_STRICT_OCR_RESET, true).apply()
        if (removed.isNotEmpty()) {
            diagnostics = "已清除 ${removed.size} 个旧版自动识别项目及其闹钟；手动补录/校正项目已保留。"
        }
        return removed
    }

    @Synchronized
    fun prune(now: Long) {
        saveBoosts(readBoosts().filter { it.endsAt >= now - 60_000L })
    }

    private fun readTasks(): List<UpgradeTask> {
        val result = mutableListOf<UpgradeTask>()
        val array = runCatching { JSONArray(prefs.getString(KEY_TASKS, "[]")) }.getOrNull() ?: return result
        for (index in 0 until array.length()) {
            val item = array.optJSONObject(index) ?: continue
            val id = item.optString("id").takeIf { it.isNotBlank() } ?: continue
            val finishAt = item.optLong("finishAt", 0L)
            if (finishAt <= 0L) continue
            result += UpgradeTask(
                id = id,
                world = World.fromStored(item.optString("world")),
                kind = TaskKind.fromStored(item.optString("kind")),
                name = item.optString("name", "未命名项目"),
                rawRemainingSeconds = item.optLong("raw", 1L).coerceAtLeast(1L),
                observedAt = item.optLong("observedAt", finishAt),
                finishAt = finishAt,
                source = item.optString("source", "OCR"),
                slot = item.optString("slot"),
                confirmedReadings = item.optInt("confirmedReadings", 1),
                semantics = TimerSemantics.fromStored(item.optString("semantics")),
                rateFactor = item.optInt("rateFactor", 1),
                alarmEnabled = item.optBoolean("alarmEnabled", true),
                accountId = item.optString("accountId").ifBlank { DEFAULT_ACCOUNT_ID },
                missingAfterFinish = item.optInt("missingAfterFinish", 0).coerceAtLeast(0),
                pendingName = item.optString("pendingName").takeIf { it.isNotBlank() },
                pendingNameReadings = item.optInt("pendingNameReadings", 0).coerceAtLeast(0),
                pendingRawSeconds = item.optLong("pendingRawSeconds", -1L).takeIf { it >= 0 },
                pendingRawObservedAt = item.optLong("pendingRawObservedAt", 0L),
                pendingRawReadings = item.optInt("pendingRawReadings", 0).coerceAtLeast(0)
            )
        }
        return result
    }

    private fun readBoosts(): List<Boost> {
        val result = mutableListOf<Boost>()
        val array = runCatching { JSONArray(prefs.getString(KEY_BOOSTS, "[]")) }.getOrNull() ?: return result
        for (index in 0 until array.length()) {
            val item = array.optJSONObject(index) ?: continue
            val factor = item.optInt("factor", 1)
            val endsAt = item.optLong("endsAt", 0L)
            if (factor <= 1 || endsAt <= 0L) continue
            val kind = item.optString("kind").takeIf { it.isNotBlank() }?.let(TaskKind::fromStored)
            result += Boost(
                world = World.fromStored(item.optString("world")),
                kind = kind,
                factor = factor,
                startedAt = item.optLong("startedAt", endsAt - 3_600_000L),
                endsAt = endsAt,
                source = item.optString("source", "OCR"),
                accountId = item.optString("accountId").ifBlank { DEFAULT_ACCOUNT_ID }
            )
        }
        return result
    }

    private fun taskToJson(task: UpgradeTask): JSONObject = JSONObject().apply {
        put("id", task.id)
        put("world", task.world.name)
        put("kind", task.kind.name)
        put("name", task.name)
        put("raw", task.rawRemainingSeconds)
        put("observedAt", task.observedAt)
        put("finishAt", task.finishAt)
        put("source", task.source)
        put("slot", task.slot)
        put("confirmedReadings", task.confirmedReadings)
        put("semantics", task.semantics.name)
        put("rateFactor", task.rateFactor)
        put("alarmEnabled", task.alarmEnabled)
        put("accountId", task.accountId)
        put("missingAfterFinish", task.missingAfterFinish)
        put("pendingName", task.pendingName ?: "")
        put("pendingNameReadings", task.pendingNameReadings)
        put("pendingRawSeconds", task.pendingRawSeconds ?: -1L)
        put("pendingRawObservedAt", task.pendingRawObservedAt)
        put("pendingRawReadings", task.pendingRawReadings)
    }

    companion object {
        private const val PREFS_NAME = "coc_timer_data"
        private const val KEY_TASKS = "tasks"
        private const val KEY_BOOSTS = "boosts"
        private const val KEY_ACCOUNTS = "accounts"
        private const val KEY_ACTIVE_ACCOUNT = "active_account"
        private const val KEY_MASTER_ENABLED = "master_enabled"
        private const val KEY_CAPTURE_ACTIVE = "capture_active"
        private const val KEY_WORLD_MODE = "world_mode"
        private const val KEY_DIAGNOSTICS = "diagnostics"
        private const val KEY_LAST_UPDATE_CHECK = "last_update_check"
        private const val KEY_STRICT_OCR_RESET = "strict_ocr_reset_v8"
    }
}
