package dev.osutype.action

import com.intellij.openapi.actionSystem.AnAction
import com.intellij.openapi.actionSystem.AnActionEvent
import dev.osutype.OsuTypeService

class ToggleOsuTypeAction : AnAction() {
    override fun actionPerformed(event: AnActionEvent) {
        val service = OsuTypeService.getInstance()
        service.start()
        service.settings.state.enabled = !service.settings.state.enabled
    }

    override fun update(event: AnActionEvent) {
        val enabled =
            OsuTypeService
                .getInstance()
                .settings.state.enabled
        event.presentation.text = if (enabled) "osu! Type: Disable Feedback" else "osu! Type: Enable Feedback"
    }
}
