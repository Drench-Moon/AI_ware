package com.jiaqi.coctimer.alarm

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import com.jiaqi.coctimer.data.TimerStore

class BootReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action != Intent.ACTION_BOOT_COMPLETED) return
        if (TimerStore(context).masterEnabled) {
            AlarmScheduler.rescheduleAll(context)
        }
    }
}
