package dev.osutype.audio

import java.io.ByteArrayInputStream
import java.nio.ByteBuffer
import java.nio.ByteOrder
import javax.sound.sampled.AudioFormat
import javax.sound.sampled.AudioSystem

class PcmSample(
    val sampleRate: Int,
    val channels: Int,
    val interleaved: ShortArray,
) {
    fun frameCount(): Int = interleaved.size / channels

    fun sampleAt(
        frame: Double,
        outputChannel: Int,
    ): Double {
        val count = frameCount()
        if (count == 0) return 0.0
        val bounded = frame.coerceIn(0.0, (count - 1).toDouble())
        val left = bounded.toInt()
        val right = (left + 1).coerceAtMost(count - 1)
        val fraction = bounded - left
        val channel = outputChannel.coerceAtMost(channels - 1)
        val first = interleaved[left * channels + channel] / 32768.0
        val second = interleaved[right * channels + channel] / 32768.0
        return first + (second - first) * fraction
    }

    companion object {
        @JvmStatic
        fun read(bytes: ByteArray): PcmSample {
            AudioSystem.getAudioInputStream(ByteArrayInputStream(bytes)).use { original ->
                val format = original.format
                val pcm =
                    if (format.encoding != AudioFormat.Encoding.PCM_SIGNED || format.sampleSizeInBits != 16) {
                        val target =
                            AudioFormat(
                                AudioFormat.Encoding.PCM_SIGNED,
                                format.sampleRate,
                                16,
                                format.channels,
                                format.channels * 2,
                                format.sampleRate,
                                false,
                            )
                        AudioSystem.getAudioInputStream(target, original)
                    } else {
                        original
                    }
                pcm.use { decoded ->
                    val data = decoded.readAllBytes()
                    val buffer = ByteBuffer.wrap(data).order(ByteOrder.LITTLE_ENDIAN)
                    val samples = ShortArray(data.size / 2)
                    for (index in samples.indices) samples[index] = buffer.short
                    return PcmSample(format.sampleRate.toInt(), format.channels, samples)
                }
            }
        }
    }
}
