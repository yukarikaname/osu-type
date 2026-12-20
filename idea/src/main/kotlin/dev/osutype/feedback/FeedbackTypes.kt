package dev.osutype.feedback

enum class FeedbackType {
    ADD,
    CAPS,
    DELETE,
    CONFIRM,
    INVALID,
    MOVE,
    SELECT_CHARACTER,
    SELECT_WORD,
    SELECT_ALL,
    DESELECT,
}

data class Feedback(
    val type: FeedbackType,
    val sample: String,
    val added: String = "",
    val newline: Boolean = false,
    val selectedRatio: Double = 0.0,
)

data class SelectionSnapshot(
    val start: Int,
    val end: Int,
)

enum class SelectionEventKind {
    KEYBOARD,
    MOUSE,
    DOUBLE_CLICK,
}
