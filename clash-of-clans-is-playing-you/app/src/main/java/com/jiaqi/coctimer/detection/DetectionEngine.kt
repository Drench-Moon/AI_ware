package com.jiaqi.coctimer.detection

import com.jiaqi.coctimer.model.Boost
import com.jiaqi.coctimer.model.DEFAULT_ACCOUNT_ID
import com.jiaqi.coctimer.model.TaskKind
import com.jiaqi.coctimer.model.TimerSemantics
import com.jiaqi.coctimer.model.UpgradeTask
import com.jiaqi.coctimer.model.World
import kotlin.math.abs
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt

data class OcrLine(
    val text: String,
    val left: Int,
    val top: Int,
    val right: Int,
    val bottom: Int
) {
    val centerX: Int get() = (left + right) / 2
    val centerY: Int get() = (top + bottom) / 2
}

data class DetectionResult(
    val tasks: List<UpgradeTask>,
    val boosts: List<Boost>,
    val world: World,
    val diagnostics: String
)

class DetectionEngine {
    private data class Candidate(
        val rawSeconds: Long,
        val world: World,
        val kind: TaskKind,
        val name: String,
        val slot: String,
        val centerX: Int,
        val top: Int,
        val nameLineIndex: Int,
        val nameDistance: Int,
        val degraded: Boolean = false,
        val centerY: Int = 0,
        val lineHeight: Int = 0
    )

    private data class NameMatch(
        val lineIndex: Int,
        val name: String,
        val distance: Int
    )

    private data class BoostRule(
        val keywords: List<String>,
        val world: World,
        val kind: TaskKind?,
        val factor: Int,
        val label: String
    )

    private val rules = listOf(
        BoostRule(listOf("建筑工人药水", "builderpotion"), World.HOME, TaskKind.BUILDING, 10, "建筑工人药水 10×"),
        BoostRule(listOf("研究药水", "researchpotion"), World.HOME, TaskKind.RESEARCH, 24, "研究药水 24×"),
        BoostRule(listOf("建筑工人大餐", "建筑工人小食", "builderbite", "buildermeal"), World.HOME, TaskKind.BUILDING, 2, "建筑工人加速 2×"),
        BoostRule(listOf("研究大餐", "studysoup"), World.HOME, TaskKind.RESEARCH, 4, "研究加速 4×"),
        BoostRule(listOf("时钟塔", "時鐘塔", "clocktower"), World.BUILDER, null, 10, "时钟塔 10×")
    )

