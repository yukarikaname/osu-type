package dev.osutype.visual

import com.intellij.openapi.Disposable
import com.intellij.openapi.editor.Editor
import dev.osutype.config.OsuTypeSettings
import java.awt.Color
import java.awt.Graphics
import java.awt.Graphics2D
import java.awt.KeyboardFocusManager
import java.awt.Point
import java.awt.RenderingHints
import java.awt.event.ComponentAdapter
import java.awt.event.ComponentEvent
import java.awt.geom.Point2D
import java.awt.geom.Rectangle2D
import java.awt.geom.RoundRectangle2D
import javax.swing.JComponent
import javax.swing.SwingUtilities
import javax.swing.Timer

private data class ActiveFalling(
    val animation: FallingDownAnimation,
    val text: String,
    val offset: Int,
)

class EditorEffects(
    private val editor: Editor,
    private val settings: OsuTypeSettings,
) : Disposable {
    private val animation = CaretAnimation()
    private val falling = mutableListOf<ActiveFalling>()
    private val overlay: JComponent
    private val resizeListener: ComponentAdapter
    private val timer: Timer
    private var disposed = false

    init {
        overlay =
            object : JComponent() {
                override fun paintComponent(graphics: Graphics) {
                    paintFalling(graphics as Graphics2D)
                    paintCaret(graphics)
                }

                override fun contains(
                    x: Int,
                    y: Int,
                ): Boolean = false
            }
        overlay.isOpaque = false
        overlay.isFocusable = false
        overlay.setBounds(0, 0, editor.contentComponent.width, editor.contentComponent.height)
        editor.contentComponent.add(overlay)
        resizeListener =
            object : ComponentAdapter() {
                override fun componentResized(event: ComponentEvent) {
                    overlay.setBounds(0, 0, editor.contentComponent.width, editor.contentComponent.height)
                }
            }
        editor.contentComponent.addComponentListener(resizeListener)
        timer = Timer(16, { refresh() })
        timer.isCoalesce = true
        refresh()
        timer.start()
    }

    fun showInserted(
        offset: Int,
        text: String,
    ) = addFalling(offset, text, FallingKind.INSERT)

    fun showDeleted(
        offset: Int,
        text: String,
    ) = addFalling(offset, text, FallingKind.DELETE)

    private fun addFalling(
        offset: Int,
        text: String,
        kind: FallingKind,
    ) {
        if (disposed || !settings.state.enabled || !settings.state.visualEffects || settings.state.reducedMotion) return
        val startedAt = System.currentTimeMillis()
        var characterOffset = offset
        text.forEach { character ->
            if (!character.isISOControl() && !character.isWhitespace()) {
                falling.add(ActiveFalling(FallingDownAnimation(kind, startedAt), character.toString(), characterOffset))
            }
            characterOffset++
        }
        while (falling.size > 64) falling.removeAt(0)
        overlay.repaint()
    }

    fun refresh() {
        if (disposed) return
        val hasSelection = editor.selectionModel.hasSelection()
        val startOffset = if (hasSelection) editor.selectionModel.selectionStart else editor.caretModel.offset
        val start = point(startOffset)
        val selectionWidth =
            if (hasSelection) {
                val end = point(editor.selectionModel.selectionEnd)
                if (start.y == end.y) kotlin.math.abs(end.x - start.x) else editor.contentComponent.width - start.x
            } else {
                0.0
            }
        val window = SwingUtilities.getWindowAncestor(editor.contentComponent)
        val applicationActive = KeyboardFocusManager.getCurrentKeyboardFocusManager().activeWindow === window
        val caretVisible = editor.contentComponent.hasFocus() && (applicationActive || hasSelection)
        animation.update(
            CaretPoint(start.x, start.y),
            hasSelection,
            selectionWidth,
            caretVisible,
        )
        if (!settings.state.enabled || !settings.state.visualEffects || settings.state.reducedMotion) falling.clear()
        val now = System.currentTimeMillis()
        falling.removeAll { it.animation.frame(now, editor.lineHeight.toDouble()).done }
        overlay.repaint()
    }

    private fun point(offset: Int): Point2D.Double {
        val safeOffset = offset.coerceIn(0, editor.document.textLength)
        val point: Point = editor.logicalPositionToXY(editor.offsetToLogicalPosition(safeOffset))
        return Point2D.Double(point.x.toDouble(), point.y + editor.lineHeight / 2.0)
    }

    private fun paintFalling(graphics: Graphics2D) {
        if (disposed || !settings.state.enabled || !settings.state.visualEffects) return
        val g = graphics.create() as Graphics2D
        g.setRenderingHint(RenderingHints.KEY_ANTIALIASING, RenderingHints.VALUE_ANTIALIAS_ON)
        g.font = overlay.font
        val now = System.currentTimeMillis()
        val metrics = g.fontMetrics
        falling.forEach { entry ->
            val frame = entry.animation.frame(now, editor.lineHeight.toDouble())
            if (!frame.done) {
                val point = point(entry.offset)
                val width = metrics.stringWidth(entry.text).toDouble()
                val baseline = point.y + (editor.lineHeight - metrics.height) / 2.0 + metrics.ascent + frame.offsetY
                if (entry.animation.kind == FallingKind.INSERT) {
                    g.color = editor.colorsScheme.defaultBackground
                    g.fill(Rectangle2D.Double(point.x, point.y - editor.lineHeight / 2.0, width, editor.lineHeight.toDouble()))
                }
                g.color = withAlpha(editor.colorsScheme.defaultForeground, frame.opacity)
                g.drawString(entry.text, point.x.toFloat(), baseline.toFloat())
            }
        }
        g.dispose()
    }

    private fun paintCaret(graphics: Graphics2D) {
        if (disposed || !settings.state.enabled || !settings.state.visualEffects) return
        val frame = animation.frame(reducedMotion = settings.state.reducedMotion)
        if (frame.visibility <= 0.001) return
        val g = graphics.create() as Graphics2D
        g.setRenderingHint(RenderingHints.KEY_ANTIALIASING, RenderingHints.VALUE_ANTIALIAS_ON)
        val alpha = (frame.alpha * frame.visibility).coerceIn(0.0, 1.0)
        g.color = Color(frame.color.red, frame.color.green, frame.color.blue, (alpha * 255).toInt())
        val height = editor.lineHeight * 0.9
        val x = frame.position.x - if (frame.selection) 0.0 else 1.5
        val y = frame.position.y - height / 2.0
        g.fill(RoundRectangle2D.Double(x, y, frame.width, height, 2.0, 2.0))
        g.dispose()
    }

    private fun withAlpha(
        color: Color,
        alpha: Double,
    ): Color = Color(color.red, color.green, color.blue, (alpha.coerceIn(0.0, 1.0) * 255).toInt())

    override fun dispose() {
        disposed = true
        timer.stop()
        falling.clear()
        editor.contentComponent.removeComponentListener(resizeListener)
        overlay.parent?.remove(overlay)
    }
}
