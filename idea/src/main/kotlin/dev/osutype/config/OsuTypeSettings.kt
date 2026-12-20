package dev.osutype.config

import com.intellij.openapi.application.ApplicationManager
import com.intellij.openapi.components.PersistentStateComponent
import com.intellij.openapi.components.State
import com.intellij.openapi.components.Storage
import com.intellij.util.xmlb.XmlSerializerUtil

@State(name = "OsuTypeSettings", storages = [Storage("osu-type.xml")])
class OsuTypeSettings : PersistentStateComponent<SettingsState> {
    private val state = SettingsState()

    override fun getState(): SettingsState = state

    override fun loadState(state: SettingsState) {
        XmlSerializerUtil.copyBean(state, this.state)
    }

    fun masterVolume(): Double = state.masterVolume.coerceIn(0.0, 1.0)

    fun typingVolume(): Double = state.typingVolume.coerceIn(0.0, 1.0)

    companion object {
        @JvmStatic
        fun getInstance(): OsuTypeSettings = ApplicationManager.getApplication().getService(OsuTypeSettings::class.java)
    }
}