    fun process(
        lines: List<OcrLine>,
        width: Int,
        height: Int,
        worldMode: Int,
        previousWorld: World,
        oldTasks: List<UpgradeTask>,
        oldBoosts: List<Boost>,
        now: Long,
        accountId: String = DEFAULT_ACCOUNT_ID
    ): DetectionResult {
        val rawLines = lines.filter { it.text.isNotBlank() }
        val appUiPresent = rawLines.any { isStrongOwnAppText(it.text) }
        val ordered = rawLines
            .filterNot { isStrongOwnAppText(it.text) || (appUiPresent && isOwnAppSectionText(it.text)) }
            .sortedWith(compareBy(OcrLine::top, OcrLine::left))
        val worldEvidence = detectWorldEvidence(ordered)
        val world = when (worldMode) {
            1 -> World.HOME
            2 -> World.BUILDER
            3 -> World.CAPITAL
            else -> worldEvidence ?: previousWorld
        }
        val canConfirmAbsence = ordered.isNotEmpty() && (worldMode != 0 || worldEvidence == world)
        val usedDurationLines = mutableSetOf<Int>()
        val detectedBoosts = detectBoosts(ordered, oldBoosts, usedDurationLines, now, accountId)
        val activeOldBoosts = oldBoosts.filter { old ->
            old.endsAt > now && detectedBoosts.none { new -> sameScope(old, new) && old.factor == new.factor }
        }
        val boosts = (activeOldBoosts + detectedBoosts)
            .distinctBy { "${it.accountId}:${it.world}:${it.kind}:${it.factor}" }

        val candidates = mutableListOf<Candidate>()
        val buildingPanelTitle = ordered.firstOrNull { isBuildingPanelTitle(it.text) }
        val militaryPanelTitle = ordered.firstOrNull { isMilitaryPanelTitle(it.text) }
        val panelTitle = buildingPanelTitle ?: militaryPanelTitle
        val militaryPanelOpen = militaryPanelTitle != null
        val suggestionHeader = ordered.firstOrNull { isSuggestionHeader(it.text) }
        // 面板右上角的关闭按钮是面板已打开的结构性证据，标题被 OCR 漏读时也能兜底。
        val closeButton = ordered.firstOrNull {
            it.centerX >= width * 75 / 100 && it.centerY <= height * 16 / 100 &&
                it.text.trim().lowercase() in CLOSE_BUTTON_TEXTS
        }
        val panelOpen = panelTitle != null || suggestionHeader != null || closeButton != null || ordered.any {
            containsAny(it.text, listOf("临时工人", "排队建造", "建筑和英雄", "军队升级"))
        }
        // “建议升级 / 工人空闲 / 临时工人”以下的条目展示的是升级价格与升级耗时，不是进行中的倒计时。
        // 没有任何分区标记时，只认屏幕上半部分的进度条区域，避免把下方列表耗时当成进行中。
        val panelCutoffY = listOfNotNull(
            suggestionHeader,
            ordered.firstOrNull { it.centerX >= width * 50 / 100 && isPanelCutoffText(it.text) }
        ).minOfOrNull { it.centerY }
            ?: closeButton?.let { height * 45 / 100 }
        val panelCenterX = (panelTitle ?: suggestionHeader)?.centerX
        // 以面板标题中心定位右栏，避免屏幕中上部的资源数字与“请求增援”倒计时被当成面板项目。
        val rightPanelLeft = if (panelCenterX != null) {
            max(width * 58 / 100, panelCenterX - width * 8 / 100)
        } else {
            width * 66 / 100
        }
        val researchPanelOpen = ordered.any {
            it.centerX >= width * 62 / 100 && containsAny(it.text, listOf("实验室", "實驗室", "laboratory"))
        }
        val activeResearchEvidence = ordered.any {
            containsAny(it.text, listOf("正在研究", "当前研究", "研究中", "研究剩余", "researching"))
        }
        var ignoredPanelTimers = 0
        var ignoredMapTimers = 0
        var ignoredBattleTimers = 0
        var ignoredResearchTimers = 0
        var ignoredNoNameTimers = 0
        ordered.forEachIndexed { index, line ->
            if (index in usedDurationLines || isBoostText(line.text)) return@forEachIndexed
            // “1天 15小时”常被 OCR 拆成两段，左侧短片段并入右侧时间行，避免丢掉“1天”。
            if (isTimeRowFragment(ordered, index)) return@forEachIndexed
            val mergedText = mergedTimeText(ordered, index)
            val raw = TimeParser.parseSeconds(mergedText) ?: return@forEachIndexed
            // 单位前缺数字（如只读到“天 8小时”“1天 小时”）会只解析出部分时间。
            val degraded = TimeParser.hasOrphanUnit(mergedText)
            if (isBattleOrEventTimer(line.text)) {
                ignoredBattleTimers++
                return@forEachIndexed
            }
            val inRightPanel = panelOpen && line.centerX >= rightPanelLeft
            val researchActiveRow = activeResearchEvidence && line.centerX >= width * 62 / 100
            if (!inRightPanel && !researchActiveRow) {
                // 村庄地图上的时间气泡可能是资源满仓时间，与升级倒计时无法区分，一律不建项目。
                ignoredMapTimers++
                return@forEachIndexed
            }
            if (raw > MAX_TASK_SECONDS) {
                ignoredPanelTimers++
                return@forEachIndexed
            }
            if (inRightPanel && !researchActiveRow) {
                val aboveTitle = panelTitle == null || line.centerY > panelTitle.centerY
                val aboveCutoff = panelCutoffY != null && line.centerY < panelCutoffY
                if (!aboveTitle || !aboveCutoff) {
                    ignoredPanelTimers++
                    return@forEachIndexed
                }
            }
            val context = nearbyText(ordered, index, 130)
            val researchEvidence = activeResearchEvidence ||
                containsAny(context, listOf("正在研究", "当前研究", "研究中", "研究剩余", "researching"))
            // “实验室/星空实验室”出现在建筑与英雄面板时是建筑升级，不能因此把整个面板都判成研究。
            val researchOnlyPanel = researchPanelOpen && buildingPanelTitle == null && !militaryPanelOpen
            val kind = if (
                (militaryPanelOpen && (inRightPanel || researchActiveRow)) ||
                researchOnlyPanel ||
                researchEvidence
            ) {
                TaskKind.RESEARCH
            } else {
                TaskKind.BUILDING
            }
            if (kind == TaskKind.RESEARCH && !activeResearchEvidence && !militaryPanelOpen && !researchPanelOpen) {
                ignoredResearchTimers++
                return@forEachIndexed
            }
            val slot = if (inRightPanel && panelTitle != null) {
                val rowHeight = (height / 16f).coerceAtLeast(1f)
                val row = ((line.centerY - panelTitle.centerY) / rowHeight).roundToInt()
                "panel:$row"
            } else {
                "${(line.centerX * 12 / width.coerceAtLeast(1))}:${(line.centerY * 12 / height.coerceAtLeast(1))}"
            }
            val nameMatch = findName(ordered, index)
            // 名称与时间被 OCR 合成一行时（如“圣水瓶3小时25分钟”），从时间前的前缀取名称。
            val inlineName = if (nameMatch == null) nameFromTimeLine(line.text) else null
            if (nameMatch == null && inlineName == null) {
                ignoredNoNameTimers++
                return@forEachIndexed
            }
            val resolvedName = canonicalizeName(
                nameMatch?.name ?: inlineName!!,
                if (panelOpen) militaryPanelOpen else null
            )
            candidates += Candidate(
                raw, world, kind, resolvedName, slot, line.centerX, line.top,
                nameMatch?.lineIndex ?: -(index + 1), nameMatch?.distance ?: 10_000, degraded,
                line.centerY, (line.bottom - line.top).coerceAtLeast(1)
            )
        }
        // OCR 可能把“1天”和“1小时”拆成两条互不相邻的文本，若同一名称行得到两段互补时间则合并。
        val mergedSplit = mergeSplitTimeCandidates(candidates)
        if (mergedSplit.size != candidates.size) {
            candidates.clear()
            candidates.addAll(mergedSplit)
        }
        val nameConflictLosers = candidates.groupBy { it.nameLineIndex }
            .flatMap { (_, rows) ->
                if (rows.size <= 1) emptyList() else rows.sortedBy { it.nameDistance }.drop(1)
            }
        if (nameConflictLosers.isNotEmpty()) {
            candidates.removeAll(nameConflictLosers.toSet())
            ignoredNoNameTimers += nameConflictLosers.size
        }
        val namedPanelCandidates = candidates.filter {
            panelOpen && it.centerX >= width * 64 / 100 && !isGenericTaskName(it.name)
        }
        val deduplicated = candidates.filter { candidate ->
            val isBuildingBubble = candidate.centerX < width * 64 / 100
            !isBuildingBubble || namedPanelCandidates.none { named ->
                named.world == candidate.world && named.kind == candidate.kind &&
                    abs(named.rawSeconds - candidate.rawSeconds) <= DUPLICATE_RAW_TOLERANCE_SECONDS
            }
        }
        candidates.clear()
        candidates.addAll(deduplicated)
        val researchToRemove = candidates.filter { it.kind == TaskKind.RESEARCH }
            .groupBy { it.world }
            .flatMap { (_, research) ->
                when {
                    research.size <= 1 -> emptyList()
                    activeResearchEvidence || militaryPanelOpen -> research.sortedBy { it.top }.drop(1)
                    else -> research
                }
            }
        ignoredResearchTimers += researchToRemove.size
        candidates.removeAll(researchToRemove.toSet())
        val rejectedOverflow = candidates.size > MAX_CANDIDATES_PER_FRAME
        if (rejectedOverflow) candidates.clear()

        val available = oldTasks.toMutableList()
        val updated = mutableListOf<UpgradeTask>()
        var ignoredUnstableTimers = 0
        candidates.forEach { candidate ->
            val match = findMatch(available, candidate, boosts, now, accountId)
            if (match == null && candidate.slot.startsWith("panel:") && available.any {
                    it.accountId == accountId && it.world == candidate.world && it.kind == candidate.kind &&
                        canonicalizeName(it.name) == candidate.name
                }
            ) {
                // 行号变化且同名旧项目无法可靠对应时宁可暂缓，也不新建重复项目。
                ignoredUnstableTimers++
                return@forEach
            }
            val activeBoost = BoostCalculator.activeBoost(boosts, candidate.world, candidate.kind, now, accountId)
            val predictedRaw = match?.let { predictRaw(it, now, boosts) }
            // 只有部分单位、缺少数字的读数（如“天 8小时”“1天 小时”）不可直接采信：
            // 已有项目沿用其倒计时，没有项目则本帧不建，避免把 1天8小时 建成 8小时。
            if (candidate.degraded && predictedRaw == null) {
                ignoredUnstableTimers++
                return@forEach
            }
            val missingHighUnits = predictedRaw != null && hasMissingHighUnits(candidate.rawSeconds, predictedRaw)
            val readingSeconds = if (missingHighUnits || candidate.degraded) predictedRaw!! else candidate.rawSeconds
            val consistent = predictedRaw != null &&
                (missingHighUnits || candidate.degraded ||
                    abs(candidate.rawSeconds - predictedRaw) <= max(120L, predictedRaw / 288L))
            var acceptedCorrection = false
            // 已确认项目不被单帧异常覆盖；但异常读数连续两帧一致时必须允许纠正，
            // 否则初次确认的错误时间会永久锁住（例如真实 13 分钟一直被留成 2 分钟）。
            if (match != null && match.confirmedReadings >= 2 && predictedRaw != null &&
                !consistent && activeBoost == null
            ) {
                val pendingPredicted = match.pendingRawSeconds?.let { pending ->
                    val elapsed = ((now - match.pendingRawObservedAt) / 1_000L).coerceAtLeast(0L)
                    (pending - elapsed).coerceAtLeast(1L)
                }
                val pendingConsistent = pendingPredicted != null &&
                    abs(candidate.rawSeconds - pendingPredicted) <= max(120L, pendingPredicted / 288L)
                val correctionReadings = if (pendingConsistent) match.pendingRawReadings + 1 else 1
                if (pendingConsistent && correctionReadings >= 2) {
                    acceptedCorrection = true
                } else {
                    updated.removeAll { it.id == match.id }
                    updated += match.copy(
                        pendingRawSeconds = candidate.rawSeconds,
                        pendingRawObservedAt = now,
                        pendingRawReadings = correctionReadings
                    )
                    ignoredUnstableTimers++
                    return@forEach
                }
            }
            if (match != null) available.remove(match)
            var semantics = if (activeBoost == null) TimerSemantics.UNKNOWN else match?.semantics ?: TimerSemantics.UNKNOWN
            var rateFactor = activeBoost?.factor ?: 1
            if (match != null && activeBoost != null && match.rateFactor == activeBoost.factor) {
                val inferred = BoostCalculator.inferSemantics(
                    match.rawRemainingSeconds,
                    match.observedAt,
                    readingSeconds,
                    now,
                    activeBoost.factor
                )
                if (inferred != null) semantics = inferred
            } else if (activeBoost != null && match?.rateFactor != rateFactor) {
                semantics = TimerSemantics.UNKNOWN
            }
            if (activeBoost == null) rateFactor = 1

            val matchedName = match?.name?.let(::canonicalizeName)
            val manualNameLocked = match?.source?.contains("手动") == true
            val nameBelongsToSibling = match != null && candidate.name != matchedName && oldTasks.any {
                it.id != match.id && it.accountId == accountId && it.world == candidate.world &&
                    it.kind == candidate.kind && it.slot.startsWith("panel:") &&
                    canonicalizeName(it.name) == candidate.name
            }
            var displayName = candidate.name
            var pendingName: String? = null
            var pendingNameReadings = 0
            if (matchedName != null && (!isGenericTaskName(matchedName) || manualNameLocked)) {
                displayName = matchedName
                if (!manualNameLocked && !nameBelongsToSibling && candidate.name != matchedName) {
                    pendingNameReadings = if (match.pendingName == candidate.name) {
                        match.pendingNameReadings + 1
                    } else {
                        1
                    }
                    if (pendingNameReadings >= 2) {
                        displayName = candidate.name
                        pendingNameReadings = 0
                    } else {
                        pendingName = candidate.name
                    }
                }
            }
            val nameStable = displayName == candidate.name || manualNameLocked || nameBelongsToSibling
            val confirmed = when {
                match == null -> 1
                !nameStable -> match.confirmedReadings.coerceAtLeast(1)
                consistent || acceptedCorrection || activeBoost != null -> (match.confirmedReadings + 1).coerceAtMost(99)
                else -> 1
            }
            val finishAt = BoostCalculator.estimateFinishAt(now, readingSeconds, activeBoost, semantics)
            updated.removeAll { it.id == match?.id }
            updated += UpgradeTask(
                id = match?.id ?: java.util.UUID.randomUUID().toString(),
                world = candidate.world,
                kind = candidate.kind,
                name = displayName,
                rawRemainingSeconds = readingSeconds,
                observedAt = now,
                finishAt = finishAt,
                source = if (match?.source?.contains("手动") == true) "手动校正 + OCR" else "OCR",
                slot = candidate.slot,
                confirmedReadings = confirmed,
                semantics = semantics,
                rateFactor = rateFactor,
                alarmEnabled = match?.let { it.alarmEnabled || confirmed >= 2 } ?: false,
                accountId = accountId,
                missingAfterFinish = 0,
                pendingName = pendingName,
                pendingNameReadings = pendingNameReadings,
                pendingRawSeconds = null,
                pendingRawObservedAt = 0,
                pendingRawReadings = 0
            )
        }

        val touchedIds = updated.map { it.id }.toSet()
        val untouched = oldTasks.filter { it.id !in touchedIds }.mapNotNull { task ->
            val completed = task.finishAt <= now
            if (!completed && task.accountId == accountId && !task.alarmEnabled && task.source.startsWith("OCR") &&
                now - task.observedAt >= PENDING_TASK_TTL_MS
            ) {
                return@mapNotNull null
            }
            val absenceVisible = completed && canConfirmAbsence && task.accountId == accountId && task.world == world
            if (!absenceVisible) {
                return@mapNotNull if (completed && task.accountId == accountId && task.missingAfterFinish > 0) {
                    task.copy(missingAfterFinish = 0)
                } else {
                    task
                }
            }
            val missingReadings = task.missingAfterFinish + 1
            if (missingReadings >= FINISHED_MISSING_SCANS_TO_REMOVE) {
                null
            } else {
                task.copy(missingAfterFinish = missingReadings)
            }
        }
        val allTasks = (untouched + updated).distinctBy { it.id }.sortedBy { it.finishAt }
        val rawPreview = ordered.take(24).joinToString(" | ") { it.text }.take(1_200)
        val exclusions = buildString {
            if (ignoredMapTimers > 0) append("已排除 $ignoredMapTimers 个村庄地图气泡时间。")
            if (ignoredBattleTimers > 0) append("已排除 $ignoredBattleTimers 个战斗或活动倒计时。")
            if (ignoredPanelTimers > 0) append("已排除 $ignoredPanelTimers 个升级价格或列表耗时。")
            if (ignoredNoNameTimers > 0) append("已排除 $ignoredNoNameTimers 个无法确认名称的倒计时。")
            if (ignoredResearchTimers > 0) append("已排除 $ignoredResearchTimers 个无进行中证据的研究倒计时。")
            if (ignoredUnstableTimers > 0) append("已暂缓 $ignoredUnstableTimers 个与已确认项目冲突的读数，连续一致后自动校正。")
            if (rejectedOverflow) append("候选数量异常，本帧不创建项目。")
        }
        val panelHint = if (panelOpen) "" else "请打开“建筑和英雄”或“军队升级”面板以识别。"
        val diagnostics = "${world.label}：发现 ${candidates.size} 个进行中倒计时，${detectedBoosts.size} 个加速状态。" +
            "新项目连续两次一致后建闹钟。$panelHint$exclusions\nOCR：$rawPreview"
        return DetectionResult(allTasks, boosts, world, diagnostics)
    }

