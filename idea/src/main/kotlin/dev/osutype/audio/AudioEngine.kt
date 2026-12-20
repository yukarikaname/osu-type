package dev.osutype.audio

import dev.osutype.config.OsuTypeSettings
import java.util.Arrays
import java.util.concurrent.LinkedBlockingQueue
import java.util.concurrent.TimeUnit
import java.util.logging.Level
import java.util.logging.Logger
import javax.sound.sampled.AudioFormat
import javax.sound.sampled.AudioSystem
import javax.sound.sampled.SourceDataLine

class AudioEngine(
    private val settings: OsuTypeSettings,
    private val library: SampleLibrary,
) : AutoCloseable {
    private val pending = LinkedBlockingQueue<PlaybackRequest>()
    private val voices = ArrayList<Voice>()

    @Volatile private var running = false

    @Volatile private var disposed = false

    @Volatile private var activeVoices = 0

    @Volatile private var error: String? = null
    private var worker: Thread? = null
    private var line: SourceDataLine? = null

    fun play(request: PlaybackRequest?) {
        if (request == null || disposed || !settings.state.enabled || !settings.state.typingSounds) return
        pending.offer(request)
        startWorker()
    }

    @Synchronized
    private fun startWorker() {
        if (running || disposed || error != null) return
        running = true
        worker =
            Thread(this::mixLoop, "osu-type-audio").apply {
                isDaemon = true
                start()
            }
    }

    private fun mixLoop() {
        try {
            val outputLine = AudioSystem.getSourceDataLine(OUTPUT_FORMAT)
            line = outputLine
            outputLine.open(OUTPUT_FORMAT, 4096)
            outputLine.start()
            val output = ByteArray(FRAMES_PER_BUFFER * 4)
            while (running && !disposed) {
                if (voices.isEmpty()) {
                    pending.poll(100, TimeUnit.MILLISECONDS)?.let(::addVoice)
                    drainPending()
                    if (voices.isEmpty()) continue
                } else {
                    drainPending()
                }
                mix(output)
                outputLine.write(output, 0, output.size)
            }
        } catch (interrupted: InterruptedException) {
            Thread.currentThread().interrupt()
        } catch (exception: Exception) {
            error = exception.message ?: exception.javaClass.simpleName
            LOGGER.log(Level.WARNING, "osu! Type audio output is unavailable", exception)
            pending.clear()
        } finally {
            running = false
            line?.stop()
            line?.close()
            voices.clear()
            activeVoices = 0
        }
    }

    private fun drainPending() {
        while (true) {
            val request = pending.poll() ?: return
            addVoice(request)
        }
    }

    private fun addVoice(request: PlaybackRequest) {
        try {
            val sample = library.get(request.sample)
            val pitch = request.pitch.coerceIn(0.5, 2.0)
            val gain = settings.masterVolume() * settings.typingVolume()
            voices.add(Voice(sample, pitch * sample.sampleRate / OUTPUT_RATE, gain))
            if (voices.size > 32) voices.removeAt(0)
            activeVoices = voices.size
        } catch (exception: Exception) {
            LOGGER.log(Level.FINE, "Unable to load osu! Type sample ${request.sample}", exception)
        }
    }

    private fun mix(output: ByteArray) {
        Arrays.fill(output, 0)
        for (frame in 0 until FRAMES_PER_BUFFER) {
            var left = 0.0
            var right = 0.0
            for (index in voices.indices.reversed()) {
                val voice = voices[index]
                if (voice.position >= voice.sample.frameCount()) {
                    voices.removeAt(index)
                    continue
                }
                left += voice.sample.sampleAt(voice.position, 0) * voice.gain
                right += voice.sample.sampleAt(voice.position, 1) * voice.gain
                voice.position += voice.step
            }
            writeSample(output, frame * 4, left)
            writeSample(output, frame * 4 + 2, right)
        }
        activeVoices = voices.size
    }

    fun diagnostics(): Map<String, Any> =
        mapOf(
            "backend" to (if (error == null) "javax.sound.sampled" else "unavailable"),
            "activeVoices" to activeVoices,
            "loadedSamples" to library.loadedSamples(),
            "error" to (error ?: ""),
        )

    @Synchronized
    override fun close() {
        disposed = true
        running = false
        pending.clear()
        worker?.interrupt()
        line?.close()
    }

    private data class Voice(
        val sample: PcmSample,
        val step: Double,
        val gain: Double,
        var position: Double = 0.0,
    )

    companion object {
        private val LOGGER = Logger.getLogger(AudioEngine::class.java.name)
        private const val OUTPUT_RATE = 44100
        private const val FRAMES_PER_BUFFER = 256
        private val OUTPUT_FORMAT = AudioFormat(OUTPUT_RATE.toFloat(), 16, 2, true, false)

        private fun writeSample(
            output: ByteArray,
            offset: Int,
            value: Double,
        ) {
            val sample = (value.coerceIn(-1.0, 1.0) * 32767).toInt().toShort()
            output[offset] = (sample.toInt() and 0xff).toByte()
            output[offset + 1] = ((sample.toInt() ushr 8) and 0xff).toByte()
        }
    }
}
