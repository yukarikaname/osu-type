package dev.osutype.visual

enum class FallingKind {
    INSERT,
    DELETE,
}

data class FallingFrame(
    val opacity: Double,
    val offsetY: Double,
    val done: Boolean,
)

class FallingDownAnimation(
    val kind: FallingKind,
    val startedAt: Long,
) {
    fun frame(
        now: Long,
        height: Double,
    ): FallingFrame {
        val inserting = kind == FallingKind.INSERT
        val duration = if (inserting) 120 else 200
        val progress = ((now - startedAt) / duration.toDouble()).coerceIn(0.0, 1.0)
        return FallingFrame(
            opacity = if (inserting) progress * (2 - progress) else 1 - progress,
            offsetY = if (inserting) 0.0 else height * progress * progress,
            done = progress >= 1.0,
        )
    }
}
