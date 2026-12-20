package dev.osutype

import com.intellij.openapi.project.DumbAware
import com.intellij.openapi.project.Project
import com.intellij.openapi.startup.StartupActivity

class OsuTypeStartup :
    StartupActivity,
    DumbAware {
    override fun runActivity(project: Project) {
        OsuTypeService.getInstance().start()
    }
}
