package dev.osutype.config

import com.intellij.openapi.options.Configurable
import com.intellij.util.ui.FormBuilder
import javax.swing.JCheckBox
import javax.swing.JComponent
import javax.swing.JPanel
import javax.swing.JSlider

class OsuTypeConfigurable : Configurable {
    private var panel: JPanel? = null
    private lateinit var enabled: JCheckBox
    private lateinit var typingSounds: JCheckBox
    private lateinit var visualEffects: JCheckBox
    private lateinit var reducedMotion: JCheckBox
    private lateinit var masterVolume: JSlider
    private lateinit var typingVolume: JSlider

    override fun getDisplayName(): String = "osu! Type"

    override fun createComponent(): JComponent {
        enabled = JCheckBox("Enable OsuTextBox feedback")
        typingSounds = JCheckBox("Keyboard input, caret movement and selection sounds")
        visualEffects = JCheckBox("OsuCaret movement, selection and focus transitions")
        reducedMotion = JCheckBox("Reduced motion")
        masterVolume = slider()
        typingVolume = slider()
        panel =
            FormBuilder
                .createFormBuilder()
                .addComponent(enabled)
                .addComponent(typingSounds)
                .addComponent(visualEffects)
                .addComponent(reducedMotion)
                .addLabeledComponent("Master volume", masterVolume)
                .addLabeledComponent("Typing volume", typingVolume)
                .addComponentFillVertically(JPanel(), 0)
                .panel
        reset()
        return panel!!
    }

    private fun slider(): JSlider =
        JSlider(0, 100, 80).apply {
            majorTickSpacing = 25
            paintTicks = true
            paintLabels = true
        }

    override fun isModified(): Boolean {
        val current = panel ?: return false
        val state = OsuTypeSettings.getInstance().state
        return enabled.isSelected != state.enabled || typingSounds.isSelected != state.typingSounds ||
            visualEffects.isSelected != state.visualEffects || reducedMotion.isSelected != state.reducedMotion ||
            masterVolume.value != percent(state.masterVolume) || typingVolume.value != percent(state.typingVolume)
    }

    override fun apply() {
        val state = OsuTypeSettings.getInstance().state
        state.enabled = enabled.isSelected
        state.typingSounds = typingSounds.isSelected
        state.visualEffects = visualEffects.isSelected
        state.reducedMotion = reducedMotion.isSelected
        state.masterVolume = masterVolume.value / 100.0
        state.typingVolume = typingVolume.value / 100.0
    }

    override fun reset() {
        if (panel == null) return
        val state = OsuTypeSettings.getInstance().state
        enabled.isSelected = state.enabled
        typingSounds.isSelected = state.typingSounds
        visualEffects.isSelected = state.visualEffects
        reducedMotion.isSelected = state.reducedMotion
        masterVolume.value = percent(state.masterVolume)
        typingVolume.value = percent(state.typingVolume)
    }

    override fun disposeUIResources() {
        panel = null
    }

    private fun percent(value: Double): Int = (value * 100).toInt()
}
