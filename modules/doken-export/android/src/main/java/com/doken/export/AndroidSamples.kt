package com.doken.export

import android.media.MediaCodec
import android.media.MediaExtractor
import android.media.MediaFormat
import android.media.MediaMuxer
import java.nio.ByteBuffer

internal object MediaTrackKinds {
  const val VIDEO_PREFIX = "video/"
  const val AUDIO_PREFIX = "audio/"
  const val CSD_0 = "csd-0"
  const val CSD_1 = "csd-1"
  const val CSD_2 = "csd-2"
}

internal object TrackLocator {
  fun videoTrack(extractor: MediaExtractor): Int = firstTrackWith(extractor, MediaTrackKinds.VIDEO_PREFIX)

  fun audioTrack(extractor: MediaExtractor): Int = firstTrackWith(extractor, MediaTrackKinds.AUDIO_PREFIX)

  private fun firstTrackWith(extractor: MediaExtractor, prefix: String): Int {
    for (index in 0 until extractor.trackCount) {
      val mime = extractor.getTrackFormat(index).getString(MediaFormat.KEY_MIME) ?: continue

      if (mime.startsWith(prefix)) {
        return index
      }
    }

    return -1
  }
}

internal class TrackScanner private constructor(
    private val extractor: MediaExtractor,
    private val videoTrackIndex: Int,
    private val audioTrackIndex: Int,
) : TrackScan {

  override fun scan(): TrackScan.Result {
    val video = collect(videoTrackIndex)
    val audio = collect(audioTrackIndex)

    ExportDiagnostics.warn(
        "track-scan videoTrack=$videoTrackIndex audioTrack=$audioTrackIndex" +
            " videoSamples=${video.size} audioSamples=${audio.size}" +
            " firstUs=${video.firstOrNull() ?: -1} lastUs=${video.lastOrNull() ?: -1}",
    )

    return TrackScan.Result(
        videoTrackIndex = videoTrackIndex,
        audioTrackIndex = audioTrackIndex,
        videoTimesUs = video,
        audioSampleCount = audio.size,
    )
  }

  private fun collect(trackIndex: Int): List<Long> {
    if (trackIndex < 0) {
      return emptyList()
    }

    extractor.selectTrack(trackIndex)
    extractor.seekTo(0L, MediaExtractor.SEEK_TO_CLOSEST_SYNC)

    val times = ArrayList<Long>()

    while (times.size < SAMPLE_LIMIT) {
      val sampleTime = extractor.sampleTime

      if (sampleTime < 0L) {
        break
      }

      if (extractor.sampleTrackIndex == trackIndex) {
        times.add(sampleTime)
      }

      if (!extractor.advance()) {
        break
      }
    }

    extractor.unselectTrack(trackIndex)

    return times
  }

  fun release() {
    runCatching { extractor.release() }
  }

  companion object {
    const val SAMPLE_LIMIT = 2_000_000

    fun open(path: String): TrackScanner {
      val extractor = MediaExtractor()

      extractor.setDataSource(path)

      val mimes = (0 until extractor.trackCount).map { index ->
        extractor.getTrackFormat(index).getString(MediaFormat.KEY_MIME) ?: "null"
      }

      ExportDiagnostics.warn("track-scan-open path=$path tracks=${extractor.trackCount} mimes=$mimes")

      return TrackScanner(
          extractor = extractor,
          videoTrackIndex = TrackLocator.videoTrack(extractor),
          audioTrackIndex = TrackLocator.audioTrack(extractor),
      )
    }

    fun scanOf(path: String): TrackScan.Result {
      val scanner = open(path)

      return try {
        scanner.scan()
      } finally {
        scanner.release()
      }
    }
  }
}

internal class ExtractorSampleSource(
    private val extractor: MediaExtractor,
    private val videoTrackIndex: Int,
) : SampleSource<MediaFormat> {

  override val trackCount: Int
    get() = extractor.trackCount

  override fun formatAt(index: Int): MediaFormat = extractor.getTrackFormat(index)

  override fun isVideo(index: Int): Boolean = index == videoTrackIndex

  override fun isAudio(index: Int): Boolean = index != videoTrackIndex && isAudioTrack(index)

  private fun isAudioTrack(index: Int): Boolean {
    val mime = extractor.getTrackFormat(index).getString(MediaFormat.KEY_MIME) ?: return false

    return mime.startsWith(MediaTrackKinds.AUDIO_PREFIX)
  }

  override fun select(index: Int) {
    extractor.selectTrack(index)
  }

  override fun read(buffer: ByteBuffer): SampleRead {
    val sampleTime = extractor.sampleTime

    if (sampleTime < 0L) {
      return SampleRead.End
    }

    val size = extractor.readSampleData(buffer, 0)

    if (size < 0) {
      return SampleRead.Failed(SAMPLE_READ_FAILED)
    }

    val sample = Sample(
        trackIndex = extractor.sampleTrackIndex,
        size = size,
        presentationTimeUs = sampleTime,
        flags = extractor.sampleFlags,
    )

    extractor.advance()

    return SampleRead.Data(sample)
  }

  override fun release() {
    runCatching { extractor.release() }
  }

  companion object {
    const val SAMPLE_READ_FAILED = "read-sample-failed"

    fun open(path: String, scan: TrackScan.Result): ExtractorSampleSource {
      val extractor = MediaExtractor()

      extractor.setDataSource(path)

      return ExtractorSampleSource(extractor, scan.videoTrackIndex)
    }
  }
}

