package com.jiaqi.coctimer.detection

import android.app.AppOpsManager
import android.app.usage.UsageEvents
import android.app.usage.UsageStatsManager
import android.content.Context
import android.os.Build
import android.os.Process

class ForegroundAppMonitor(context: Context) {
    private val appContext = context.applicationContext
    private val usageManager = appContext.getSystemService(Context.USAGE_STATS_SERVICE) as UsageStatsManager
    private var initialized = false
    private var lastQueryAt = 0L
    private var foregroundPackage: String? = null
    private var lastGameForegroundAt = 0L
    private var lastOtherForegroundAt = 0L

    @Synchronized
    fun isGameForeground(now: Long): Boolean {
        if (!hasUsageAccess(appContext)) return false
        val start = if (initialized) (lastQueryAt - 2_000L).coerceAtLeast(0L) else now - 24L * 60L * 60L * 1_000L
        val events = runCatching { usageManager.queryEvents(start, now + 1_000L) }.getOrNull() ?: return false
        val event = UsageEvents.Event()
        while (events.hasNextEvent()) {
            events.getNextEvent(event)
            val packageName = event.packageName ?: continue
            when (event.eventType) {
                UsageEvents.Event.ACTIVITY_RESUMED,
                UsageEvents.Event.MOVE_TO_FOREGROUND -> {
                    foregroundPackage = packageName
                    val eventAt = event.timeStamp.takeIf { it > 0L } ?: now
                    when {
                        isClashOfClans(packageName) -> lastGameForegroundAt = eventAt
                        packageName == appContext.packageName || isSystemPackage(packageName) -> Unit
                        else -> lastOtherForegroundAt = eventAt
                    }
                }
                UsageEvents.Event.ACTIVITY_PAUSED,
                UsageEvents.Event.MOVE_TO_BACKGROUND -> if (foregroundPackage == packageName) foregroundPackage = null
            }
        }
        initialized = true
        lastQueryAt = now
        return foregroundPackage?.let(::isClashOfClans) == true
    }

    @Synchronized
    fun isGameLikelyVisibleBehindApp(): Boolean = isGameBehindAppWindow(
        foregroundPackage = foregroundPackage,
        ownPackage = appContext.packageName,
        lastGameAt = lastGameForegroundAt,
        lastOtherAt = lastOtherForegroundAt
    )

    fun currentPackage(): String? = foregroundPackage

    companion object {
        fun isGameBehindAppWindow(
            foregroundPackage: String?,
            ownPackage: String,
            lastGameAt: Long,
            lastOtherAt: Long
        ): Boolean = lastGameAt > 0L && lastGameAt >= lastOtherAt &&
            (foregroundPackage == null || foregroundPackage == ownPackage)

        private fun isSystemPackage(packageName: String): Boolean {
            val value = packageName.lowercase()
            return value == "android" || "systemui" in value || "launcher" in value
        }

        fun hasUsageAccess(context: Context): Boolean {
            val appOps = context.getSystemService(Context.APP_OPS_SERVICE) as AppOpsManager
            val mode = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                appOps.unsafeCheckOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), context.packageName)
            } else {
                @Suppress("DEPRECATION")
                appOps.checkOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), context.packageName)
            }
            return mode == AppOpsManager.MODE_ALLOWED
        }

        fun isClashOfClans(packageName: String): Boolean {
            val value = packageName.lowercase()
            return "clashofclans" in value || ("supercell" in value && "clash" in value)
        }
    }
}
