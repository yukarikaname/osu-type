package dev.osutype.feedback

import java.util.Random

object FeedbackMapper {
    @JvmStatic
    fun document(
        added: String,
        removed: Int,
        random: Random,
    ): Feedback? {
        if (removed > 0 && added.isEmpty()) {
            return Feedback(FeedbackType.DELETE, "Keyboard/key-delete.wav")
        }
        if (added.contains('\n') || added.contains('\r')) {
            return Feedback(FeedbackType.CONFIRM, "Keyboard/key-confirm.wav", added, newline = true)
        }
        if (added.isNotEmpty()) {
            val caps = added.any { it.isUpperCase() }
            val index = (random.nextDouble() * 4).toInt().coerceAtMost(3)
            val sample = if (caps) "Keyboard/key-caps.wav" else "Keyboard/key-press-${index + 1}.wav"
            return Feedback(if (caps) FeedbackType.CAPS else FeedbackType.ADD, sample, added)
        }
        return null
    }
}

data class PendingMouseSelection(
    val start: Int,
    val end: Int,
    val time: Long,
    val ratio: Double,
)

class SelectionFeedbackTracker {
    private var selectionStarted = false
    private var mouseDragging = false
    private var pendingMouse: PendingMouseSelection? = null

    fun classify(
        previous: SelectionSnapshot?,
        current: SelectionSnapshot,
        text: String,
        eventKind: SelectionEventKind,
        now: Long = System.currentTimeMillis(),
    ): Feedback? {
        val currentLength = (current.end - current.start).coerceAtLeast(0)
        val previousLength = previous?.let { (it.end - it.start).coerceAtLeast(0) } ?: 0
        if (currentLength == 0) {
            pendingMouse = null
            mouseDragging = false
            if (previousLength > 0 && selectionStarted) {
                selectionStarted = false
                return Feedback(FeedbackType.DESELECT, "Keyboard/deselect.wav")
            }
            selectionStarted = false
            if (previous != null && previous.start != current.start) {
                return Feedback(FeedbackType.MOVE, "Keyboard/key-movement.wav")
            }
            return null
        }
        val ratio = currentLength.toDouble() / text.length.coerceAtLeast(1)
        if (current.start == 0 && current.end == text.length && text.isNotEmpty()) {
            pendingMouse = null
            selectionStarted = true
            mouseDragging = eventKind == SelectionEventKind.MOUSE
            return Feedback(FeedbackType.SELECT_ALL, "Keyboard/select-all.wav", selectedRatio = 1.0)
        }
        if (eventKind == SelectionEventKind.DOUBLE_CLICK) {
            pendingMouse = null
            selectionStarted = true
            mouseDragging = true
            return Feedback(FeedbackType.SELECT_WORD, "Keyboard/select-word.wav", selectedRatio = ratio)
        }
        if (eventKind == SelectionEventKind.MOUSE) {
            pendingMouse?.let { pending ->
                if (pending.start == current.start && pending.end == current.end) {
                    if (now - pending.time < 40) return null
                    return tick(now)
                }
                pendingMouse = null
                selectionStarted = true
                mouseDragging = true
                return Feedback(FeedbackType.SELECT_CHARACTER, "Keyboard/select-char.wav", selectedRatio = ratio)
            }
            if (!mouseDragging && previousLength > 0 && kotlin.math.abs(currentLength - previousLength) > 1) {
                selectionStarted = true
                mouseDragging = true
                return Feedback(FeedbackType.SELECT_WORD, "Keyboard/select-word.wav", selectedRatio = ratio)
            }
            if (!selectionStarted && previousLength == 0 && currentLength > 1) {
                pendingMouse = PendingMouseSelection(current.start, current.end, now, ratio)
                mouseDragging = true
                return null
            }
            selectionStarted = true
            mouseDragging = true
            return Feedback(FeedbackType.SELECT_CHARACTER, "Keyboard/select-char.wav", selectedRatio = ratio)
        }

        pendingMouse = null
        mouseDragging = false
        var type = FeedbackType.SELECT_CHARACTER
        if (kotlin.math.abs(currentLength - previousLength) > 1) {
            type = if (selectionStarted) FeedbackType.SELECT_CHARACTER else FeedbackType.SELECT_WORD
        }
        selectionStarted = true
        val sample = if (type == FeedbackType.SELECT_WORD) "Keyboard/select-word.wav" else "Keyboard/select-char.wav"
        return Feedback(type, sample, selectedRatio = ratio)
    }

    fun tick(now: Long = System.currentTimeMillis()): Feedback? {
        val pending = pendingMouse ?: return null
        if (now - pending.time < 40) return null
        pendingMouse = null
        selectionStarted = true
        mouseDragging = true
        return Feedback(FeedbackType.SELECT_WORD, "Keyboard/select-word.wav", selectedRatio = pending.ratio)
    }
}
