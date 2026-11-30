package com.jiaqi.coctimer.alarm

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.media.AudioAttributes
import android.media.RingtoneManager
import android.os.Build
import com.jiaqi.coctimer.MainActivity
import com.jiaqi.coctimer.R
import com.jiaqi.coctimer.data.TimerStore
import com.jiaqi.coctimer.model.TaskKind
import com.jiaqi.coctimer.model.UpgradeTask
import com.jiaqi.coctimer.model.World

class AlarmReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        val store = TimerStore(context)
        if (!store.masterEnabled) return
        val id = intent.getStringExtra(AlarmScheduler.EXTRA_TASK_ID) ?: return
        val now = System.currentTimeMillis()
        val task = store.task(id) ?: if (id == "test-alarm") {
            UpgradeTask(
                id = id,
                world = World.HOME,
                kind = TaskKind.BUILDING,
                name = "测试闹钟",
                rawRemainingSeconds = 1,
                observedAt = now,
                finishAt = now,
                source = "测试"
            )
        } else {
            null
        } ?: return

        if (task.finishAt > now + 30_000L) {
            AlarmScheduler.schedule(context, task)
            return
        }
        showAlarm(context, task)
    }

    private fun showAlarm(context: Context, task: UpgradeTask) {
        val store = TimerStore(context)
        val accountName = store.accountName(task.accountId)
        val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val sound = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM)
            val channel = NotificationChannel(CHANNEL_ID, "升级完成闹钟", NotificationManager.IMPORTANCE_HIGH).apply {
                description = "建筑升级与实验研究完成提醒"
                enableVibration(true)
                vibrationPattern = longArrayOf(0, 500, 400, 500, 400, 800)
                lightColor = Color.GREEN
                enableLights(true)
                setSound(sound, AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).build())
                lockscreenVisibility = Notification.VISIBILITY_PRIVATE
                setShowBadge(true)
            }
            manager.createNotificationChannel(channel)
        }

        val fullScreen = PendingIntent.getActivity(
            context,
            task.id.hashCode() xor 0x33C1,
            Intent(context, AlarmActivity::class.java).apply {
                putExtra(AlarmScheduler.EXTRA_TASK_ID, task.id)
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)
            },
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        val builder = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            Notification.Builder(context, CHANNEL_ID)
        } else {
            @Suppress("DEPRECATION")
            Notification.Builder(context)
        }
        val notification = builder
            .setSmallIcon(R.drawable.ic_notification)
            .setContentTitle("$accountName · ${task.world.label} · ${task.kind.label}")
            .setContentText("${task.name} 已完成，请回到游戏确认")
            .setStyle(Notification.BigTextStyle().bigText("${task.name} 已完成，请回到游戏确认"))
            .setCategory(Notification.CATEGORY_ALARM)
            .setVisibility(Notification.VISIBILITY_PRIVATE)
            .setOngoing(true)
            .setAutoCancel(false)
            .setFullScreenIntent(fullScreen, true)
            .setContentIntent(fullScreen)
            .setPriority(Notification.PRIORITY_MAX)
            .setVibrate(longArrayOf(0, 500, 400, 500, 400, 800))
            .setSound(RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM))
            .setShowWhen(true)
            .setWhen(task.finishAt)
            .setGroup(GROUP_KEY)
            .setNumber(completedTaskCount(store))
            .build()
            .apply { flags = flags or Notification.FLAG_INSISTENT }
        manager.notify(task.id.hashCode(), notification)
        updateBadge(context)
    }

    companion object {
        const val CHANNEL_ID = "coc_upgrade_alarms"
        private const val BADGE_CHANNEL_ID = "coc_completion_badge"
        private const val GROUP_KEY = "coc_completed_upgrades"
        private const val BADGE_NOTIFICATION_ID = 41_900_001

        fun dismiss(context: Context, taskId: String) {
            val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
            manager.cancel(taskId.hashCode())
            updateBadge(context)
        }

        private fun updateBadge(context: Context) {
            val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
            val count = completedTaskCount(TimerStore(context))
            if (count <= 0) {
                manager.cancel(BADGE_NOTIFICATION_ID)
                return
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                val channel = NotificationChannel(
                    BADGE_CHANNEL_ID,
                    "完成项目数字角标",
                    NotificationManager.IMPORTANCE_LOW
                ).apply {
                    description = "在支持的应用图标上显示待确认完成项目数量"
                    setShowBadge(true)
                    setSound(null, null)
                    enableVibration(false)
                }
                manager.createNotificationChannel(channel)
            }
            val openApp = PendingIntent.getActivity(
                context,
                BADGE_NOTIFICATION_ID,
                Intent(context, MainActivity::class.java),
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )
            val builder = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                Notification.Builder(context, BADGE_CHANNEL_ID)
            } else {
                @Suppress("DEPRECATION")
                Notification.Builder(context)
            }
            val summary = builder
                .setSmallIcon(R.drawable.ic_notification)
                .setContentTitle("$count 个升级项目已完成")
                .setContentText("打开 Game plays you 查看并确认")
                .setNumber(count)
                .setGroup(GROUP_KEY)
                .setGroupSummary(true)
                .setContentIntent(openApp)
                .setOngoing(true)
                .setAutoCancel(false)
                .setOnlyAlertOnce(true)
                .setPriority(Notification.PRIORITY_LOW)
                .build()
            manager.notify(BADGE_NOTIFICATION_ID, summary)
        }

        private fun completedTaskCount(store: TimerStore): Int {
            val now = System.currentTimeMillis()
            return store.tasks().count {
                it.alarmEnabled && it.finishAt <= now && it.source != "测试"
            }
        }
    }
}
