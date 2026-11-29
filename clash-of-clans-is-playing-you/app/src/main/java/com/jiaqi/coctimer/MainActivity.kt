package com.jiaqi.coctimer

import android.Manifest
import android.app.Activity
import android.app.AlertDialog
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Rect
import android.graphics.drawable.GradientDrawable
import android.media.projection.MediaProjectionManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import android.view.View
import android.widget.AdapterView
import android.widget.ArrayAdapter
import android.widget.Button
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.Spinner
import android.widget.TextView
import android.widget.Toast
import com.jiaqi.coctimer.alarm.AlarmScheduler
import com.jiaqi.coctimer.data.TimerStore
import com.jiaqi.coctimer.detection.BoostCalculator
import com.jiaqi.coctimer.detection.ForegroundAppMonitor
import com.jiaqi.coctimer.detection.ScreenCaptureService
import com.jiaqi.coctimer.detection.TimeParser
import com.jiaqi.coctimer.model.Boost
import com.jiaqi.coctimer.model.GameAccount
import com.jiaqi.coctimer.model.TaskKind
import com.jiaqi.coctimer.model.TimerSemantics
import com.jiaqi.coctimer.model.UpgradeTask
import com.jiaqi.coctimer.model.World
import com.jiaqi.coctimer.update.AppUpdate
import com.jiaqi.coctimer.update.UpdateChecker
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import kotlin.math.max
import kotlin.math.min

class MainActivity : Activity() {
    private lateinit var store: TimerStore
    private lateinit var projectionManager: MediaProjectionManager
    private lateinit var accountSpinner: Spinner
    private val handler = Handler(Looper.getMainLooper())
    private val timeFormat = SimpleDateFormat("MM-dd HH:mm:ss", Locale.getDefault())
    private var pendingEnable = false
    private var suppressAccountChanges = false
    private var activityVisible = false
    private var updateCheckInProgress = false
    private var pendingUpdate: AppUpdate? = null
    private val currentVersionName: String by lazy {
        packageManager.getPackageInfo(packageName, 0).versionName ?: "0.0.0"
    }
    private val windowLayoutListener = View.OnLayoutChangeListener { _, _, _, _, _, _, _, _, _ ->
        updateAppWindowState()
    }

    private val renderRunnable = object : Runnable {
        override fun run() {
            render()
            handler.postDelayed(this, 1_000L)
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_main)
        findViewById<View>(R.id.completionBadge).background = GradientDrawable().apply {
            shape = GradientDrawable.OVAL
            setColor(0xFFE53935.toInt())
        }
        window.decorView.addOnLayoutChangeListener(windowLayoutListener)
        store = TimerStore(this)
        store.resetLegacyOcrTasks().forEach { AlarmScheduler.cancelAndDismiss(this, it.id) }
        projectionManager = getSystemService(MEDIA_PROJECTION_SERVICE) as MediaProjectionManager

        findViewById<Button>(R.id.mainButton).setOnClickListener {
            if (store.masterEnabled && isCaptureRunning()) confirmDisableAll() else beginEnable()
        }
        findViewById<Button>(R.id.usageButton).setOnClickListener { openUsageSettings() }
        findViewById<Button>(R.id.alarmPermissionButton).setOnClickListener { openExactAlarmSettings() }
        findViewById<Button>(R.id.overlayPermissionButton).setOnClickListener { handleOverlayButton() }
        findViewById<Button>(R.id.manualAddButton).setOnClickListener { chooseTaskToEdit() }
        findViewById<Button>(R.id.manualBoostButton).setOnClickListener { showBoostCorrection() }
        findViewById<Button>(R.id.testAlarmButton).setOnClickListener { scheduleTestAlarm() }
        findViewById<Button>(R.id.accountManagerButton).setOnClickListener { showAccountManager() }
        findViewById<Button>(R.id.updateButton).setOnClickListener { checkForUpdates(manual = true) }
        findViewById<TextView>(R.id.updateStatusText).text =
            "当前版本 v$currentVersionName · 更新检查仅读取 GitHub 发布信息，不上传识别数据"

        accountSpinner = findViewById(R.id.accountSpinner)
        accountSpinner.onItemSelectedListener = object : AdapterView.OnItemSelectedListener {
            override fun onItemSelected(parent: AdapterView<*>?, view: View?, position: Int, id: Long) {
                if (suppressAccountChanges) return
                val account = store.accounts().getOrNull(position) ?: return
                if (account.id != store.activeAccountId) {
                    store.activeAccountId = account.id
                    store.diagnostics = "当前检测账号已切换为「${account.name}」。返回游戏后的新识别将归入该账号。"
                    render()
                }
            }
            override fun onNothingSelected(parent: AdapterView<*>?) = Unit
        }
        refreshAccountSpinner()

        val spinner = findViewById<Spinner>(R.id.worldSpinner)
        spinner.adapter = ArrayAdapter(
            this,
            android.R.layout.simple_spinner_item,
            listOf("自动识别世界", "固定：主世界", "固定：建筑大师基地", "固定：部落都城")
        ).apply { setDropDownViewResource(android.R.layout.simple_spinner_dropdown_item) }
        spinner.setSelection(store.worldMode.coerceIn(0, 3))
        spinner.onItemSelectedListener = object : AdapterView.OnItemSelectedListener {
            override fun onItemSelected(parent: AdapterView<*>?, view: View?, position: Int, id: Long) {
                store.worldMode = position
            }
            override fun onNothingSelected(parent: AdapterView<*>?) = Unit
        }
    }

