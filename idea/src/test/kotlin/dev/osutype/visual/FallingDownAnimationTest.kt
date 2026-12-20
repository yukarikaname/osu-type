package dev.osutype.visual

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class FallingDownAnimationTest {
    @Test
    fun insertFadesInOver120MillisecondsWithOutEasing() {
        val animation = FallingDownAnimation(FallingKind.INSERT, 1000)
        val frame = animation.frame(1060, 20.0)
        assertEquals(0.75, frame.opacity, 0.0)
        assertEquals(0.0, frame.offsetY, 0.0)
        assertFalse(frame.done)
        assertTrue(animation.frame(1120, 20.0).done)
    }

    @Test
    fun deleteFadesLinearlyAndFallsWithInQuadOver200Milliseconds() {
        val animation = FallingDownAnimation(FallingKind.DELETE, 1000)
        val frame = animation.frame(1100, 20.0)
        assertEquals(0.5, frame.opacity, 0.0)
        assertEquals(5.0, frame.offsetY, 0.0)
        assertFalse(frame.done)
        assertTrue(animation.frame(1200, 20.0).done)
    }
}