    private fun detectWorldEvidence(lines: List<OcrLine>): World? {
        val all = lines.joinToString(" ") { compact(it.text) }
        return when {
            containsAny(all, listOf(
                "部落都城", "都城之巅", "突袭周末", "都城金币", "铸币坊", "子城", "废墟",
                "clancapital", "capitalpeak"
            )) -> World.CAPITAL
            containsAny(all, listOf(
                "建筑大师基地", "建筑大师", "builderbase", "星空实验室", "星辰实验室", "战争机器"
            )) -> World.BUILDER
            containsAny(all, listOf(
                "主世界", "家乡村庄", "homevillage", "军队升级", "野蛮人之王", "弓箭女皇",
                "暗黑重油钻井", "圣水收集器", "飞龙", "亡灵", "疗伤法术", "伤法术", "雷电法术",
                "野猪骑士", "皮卡超人"
            )) -> World.HOME
            else -> null
        }
    }

    private fun detectBoosts(
        lines: List<OcrLine>,
        oldBoosts: List<Boost>,
        usedDurationLines: MutableSet<Int>,
        now: Long,
        accountId: String
    ): List<Boost> {
        val result = mutableListOf<Boost>()
        lines.forEachIndexed { index, line ->
            val own = compact(line.text)
            val context = compact(nearbyText(lines, index, 60))
            val rule = rules.firstOrNull { candidate ->
                candidate.keywords.any { own.contains(it) || context.contains(it) }
            } ?: return@forEachIndexed
            val durationIndex = findBoostDuration(lines, index)
            val duration = durationIndex?.let { TimeParser.parseSeconds(lines[it].text) }
            if (durationIndex != null && duration != null) usedDurationLines += durationIndex
            val activeEvidence = containsAny(context, listOf("加速中", "生效中", "剩余时间", "remaining", "active"))
            val hasLiveDuration = duration != null && duration < 3_600L
            if (!activeEvidence && !hasLiveDuration) return@forEachIndexed
            val factor = if (
                rule.world == World.HOME && rule.kind == TaskKind.BUILDING && rule.factor == 10 &&
                containsAny(context, listOf("24倍", "24x"))
            ) 24 else rule.factor
            val existing = oldBoosts.lastOrNull {
                it.accountId == accountId && it.world == rule.world && it.kind == rule.kind &&
                    it.factor == factor && it.endsAt > now - 60_000L
            }
            val endsAt = when {
                duration != null && (hasLiveDuration || activeEvidence) -> now + duration * 1_000L
                existing != null -> existing.endsAt
                else -> now + 3_600_000L
            }
            val sourceLabel = if (factor == rule.factor) rule.label else "建筑工人药水 $factor×"
            result += Boost(
                world = rule.world,
                kind = rule.kind,
                factor = factor,
                startedAt = existing?.startedAt ?: now,
                endsAt = endsAt,
                source = "OCR · $sourceLabel",
                accountId = accountId
            )
        }
        return result.distinctBy { Triple(it.world, it.kind, it.factor) }
    }

