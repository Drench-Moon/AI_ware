package com.jiaqi.coctimer.detection

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.graphics.Bitmap
import android.graphics.PixelFormat
import android.graphics.Point
import android.graphics.Rect
import android.hardware.display.DisplayManager
import android.hardware.display.VirtualDisplay
import android.media.Image
import android.media.ImageReader
import android.media.projection.MediaProjection
import android.media.projection.MediaProjectionManager
import android.os.Build
import android.os.Handler
import android.os.HandlerThread
import android.os.IBinder
import android.os.Looper
import android.os.PowerManager
import android.app.KeyguardManager
import android.view.Display
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.text.Text
import com.google.mlkit.vision.text.TextRecognition
import com.google.mlkit.vision.text.chinese.ChineseTextRecognizerOptions
import com.jiaqi.coctimer.MainActivity
import com.jiaqi.coctimer.R
import com.jiaqi.coctimer.alarm.AlarmReceiver
import com.jiaqi.coctimer.alarm.AlarmScheduler
import com.jiaqi.coctimer.data.TimerStore
import com.jiaqi.coctimer.model.World
import kotlin.math.max
import kotlin.math.min

class ScreenCaptureService : Service() {
    private lateinit var store: TimerStore
    private lateinit var foregroundMonitor: ForegroundAppMonitor
    private lateinit var handlerThread: HandlerThread
    private lateinit var handler: Handler
    private val recognizer by lazy {
        TextRecognition.getClient(ChineseTextRecognizerOptions.Builder().build())
    }
    private val engine = DetectionEngine()
    private lateinit var floatingOverlay: FloatingOverlayController
    private var projection: MediaProjection? = null
    private var virtualDisplay: VirtualDisplay? = null
    private var imageReader: ImageReader? = null
    private var projectionCallback: MediaProjection.Callback? = null
    private var captureWidth = 0
    private var captureHeight = 0
    private var sourceDisplayWidth = 0
    private var sourceDisplayHeight = 0
    private var processing = false
    @Volatile private var refiningPanel = false
    private var stopping = false
    private var lastWorld = World.HOME

    private val scanRunnable = object : Runnable {
        override fun run() {
            if (stopping) return
            scanOnce()
            handler.postDelayed(this, SCAN_INTERVAL_MS)
        }
    }

    override fun onCreate() {
        super.onCreate()
        isRunning = true
        store = TimerStore(this)
        foregroundMonitor = ForegroundAppMonitor(this)
        handlerThread = HandlerThread("coc-screen-ocr")
        handlerThread.start()
        handler = Handler(handlerThread.looper)
        floatingOverlay = FloatingOverlayController(this, store)
        floatingOverlay.show()
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (intent?.action == ACTION_STOP) {
            stopSelf()
            return START_NOT_STICKY
        }
        if (intent?.action == ACTION_REFRESH_OVERLAY) {
            floatingOverlay.refresh()
            return START_NOT_STICKY
        }
        if (projection != null) return START_NOT_STICKY
        val resultCode = intent?.getIntExtra(EXTRA_RESULT_CODE, 0) ?: 0
        val resultData = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            intent?.getParcelableExtra(EXTRA_RESULT_DATA, Intent::class.java)
        } else {
            @Suppress("DEPRECATION")
            intent?.getParcelableExtra(EXTRA_RESULT_DATA)
        }
        if (resultCode == 0 || resultData == null) {
            store.captureActive = false
            stopSelf()
            return START_NOT_STICKY
        }

