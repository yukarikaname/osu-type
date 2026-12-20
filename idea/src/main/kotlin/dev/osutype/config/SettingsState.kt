package dev.osutype.config

class SettingsState {
    @JvmField var enabled: Boolean = true

    @JvmField var typingSounds: Boolean = true

    @JvmField var visualEffects: Boolean = true

    @JvmField var reducedMotion: Boolean = false

    @JvmField var masterVolume: Double = 0.8

    @JvmField var typingVolume: Double = 0.9
}
