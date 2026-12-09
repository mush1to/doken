package com.doken.export

import java.nio.ByteBuffer

internal data class Sample(
    val trackIndex: Int,
    val size: Int,
    val presentationTimeUs: Long,
    val flags: Int,
)

internal sealed interface SampleRead {
  data class Data(val sample: Sample) : SampleRead

  data object End : SampleRead

  data class Failed(val reason: String) : SampleRead
}

internal interface SampleSource<F> {
  val trackCount: Int

  fun formatAt(index: Int): F

  fun isVideo(index: Int): Boolean

  fun isAudio(index: Int): Boolean

  fun select(index: Int)

  fun read(buffer: ByteBuffer): SampleRead

  fun release()
}

internal interface SampleSink<F> {
  fun addTrack(format: F): Int

  fun start()

  fun write(trackIndex: Int, buffer: ByteBuffer, sample: Sample)

  fun stop()

  fun release()
}

internal interface TrackScan {
  data class Result(
      val videoTrackIndex: Int,
      val audioTrackIndex: Int,
      val videoTimesUs: List<Long>,
      val audioSampleCount: Int,
  ) {
    val videoSampleCount: Int
      get() = videoTimesUs.size

    val videoFirstUs: Long
      get() = if (videoTimesUs.isEmpty()) 0L else videoTimesUs.first()

    val videoLastUs: Long
      get() = if (videoTimesUs.isEmpty()) 0L else videoTimesUs.last()
  }

  fun scan(): Result
}

internal object CfrContract {
  const val MICROS_PER_SECOND = 1_000_000L

  data class Plan(
      val fps: Int,
      val intervalUs: Long,
      val frameCount: Int,
      val startUs: Long,
  ) {
    fun frameTimeUs(index: Int): Long = startUs + index.toLong() * MICROS_PER_SECOND / fps

    fun endUs(): Long = frameTimeUs(frameCount)
  }

  fun tailIntervalUs(firstUs: Long, lastUs: Long, count: Int, fallbackUs: Long): Long {
    if (count < 2 || lastUs <= firstUs) {
      return fallbackUs
    }

    val average = (lastUs - firstUs) / (count - 1).toLong()

    return if (average > 0L) average else fallbackUs
  }

  fun frameCountFor(durationUs: Long, fps: Int): Int =
      Math.max(1, Math.round(durationUs.toDouble() * fps / MICROS_PER_SECOND.toDouble()).toInt())

  fun plan(scan: TrackScan.Result, fps: Int): Plan? {
    if (fps <= 0 || scan.videoSampleCount <= 0 || scan.videoLastUs < scan.videoFirstUs) {
      return null
    }

    val intervalUs = MICROS_PER_SECOND / fps
    val tailUs =
        tailIntervalUs(scan.videoFirstUs, scan.videoLastUs, scan.videoSampleCount, intervalUs)
    val durationUs = scan.videoLastUs - scan.videoFirstUs + tailUs

    return Plan(
        fps = fps,
        intervalUs = intervalUs,
        frameCount = frameCountFor(durationUs, fps),
        startUs = scan.videoFirstUs,
    )
  }
}

internal object PtsNormalizer {
  const val BUFFER_BYTES = 8 * 1024 * 1024

  const val INVALID_PLAN = "invalid-frame-plan"
  const val NO_MEDIA_TRACKS = "no-media-tracks"
  const val NO_VIDEO_SAMPLES = "no-video-samples"
  const val SOURCE_FORMAT_FAILED = "source-format-failed"
  const val SOURCE_READ_FAILED = "source-read-failed"
  const val SINK_START_FAILED = "sink-start-failed"
  const val SINK_TRACK_FAILED = "sink-track-failed"
  const val SINK_WRITE_FAILED = "sink-write-failed"
  const val SINK_STOP_FAILED = "sink-stop-failed"
  const val SAMPLE_UNREADABLE = "sample-unreadable"
  const val TAIL_NOT_EMITTED = "tail-not-emitted"

  data class Result(
      val ok: Boolean,
      val reason: String,
      val videoFrameCount: Int,
      val audioSampleCount: Int,
      val videoStartUs: Long,
      val videoEndUs: Long,
      val audioStartUs: Long,
      val audioEndUs: Long,
      val duplicatedFrames: Int,
      val droppedVideoSamples: Int,
  )

