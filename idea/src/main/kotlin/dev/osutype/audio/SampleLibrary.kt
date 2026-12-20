package dev.osutype.audio

import java.io.IOException
import java.util.concurrent.ConcurrentHashMap

class SampleLibrary(
    private val classLoader: ClassLoader,
) {
    private val cache = ConcurrentHashMap<String, PcmSample>()

    fun get(requested: String): PcmSample {
        var sample = requested.replace('\\', '/')
        require(sample.matches(Regex("[A-Za-z0-9_./-]+")) && !sample.contains("..") && !sample.startsWith("/")) {
            "Invalid sample path"
        }
        if (sample.endsWith(".mp3")) sample = sample.removeSuffix(".mp3") + ".wav"
        cache[sample]?.let { return it }
        val resource = "audio/Samples/$sample"
        classLoader.getResourceAsStream(resource)?.use { stream ->
            val loaded = PcmSample.read(stream.readAllBytes())
            return cache.putIfAbsent(sample, loaded) ?: loaded
        }
        throw IOException("Missing bundled sample: $sample")
    }

    fun loadedSamples(): Int = cache.size
}
