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

private class HeldSample(
    val trackIndex: Int,
    val presentationTimeUs: Long,
    val flags: Int,
    val bytes: ByteArray,
) {
  val sample: Sample = Sample(trackIndex, bytes.size, presentationTimeUs, flags)
}

internal class MediaExtractorTrackReader private constructor(
    private val extractor: MediaExtractor,
    override val trackIndex: Int,
) : TrackReader {

  private var held: HeldSample? = null

  override fun peek(scratch: ByteBuffer): SampleRead {
    val cached = held

    if (cached != null) {
      return SampleRead.Data(cached.sample)
    }

    return readNext(scratch)
  }

  override fun take(buffer: ByteBuffer): SampleRead {
    val cached = held ?: return SampleRead.End

    held = null
    buffer.clear()
    buffer.put(cached.bytes)
    buffer.position(0)
    buffer.limit(cached.sample.size)

    return SampleRead.Data(cached.sample)
  }

  override fun release() {
    runCatching { extractor.release() }
  }

  private fun readNext(scratch: ByteBuffer): SampleRead {
    val sampleTime = extractor.sampleTime

    if (sampleTime < 0L) {
      return SampleRead.End
    }

    scratch.clear()

    val size = extractor.readSampleData(scratch, 0)

    if (size < 0) {
      return SampleRead.Failed(SAMPLE_READ_FAILED)
    }

    val bytes = ByteArray(size)

    scratch.position(0)
    scratch.limit(size)
    scratch.get(bytes)

    held = HeldSample(trackIndex, sampleTime, extractor.sampleFlags, bytes)

    extractor.advance()

    return SampleRead.Data(held!!.sample)
  }

  companion object {
    const val SAMPLE_READ_FAILED = "read-sample-failed"

    fun open(path: String, trackIndex: Int): MediaExtractorTrackReader {
      val extractor = MediaExtractor()

      try {
        extractor.setDataSource(path)
        extractor.selectTrack(trackIndex)
        extractor.seekTo(0L, MediaExtractor.SEEK_TO_CLOSEST_SYNC)
      } catch (error: RuntimeException) {
        runCatching { extractor.release() }

        throw error
      }

      return MediaExtractorTrackReader(extractor, trackIndex)
    }
  }
}

internal class ExtractorSampleSource private constructor(
    private val formats: Map<Int, MediaFormat>,
    private val trackCountValue: Int,
    private val videoTrackIndex: Int,
    private val audioTrackIndex: Int,
    private val reads: MergedReads,
) : SampleSource<MediaFormat> {

  override val trackCount: Int
    get() = trackCountValue

  override fun formatAt(index: Int): MediaFormat =
      formats[index] ?: throw IllegalArgumentException(MISSING_TRACK_FORMAT + index)

  override fun isVideo(index: Int): Boolean = index == videoTrackIndex

  override fun isAudio(index: Int): Boolean = index == audioTrackIndex

  override fun read(buffer: ByteBuffer): SampleRead = reads.read(buffer)

  override fun release() {
    reads.release()
  }

  companion object {
    const val MISSING_TRACK_FORMAT = "missing-track-format:"

    fun open(path: String, scan: TrackScan.Result): ExtractorSampleSource {
      val formats = HashMap<Int, MediaFormat>()
      val probe = MediaExtractor()
      var tracks = 0

      try {
        probe.setDataSource(path)

        tracks = probe.trackCount

        for (index in 0 until tracks) {
          formats[index] = probe.getTrackFormat(index)
        }
      } finally {
        runCatching { probe.release() }
      }

      val readers = ArrayList<TrackReader>()

      for (index in intArrayOf(scan.videoTrackIndex, scan.audioTrackIndex)) {
        if (index < 0 || readers.any { it.trackIndex == index }) {
          continue
        }

        if (!formats.containsKey(index)) {
          throw IllegalStateException(MISSING_TRACK_FORMAT + index)
        }

        readers.add(MediaExtractorTrackReader.open(path, index))
      }

      ExportDiagnostics.warn(
          "source-open path=$path tracks=$tracks readers=" + readers.map { it.trackIndex },
      )

      return ExtractorSampleSource(
          formats = formats,
          trackCountValue = tracks,
          videoTrackIndex = scan.videoTrackIndex,
          audioTrackIndex = scan.audioTrackIndex,
          reads = MergedReads(readers),
      )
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
