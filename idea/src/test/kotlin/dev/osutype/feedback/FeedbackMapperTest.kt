package dev.osutype.feedback

import dev.osutype.audio.PlaybackRequest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.util.Random
import java.util.concurrent.atomic.AtomicLong

class FeedbackMapperTest {
    @Test
    fun documentFeedbackUsesOriginalKeyboardSamples() {
        assertEquals(FeedbackType.ADD, FeedbackMapper.document("a", 0, Random(1))!!.type)
        assertEquals(FeedbackType.CAPS, FeedbackMapper.document("A", 0, Random(1))!!.type)
        assertEquals(FeedbackType.CONFIRM, FeedbackMapper.document("\n  ", 0, Random(1))!!.type)
        assertEquals(FeedbackType.DELETE, FeedbackMapper.document("", 1, Random(1))!!.type)
    }

    @Test
    fun selectionFeedbackTracksWordThenCharacterAndDeselect() {
        val tracker = SelectionFeedbackTracker()
        val text = "alpha beta"
        assertEquals(
            FeedbackType.SELECT_ALL,
            tracker.classify(null, SelectionSnapshot(0, text.length), text, SelectionEventKind.KEYBOARD)!!.type,
        )
        val secondTracker = SelectionFeedbackTracker()
        assertEquals(
            FeedbackType.SELECT_WORD,
            secondTracker.classify(null, SelectionSnapshot(0, 5), text, SelectionEventKind.KEYBOARD)!!.type,
        )
        assertEquals(
            FeedbackType.SELECT_CHARACTER,
            secondTracker.classify(SelectionSnapshot(0, 5), SelectionSnapshot(0, 6), text, SelectionEventKind.KEYBOARD)!!.type,
        )
        assertEquals(
            FeedbackType.DESELECT,
            secondTracker.classify(SelectionSnapshot(0, 6), SelectionSnapshot(6, 6), text, SelectionEventKind.KEYBOARD)!!.type,
        )
        assertEquals(
            FeedbackType.MOVE,
            secondTracker.classify(SelectionSnapshot(1, 1), SelectionSnapshot(3, 3), text, SelectionEventKind.KEYBOARD)!!.type,
        )
    }

    @Test
    fun ordinaryMouseDragIsCharacterButDoubleClickIsWord() {
        val drag = SelectionFeedbackTracker()
        assertNull(drag.classify(null, SelectionSnapshot(0, 2), "alpha beta", SelectionEventKind.MOUSE, 1000))
        assertEquals(
            FeedbackType.SELECT_CHARACTER,
            drag.classify(SelectionSnapshot(0, 2), SelectionSnapshot(0, 5), "alpha beta", SelectionEventKind.MOUSE, 1001)!!.type,
        )
        val doubleClick = SelectionFeedbackTracker()
        assertEquals(
            FeedbackType.SELECT_WORD,
            doubleClick.classify(null, SelectionSnapshot(0, 5), "alpha beta", SelectionEventKind.DOUBLE_CLICK)!!.type,
        )
    }

    @Test
    fun wordStartDoubleClickAndFirstShiftClickResolveThroughGestureTracking() {
        val text = "alpha beta"
        val doubleClick = SelectionFeedbackTracker()
        assertNull(doubleClick.classify(null, SelectionSnapshot(0, 5), text, SelectionEventKind.MOUSE, 1000))
        assertNull(doubleClick.tick(1039))
        assertEquals(FeedbackType.SELECT_WORD, doubleClick.tick(1040)!!.type)

        val shiftClick = SelectionFeedbackTracker()
        assertNull(shiftClick.classify(null, SelectionSnapshot(0, 5), text, SelectionEventKind.MOUSE, 2000))
        assertEquals(FeedbackType.SELECT_WORD, shiftClick.tick(2040)!!.type)

        val shiftAfterKeyboard = SelectionFeedbackTracker()
        assertEquals(
            FeedbackType.SELECT_WORD,
            shiftAfterKeyboard.classify(null, SelectionSnapshot(0, 2), text, SelectionEventKind.KEYBOARD)!!.type,
        )
        assertEquals(
            FeedbackType.SELECT_WORD,
            shiftAfterKeyboard.classify(SelectionSnapshot(0, 2), SelectionSnapshot(0, 5), text, SelectionEventKind.MOUSE)!!.type,
        )
    }

    @Test
    fun sequencerMatchesDebounceAndPitchRules() {
        val now = AtomicLong(100)
        val sequencer = FeedbackSequencer(now::get, Random(4))
        val first: PlaybackRequest? = sequencer.keyboard(FeedbackMapper.document("a", 0, Random(1)))
        assertNotNull(first)
        assertTrue(first!!.pitch >= 0.98 && first.pitch <= 1.02)
        assertNull(sequencer.keyboard(FeedbackMapper.document("b", 0, Random(1))))
        now.addAndGet(15)
        val selection = sequencer.keyboard(Feedback(FeedbackType.SELECT_CHARACTER, "Keyboard/select-char.wav", selectedRatio = 0.2))
        assertNotNull(selection)
        assertTrue(selection!!.pitch > 1.0)
    }
}