    override fun onStart() {
        super.onStart()
        activityVisible = true
        updateAppWindowState()
    }

    override fun onResume() {
        super.onResume()
        updateAppWindowState()
        refreshAccountSpinner()
        if (store.masterEnabled) AlarmScheduler.rescheduleAll(this)
        refreshOverlay()
        handler.removeCallbacks(renderRunnable)
        handler.post(renderRunnable)
        pendingUpdate?.let {
            pendingUpdate = null
            showUpdateDialog(it)
        }
        maybeCheckForUpdates()
    }

    override fun onPause() {
        handler.removeCallbacks(renderRunnable)
        super.onPause()
    }

    override fun onStop() {
        activityVisible = false
        updateAppWindowState()
        super.onStop()
    }

    override fun onMultiWindowModeChanged(isInMultiWindowMode: Boolean) {
        super.onMultiWindowModeChanged(isInMultiWindowMode)
        updateAppWindowState()
    }

    private fun updateAppWindowState() {
        val bounds = Rect()
        val hasBounds = window.decorView.getGlobalVisibleRect(bounds)
        ScreenCaptureService.updateAppWindow(
            visible = activityVisible,
            multiWindow = isInMultiWindowMode,
            bounds = bounds.takeIf { hasBounds }
        )
    }

    private fun beginEnable() {
        store.masterEnabled = true
        AlarmScheduler.rescheduleAll(this)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
            checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
        ) {
            pendingEnable = true
            requestPermissions(arrayOf(Manifest.permission.POST_NOTIFICATIONS), REQUEST_NOTIFICATIONS)
            return
        }
        if (!ForegroundAppMonitor.hasUsageAccess(this)) {
            AlertDialog.Builder(this)
                .setTitle("需要前台检测权限")
                .setMessage("该权限只用于确认《部落冲突》是否在前台，防止读取其他应用画面。请在系统列表中允许本应用访问使用情况，然后返回并点击“恢复实时检测”。")
                .setPositiveButton("去授权") { _, _ -> openUsageSettings() }
                .setNegativeButton("仅保留手动闹钟", null)
                .show()
            render()
            return
        }
        if (!Settings.canDrawOverlays(this)) {
            AlertDialog.Builder(this)
                .setTitle("显示游戏内悬浮球？")
                .setMessage("授权“显示在其他应用上层”后，检测时会出现可拖动悬浮球，点击即可查看当前升级与研究。也可以不授权，仅使用检测和闹钟。")
                .setPositiveButton("去授权") { _, _ -> openOverlaySettings() }
                .setNegativeButton("仅检测，不显示悬浮球") { _, _ -> requestProjectionAuthorization() }
                .show()
            render()
            return
        }
        requestProjectionAuthorization()
    }

    private fun requestProjectionAuthorization() {
        try {
            startActivityForResult(projectionManager.createScreenCaptureIntent(), REQUEST_PROJECTION)
        } catch (error: Exception) {
            Toast.makeText(this, "当前卓易通/系统环境未提供录屏授权界面", Toast.LENGTH_LONG).show()
            store.diagnostics = "录屏授权不可用：${error.message ?: error.javaClass.simpleName}"
        }
    }

    override fun onRequestPermissionsResult(requestCode: Int, permissions: Array<out String>, grantResults: IntArray) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults)
        if (requestCode == REQUEST_NOTIFICATIONS && pendingEnable) {
            pendingEnable = false
            if (grantResults.firstOrNull() != PackageManager.PERMISSION_GRANTED) {
                Toast.makeText(this, "未允许通知，闹钟可能只在打开应用时可见", Toast.LENGTH_LONG).show()
            }
            beginEnable()
        }
    }

    @Deprecated("Android system screen-capture consent uses startActivityForResult")
    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        super.onActivityResult(requestCode, resultCode, data)
        if (requestCode != REQUEST_PROJECTION) return
        if (resultCode != RESULT_OK || data == null) {
            store.diagnostics = "你取消了录屏授权；已有闹钟仍然保留。"
            render()
            return
        }
        val service = Intent(this, ScreenCaptureService::class.java).apply {
            putExtra(ScreenCaptureService.EXTRA_RESULT_CODE, resultCode)
            putExtra(ScreenCaptureService.EXTRA_RESULT_DATA, data)
        }
        try {
            startForegroundService(service)
        } catch (error: Exception) {
            store.captureActive = false
            store.diagnostics = "检测服务启动失败：${error.message ?: error.javaClass.simpleName}"
            Toast.makeText(this, "检测服务启动失败，请检查卓易通后台与通知权限", Toast.LENGTH_LONG).show()
        }
    }

    private fun confirmDisableAll() {
        AlertDialog.Builder(this)
            .setTitle("关闭检测与全部提醒？")
            .setMessage("只有在这里主动关闭才会取消全部闹钟。游戏退后台或清理应用不会取消。")
            .setPositiveButton("全部关闭") { _, _ ->
                store.masterEnabled = false
                store.captureActive = false
                stopService(Intent(this, ScreenCaptureService::class.java))
                AlarmScheduler.cancelAll(this)
                render()
            }
            .setNegativeButton("取消", null)
            .show()
    }

    private fun refreshAccountSpinner() {
        if (!::accountSpinner.isInitialized) return
        val accounts = store.accounts()
        val selected = accounts.indexOfFirst { it.id == store.activeAccountId }.coerceAtLeast(0)
        suppressAccountChanges = true
        accountSpinner.adapter = ArrayAdapter(
            this,
            android.R.layout.simple_spinner_item,
            accounts.map { it.name }
        ).apply { setDropDownViewResource(android.R.layout.simple_spinner_dropdown_item) }
        accountSpinner.setSelection(selected)
        accountSpinner.post { suppressAccountChanges = false }
    }

    private fun showAccountManager() {
        val accounts = store.accounts()
        val items = accounts.map { account ->
            "${account.name}${if (account.id == store.activeAccountId) "（当前检测）" else ""}"
        } + "添加新账号"
        AlertDialog.Builder(this)
            .setTitle("账号管理")
            .setItems(items.toTypedArray()) { _, index ->
                val account = accounts.getOrNull(index)
                if (account == null) showAccountNameDialog(null) else showAccountActions(account)
            }
            .show()
    }

    private fun showAccountActions(account: GameAccount) {
        val canDelete = store.accounts().size > 1
        val actions = mutableListOf("设为当前检测账号", "重命名")
        if (canDelete) actions += "删除账号及其全部记录"
        AlertDialog.Builder(this)
            .setTitle(account.name)
            .setItems(actions.toTypedArray()) { _, index ->
                when (actions[index]) {
                    "设为当前检测账号" -> {
                        store.activeAccountId = account.id
                        store.diagnostics = "当前检测账号为「${account.name}」，其他账号的已有闹钟仍继续有效。"
                        refreshAccountSpinner()
                        render()
                    }
                    "重命名" -> showAccountNameDialog(account)
                    else -> confirmDeleteAccount(account)
                }
            }
            .show()
    }

    private fun showAccountNameDialog(existing: GameAccount?) {
        val input = EditText(this).apply {
            hint = "建议填写游戏内昵称，例如：大号、小号 1"
            setText(existing?.name ?: "账号 ${store.accounts().size + 1}")
            selectAll()
        }
        val dialog = AlertDialog.Builder(this)
            .setTitle(if (existing == null) "添加账号" else "重命名账号")
            .setView(input)
            .setPositiveButton("保存", null)
            .setNegativeButton("取消", null)
            .create()
        dialog.setOnShowListener {
            dialog.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener {
                val name = input.text.toString().trim()
                if (name.isEmpty()) {
                    input.error = "账号名称不能为空"
                    return@setOnClickListener
                }
                if (store.accounts().any { it.id != existing?.id && it.name.equals(name, ignoreCase = true) }) {
                    input.error = "账号名称已存在"
                    return@setOnClickListener
                }
                if (existing == null) store.addAccount(name) else store.renameAccount(existing.id, name)
                refreshAccountSpinner()
                dialog.dismiss()
                render()
            }
        }
        dialog.show()
    }

    private fun confirmDeleteAccount(account: GameAccount) {
        val ownedTasks = store.tasks().filter { it.accountId == account.id }
        AlertDialog.Builder(this)
            .setTitle("删除「${account.name}」？")
            .setMessage("将删除该账号的 ${ownedTasks.size} 个项目、全部倍率状态并取消对应闹钟。其他账号不受影响。")
            .setPositiveButton("确认删除") { _, _ ->
                ownedTasks.forEach { AlarmScheduler.cancelAndDismiss(this, it.id) }
                store.deleteAccount(account.id)
                refreshAccountSpinner()
                if (store.masterEnabled) AlarmScheduler.rescheduleAll(this)
                render()
            }
            .setNegativeButton("取消", null)
            .show()
    }

    private fun chooseTaskToEdit() {
        val tasks = store.tasks()
        if (tasks.isEmpty()) {
            showTaskEditor(null)
            return
        }
        val accountNames = store.accounts().associate { it.id to it.name }
        val items = tasks.map {
            "${accountNames[it.accountId] ?: "未命名账号"} · ${it.world.label} · ${it.name} · " +
                TimeParser.formatDuration((it.finishAt - System.currentTimeMillis()) / 1_000L)
        } + "手动添加新项目"
        AlertDialog.Builder(this)
            .setTitle("选择要校正的项目")
            .setItems(items.toTypedArray()) { _, index ->
                showTaskEditor(tasks.getOrNull(index))
            }
            .show()
    }

    private fun showTaskEditor(existing: UpgradeTask?) {
        val context = this
        val now = System.currentTimeMillis()
        val content = LinearLayout(context).apply {
            orientation = LinearLayout.VERTICAL
            val padding = dp(20)
            setPadding(padding, dp(6), padding, 0)
        }
        val accounts = store.accounts()
        val taskAccountSpinner = Spinner(context).apply {
            adapter = ArrayAdapter(context, android.R.layout.simple_spinner_item, accounts.map { "账号：${it.name}" })
            val accountId = existing?.accountId ?: store.activeAccountId
            setSelection(accounts.indexOfFirst { it.id == accountId }.coerceAtLeast(0))
        }
        val nameInput = EditText(context).apply {
            hint = "项目名称，例如：加农炮、实验室"
            setText(existing?.name ?: "")
        }
        val durationInput = EditText(context).apply {
            hint = "当前剩余时间，例如：1天2小时、2h30m"
            setText(existing?.let { TimeParser.formatDuration(((it.finishAt - now) / 1_000L).coerceAtLeast(1L)) } ?: "")
        }
        val worldSpinner = Spinner(context).apply {
            adapter = ArrayAdapter(context, android.R.layout.simple_spinner_item, World.entries.map { it.label })
            setSelection(existing?.world?.ordinal ?: 0)
        }
        val kindSpinner = Spinner(context).apply {
            adapter = ArrayAdapter(context, android.R.layout.simple_spinner_item, TaskKind.entries.map { it.label })
            setSelection(existing?.kind?.ordinal ?: 0)
        }
        content.addView(taskAccountSpinner)
        content.addView(nameInput)
        content.addView(durationInput)
        content.addView(worldSpinner)
        content.addView(kindSpinner)
        val dialog = AlertDialog.Builder(context)
            .setTitle(if (existing == null) "手动添加" else "校正项目")
            .setView(content)
            .setPositiveButton("保存并设闹钟", null)
            .setNegativeButton("取消", null)
            .apply {
                if (existing != null) setNeutralButton("删除项目", null)
            }
            .create()
        dialog.setOnShowListener {
            dialog.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener {
                val seconds = TimeParser.parseSeconds(durationInput.text.toString())
                val name = nameInput.text.toString().trim()
                if (seconds == null) {
                    durationInput.error = "无法识别时间，请使用“1天2小时”或“2h30m”"
                    return@setOnClickListener
                }
                if (name.isEmpty()) {
                    nameInput.error = "请输入项目名称"
                    return@setOnClickListener
                }
                val accountId = accounts[taskAccountSpinner.selectedItemPosition].id
                val world = World.entries[worldSpinner.selectedItemPosition]
                val kind = TaskKind.entries[kindSpinner.selectedItemPosition]
                val current = System.currentTimeMillis()
                val boost = BoostCalculator.activeBoost(store.boosts(), world, kind, current, accountId)
                val task = UpgradeTask(
                    id = existing?.id ?: java.util.UUID.randomUUID().toString(),
                    world = world,
                    kind = kind,
                    name = name,
                    rawRemainingSeconds = seconds,
                    observedAt = current,
                    finishAt = BoostCalculator.estimateFinishAt(current, seconds, boost),
                    source = if (existing == null) "手动添加" else "手动校正",
                    slot = existing?.slot ?: "",
                    confirmedReadings = 99,
                    semantics = TimerSemantics.UNKNOWN,
                    rateFactor = boost?.factor ?: 1,
                    alarmEnabled = true,
                    accountId = accountId
                )
                val tasks = store.tasks().filterNot { it.id == task.id } + task
                store.masterEnabled = true
                store.saveTasks(tasks)
                AlarmScheduler.rescheduleAll(context)
                dialog.dismiss()
                render()
            }
            if (existing != null) {
                dialog.getButton(AlertDialog.BUTTON_NEUTRAL).setOnClickListener {
                    AlarmScheduler.cancelAndDismiss(context, existing.id)
                    store.deleteTask(existing.id)
                    dialog.dismiss()
                    render()
                }
            }
        }
        dialog.show()
    }

    private fun showBoostCorrection() {
        data class Option(val label: String, val world: World, val kind: TaskKind?, val factor: Int)
        val options = listOf(
            Option("主世界 · 建筑工人药水 10× · 1小时", World.HOME, TaskKind.BUILDING, 10),
            Option("主世界 · 建筑工人药水 24× · 1小时", World.HOME, TaskKind.BUILDING, 24),
            Option("主世界 · 建筑工人大餐/小食 2× · 1小时", World.HOME, TaskKind.BUILDING, 2),
            Option("主世界 · 研究药水 24× · 1小时", World.HOME, TaskKind.RESEARCH, 24),
            Option("主世界 · 研究大餐 4× · 1小时", World.HOME, TaskKind.RESEARCH, 4),
            Option("建筑大师基地 · 时钟塔 10× · 1小时", World.BUILDER, null, 10)
        )
        val labels = options.map { it.label } + "清除当前账号全部倍率状态（按普通速度重算）"
        AlertDialog.Builder(this)
            .setTitle("倍率校正 · ${store.activeAccount().name}")
            .setMessage("仅在你能确认刚使用了对应道具时选择。再次使用同类道具请重新选择，以重新开始 1 小时加速。")
            .setItems(labels.toTypedArray()) { _, index ->
                if (index == options.size) {
                    clearBoosts()
                } else {
                    applyBoost(options[index].world, options[index].kind, options[index].factor, options[index].label)
                }
            }
            .show()
    }

    private fun applyBoost(world: World, kind: TaskKind?, factor: Int, label: String) {
        val now = System.currentTimeMillis()
        val accountId = store.activeAccountId
        val oldBoosts = store.boosts()
        val boost = Boost(world, kind, factor, now, now + 3_600_000L, "手动 · $label", accountId)
        val newBoosts = oldBoosts.filterNot {
            it.accountId == accountId && it.world == world && it.kind == kind
        } + boost
        val updated = store.tasks().map { task ->
            if (task.accountId != accountId || task.world != world || (kind != null && task.kind != kind)) return@map task
            val raw = normalWorkRemaining(task, oldBoosts, now)
            task.copy(
                rawRemainingSeconds = raw,
                observedAt = now,
                finishAt = BoostCalculator.estimateFinishAt(now, raw, boost),
                source = "${task.source} + 倍率校正",
                semantics = TimerSemantics.UNKNOWN,
                rateFactor = factor
            )
        }
        store.saveDetection(updated, newBoosts)
        AlarmScheduler.rescheduleAll(this)
        Toast.makeText(this, "已应用 $factor×，请返回游戏核对下一次 OCR 读数", Toast.LENGTH_LONG).show()
        render()
    }

    private fun clearBoosts() {
        val now = System.currentTimeMillis()
        val accountId = store.activeAccountId
        val oldBoosts = store.boosts()
        val updated = store.tasks().map { task ->
            if (task.accountId != accountId) return@map task
            val raw = normalWorkRemaining(task, oldBoosts, now)
            task.copy(
                rawRemainingSeconds = raw,
                observedAt = now,
                finishAt = now + raw * 1_000L,
                semantics = TimerSemantics.UNKNOWN,
                rateFactor = 1,
                source = "${task.source} + 清除倍率"
            )
        }
        store.saveDetection(updated, oldBoosts.filterNot { it.accountId == accountId })
        AlarmScheduler.rescheduleAll(this)
        render()
    }

    private fun normalWorkRemaining(task: UpgradeTask, boosts: List<Boost>, now: Long): Long {
        val boost = BoostCalculator.activeBoost(boosts, task.world, task.kind, now, task.accountId)
        if (boost == null || task.semantics == TimerSemantics.WALL_REMAINING) {
            return ((task.finishAt - now + 999L) / 1_000L).coerceAtLeast(1L)
        }
        val boostedSeconds = (min(now, boost.endsAt) - task.observedAt).coerceAtLeast(0L) / 1_000L
        val normalSeconds = (now - max(task.observedAt, boost.endsAt)).coerceAtLeast(0L) / 1_000L
        return (task.rawRemainingSeconds - boostedSeconds * task.rateFactor - normalSeconds).coerceAtLeast(1L)
    }

    private fun scheduleTestAlarm() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
            checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
        ) {
            Toast.makeText(this, "请先允许通知，然后再点击测试", Toast.LENGTH_LONG).show()
            requestPermissions(arrayOf(Manifest.permission.POST_NOTIFICATIONS), REQUEST_TEST_NOTIFICATIONS)
            return
        }
        val now = System.currentTimeMillis()
        val test = UpgradeTask(
            id = "test-alarm",
            world = World.HOME,
            kind = TaskKind.BUILDING,
            name = "测试闹钟（与游戏无关）",
            rawRemainingSeconds = 5,
            observedAt = now,
            finishAt = now + 5_000L,
            source = "测试",
            confirmedReadings = 99,
            accountId = store.activeAccountId
        )
        store.masterEnabled = true
        store.saveTasks(store.tasks().filterNot { it.id == test.id } + test)
        AlarmScheduler.rescheduleAll(this)
        Toast.makeText(this, "测试闹钟将在 5 秒后触发，可立即锁屏验证", Toast.LENGTH_LONG).show()
    }

    private fun render() {
        val now = System.currentTimeMillis()
        val captureRunning = isCaptureRunning()
        val status = findViewById<TextView>(R.id.statusText)
        status.text = when {
            !store.masterEnabled -> "已关闭：不实时检测，也没有应用内闹钟。"
            captureRunning -> "总开关已开启 · 实时检测服务运行中\n${store.diagnostics.lineSequence().firstOrNull().orEmpty()}"
            else -> "提醒仍开启，但实时检测未运行。点击主按钮可重新授权并恢复；已有闹钟不受影响。"
        }
        findViewById<Button>(R.id.mainButton).text = when {
            store.masterEnabled && captureRunning -> "关闭检测与全部提醒"
            store.masterEnabled -> "恢复实时检测（保留闹钟）"
            else -> "开启检测与提醒"
        }
        findViewById<Button>(R.id.usageButton).text =
            if (ForegroundAppMonitor.hasUsageAccess(this)) "前台权限（已授权）" else "前台检测权限"
        findViewById<Button>(R.id.alarmPermissionButton).text =
            if (AlarmScheduler.canScheduleExact(this)) "精确闹钟（已授权）" else "精确闹钟权限"
        findViewById<Button>(R.id.overlayPermissionButton).text =
            if (Settings.canDrawOverlays(this)) "悬浮球（已授权）" else "悬浮球权限"

        val tasks = store.tasks()
        findViewById<View>(R.id.completionBadge).visibility =
            if (tasks.any { it.finishAt <= now }) View.VISIBLE else View.GONE
        renderAccountSections(tasks, now)

        val accounts = store.accounts()
        val accountNames = accounts.associate { it.id to it.name }
        val activeBoosts = store.boosts().filter { it.endsAt > now }
        val boostText = if (activeBoosts.isEmpty()) {
            "当前没有记录到加速状态。"
        } else {
            activeBoosts.joinToString("\n") {
                "${accountNames[it.accountId] ?: "未命名账号"} · ${it.world.label} · ${it.kind?.label ?: "建筑与研究"} · " +
                    "${it.factor}× · 加速剩余 ${TimeParser.formatDuration((it.endsAt - now) / 1_000L)}（${it.source}）"
            }
        }
        findViewById<TextView>(R.id.diagnosticsText).text = "$boostText\n\n${store.diagnostics}"
    }

    private fun renderAccountSections(tasks: List<UpgradeTask>, now: Long) {
        val container = findViewById<LinearLayout>(R.id.accountList)
        container.removeAllViews()
        store.accounts().forEach { account ->
            val owned = tasks.filter { it.accountId == account.id }
            container.addView(TextView(this).apply {
                text = "${account.name}${if (account.id == store.activeAccountId) " · 当前检测" else ""}\n" +
                    "${owned.count { it.alarmEnabled }} 个有效闹钟"
                textSize = 20f
                setTypeface(typeface, android.graphics.Typeface.BOLD)
                setTextColor(0xFF142A24.toInt())
                setBackgroundColor(0xFFDCEAE3.toInt())
                setPadding(dp(14), dp(12), dp(14), dp(12))
                layoutParams = LinearLayout.LayoutParams(
                    LinearLayout.LayoutParams.MATCH_PARENT,
                    LinearLayout.LayoutParams.WRAP_CONTENT
                ).apply { topMargin = dp(14) }
            })
            World.entries.forEach { world ->
                val worldTasks = owned.filter { it.world == world }
                container.addView(TextView(this).apply {
                    text = summaryText(world.label, worldTasks, now)
                    textSize = 17f
                    setTypeface(typeface, android.graphics.Typeface.BOLD)
                    setTextColor(0xFF23453A.toInt())
                    setPadding(dp(4), dp(14), dp(4), dp(6))
                })
                val list = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
                renderTaskList(list, worldTasks, now)
                container.addView(list)
            }
        }
    }

    private fun summaryText(label: String, tasks: List<UpgradeTask>, now: Long): String {
        val completedCount = tasks.count { it.finishAt <= now }
        val next = tasks.filter { it.alarmEnabled && it.finishAt > now }.minByOrNull { it.finishAt }
        val completedSuffix = if (completedCount > 0) " · $completedCount 个已完成待确认" else ""
        return if (next == null) {
            if (completedCount > 0) "$label · $completedCount 个已完成待确认" else "$label · 暂无已确认闹钟"
        } else {
            "$label · 最近：${next.name} ${TimeParser.formatDuration((next.finishAt - now) / 1_000L)}$completedSuffix"
        }
    }

    private fun renderTaskList(container: LinearLayout, tasks: List<UpgradeTask>, now: Long) {
        container.removeAllViews()
        if (tasks.isEmpty()) {
            container.addView(TextView(this).apply {
                text = "没有记录。请在游戏中打开能看到倒计时的界面，或手动添加。"
                setTextColor(0xFF65736D.toInt())
                setPadding(0, dp(8), 0, dp(8))
            })
            return
        }
        tasks.forEach { task ->
            val completed = task.finishAt <= now
            val remaining = ((task.finishAt - now + 999L) / 1_000L).coerceAtLeast(0L)
            val state = when {
                completed && task.alarmEnabled -> "已到时间，等待游戏内确认；也可点击手动删除"
                completed -> "已到时间，原项目待复核；也可点击手动删除"
                !task.alarmEnabled -> "待复核，暂未设闹钟"
                else -> "闹钟 ${timeFormat.format(Date(task.finishAt))}"
            }
            val durationText = if (completed) "已完成，记录保留" else "剩余 ${TimeParser.formatDuration(remaining)}"
            val boost = if (task.rateFactor > 1) " · ${task.rateFactor}×" else ""
            container.addView(TextView(this).apply {
                text = "${task.kind.label} · ${task.name}\n$durationText$boost\n$state · ${task.source}"
                textSize = 15f
                setTextColor(0xFF1D332B.toInt())
                setPadding(dp(14), dp(12), dp(14), dp(12))
                setBackgroundColor(if (task.alarmEnabled) 0xFFE7F0EB.toInt() else 0xFFF3EBD8.toInt())
                setOnClickListener { showTaskEditor(task) }
            })
            container.addView(View(this).apply {
                layoutParams = LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, dp(8))
            })
        }
    }

    private fun maybeCheckForUpdates() {
        val now = System.currentTimeMillis()
        val lastCheck = store.lastUpdateCheckAt
        if (now < lastCheck || now - lastCheck >= UPDATE_CHECK_INTERVAL_MS) checkForUpdates(manual = false)
    }

    private fun checkForUpdates(manual: Boolean) {
        if (updateCheckInProgress) {
            if (manual) Toast.makeText(this, "正在检查更新，请稍候", Toast.LENGTH_SHORT).show()
            return
        }
        updateCheckInProgress = true
        store.lastUpdateCheckAt = System.currentTimeMillis()
        findViewById<TextView>(R.id.updateStatusText).text = "当前版本 v$currentVersionName · 正在检查 GitHub 更新…"
        Thread({
            val result = runCatching { UpdateChecker.check(currentVersionName) }
            runOnUiThread {
                if (isDestroyed) return@runOnUiThread
                updateCheckInProgress = false
                result.onSuccess { update ->
                    if (update == null) {
                        findViewById<TextView>(R.id.updateStatusText).text = "当前已是最新版本（v$currentVersionName）"
                        if (manual) Toast.makeText(this, "当前已是最新版本", Toast.LENGTH_SHORT).show()
                    } else {
                        findViewById<TextView>(R.id.updateStatusText).text =
                            "发现新版本 v${update.version} · 当前版本 v$currentVersionName"
                        if (activityVisible) showUpdateDialog(update) else pendingUpdate = update
                    }
                }.onFailure { error ->
                    val message = error.message ?: error.javaClass.simpleName
                    findViewById<TextView>(R.id.updateStatusText).text = "更新检查失败：$message"
                    if (manual) Toast.makeText(this, "检查失败：$message", Toast.LENGTH_LONG).show()
                }
            }
        }, "github-update-check").start()
    }

    private fun showUpdateDialog(update: AppUpdate) {
        val notes = update.notes.trim().take(1_500).ifBlank { "请前往发布页查看本次更新内容。" }
        AlertDialog.Builder(this)
            .setTitle("发现 Game plays you v${update.version}")
            .setMessage("当前版本：v$currentVersionName\n新版本：v${update.version}\n\n$notes\n\n下载后请覆盖安装，不要先卸载，以保留账号和闹钟。")
            .setPositiveButton(if (update.downloadUrl == null) "打开发布页" else "下载更新") { _, _ ->
                openUpdateLink(update.downloadUrl ?: update.pageUrl)
            }
            .setNeutralButton("查看更新详情") { _, _ -> openUpdateLink(update.pageUrl) }
            .setNegativeButton("稍后", null)
            .show()
    }

    private fun openUpdateLink(url: String) {
        runCatching { startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url))) }
            .onFailure { Toast.makeText(this, "无法打开浏览器，请在电脑访问 GitHub 发布页", Toast.LENGTH_LONG).show() }
    }

    private fun isCaptureRunning(): Boolean = store.captureActive && ScreenCaptureService.isRunning

    private fun handleOverlayButton() {
        if (!Settings.canDrawOverlays(this)) {
            openOverlaySettings()
        } else {
            Toast.makeText(this, "悬浮球已授权，会随实时检测显示", Toast.LENGTH_SHORT).show()
            refreshOverlay()
        }
    }

    private fun openOverlaySettings() {
        runCatching {
            startActivity(Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, Uri.parse("package:$packageName")))
        }.onFailure {
            Toast.makeText(this, "请在应用管理中允许“显示在其他应用上层”，返回后再恢复检测", Toast.LENGTH_LONG).show()
        }
    }

    private fun refreshOverlay() {
        if (!isCaptureRunning()) return
        runCatching {
            startService(Intent(this, ScreenCaptureService::class.java).setAction(ScreenCaptureService.ACTION_REFRESH_OVERLAY))
        }
    }

    private fun openUsageSettings() {
        runCatching { startActivity(Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS)) }
            .onFailure { Toast.makeText(this, "请在卓易通应用管理中手动允许“使用情况访问”", Toast.LENGTH_LONG).show() }
    }

    private fun openExactAlarmSettings() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S || AlarmScheduler.canScheduleExact(this)) {
            Toast.makeText(this, "当前已可使用精确闹钟", Toast.LENGTH_SHORT).show()
            return
        }
        runCatching {
            startActivity(Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM, Uri.parse("package:$packageName")))
        }.onFailure {
            Toast.makeText(this, "请在系统闹钟和提醒权限中允许本应用", Toast.LENGTH_LONG).show()
        }
    }

    private fun dp(value: Int): Int = (value * resources.displayMetrics.density).toInt()

    companion object {
        private const val REQUEST_PROJECTION = 4101
        private const val REQUEST_NOTIFICATIONS = 4102
        private const val REQUEST_TEST_NOTIFICATIONS = 4103
        private const val UPDATE_CHECK_INTERVAL_MS = 12L * 60L * 60L * 1_000L
    }
}