    private fun findBoostDuration(lines: List<OcrLine>, index: Int): Int? {
        val anchor = lines[index]
        val nearby = lines.mapIndexedNotNull { otherIndex, line ->
            if (TimeParser.parseSeconds(line.text) == null) return@mapIndexedNotNull null
            val vertical = abs(line.centerY - anchor.centerY)
            if (otherIndex != index && vertical > 90) return@mapIndexedNotNull null
            otherIndex to vertical + if (otherIndex == index) 0 else 20
        }
        return nearby.minByOrNull { it.second }?.first
    }

    private fun findMatch(
        tasks: List<UpgradeTask>,
        candidate: Candidate,
        boosts: List<Boost>,
        now: Long,
        accountId: String
    ): UpgradeTask? {
        // 行号相同的旧项目只有在“名称一致”或“倒计时走势吻合”时才能沿用，
        // 否则面板滚动或行号漂移会把别的建筑的时间记到旧项目上。
        tasks.firstOrNull { old ->
            old.accountId == accountId && old.world == candidate.world &&
                old.slot == candidate.slot && old.kind == candidate.kind &&
                (canonicalizeName(old.name) == candidate.name ||
                    abs(predictRaw(old, now, boosts) - candidate.rawSeconds) <=
                    max(120L, candidate.rawSeconds / 5))
        }?.let { return it }
        // 新版面板项目只按固定行号确认身份；不再用“相近时间”跨行猜测，避免同名金矿/法师塔串行。
        val panelNamed = tasks.filter {
            it.accountId == accountId && it.world == candidate.world && it.kind == candidate.kind &&
                it.slot.startsWith("panel:") && canonicalizeName(it.name) == candidate.name
        }
        if (panelNamed.size == 1) {
            val old = panelNamed.single()
            val predicted = predictRaw(old, now, boosts)
            val consistent = abs(predicted - candidate.rawSeconds) <= max(120L, predicted / 288L) ||
                hasMissingHighUnits(candidate.rawSeconds, predicted)
            if (consistent) return old
        }
        // 仅兼容旧版像素 slot；新版首次启动会清理旧 OCR 项目，此路径不会用于新面板数据。
        return tasks.filter {
            it.accountId == accountId && it.world == candidate.world && it.kind == candidate.kind &&
                !it.slot.startsWith("panel:") && canonicalizeName(it.name) == candidate.name &&
                !it.source.startsWith("手动添加")
        }.minByOrNull { abs(predictRaw(it, now, boosts) - candidate.rawSeconds) }
    }

