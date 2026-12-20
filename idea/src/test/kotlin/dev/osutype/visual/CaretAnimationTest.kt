package dev.osutype.visual

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class CaretAnimationTest {
    @Test
    fun newlineUsesSixtyMillisecondMoveAndExactTarget() {
        var now = 1000L
        val animation = CaretAnimation { now }
        animation.update(CaretPoint(7.0, 12.0), false, 0.0, true)
        animation.update(CaretPoint(8.0, 2.0), false, 0.0, true)
        assertEquals(CaretPoint(7.0, 12.0), animation.frame(now).position)
        now += 30
        val middle = animation.frame(now).position
        assertEquals(7.75, middle.x, 0.0)
        assertEquals(4.5, middle.y, 0.0)
        now += 30
        val end = animation.frame(now)
        assertEquals(CaretPoint(8.0, 2.0), end.position)
        assertTrue(end.moved)
    }

    @Test
    fun selectionUsesWidthColourAndHalfOpacity() {
        var now = 0L
        val animation = CaretAnimation { now }
        animation.update(CaretPoint(4.0, 10.0), true, 20.0, true)
        now = 30
        assertEquals(16.875, animation.frame(now).width, 0.0)
        now = 200
        val frame = animation.frame(now)
        assertEquals(21.5, frame.width, 0.0)
        assertEquals(CaretAnimation.SELECTION, frame.color)
        assertEquals(0.5, frame.alpha, 0.0)
        assertTrue(frame.selection)
    }

    @Test
    fun focusLossFadesOutFor200MillisecondsAndFocusRestoreFadesBackIn() {
        var now = 1000L
        val animation = CaretAnimation { now }
        animation.update(CaretPoint(0.0, 1.0), false, 0.0, true)
        animation.update(CaretPoint(0.0, 1.0), false, 0.0, false)
        now += 100
        assertEquals(0.5, animation.frame(now).visibility, 0.0)
        now += 100
        assertEquals(0.0, animation.frame(now).visibility, 0.0)
        animation.update(CaretPoint(0.0, 1.0), false, 0.0, true)
        now += 100
        assertEquals(0.5, animation.frame(now).visibility, 0.0)
    }

    @Test
    fun reducedMotionSuppressesMovementAndPulse() {
        var now = 100L
        val animation = CaretAnimation { now }
        animation.update(CaretPoint(1.0, 4.0), false, 0.0, true)
        animation.update(CaretPoint(2.0, 0.0), false, 0.0, true)
        val frame = animation.frame(now, reducedMotion = true)
        assertEquals(CaretPoint(2.0, 0.0), frame.position)
        assertEquals(0.55, frame.alpha, 0.0)
        assertFalse(frame.selection)
    }
}