  fun <F> normalize(
      source: SampleSource<F>,
      sink: SampleSink<F>,
      plan: CfrContract.Plan,
  ): Result {
    if (plan.fps <= 0 || plan.frameCount <= 0) {
      return failure(INVALID_PLAN)
    }

    val outputTracks = HashMap<Int, Int>()

    for (index in 0 until source.trackCount) {
      val kind = try {
        trackKind(source, index)
      } catch (error: RuntimeException) {
        return failure(SOURCE_FORMAT_FAILED)
      }

      if (kind == TrackKind.OTHER) {
        continue
      }

      val format = try {
        source.formatAt(index)
      } catch (error: RuntimeException) {
        return failure(SOURCE_FORMAT_FAILED)
      }

      val destination = try {
        sink.addTrack(format)
      } catch (error: RuntimeException) {
        return failure(SINK_TRACK_FAILED)
      }

      outputTracks[index] = destination
    }

    if (outputTracks.isEmpty()) {
      return failure(NO_MEDIA_TRACKS)
    }

    for (index in 0 until source.trackCount) {
      source.select(index)
    }

    try {
      sink.start()
    } catch (error: RuntimeException) {
      return failure(SINK_START_FAILED)
    }

    val buffer = ByteBuffer.allocate(BUFFER_BYTES)
    var videoDestination = -1
    var held: ByteArray? = null
    var heldFlags = 0
    var emitted = 0
    var audioSamples = 0
    var audioStartUs = 0L
    var audioEndUs = 0L
    var sourceVideoSamples = 0
    var failureReason: String? = null

    while (true) {
      buffer.clear()

      val read = try {
        source.read(buffer)
      } catch (error: RuntimeException) {
        SampleRead.Failed(error.javaClass.simpleName)
      }

      if (read is SampleRead.End) {
        break
      }

      if (read is SampleRead.Failed) {
        failureReason = SOURCE_READ_FAILED + ":" + read.reason
        break
      }

      val sample = (read as SampleRead.Data).sample
      val destination = outputTracks[sample.trackIndex] ?: continue
      val kind = try {
        trackKind(source, sample.trackIndex)
      } catch (error: RuntimeException) {
        failureReason = SOURCE_FORMAT_FAILED
        break
      }

      if (kind == TrackKind.OTHER) {
        continue
      }

      if (kind == TrackKind.AUDIO) {
        try {
          sink.write(destination, buffer, sample)
        } catch (error: RuntimeException) {
          failureReason = SINK_WRITE_FAILED + ":audio"
          break
        }

        if (audioSamples == 0) {
          audioStartUs = sample.presentationTimeUs
        }

        audioSamples += 1
        audioEndUs = sample.presentationTimeUs
        continue
      }

      sourceVideoSamples += 1
      videoDestination = destination

      val bytes = copyBytes(buffer, sample.size)

      if (bytes == null) {
        failureReason = SAMPLE_UNREADABLE
        break
      }

      val previous = held

      if (previous != null) {
        val written = emit(previous, heldFlags, plan, emitted, sample.presentationTimeUs, sink, videoDestination)

        if (written < 0) {
          failureReason = SINK_WRITE_FAILED + ":video"
          break
        }

        emitted += written
      }

      held = bytes
      heldFlags = sample.flags
    }

    if (failureReason == null) {
      val last = held

      if (last == null || videoDestination < 0) {
        failureReason = NO_VIDEO_SAMPLES
      } else {
        val written =
            emit(last, heldFlags, plan, emitted, Long.MAX_VALUE, sink, videoDestination)

        if (written < 0) {
          failureReason = SINK_WRITE_FAILED + ":tail"
        } else {
          emitted += written
        }
      }
    }

    if (failureReason == null && emitted < plan.frameCount) {
      failureReason = TAIL_NOT_EMITTED + ":" + emitted + ":" + plan.frameCount
    }

    if (failureReason == null) {
      try {
        sink.stop()
      } catch (error: RuntimeException) {
        failureReason = SINK_STOP_FAILED
      }
    } else {
      runCatching { sink.stop() }
    }

    if (failureReason != null) {
      return failure(failureReason)
    }

    return Result(
        ok = true,
        reason = "",
        videoFrameCount = emitted,
        audioSampleCount = audioSamples,
        videoStartUs = plan.frameTimeUs(0),
        videoEndUs = plan.endUs(),
        audioStartUs = audioStartUs,
        audioEndUs = audioEndUs,
        duplicatedFrames = Math.max(0, emitted - sourceVideoSamples),
        droppedVideoSamples = Math.max(0, sourceVideoSamples - emitted),
    )
  }

  fun <F> emit(
      bytes: ByteArray,
      flags: Int,
      plan: CfrContract.Plan,
      from: Int,
      untilUs: Long,
      sink: SampleSink<F>,
      trackIndex: Int,
  ): Int {
    var written = 0
    var index = from

    while (index < plan.frameCount) {
      val frameTimeUs = plan.frameTimeUs(index)

      if (frameTimeUs >= untilUs) {
        break
      }

      val sample = Sample(trackIndex, bytes.size, frameTimeUs, flags)

      try {
        sink.write(trackIndex, ByteBuffer.wrap(bytes), sample)
      } catch (error: RuntimeException) {
        return -1
      }

      written += 1
      index += 1
    }

    return written
  }

  private enum class TrackKind { VIDEO, AUDIO, OTHER }

  private fun <F> trackKind(source: SampleSource<F>, index: Int): TrackKind =
      when {
        source.isVideo(index) -> TrackKind.VIDEO
        source.isAudio(index) -> TrackKind.AUDIO
        else -> TrackKind.OTHER
      }

  private fun copyBytes(buffer: ByteBuffer, size: Int): ByteArray? {
    if (size <= 0 || size > buffer.capacity()) {
      return null
    }

    val bytes = ByteArray(size)

    buffer.position(0)
    buffer.limit(size)
    buffer.get(bytes)

    return bytes
  }

  private fun failure(reason: String): Result =
      Result(false, reason, 0, 0, 0L, 0L, 0L, 0L, 0, 0)
}