    private fun hasMissingHighUnits(raw: Long, predicted: Long): Boolean {
        if (raw >= predicted) return false
        val secondsOnly = raw < 60L && predicted >= 60L && abs(raw - predicted % 60L) <= 8L
        val minutesOnly = raw < 3_600L && predicted >= 3_600L && abs(raw - predicted % 3_600L) <= 120L
        val hoursOnly = raw < 86_400L && predicted >= 86_400L && abs(raw - predicted % 86_400L) <= 180L
        return secondsOnly || minutesOnly || hoursOnly
    }

    private fun predictRaw(task: UpgradeTask, now: Long, boosts: List<Boost>): Long {
        val elapsed = ((now - task.observedAt).coerceAtLeast(0L)) / 1_000L
        if (task.rateFactor <= 1 || task.semantics == TimerSemantics.WALL_REMAINING) {
            return (task.rawRemainingSeconds - elapsed).coerceAtLeast(1L)
        }
        val boost = boosts.firstOrNull {
            it.accountId == task.accountId && it.factor == task.rateFactor &&
                it.appliesTo(task.world, task.kind, task.observedAt)
        } ?: return (task.rawRemainingSeconds - elapsed).coerceAtLeast(1L)
        val boostedEnd = min(now, boost.endsAt)
        val boostedSeconds = (boostedEnd - task.observedAt).coerceAtLeast(0L) / 1_000L
        val normalSeconds = (now - max(task.observedAt, boost.endsAt)).coerceAtLeast(0L) / 1_000L
        return (task.rawRemainingSeconds - boostedSeconds * task.rateFactor - normalSeconds).coerceAtLeast(1L)
    }

