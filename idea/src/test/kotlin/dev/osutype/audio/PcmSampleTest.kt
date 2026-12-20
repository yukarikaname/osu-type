package dev.osutype.audio

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertSame
import org.junit.Assert.assertTrue
import org.junit.Test

class PcmSampleTest {
    @Test
    fun bundledKeyboardSamplesAreReadable() {
        val library = SampleLibrary(PcmSampleTest::class.java.classLoader)
        val keyboard = library.get("Keyboard/key-press-1.mp3")
        val select = library.get("Keyboard/select-char.wav")
        assertEquals(44100, keyboard.sampleRate)
        assertEquals(2, keyboard.channels)
        assertTrue(keyboard.frameCount() > 1000)
        assertEquals(44100, select.sampleRate)
        assertTrue(select.frameCount() > 100)
        assertSame(keyboard, library.get("Keyboard/key-press-1.mp3"))
    }

    @Test
    fun interpolationIsStableAtBoundaries() {
        val sample = PcmSample(44100, 2, shortArrayOf(1000, -1000, 2000, -2000))
        assertEquals(1000 / 32768.0, sample.sampleAt(-1.0, 0), 0.00001)
        assertEquals(1500 / 32768.0, sample.sampleAt(0.5, 0), 0.00001)
        assertEquals(-2000 / 32768.0, sample.sampleAt(99.0, 1), 0.00001)
    }

    @Test
    fun requiredKeyboardResourcesExist() {
        val library = SampleLibrary(PcmSampleTest::class.java.classLoader)
        val samples =
            listOf(
                "Keyboard/key-press-1.wav",
                "Keyboard/key-press-2.wav",
                "Keyboard/key-press-3.wav",
                "Keyboard/key-press-4.wav",
                "Keyboard/key-caps.wav",
                "Keyboard/key-delete.wav",
                "Keyboard/key-confirm.wav",
                "Keyboard/key-invalid.wav",
                "Keyboard/key-movement.wav",
                "Keyboard/select-char.wav",
                "Keyboard/select-word.wav",
                "Keyboard/select-all.wav",
                "Keyboard/deselect.wav",
            )
        samples.forEach { assertNotNull(it, library.get(it)) }
    }
}
