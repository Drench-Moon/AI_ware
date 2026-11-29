package com.jiaqi.coctimer.alarm

import android.app.Activity
import android.app.NotificationManager
import android.os.Build
import android.os.Bundle
import android.view.WindowManager
import android.widget.Button
import android.widget.TextView
import com.jiaqi.coctimer.R
import com.jiaqi.coctimer.data.TimerStore
import com.jiaqi.coctimer.model.TaskKind
import com.jiaqi.coctimer.model.UpgradeTask
import com.jiaqi.coctimer.model.World

class AlarmActivity : Activity() {
    private var task: UpgradeTask? = null

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
            setShowWhenLocked(true)
            setTurnScreenOn(true)
        } else {
            @Suppress("DEPRECATION")
            window.addFlags(
                WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED or
                    WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON
            )
        }
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        setContentView(R.layout.activity_alarm)

        val id = intent.getStringExtra(AlarmScheduler.EXTRA_TASK_ID)
        val now = System.currentTimeMillis()
        val store = TimerStore(this)
        task = store.task(id) ?: UpgradeTask(
            id = id ?: "test-alarm",
            world = World.HOME,
            kind = TaskKind.BUILDING,
            name = "测试闹钟",
            rawRemainingSeconds = 1,
            observedAt = now,
            finishAt = now,
            source = "测试"
        )
        task?.let {
            findViewById<TextView>(R.id.alarmTitle).text = "${store.accountName(it.accountId)} · ${it.world.label} · ${it.kind.label}"
            findViewById<TextView>(R.id.alarmMessage).text = "${it.name}\n预计已经完成，请回到游戏确认"
        }
        findViewById<Button>(R.id.dismissButton).setOnClickListener { finishAlarm() }
        findViewById<Button>(R.id.snoozeButton).setOnClickListener {
            val current = task ?: return@setOnClickListener
            AlarmScheduler.schedule(this, current, System.currentTimeMillis() + 5L * 60L * 1_000L)
            finishAlarm()
        }
    }

    override fun onBackPressed() {
        finishAlarm()
    }

    private fun finishAlarm() {
        task?.let {
            getSystemService(NotificationManager::class.java).cancel(it.id.hashCode())
        }
        finish()
    }
}