    private fun findName(lines: List<OcrLine>, index: Int): NameMatch? {
        val anchor = lines[index]
        val anchorHeight = (anchor.bottom - anchor.top).coerceAtLeast(1)
        // 同一行的名称和时间可能字号、基线不同：只需部分垂直重叠，中心差允许随较高框放宽。
        // 相邻行若不重叠仍会被排除；跨行长名称由后面的 nameLineIndex 冲突消解只分配给一行。
        return lines.withIndex()
            .filter { (otherIndex, line) ->
                if (otherIndex == index) return@filter false
                val lineHeight = (line.bottom - line.top).coerceAtLeast(1)
                val overlap = min(anchor.bottom, line.bottom) - max(anchor.top, line.top)
                val sameRow = overlap * 3 >= min(anchorHeight, lineHeight) &&
                    abs(line.centerY - anchor.centerY) <= max(28, max(anchorHeight, lineHeight) / 2)
                sameRow &&
                    line.right <= anchor.left + 8 &&
                    anchor.left - line.right in -8..520 &&
                    isValidName(line)
            }
            .minByOrNull { (_, line) -> abs(anchor.centerY - line.centerY) * 10 + abs(anchor.left - line.right) }
            ?.let { matched ->
                val line = matched.value
                NameMatch(
                    matched.index,
                    line.text.trim(),
                    abs(anchor.centerY - line.centerY) * 10 + abs(anchor.left - line.right)
                )
            }
    }

    private fun canonicalizeName(name: String, militaryPanel: Boolean? = null): String =
        CocNames.correct(name, militaryPanel)

    private fun isGenericTaskName(name: String): Boolean =
        name.startsWith("建筑升级 ") || name.startsWith("实验研究 ")

    private fun isPanelCutoffText(text: String): Boolean = containsAny(
        text,
        listOf("工人空闲", "空闲中", "临时工人", "排队建造", "请求增援", "建议升", "其他升", "推荐升")
    )

    private fun isBattleOrEventTimer(text: String): Boolean = containsAny(
        compact(text),
        listOf(
            "战斗", "对战", "部落战", "战争结束", "突袭", "联赛", "竞赛", "赛季", "活动", "挑战",
            "结束还有", "开始还有", "开启还有", "准备日", "战争日", "冷却", "恢复",
            "训练中", "正在训练", "训练完成", "训练剩余", "训练时间", "请求增援", "增援请求",
            "胜利之星", "宝箱", "签到", "商店", "每日"
        )
    )

    private fun isPureNumber(text: String): Boolean {
        val value = text.replace(Regex("[\\s,，.．]"), "")
        return value.isNotEmpty() && value.all { it.isDigit() }
    }

    /** 同一行的时间常被 OCR 拆成“1天”“1小时”多段；只要右侧还有时间片段，本片段就并入该行，不单独建项。 */
    private fun isTimeRowFragment(lines: List<OcrLine>, index: Int): Boolean {
        val line = lines[index]
        if (!isRowTimeFragment(line.text)) return false
        return lines.any { other ->
            other !== line &&
                other.left > line.left &&
                sameRow(line, other) &&
                other.left - line.right in -6..ROW_FRAGMENT_MAX_GAP &&
                isRowTimeFragment(other.text)
        }
    }

