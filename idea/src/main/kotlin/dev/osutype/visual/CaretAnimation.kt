package dev.osutype.visual

import java.util.function.LongSupplier

data class CaretPoint(
    val x: Double,
    val y: Double,
)

data class Rgb(
    val red: Int,
    val green: Int,
    val blue: Int,
)

data class CaretFrame(
    val position: CaretPoint,
    val selection: Boolean,
    val width: Double,
    val color: Rgb,
    val alpha: Double,
    val visibility: Double,
    val moved: Boolean,
)

class CaretAnimation(
    private val clock: LongSupplier = LongSupplier { System.currentTimeMillis() },
) {
    private var from = CaretPoint(0.0, 0.0)
    private var to = CaretPoint(0.0, 0.0)
    private var selection = false
    private var selectionWidth = 0.0
    private var startedAt = 0L
    private var colorStartedAt = 0L
    private var fromColor = WHITE
    private var color = WHITE
    private var fromAlpha = 0.7
    private var fromWidth = 3.0
    private var visible = true
    private var visibilityStartedAt = 0L
    private var fromVisibility = 1.0
    private var visibility = 1.0

    fun update(
        position: CaretPoint,
        selection: Boolean,
        selectionWidth: Double,
        visible: Boolean,
    ) {
        val now = clock.asLong
        val current = frame(now)
        if (to != position || this.selection != selection || this.selectionWidth != selectionWidth) {
            from = if (startedAt == now) to else current.position
            to = position
            startedAt = now
            fromColor = current.color
            colorStartedAt = now
            fromAlpha = current.alpha
            fromWidth = current.width
        }
        this.selection = selection
        this.selectionWidth = selectionWidth
        if (this.visible != visible) {
            this.visible = visible
            visibilityStartedAt = now
            fromVisibility = current.visibility
        }
    }

    fun frame(
        now: Long = clock.asLong,
        reducedMotion: Boolean = false,
    ): CaretFrame {
        val movement = if (reducedMotion) 1.0 else easeOut(((now - startedAt) / 60.0).coerceIn(0.0, 1.0))
        val colorProgress = if (reducedMotion) 1.0 else easeOut(((now - colorStartedAt) / 200.0).coerceIn(0.0, 1.0))
        val pulseTime = (now % 300).coerceAtLeast(0) / 300.0
        val pulse = if (reducedMotion) 0.55 else 0.7 - 0.3 * (0.5 - Math.cos(Math.PI * pulseTime) * 0.5)
        val targetAlpha = if (selection) 0.5 else pulse
        val visibilityProgress = if (reducedMotion) 1.0 else ((now - visibilityStartedAt) / 200.0).coerceIn(0.0, 1.0)
        visibility = mix(fromVisibility, if (visible) 1.0 else 0.0, visibilityProgress)
        color = mixColor(fromColor, if (selection) SELECTION else WHITE, colorProgress)
        return CaretFrame(
            position = CaretPoint(mix(from.x, to.x, movement), mix(from.y, to.y, movement)),
            selection = selection,
            width = mix(fromWidth, if (selection) selectionWidth + 1.5 else 3.0, movement),
            color = color,
            alpha = mix(fromAlpha, targetAlpha, colorProgress),
            visibility = visibility,
            moved = movement >= 1.0,
        )
    }

    private fun mix(
        from: Double,
        to: Double,
        amount: Double,
    ): Double = from + (to - from) * amount

    private fun mixColor(
        from: Rgb,
        to: Rgb,
        amount: Double,
    ): Rgb =
        Rgb(
            mix(from.red.toDouble(), to.red.toDouble(), amount).toInt(),
            mix(from.green.toDouble(), to.green.toDouble(), amount).toInt(),
            mix(from.blue.toDouble(), to.blue.toDouble(), amount).toInt(),
        )

    private fun easeOut(value: Double): Double = value * (2 - value)

    companion object {
        val WHITE = Rgb(255, 255, 255)
        val SELECTION = Rgb(249, 90, 255)
    }
}
