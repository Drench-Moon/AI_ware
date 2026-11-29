package com.jiaqi.coctimer.detection

import com.jiaqi.coctimer.model.Boost
import com.jiaqi.coctimer.model.DEFAULT_ACCOUNT_ID
import com.jiaqi.coctimer.model.TaskKind
import com.jiaqi.coctimer.model.TimerSemantics
import com.jiaqi.coctimer.model.World
import kotlin.math.abs
import kotlin.math.ceil
import kotlin.math.min

object BoostCalculator {
    fun activeBoost(
        boosts: List<Boost>,
        world: World,
        kind: TaskKind,
        at: Long,
        accountId: String = DEFAULT_ACCOUNT_ID
    ): Boost? = boosts
        .filter { it.accountId == accountId && it.appliesTo(world, kind, at) }
        .maxByOrNull { it.factor }

    fun estimateFinishAt(now: Long, rawSeconds: Long, boost: Boost?): Long {
        if (boost == null || boost.factor <= 1 || now >= boost.endsAt) {
            return now + rawSeconds * 1_000L
        }
        val boostSecondsLeft = ((boost.endsAt - now) + 999L) / 1_000L
        val boostedWork = min(rawSeconds, boostSecondsLeft * boost.factor)
        val boostedWait = ceil(boostedWork.toDouble() / boost.factor).toLong()
        val normalWorkLeft = rawSeconds - boostedWork
        return now + (boostedWait + normalWorkLeft) * 1_000L
    }

    fun estimateFinishAt(
        now: Long,
        rawSeconds: Long,
        boost: Boost?,
        semantics: TimerSemantics
    ): Long = if (boost != null && semantics == TimerSemantics.WALL_REMAINING) {
        now + rawSeconds * 1_000L
    } else {
        estimateFinishAt(now, rawSeconds, boost)
    }

    fun inferSemantics(
        previousRawSeconds: Long,
        previousObservedAt: Long,
        currentRawSeconds: Long,
        currentObservedAt: Long,
        factor: Int
    ): TimerSemantics? {
        if (factor <= 1) return null
        val elapsed = (currentObservedAt - previousObservedAt) / 1_000.0
        if (elapsed < 3.0 || elapsed > 30.0) return null
        val observedRate = (previousRawSeconds - currentRawSeconds) / elapsed
        if (observedRate <= 0.0) return null
        val workError = abs(observedRate - factor) / factor
        val wallError = abs(observedRate - 1.0)
        return when {
            workError < 0.25 && workError + 0.15 < wallError -> TimerSemantics.WORK_REMAINING
            wallError < 0.25 && wallError + 0.15 < workError -> TimerSemantics.WALL_REMAINING
            else -> null
        }
    }
}