    private fun mergedTimeText(lines: List<OcrLine>, index: Int): String {
        val anchor = lines[index]
        val parts = lines.withIndex()
            .filter { (otherIndex, line) ->
                otherIndex != index &&
                    line.left < anchor.left &&
                    anchor.left - line.right in -14..ROW_FRAGMENT_MAX_GAP &&
                    sameRow(anchor, line) &&
                    (isRowTimeFragment(line.text) || bareTimePrefix(line.text) != null)
            }
            .sortedBy { it.value.left }
            .map { it.value.text.trim() }
        var combined = ""
        val hasParsedTimePart = parts.any { TimeParser.parseSeconds(it) != null }
        parts.forEach { part ->
            val bare = bareTimePrefix(part)
            if (bare != null && combined.isEmpty() && !hasParsedTimePart) {
                val missingUnit = missingSuperiorUnit(anchor.text)
                if (missingUnit != null) combined += bare + missingUnit
            } else if (isRowTimeFragment(part)) {
                combined += part
            }
        }
        combined += anchor.text.trim()
        val fixed = fixLeadingDayDigit(fixLeadingHourDigit(combined))
        if (TimeParser.parseSeconds(fixed) != null) return fixed
        val timeOnly = parts.filter { isRowTimeFragment(it) } + anchor.text.trim()
        return fixLeadingDayDigit(fixLeadingHourDigit(timeOnly.joinToString("")))
    }

    /** 同一行的判定：垂直方向有明显重叠，且中心差距不超过一行高度。 */
    private fun sameRow(first: OcrLine, second: OcrLine): Boolean {
        val firstHeight = (first.bottom - first.top).coerceAtLeast(1)
        val secondHeight = (second.bottom - second.top).coerceAtLeast(1)
        val overlap = min(first.bottom, second.bottom) - max(first.top, second.top)
        return overlap * 2 >= min(firstHeight, secondHeight) &&
            abs(first.centerY - second.centerY) <= max(24, max(firstHeight, secondHeight) / 2)
    }

    private fun isRowTimeFragment(text: String): Boolean =
        isTimeFragment(text) || isDayLikeFragment(text)

    /** “1天”被 OCR 误读成“1大/1夭/1夫/1矢”时仍按日期片段处理，后续由 TimeParser 归一。 */
    private fun isDayLikeFragment(text: String): Boolean {
        val value = text.trim().replace(Regex("\\s+"), "")
        if (value.length !in 2..4) return false
        return Regex("^[lI|丨]?\\d{1,2}[天日夭大夫矢Dd]$", RegexOption.IGNORE_CASE).matches(value)
    }

    /** 名称与时间被合成一行时，取时间之前的前缀作为名称。 */
    private fun nameFromTimeLine(text: String): String? {
        val timeStart = Regex(
            "\\d{1,5}\\s*(?:天|日|d|小时|小時|時|时|h|分钟|分鐘|分|m|秒钟|秒鐘|秒|s)" +
                "|(?<!\\d)\\d{1,3}:\\d{1,2}",
            RegexOption.IGNORE_CASE
        ).find(text) ?: return null
        if (timeStart.range.first <= 0) return null
        val prefix = text.substring(0, timeStart.range.first)
            .trim()
            .trim('·', '-', ':', '：', ' ')
        if (prefix.length !in 2..14) return null
        return prefix.takeIf { isValidName(OcrLine(it, 0, 0, 1, 1)) }
    }

    /** 同一名称行下被拆开的时间段（如“1天”+“1小时”+“25分钟”）按段相加成完整时长。 */
    private fun mergeSplitTimeCandidates(rows: List<Candidate>): List<Candidate> {
        if (rows.size < 2) return rows
        val result = mutableListOf<Candidate>()
        rows.groupBy { it.nameLineIndex to it.name }.forEach { (_, group) ->
            if (group.size == 1) {
                result += group[0]
                return@forEach
            }
            // 只有同一视觉行内的多段文本才可能是同一条时间；不同行即使共用名称框也不能相加。
            val clusters = mutableListOf<MutableList<Candidate>>()
            group.sortedBy { it.centerY }.forEach { candidate ->
                val cluster = clusters.firstOrNull { existing ->
                    val anchor = existing.first()
                    abs(anchor.centerY - candidate.centerY) <= max(18, anchor.lineHeight / 2)
                }
                if (cluster != null) cluster += candidate else clusters += mutableListOf(candidate)
            }
            clusters.forEach clusterLoop@ { cluster ->
                if (cluster.size == 1) {
                    result += cluster[0]
                    return@clusterLoop
                }
                // 同一帧里完全相同的读数视为重复行，先去重再相加。
                val distinct = mutableListOf<Long>()
                cluster.map { it.rawSeconds }.sortedDescending().forEach { value ->
                    if (distinct.none { abs(it - value) <= DUPLICATE_RAW_TOLERANCE_SECONDS }) distinct += value
                }
                val best = cluster.minByOrNull { it.nameDistance } ?: cluster[0]
                result += if (distinct.size <= 1) {
                    best.copy(rawSeconds = distinct.firstOrNull() ?: best.rawSeconds)
                } else {
                    best.copy(
                        rawSeconds = distinct.sum().coerceAtMost(MAX_TASK_SECONDS),
                        degraded = cluster.any { it.degraded }
                    )
                }
            }
        }
        return result
    }

    /** 面板时间中孤立的前缀：10 + 56分钟、1 + 15小时、44 + 42秒。 */
    private fun bareTimePrefix(text: String): String? {
        val value = text.trim().replace(Regex("^[lI|丨](?=\\s*$)"), "1")
        return value.takeIf { Regex("\\d{1,2}").matches(it) }
    }

