package com.jiaqi.coctimer.detection

import android.annotation.SuppressLint
import android.content.Context
import android.content.Intent
import android.graphics.PixelFormat
import android.graphics.Rect
import android.graphics.drawable.GradientDrawable
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import android.view.Gravity
import android.view.MotionEvent
import android.view.View
import android.view.ViewConfiguration
import android.view.WindowManager
import android.widget.Button
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import com.jiaqi.coctimer.MainActivity
import com.jiaqi.coctimer.data.TimerStore
import com.jiaqi.coctimer.model.World
import kotlin.math.abs
import kotlin.math.min

class FloatingOverlayController(
    private val context: Context,
    private val store: TimerStore
) {
    private val windowManager = context.getSystemService(Context.WINDOW_SERVICE) as WindowManager
    private val handler = Handler(Looper.getMainLooper())
    private var ballView: TextView? = null
    private var panelView: View? = null
    private var panelText: TextView? = null
    private var accountText: TextView? = null
    private var expanded = false

    private val refreshRunnable = object : Runnable {
        override fun run() {
            if (!expanded) return
            renderPanel()
            handler.postDelayed(this, REFRESH_INTERVAL_MS)
        }
    }

    fun show() {
        if (!Settings.canDrawOverlays(context)) {
            destroy()
            return
        }
        if (ballView != null) return
        val size = dp(58)
        val params = overlayParams(size, size).apply {
            x = dp(12)
            y = context.resources.displayMetrics.heightPixels / 3
        }
        val ball = TextView(context).apply {
            text = "COC"
            textSize = 15f
            gravity = Gravity.CENTER
            setTextColor(0xFFFFFFFF.toInt())
            setTypeface(typeface, android.graphics.Typeface.BOLD)
            background = GradientDrawable().apply {
                shape = GradientDrawable.OVAL
                setColor(0xE624704F.toInt())
                setStroke(dp(2), 0xFFFFFFFF.toInt())
            }
            elevation = dp(8).toFloat()
            contentDescription = "部落计时助手悬浮球，点击查看当前升级与研究"
        }
        installDragAndClick(ball, params, size)
        try {
            windowManager.addView(ball, params)
            ballView = ball
        } catch (_: Exception) {
            ballView = null
        }
    }

    fun refresh() {
        if (!Settings.canDrawOverlays(context)) {
            destroy()
            return
        }
        show()
        if (expanded) renderPanel()
    }

    fun visibleBounds(): List<Rect> = listOfNotNull(ballView, panelView).mapNotNull { view ->
        if (!view.isAttachedToWindow) return@mapNotNull null
        val bounds = Rect()
        if (view.getGlobalVisibleRect(bounds)) bounds else null
    }

    fun destroy() {
        handler.removeCallbacks(refreshRunnable)
        expanded = false
        panelView?.let { runCatching { windowManager.removeViewImmediate(it) } }
        ballView?.let { runCatching { windowManager.removeViewImmediate(it) } }
        panelView = null
        ballView = null
        panelText = null
        accountText = null
    }

    @SuppressLint("ClickableViewAccessibility")
    private fun installDragAndClick(view: View, params: WindowManager.LayoutParams, size: Int) {
        val touchSlop = ViewConfiguration.get(context).scaledTouchSlop
        var downX = 0f
        var downY = 0f
        var startX = 0
        var startY = 0
        var dragged = false
        view.setOnTouchListener { _, event ->
            when (event.actionMasked) {
                MotionEvent.ACTION_DOWN -> {
                    downX = event.rawX
                    downY = event.rawY
                    startX = params.x
                    startY = params.y
                    dragged = false
                    true
                }
                MotionEvent.ACTION_MOVE -> {
                    val dx = event.rawX - downX
                    val dy = event.rawY - downY
                    if (abs(dx) > touchSlop || abs(dy) > touchSlop) dragged = true
                    if (dragged) {
                        params.x = (startX + dx.toInt()).coerceIn(
                            0,
                            (context.resources.displayMetrics.widthPixels - size).coerceAtLeast(0)
                        )
                        params.y = (startY + dy.toInt()).coerceIn(
                            0,
                            (context.resources.displayMetrics.heightPixels - size).coerceAtLeast(0)
                        )
                        runCatching { windowManager.updateViewLayout(view, params) }
                    }
                    true
                }
                MotionEvent.ACTION_UP -> {
                    if (!dragged) togglePanel()
                    true
                }
                MotionEvent.ACTION_CANCEL -> true
                else -> false
            }
        }
    }

    private fun togglePanel() {
        if (expanded) {
            collapsePanel()
        } else {
            expandPanel()
        }
    }

    private fun expandPanel() {
        if (panelView != null || !Settings.canDrawOverlays(context)) return
        val metrics = context.resources.displayMetrics
        val width = min(dp(360), metrics.widthPixels - dp(24)).coerceAtLeast(dp(240))
        val height = min(dp(480), metrics.heightPixels * 3 / 4).coerceAtLeast(dp(280))
        val params = overlayParams(width, height).apply {
            x = (metrics.widthPixels - width - dp(12)).coerceAtLeast(0)
            y = dp(72)
        }
        val root = LinearLayout(context).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(16), dp(12), dp(16), dp(12))
            background = GradientDrawable().apply {
                cornerRadius = dp(18).toFloat()
                setColor(0xF7F7F2E8.toInt())
                setStroke(dp(1), 0xFF9AAEA2.toInt())
            }
        }
        val header = LinearLayout(context).apply { orientation = LinearLayout.HORIZONTAL }
        header.addView(TextView(context).apply {
            text = "Game plays you\n当前升级与研究"
            textSize = 18f
            setTextColor(0xFF142A24.toInt())
            setTypeface(typeface, android.graphics.Typeface.BOLD)
            layoutParams = LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f)
        })
        header.addView(Button(context).apply {
            text = "收起"
            setOnClickListener { collapsePanel() }
        })
        root.addView(header)
        val account = TextView(context).apply {
            textSize = 14f
            setTextColor(0xFF52645D.toInt())
            setPadding(0, dp(4), 0, dp(8))
        }
        accountText = account
        root.addView(account)
        val tasks = TextView(context).apply {
            textSize = 15f
            setTextColor(0xFF1D332B.toInt())
            setPadding(dp(4), dp(4), dp(4), dp(12))
        }
        panelText = tasks
        root.addView(ScrollView(context).apply {
            addView(tasks)
        }, LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, 0, 1f))
        root.addView(Button(context).apply {
            text = "打开完整应用"
            setOnClickListener {
                collapsePanel()
                runCatching {
                    context.startActivity(
                        Intent(context, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                    )
                }
            }
        })
        try {
            windowManager.addView(root, params)
            panelView = root
            expanded = true
            renderPanel()
            handler.removeCallbacks(refreshRunnable)
            handler.postDelayed(refreshRunnable, REFRESH_INTERVAL_MS)
        } catch (_: Exception) {
            panelView = null
            panelText = null
            accountText = null
            expanded = false
        }
    }

    private fun collapsePanel() {
        handler.removeCallbacks(refreshRunnable)
        expanded = false
        panelView?.let { runCatching { windowManager.removeViewImmediate(it) } }
        panelView = null
        panelText = null
        accountText = null
    }

    private fun renderPanel() {
        val now = System.currentTimeMillis()
        val account = store.activeAccount()
        accountText?.text = "${account.name} · 每秒自动刷新"
        val tasks = store.tasks().filter { it.accountId == account.id }
        panelText?.text = World.entries.joinToString("\n\n") { world ->
            val worldTasks = tasks.filter { it.world == world }
            val body = if (worldTasks.isEmpty()) {
                "暂无记录"
            } else {
                worldTasks.joinToString("\n\n") { task ->
                    val remaining = ((task.finishAt - now + 999L) / 1_000L).coerceAtLeast(0L)
                    val status = when {
                        task.finishAt <= now -> "已到时间"
                        else -> "剩余 ${TimeParser.formatDuration(remaining)}"
                    }
                    val review = if (task.alarmEnabled) "" else " · 待复核，暂未设闹钟"
                    "${task.kind.label} · ${task.name}\n$status$review"
                }
            }
            "${world.label}\n$body"
        }
    }

    private fun overlayParams(width: Int, height: Int): WindowManager.LayoutParams =
        WindowManager.LayoutParams(
            width,
            height,
            WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL,
            PixelFormat.TRANSLUCENT
        ).apply { gravity = Gravity.TOP or Gravity.START }

    private fun dp(value: Int): Int = (value * context.resources.displayMetrics.density).toInt()

    companion object {
        private const val REFRESH_INTERVAL_MS = 1_000L
    }
}
