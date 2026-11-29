package com.jiaqi.coctimer.alarm

import android.app.AlarmManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.os.Build
import com.jiaqi.coctimer.MainActivity
import com.jiaqi.coctimer.data.TimerStore
import com.jiaqi.coctimer.model.UpgradeTask

object AlarmScheduler {
    const val EXTRA_TASK_ID = "task_id"

    fun rescheduleAll(context: Context) {
        val store = TimerStore(context)
        val tasks = store.tasks()
        val now = System.currentTimeMillis()
        tasks.forEach { task ->
            if (store.masterEnabled && task.alarmEnabled && task.finishAt > now + 500L) {
                schedule(context, task, task.finishAt)
            } else {
                cancel(context, task.id)
            }
        }
    }

    fun schedule(context: Context, task: UpgradeTask, triggerAt: Long = task.finishAt) {
        val alarmManager = context.getSystemService(Context.ALARM_SERVICE) as AlarmManager
        val operation = alarmIntent(context, task, triggerAt)
        if (canScheduleExact(context)) {
            val showIntent = PendingIntent.getActivity(
                context,
                task.id.hashCode() xor 0x51A7,
                Intent(context, MainActivity::class.java),
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )
            alarmManager.setAlarmClock(AlarmManager.AlarmClockInfo(triggerAt, showIntent), operation)
        } else {
            alarmManager.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAt, operation)
        }
    }

    fun cancel(context: Context, taskId: String) {
        val alarmManager = context.getSystemService(Context.ALARM_SERVICE) as AlarmManager
        val intent = Intent(context, AlarmReceiver::class.java)
        val pending = PendingIntent.getBroadcast(
            context,
            taskId.hashCode(),
            intent,
            PendingIntent.FLAG_NO_CREATE or PendingIntent.FLAG_IMMUTABLE
        ) ?: return
        alarmManager.cancel(pending)
        pending.cancel()
    }

    fun cancelAndDismiss(context: Context, taskId: String) {
        cancel(context, taskId)
        AlarmReceiver.dismiss(context, taskId)
    }

    fun cancelAll(context: Context) {
        TimerStore(context).tasks().forEach { cancelAndDismiss(context, it.id) }
        cancelAndDismiss(context, "test-alarm")
    }

    fun canScheduleExact(context: Context): Boolean {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) return true
        val manager = context.getSystemService(Context.ALARM_SERVICE) as AlarmManager
        return manager.canScheduleExactAlarms()
    }

    private fun alarmIntent(context: Context, task: UpgradeTask, triggerAt: Long): PendingIntent {
        val intent = Intent(context, AlarmReceiver::class.java).apply {
            putExtra(EXTRA_TASK_ID, task.id)
            putExtra("scheduled_for", triggerAt)
        }
        return PendingIntent.getBroadcast(
            context,
            task.id.hashCode(),
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
    }
}
