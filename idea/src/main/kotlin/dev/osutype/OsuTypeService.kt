package dev.osutype

import com.intellij.openapi.Disposable
import com.intellij.openapi.application.ApplicationManager
import com.intellij.openapi.editor.Editor
import com.intellij.openapi.editor.EditorFactory
import com.intellij.openapi.editor.event.EditorFactoryEvent
import com.intellij.openapi.editor.event.EditorFactoryListener
import com.intellij.openapi.util.Disposer
import dev.osutype.audio.AudioEngine
import dev.osutype.audio.SampleLibrary
import dev.osutype.config.OsuTypeSettings
import dev.osutype.feedback.Feedback
import dev.osutype.feedback.FeedbackSequencer
import dev.osutype.listener.EditorFeedbackListener
import java.util.Random
import java.util.concurrent.ConcurrentHashMap

class OsuTypeService : Disposable {
    val settings = OsuTypeSettings.getInstance()
    val random = Random()
    private val sequencer = FeedbackSequencer(random = random)
    private val audio = AudioEngine(settings, SampleLibrary(OsuTypeService::class.java.classLoader))
    private val editors = ConcurrentHashMap<Editor, EditorFeedbackListener>()
    private var started = false

    @Synchronized
    fun start() {
        if (started) return
        started = true
        EditorFactory.getInstance().addEditorFactoryListener(
            object : EditorFactoryListener {
                override fun editorCreated(event: EditorFactoryEvent) = attach(event.editor)

                override fun editorReleased(event: EditorFactoryEvent) = detach(event.editor)
            },
            this,
        )
        EditorFactory.getInstance().allEditors.forEach(::attach)
    }

    private fun attach(editor: Editor) {
        editors.computeIfAbsent(editor) { key ->
            EditorFeedbackListener(key, this).also { Disposer.register(this, it) }
        }
    }

    private fun detach(editor: Editor) {
        editors.remove(editor)?.let(Disposer::dispose)
    }

    fun feedback(feedback: Feedback?) {
        audio.play(sequencer.keyboard(feedback))
    }

    fun diagnostics(): Map<String, Any> =
        mapOf(
            "editors" to editors.size,
            "audio" to audio.diagnostics(),
        )

    override fun dispose() {
        editors.values.forEach(Disposer::dispose)
        editors.clear()
        audio.close()
    }

    companion object {
        @JvmStatic
        fun getInstance(): OsuTypeService = ApplicationManager.getApplication().getService(OsuTypeService::class.java)
    }
}