internal class MuxerSampleSink(path: String) : SampleSink<MediaFormat> {
  private val muxer = MediaMuxer(path, MediaMuxer.OutputFormat.MUXER_OUTPUT_MPEG_4)
  private var started = false

  override fun addTrack(format: MediaFormat): Int {
    val copy = CopyFormats.withCodecConfig(format)

    ExportDiagnostics.warn("muxer addTrack format=$copy")

    return muxer.addTrack(copy)
  }

  override fun start() {
    muxer.start()
    started = true
  }

  override fun write(trackIndex: Int, buffer: ByteBuffer, sample: Sample) {
    if (buffer.capacity() < sample.size) {
      throw IllegalArgumentException(SAMPLE_BUFFER_TOO_SMALL)
    }

    val info = MediaCodec.BufferInfo()
    val flags = sample.flags and MediaCodec.BUFFER_FLAG_KEY_FRAME

    buffer.position(0)
    buffer.limit(sample.size)
    info.set(0, sample.size, sample.presentationTimeUs, flags)

    try {
      muxer.writeSampleData(trackIndex, buffer, info)
    } catch (error: IllegalArgumentException) {
      ExportDiagnostics.warn(
          "muxer write-retry track=$trackIndex flags=$flags sourceFlags=${sample.flags}" +
              " pts=${sample.presentationTimeUs} size=${sample.size}" +
              " error=${error.javaClass.simpleName} message=${error.message}",
      )

      buffer.position(0)
      buffer.limit(sample.size)
      info.set(0, sample.size, sample.presentationTimeUs, 0)
      muxer.writeSampleData(trackIndex, buffer, info)
    }
  }

  override fun stop() {
    if (started) {
      muxer.stop()
      started = false
    }
  }

  override fun release() {
    runCatching { muxer.release() }
  }

  companion object {
    const val SAMPLE_BUFFER_TOO_SMALL = "sample-buffer-too-small"
  }
}

internal object CopyFormats {
  private val VIDEO_KEYS = listOf(
      MediaFormat.KEY_MIME,
      MediaFormat.KEY_WIDTH,
      MediaFormat.KEY_HEIGHT,
      MediaFormat.KEY_COLOR_FORMAT,
      MediaFormat.KEY_BIT_RATE,
      MediaFormat.KEY_MAX_INPUT_SIZE,
      MediaFormat.KEY_PROFILE,
      MediaFormat.KEY_LEVEL,
      MediaFormat.KEY_COLOR_STANDARD,
      MediaFormat.KEY_COLOR_RANGE,
      MediaFormat.KEY_COLOR_TRANSFER,
      MediaFormat.KEY_HDR_STATIC_INFO,
      MediaTrackKinds.CSD_0,
      MediaTrackKinds.CSD_1,
      MediaTrackKinds.CSD_2,
  )

  private val AUDIO_KEYS = listOf(
      MediaFormat.KEY_MIME,
      MediaFormat.KEY_CHANNEL_COUNT,
      MediaFormat.KEY_SAMPLE_RATE,
      MediaFormat.KEY_BIT_RATE,
      MediaFormat.KEY_MAX_INPUT_SIZE,
      MediaFormat.KEY_PCM_ENCODING,
      MediaFormat.KEY_AAC_PROFILE,
      MediaTrackKinds.CSD_0,
      MediaTrackKinds.CSD_1,
  )

  fun withCodecConfig(format: MediaFormat): MediaFormat {
    val mime = format.getString(MediaFormat.KEY_MIME) ?: ""
    val keys = if (mime.startsWith(MediaTrackKinds.AUDIO_PREFIX)) AUDIO_KEYS else VIDEO_KEYS
    val copy = MediaFormat()

    for (key in keys) {
      copyKey(format, copy, key)
    }

    return copy
  }

  private fun copyKey(source: MediaFormat, destination: MediaFormat, key: String) {
    if (!source.containsKey(key)) {
      return
    }

    try {
      when (key) {
        MediaFormat.KEY_MIME -> destination.setString(key, source.getString(key))
        MediaFormat.KEY_HDR_STATIC_INFO,
        MediaTrackKinds.CSD_0,
        MediaTrackKinds.CSD_1,
        MediaTrackKinds.CSD_2 ->
            destination.setByteBuffer(key, rewindCopy(source.getByteBuffer(key)))
        else -> destination.setInteger(key, source.getInteger(key))
      }
    } catch (error: Exception) {
      Unit
    }
  }

  private fun rewindCopy(buffer: ByteBuffer?): ByteBuffer {
    if (buffer == null) {
      return ByteBuffer.allocate(0)
    }

    val duplicate = buffer.duplicate()
    val bytes = ByteArray(duplicate.remaining())

    duplicate.get(bytes)

    return ByteBuffer.wrap(bytes)
  }
}
