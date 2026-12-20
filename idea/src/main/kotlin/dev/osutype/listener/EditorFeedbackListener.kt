package dev.osutype.listener

import com.intellij.openapi.Disposable
import com.intellij.openapi.application.ApplicationManager
import com.intellij.openapi.command.undo.UndoManager
import com.intellij.openapi.editor.Editor
import com.intellij.openapi.editor.event.CaretEvent
import com.intellij.openapi.editor.event.CaretListener
import com.intellij.openapi.editor.event.DocumentEvent
import com.intellij.openapi.editor.event.DocumentListener
import com.intellij.openapi.editor.event.SelectionEvent
import com.intellij.openapi.editor.event.SelectionListener
import com.intellij.openapi.util.Disposer
import dev.osutype.OsuTypeService
import dev.osutype.feedback.Feedback
import dev.osutype.feedback.FeedbackMapper
import dev.osutype.feedback.FeedbackType
import dev.osutype.feedback.SelectionEventKind
import dev.osutype.feedback.SelectionFeedbackTracker
import dev.osutype.feedback.SelectionSnapshot
import dev.osutype.visual.EditorEffects
import java.awt.event.MouseAdapter
import java.awt.event.MouseEvent
import javax.swing.Timer

class EditorFeedbackListener(
    private val editor: Editor,
    private val service: OsuTypeService,
) : DocumentListener,
    CaretListener,
    SelectionListener,
    Disposable {
    private val effects = EditorEffects(editor, service.settings)
    private val selectionTracker = SelectionFeedbackTracker()
    private var previousSelectionStart = editor.selectionModel.selectionStart
    private var previousSelectionEnd = editor.selectionModel.selectionEnd
    private var previousCaretOffset = editor.caretModel.offset
    private var previousDocumentText = editor.document.text
    private var lastMouseDownOffset = 0
    private var documentChangePending = false
    private var lastMouseSelectionAt = 0L
    private var disposed = false
    private val gestureTimer = Timer(16, { flushSelectionGestures() })
    private val mouseListener =
        object : MouseAdapter() {
            override fun mousePressed(event: MouseEvent) {
                lastMouseSelectionAt = System.currentTimeMillis()
                lastMouseDownOffset = editor.logicalPositionToOffset(editor.xyToLogicalPosition(event.point))
            }
        }

    init {
        Disposer.register(this, effects)
        editor.document.addDocumentListener(this)
        editor.caretModel.addCaretListener(this)
        editor.selectionModel.addSelectionListener(this)
        editor.contentComponent.addMouseListener(mouseListener)
        gestureTimer.start()
    }

    override fun beforeDocumentChange(event: DocumentEvent) = Unit

    override fun documentChanged(event: DocumentEvent) {
        documentChangePending = true
        val oldText = previousDocumentText
        previousDocumentText = editor.document.text
        if (UndoManager.getGlobalInstance().isUndoOrRedoInProgress) {
            val stamp = editor.document.modificationStamp
            ApplicationManager.getApplication().invokeLater {
                if (disposed || editor.isDisposed || editor.document.modificationStamp != stamp) return@invokeLater
                effects.refresh()
                documentChangePending = false
                updateSnapshot()
            }
            return
        }
        val removedText = oldText.substring(event.offset, (event.offset + event.oldLength).coerceAtMost(oldText.length))
        if (removedText.isNotEmpty()) effects.showDeleted(event.offset, removedText)
        if (event.newFragment.isNotEmpty()) effects.showInserted(event.offset, event.newFragment.toString())
        val feedback = FeedbackMapper.document(event.newFragment.toString(), event.oldLength, service.random)
        service.feedback(feedback)
        val stamp = editor.document.modificationStamp
        ApplicationManager.getApplication().invokeLater {
            if (disposed || editor.isDisposed || editor.document.modificationStamp != stamp) return@invokeLater
            effects.refresh()
            documentChangePending = false
            updateSnapshot()
        }
    }

    override fun caretPositionChanged(event: CaretEvent) {
        if (disposed) return
        if (documentChangePending) {
            effects.refresh()
            updateSnapshot()
            return
        }
        val currentOffset = editor.caretModel.offset
        if (!editor.selectionModel.hasSelection() && previousSelectionEnd == previousSelectionStart &&
            currentOffset != previousCaretOffset
        ) {
            service.feedback(Feedback(FeedbackType.MOVE, "Keyboard/key-movement.wav"))
        }
        effects.refresh()
        updateSnapshot()
    }

    override fun selectionChanged(event: SelectionEvent) {
        if (disposed) return
        if (documentChangePending) {
            effects.refresh()
            updateSnapshot()
            return
        }
        val currentStart = editor.selectionModel.selectionStart
        val currentEnd = editor.selectionModel.selectionEnd
        val kind =
            if (System.currentTimeMillis() - lastMouseSelectionAt <= 500 &&
                previousSelectionStart == previousSelectionEnd &&
                lastMouseDownOffset > currentStart && lastMouseDownOffset < currentEnd
            ) {
                SelectionEventKind.DOUBLE_CLICK
            } else if (System.currentTimeMillis() - lastMouseSelectionAt < 150) {
                SelectionEventKind.MOUSE
            } else {
                SelectionEventKind.KEYBOARD
            }
        val feedback =
            selectionTracker.classify(
                SelectionSnapshot(previousSelectionStart, previousSelectionEnd),
                SelectionSnapshot(currentStart, currentEnd),
                editor.document.text,
                kind,
            )
        service.feedback(feedback)
        effects.refresh()
        updateSnapshot()
    }

    private fun flushSelectionGestures() {
        if (!documentChangePending) selectionTracker.tick()?.let(service::feedback)
    }

    private fun updateSnapshot() {
        previousCaretOffset = editor.caretModel.offset
        previousSelectionStart = editor.selectionModel.selectionStart
        previousSelectionEnd = editor.selectionModel.selectionEnd
    }

    override fun dispose() {
        if (disposed) return
        disposed = true
        gestureTimer.stop()
        editor.document.removeDocumentListener(this)
        editor.caretModel.removeCaretListener(this)
        editor.selectionModel.removeSelectionListener(this)
        editor.contentComponent.removeMouseListener(mouseListener)
        Disposer.dispose(effects)
    }
}