    private fun missingSuperiorUnit(text: String): String? {
        val units = Regex("天|日|小时|小時|時|时|h|分钟|分鐘|分|m|秒钟|秒鐘|秒|s", RegexOption.IGNORE_CASE)
            .findAll(compact(text)).map { it.value.lowercase() }.toList()
        if (units.size != 1) return null
        return when (units.single()) {
            "小时", "小時", "時", "时", "h" -> "天"
            "分钟", "分鐘", "分", "m" -> "小时"
            "秒钟", "秒鐘", "秒", "s" -> "分钟"
            else -> null
        }
    }

    private fun isTimeFragment(text: String): Boolean {
        val value = text.trim()
        if (value.length > 8) return false
        return TimeParser.parseSeconds(value) != null ||
            containsAny(value, listOf("天", "日", "小时", "分钟", "秒"))
    }

    /** OCR 常把“1天”的 1 识别成 l/I/丨，导致只解析出后面的小时。 */
    private fun fixLeadingDayDigit(text: String): String =
        text.replace(Regex("^[lI|丨]\\s*(?=天|日)"), "1")

    /** OCR 常把“1小时”的 1 识别成 l/I/丨。 */
    private fun fixLeadingHourDigit(text: String): String =
        text.replace(Regex("^[lI|丨]\\s*(?=小时)"), "1")

    private fun isValidName(line: OcrLine): Boolean {
        val text = line.text.trim()
        if (TimeParser.parseSeconds(text) != null) return false
        if (isBoostText(text) || isStrongOwnAppText(text)) return false
        if (isPureNumber(text)) return false
        if (text.length !in 2..14) return false
        if (text.none { it.isLetter() }) return false
        if (text.count { it.isDigit() } >= text.length / 2) return false
        // “圣水瓶”“建筑工人小屋”等标准建筑名含通用词，不能按关键字误删。
        if (CocNames.isKnownName(text)) return true
        if (containsAny(text, invalidNameKeywords)) return false
        return true
    }

    private val invalidNameKeywords = listOf(
        "建筑与英雄", "建筑和英雄", "军队升级", "建议升级", "其他升级", "当前升级",
        "升级", "研究", "剩余", "战斗", "对战", "结束", "还有", "已满", "空闲", "请求",
        "工人", "资源", "金币", "圣水", "宝石", "经验", "联赛", "赛季", "活动", "奖励",
        "商店", "时间", "加速", "药水", "确定", "取消", "关闭", "返回", "设置", "信息",
        "援兵", "申请", "倒计时"
    )

    private fun nearbyText(lines: List<OcrLine>, index: Int, distance: Int): String {
        val anchor = lines[index]
        return lines.filter { abs(it.centerY - anchor.centerY) <= distance }.joinToString(" ") { it.text }
    }

    private fun isBoostText(text: String): Boolean {
        val value = compact(text)
        return rules.any { rule -> rule.keywords.any { value.contains(it) } } ||
            containsAny(value, listOf("加速中", "boostactive"))
    }

    private fun isStrongOwnAppText(text: String): Boolean {
        val value = compact(text)
        return containsAny(value, listOf(
            "gameplaysyou", "部落计时助手", "待复核", "暂未设闹钟", "闹钟", "手动补录", "倍率校正",
            "当前检测账号", "账号管理", "检查更新", "当前版本", "有效闹钟", "实时检测", "ocr",
            "已有闹钟", "加速状态", "新项目连续两次", "当前升级与研究", "打开完整应用", "悬浮球"
        )) || (value.startsWith("剩余") && !value.startsWith("剩余时间"))
    }

    private fun isOwnAppSectionText(text: String): Boolean = containsAny(
        text, listOf(
            "主世界", "建筑大师基地", "部落都城", "建筑升级", "实验研究", "关闭检测", "手动添加",
            "当前升级与研究", "打开完整应用"
        )
    )

    private fun isBuildingPanelTitle(text: String): Boolean {
        val value = compact(text)
        return value.contains("建筑和英雄") || value.contains("建筑与英雄") || value.contains("建筑和英") ||
            value.contains("buildingsandheroes")
    }

    private fun isMilitaryPanelTitle(text: String): Boolean {
        val value = compact(text)
        return value.contains("军队升级") || value.contains("军队升級") || value.contains("军队升") ||
            value.contains("armyupgrades")
    }

    private fun isSuggestionHeader(text: String): Boolean = containsAny(
        text,
        listOf(
            "建议升级", "建議升級", "建议升", "其他升级", "其他升級", "其他升", "推荐升级",
            "suggestedupgrades", "otherupgrades"
        )
    )

    private fun compact(text: String): String = text.lowercase().replace(Regex("\\s+"), "")

    private fun containsAny(text: String, keywords: List<String>): Boolean {
        val value = compact(text)
        return keywords.any { value.contains(it) }
    }

    private fun sameScope(first: Boost, second: Boost): Boolean =
        first.accountId == second.accountId && first.world == second.world && first.kind == second.kind

    companion object {
        private const val MAX_CANDIDATES_PER_FRAME = 10
        private const val MAX_TASK_SECONDS = 45L * 24L * 60L * 60L
        private const val PENDING_TASK_TTL_MS = 90_000L
        private const val FINISHED_MISSING_SCANS_TO_REMOVE = 2
        private const val DUPLICATE_RAW_TOLERANCE_SECONDS = 90L
        private const val ROW_FRAGMENT_MAX_GAP = 600
        private val CLOSE_BUTTON_TEXTS = setOf("x", "×", "✕", "✖", "关闭", "close")
    }
}
