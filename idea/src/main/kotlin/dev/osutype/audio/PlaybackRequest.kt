package dev.osutype.audio

data class PlaybackRequest(
    val sample: String,
    val pitch: Double,
    val type: String,
)
