package dev.osutype.feedback

import dev.osutype.audio.PlaybackRequest
import java.util.Random
import java.util.function.LongSupplier

class FeedbackSequencer(
    private val clock: LongSupplier = LongSupplier { System.currentTimeMillis() },
    private val random: Random = Random(),
) {
    private var lastPlayback = Long.MIN_VALUE / 2

    @Synchronized
    fun keyboard(feedback: Feedback?): PlaybackRequest? {
        val now = clock.asLong
        if (feedback == null || now - lastPlayback < 15) return null
        lastPlayback = now
        var pitch = 0.98 + random.nextDouble() * 0.04
        if (feedback.type == FeedbackType.SELECT_CHARACTER) {
            pitch += feedback.selectedRatio * 0.15
        }
        return PlaybackRequest(feedback.sample, pitch, feedback.type.name)
    }
}