        startCaptureForeground()
        try {
            val manager = getSystemService(Context.MEDIA_PROJECTION_SERVICE) as MediaProjectionManager
            val mediaProjection = manager.getMediaProjection(resultCode, resultData)
            val callback = object : MediaProjection.Callback() {
                override fun onStop() {
                    store.captureActive = false
                    stopSelf()
                }
            }
            projectionCallback = callback
            projection = mediaProjection
            mediaProjection.registerCallback(callback, Handler(Looper.getMainLooper()))
            store.captureActive = true
            store.diagnostics = "录屏已授权，正在等待《部落冲突》进入前台。"
            ensureDisplay()
            handler.post(scanRunnable)
        } catch (error: Exception) {
            store.captureActive = false
            store.diagnostics = "无法启动录屏：${error.message ?: error.javaClass.simpleName}"
            stopSelf()
        }
        return START_NOT_STICKY
    }

    private fun scanOnce() {
        if (!store.masterEnabled) {
            stopSelf()
            return
        }
        val power = getSystemService(Context.POWER_SERVICE) as PowerManager
        val keyguard = getSystemService(Context.KEYGUARD_SERVICE) as KeyguardManager
        if (!power.isInteractive || keyguard.isKeyguardLocked) {
            store.diagnostics = "屏幕已锁定或熄灭：实时检测暂停，已有闹钟继续。"
            return
        }
        if (!ForegroundAppMonitor.hasUsageAccess(this)) {
            store.diagnostics = "缺少“使用情况访问”权限：为避免读取其他应用，检测已暂停。闹钟不受影响。"
            return
        }
        val now = System.currentTimeMillis()
        val gameForeground = foregroundMonitor.isGameForeground(now)
        val appWindowCapture = appWindowVisible && appWindowInMultiWindow &&
            foregroundMonitor.isGameLikelyVisibleBehindApp()
        if (!gameForeground && !appWindowCapture) {
            store.diagnostics = if (appWindowVisible && appWindowInMultiWindow) {
                "小窗模式：请先从《部落冲突》进入小窗，再保持游戏画面可见。已有闹钟继续。"
            } else {
                "《部落冲突》不在前台：实时检测暂停，已有闹钟继续。"
            }
            return
        }
        if (appWindowCapture) {
            store.diagnostics = "小窗检测中：正在忽略计时助手窗口区域，已有闹钟继续。"
        }
        if (processing || refiningPanel) return
        try {
            ensureDisplay()
            val reader = imageReader ?: return
            val image = reader.acquireLatestImage() ?: return
            val bitmap = image.use { it.toBitmap() }
            if (bitmap == null) return
            processing = true
            val input = InputImage.fromBitmap(bitmap, 0)
            recognizer.process(input)
                .addOnSuccessListener { text -> onTextRecognized(text, bitmap) }
                .addOnFailureListener { error ->
                    store.diagnostics = "OCR 识别失败：${error.message ?: error.javaClass.simpleName}"
                }
                .addOnCompleteListener {
                    bitmap.recycle()
                    processing = false
                }
        } catch (error: Exception) {
            processing = false
            store.diagnostics = "画面读取失败：${error.message ?: error.javaClass.simpleName}"
        }
    }

    private fun onTextRecognized(text: Text, bitmap: Bitmap) {
        val width = bitmap.width
        val height = bitmap.height
        val lines = text.textBlocks.flatMap { block ->
            block.lines.mapNotNull { line ->
                val box = line.boundingBox ?: return@mapNotNull null
                OcrLine(line.text, box.left, box.top, box.right, box.bottom)
            }
        }
        val visibleLines = filterOwnWindow(lines, width, height)
        refineSuspiciousTimes(bitmap, visibleLines)
    }

    private fun processDetectedLines(
        visibleLines: List<OcrLine>,
        width: Int,
        height: Int,
        refined: Boolean = false
    ) {
        val now = System.currentTimeMillis()
        val previousTasks = store.tasks()
        val result = engine.process(
            lines = visibleLines,
            width = width,
            height = height,
            worldMode = store.worldMode,
            previousWorld = lastWorld,
            oldTasks = previousTasks,
            oldBoosts = store.boosts(),
            now = now,
            accountId = store.activeAccountId
        )
        lastWorld = result.world
        store.saveDetection(result.tasks, result.boosts)
        val windowSuffix = if (appWindowVisible && appWindowInMultiWindow) " · 已排除小窗遮挡区域" else ""
        val refinedSuffix = if (refined) " · 面板放大校正" else ""
        store.diagnostics = "账号「${store.activeAccount().name}」 · ${result.diagnostics}$windowSuffix$refinedSuffix"
        store.prune(now)
        val remainingTasks = store.tasks().associateBy { it.id }
        previousTasks.forEach { previous ->
            val current = remainingTasks[previous.id]
            if (current == null) {
                AlarmScheduler.cancelAndDismiss(this, previous.id)
            } else if (previous.finishAt <= now && current.finishAt > now) {
                AlarmReceiver.dismiss(this, previous.id)
            }
        }
        AlarmScheduler.rescheduleAll(this)
    }

    private fun refineSuspiciousTimes(source: Bitmap, lines: List<OcrLine>) {
        val width = source.width
        val height = source.height
        val title = lines.firstOrNull { line ->
            val text = line.text.replace(Regex("\\s+"), "")
            (text.contains("建筑") && text.contains("英雄")) || text.contains("军队升")
        }
        if (title == null) {
            processDetectedLines(lines, width, height)
            return
        }
        val cutoff = lines.filter { line ->
            line.centerY > title.centerY && containsAny(
                line.text,
                listOf("建议升", "其他升", "推荐升", "临时工人", "排队建造")
            )
        }.minByOrNull { it.top }
        val activeBottom = cutoff?.top ?: (height * 45 / 100)
        val unitPattern = Regex("天|日|小时|小時|時|时|h|分钟|分鐘|分|m|秒钟|秒鐘|秒|s", RegexOption.IGNORE_CASE)
        val suspicious = lines.filter { line ->
            if (line.centerX < title.centerX || line.centerY >= activeBottom) return@filter false
            val seconds = TimeParser.parseSeconds(line.text) ?: return@filter false
            // 只有分钟/秒等单一单位，或单位前缺数字（如“天 8小时”），都需要放大重读确认。
            seconds > 0 && (unitPattern.findAll(line.text).count() == 1 || TimeParser.hasOrphanUnit(line.text))
        }
        if (suspicious.isEmpty()) {
            processDetectedLines(lines, width, height)
            return
        }

        refiningPanel = true
        val refinedLines = lines.toMutableList()
        var suspiciousIndex = 0
        lateinit var refineNext: () -> Unit
        refineNext = next@ {
            if (suspiciousIndex >= suspicious.size) {
                processDetectedLines(refinedLines, width, height, refined = true)
                refiningPanel = false
                return@next
            }
            val target = suspicious[suspiciousIndex++]
            val originalSeconds = TimeParser.parseSeconds(target.text)
            if (originalSeconds == null) {
                refineNext()
                return@next
            }
            val verticalPadding = ((target.bottom - target.top) * 0.7f).toInt() + 8
            val left = (target.left - width * 12 / 100).coerceIn(0, width - 2)
            val right = (target.right + width * 3 / 100).coerceIn(left + 2, width)
            val top = (target.top - verticalPadding).coerceIn(0, height - 2)
            val bottom = (target.bottom + verticalPadding).coerceIn(top + 2, height)
            try {
                val crop = Bitmap.createBitmap(source, left, top, right - left, bottom - top)
                val scaled = Bitmap.createScaledBitmap(crop, crop.width * 4, crop.height * 4, true)
                recognizer.process(InputImage.fromBitmap(scaled, 0))
                    .addOnSuccessListener { refinedText ->
                        val candidateText = refinedText.textBlocks
                            .flatMap { it.lines }
                            .sortedWith(compareBy({ it.boundingBox?.top ?: 0 }, { it.boundingBox?.left ?: 0 }))
                            .joinToString(" ") { it.text }
                        val refinedSeconds = TimeParser.parseSeconds(candidateText)
                        val originalUnits = unitPattern.findAll(target.text).count()
                        val refinedUnits = unitPattern.findAll(candidateText).count()
                        val acceptable = refinedSeconds != null && (
                            (refinedUnits > originalUnits &&
                                TimeParser.refinedLongerTimeMatches(originalSeconds, refinedSeconds)) ||
                                TimeParser.refinedRepairsOrphan(target.text, candidateText)
                            )
                        if (acceptable) {
                            val position = refinedLines.indexOf(target)
                            if (position >= 0) refinedLines[position] = target.copy(text = candidateText)
                        }
                    }
                    .addOnCompleteListener {
                        scaled.recycle()
                        crop.recycle()
                        refineNext()
                    }
            } catch (_: Exception) {
                refineNext()
            }
        }
        refineNext()
    }

    private fun containsAny(text: String, keywords: List<String>): Boolean {
        val value = text.lowercase().replace(Regex("\\s+"), "")
        return keywords.any { value.contains(it) }
    }

    private fun filterOwnWindow(lines: List<OcrLine>, width: Int, height: Int): List<OcrLine> {
        val blockedBounds = mutableListOf<Rect>()
        if (appWindowVisible && appWindowInMultiWindow) appWindowBounds?.let(blockedBounds::add)
        blockedBounds += floatingOverlay.visibleBounds()
        if (blockedBounds.isEmpty() || sourceDisplayWidth <= 0 || sourceDisplayHeight <= 0) return lines
        val scaleX = width.toFloat() / sourceDisplayWidth
        val scaleY = height.toFloat() / sourceDisplayHeight
        return lines.filterNot { line ->
            val centerX = (line.left + line.right) / 2f
            val centerY = (line.top + line.bottom) / 2f
            blockedBounds.any { bounds ->
                centerX in bounds.left * scaleX..bounds.right * scaleX &&
                    centerY in bounds.top * scaleY..bounds.bottom * scaleY
            }
        }
    }

    private fun ensureDisplay() {
        val displayManager = getSystemService(Context.DISPLAY_SERVICE) as DisplayManager
        val display = displayManager.getDisplay(Display.DEFAULT_DISPLAY) ?: return
        val size = Point()
        @Suppress("DEPRECATION")
        display.getRealSize(size)
        if (size.x <= 0 || size.y <= 0) return
        sourceDisplayWidth = size.x
        sourceDisplayHeight = size.y
        val scale = min(1.0, 1_920.0 / max(size.x, size.y))
        val width = ((size.x * scale).toInt()).coerceAtLeast(2) and -2
        val height = ((size.y * scale).toInt()).coerceAtLeast(2) and -2
        if (virtualDisplay != null && width == captureWidth && height == captureHeight) return

        virtualDisplay?.release()
        imageReader?.close()
        captureWidth = width
        captureHeight = height
        val reader = ImageReader.newInstance(width, height, PixelFormat.RGBA_8888, 2)
        imageReader = reader
        virtualDisplay = projection?.createVirtualDisplay(
            "CocTimerScreen",
            width,
            height,
            resources.displayMetrics.densityDpi,
            DisplayManager.VIRTUAL_DISPLAY_FLAG_AUTO_MIRROR,
            reader.surface,
            null,
            handler
        )
    }

    private fun startCaptureForeground() {
        val manager = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            manager.createNotificationChannel(
                NotificationChannel(CHANNEL_ID, "实时检测状态", NotificationManager.IMPORTANCE_LOW).apply {
                    description = "仅在录屏识别期间显示"
                    setShowBadge(false)
                }
            )
        }
        val contentIntent = PendingIntent.getActivity(
            this,
            8102,
            Intent(this, MainActivity::class.java),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        val builder = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            Notification.Builder(this, CHANNEL_ID)
        } else {
            @Suppress("DEPRECATION")
            Notification.Builder(this)
        }
        val notification = builder
            .setSmallIcon(R.drawable.ic_notification)
            .setContentTitle("Game plays you 正在检测")
            .setContentText("仅识别前台的部落冲突画面 · 点击管理")
            .setOngoing(true)
            .setContentIntent(contentIntent)
            .build()
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            startForeground(NOTIFICATION_ID, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PROJECTION)
        } else {
            startForeground(NOTIFICATION_ID, notification)
        }
    }

    override fun onDestroy() {
        isRunning = false
        stopping = true
        floatingOverlay.destroy()
        handler.removeCallbacksAndMessages(null)
        store.captureActive = false
        virtualDisplay?.release()
        imageReader?.close()
        projectionCallback?.let { callback -> projection?.unregisterCallback(callback) }
        projection?.stop()
        projection = null
        recognizer.close()
        handlerThread.quitSafely()
        super.onDestroy()
    }

    override fun onBind(intent: Intent?): IBinder? = null

    private fun Image.toBitmap(): Bitmap? {
        val plane = planes.firstOrNull() ?: return null
        val pixelStride = plane.pixelStride
        val rowStride = plane.rowStride
        if (pixelStride <= 0 || rowStride <= 0) return null
        val paddedWidth = rowStride / pixelStride
        val padded = Bitmap.createBitmap(paddedWidth, height, Bitmap.Config.ARGB_8888)
        padded.copyPixelsFromBuffer(plane.buffer)
        return if (paddedWidth == width) {
            padded
        } else {
            Bitmap.createBitmap(padded, 0, 0, width, height).also { padded.recycle() }
        }
    }

    companion object {
        @Volatile
        var isRunning: Boolean = false
            private set

        @Volatile
        private var appWindowVisible = false

        @Volatile
        private var appWindowInMultiWindow = false

        @Volatile
        private var appWindowBounds: Rect? = null

        fun updateAppWindow(visible: Boolean, multiWindow: Boolean, bounds: Rect?) {
            appWindowVisible = visible
            appWindowInMultiWindow = multiWindow
            appWindowBounds = bounds?.let(::Rect)
        }

        const val EXTRA_RESULT_CODE = "projection_result_code"
        const val EXTRA_RESULT_DATA = "projection_result_data"
        const val ACTION_STOP = "com.jiaqi.coctimer.STOP_CAPTURE"
        const val ACTION_REFRESH_OVERLAY = "com.jiaqi.coctimer.REFRESH_OVERLAY"
        private const val CHANNEL_ID = "coc_detection_status"
        private const val NOTIFICATION_ID = 8101
        private const val SCAN_INTERVAL_MS = 3_000L
    }
}
