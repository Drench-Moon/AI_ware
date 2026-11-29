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
                UsageEvents.Event.MOVE_TO_FOREGROUND -> foregroundPackage = packageName
                UsageEvents.Event.ACTIVITY_PAUSED,
                UsageEvents.Event.MOVE_TO_BACKGROUND -> if (foregroundPackage == packageName) foregroundPackage = null
            }
        }
        initialized = true
        lastQueryAt = now
        return foregroundPackage?.let(::isClashOfClans) == true
    }

    fun currentPackage(): String? = foregroundPackage

    companion object {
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
