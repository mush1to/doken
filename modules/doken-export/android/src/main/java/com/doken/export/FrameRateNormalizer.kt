package com.doken.export

import android.media.MediaCodec
import android.media.MediaExtractor
import android.media.MediaFormat
import android.media.MediaMuxer
import java.io.File
import java.nio.ByteBuffer

internal object FrameRateNormalizer {

  data class Result(val ok: Boolean, val reason: String, val frameCount: Int)

  private class Sample(val bytes: ByteArray, val flags: Int)

  fun normalize(sourcePath: String, destinationPath: String, fps: Int): Result {
    if (fps <= 0) {
      return Result(ok = false, reason = "invalid-fps", frameCount = 0)
    }

    val extractor = MediaExtractor()
    var muxer: MediaMuxer? = null

    try {
      extractor.setDataSource(sourcePath)

      var videoTrack = -1
      var audioTrack = -1

      for (index in 0 until extractor.trackCount) {
        val mime = extractor.getTrackFormat(index).getString(MediaFormat.KEY_MIME) ?: continue

        if (videoTrack < 0 && mime.startsWith(ClipFormatReader.MIME_VIDEO_PREFIX)) {
          videoTrack = index
        } else if (audioTrack < 0 && mime.startsWith(MIME_AUDIO_PREFIX)) {
          audioTrack = index
        }
      }

      if (videoTrack < 0) {
        return Result(ok = false, reason = "missing-video-track", frameCount = 0)
      }

      muxer = MediaMuxer(destinationPath, MediaMuxer.OutputFormat.MUXER_OUTPUT_MPEG_4)

      val videoMuxerTrack =
          muxer.addTrack(copyFormatWithFrameRate(extractor.getTrackFormat(videoTrack), fps))
      val audioMuxerTrack =
          if (audioTrack >= 0) muxer.addTrack(extractor.getTrackFormat(audioTrack)) else -1

      muxer.start()

      val writtenVideo = writeConstantRateVideo(extractor, videoTrack, muxer, videoMuxerTrack, fps)

      if (writtenVideo == 0) {
        return Result(ok = false, reason = "empty-video-track", frameCount = 0)
      }

      if (audioMuxerTrack >= 0) {
        copyAudioSamples(extractor, audioTrack, muxer, audioMuxerTrack)
      }

      muxer.stop()
      muxer.release()
      muxer = null

      return Result(ok = true, reason = "", frameCount = writtenVideo)
    } catch (exception: Exception) {
      runCatching { muxer?.release() }
      muxer = null
      deleteQuietly(destinationPath)

      return Result(
          ok = false,
          reason = "normalize-failed:" + (exception.message ?: ""),
          frameCount = 0,
      )
    } catch (error: Error) {
      runCatching { muxer?.release() }
      muxer = null
      deleteQuietly(destinationPath)

      return Result(ok = false, reason = "normalize-failed:error", frameCount = 0)
    } finally {
      runCatching { muxer?.release() }
      runCatching { extractor.release() }
    }
  }

  private fun writeConstantRateVideo(
      extractor: MediaExtractor,
      trackIndex: Int,
      muxer: MediaMuxer,
      muxerTrack: Int,
      fps: Int,
  ): Int {
    extractor.selectTrack(trackIndex)

    val info = MediaCodec.BufferInfo()
    val timeline = ConstantRateTimeline.Builder(fps)
    var current: Sample? = null
    var emitted = 0

    while (true) {
      val sampleTimeUs = extractor.sampleTime

      if (sampleTimeUs < 0L) {
        break
      }

      val size = extractor.sampleSize
      val bytes = readSampleBytes(extractor, size)

      if (bytes == null) {
        break
      }

      timeline.push(sampleTimeUs)

      val sample = Sample(bytes, extractor.sampleFlags)
      val held = current

      if (held != null) {
        emitted += emitHeld(held, timeline, muxer, muxerTrack, info)
      }

      current = sample

      if (!extractor.advance()) {
        break
      }
    }

    val heldSample = current

    if (heldSample == null) {
      return 0
    }

    emitted += emitHeld(heldSample, timeline, muxer, muxerTrack, info)

    return emitted
  }

  private fun emitHeld(
      sample: Sample,
      timeline: ConstantRateTimeline.Builder,
      muxer: MediaMuxer,
      muxerTrack: Int,
      info: MediaCodec.BufferInfo,
  ): Int {
    val pending = timeline.drainPending()

    for (presentationTimeUs in pending) {
      info.set(0, sample.bytes.size, presentationTimeUs, sample.flags)
      muxer.writeSampleData(muxerTrack, ByteBuffer.wrap(sample.bytes), info)
    }

    return pending.size
  }

  private fun readSampleBytes(extractor: MediaExtractor, size: Long): ByteArray? {
    if (size <= 0L || size > MAX_SAMPLE_BYTES) {
      return null
    }

    val buffer = ByteBuffer.allocate(size.toInt())
    val read = extractor.readSampleData(buffer, 0)

    if (read <= 0) {
      return null
    }

    buffer.position(0)
    buffer.limit(read)
    val bytes = ByteArray(read)
    buffer.get(bytes)

    return bytes
  }

  private fun copyAudioSamples(
      extractor: MediaExtractor,
      trackIndex: Int,
      muxer: MediaMuxer,
      muxerTrack: Int,
  ) {
    extractor.unselectTrack(trackIndex)
    extractor.selectTrack(trackIndex)
    extractor.seekTo(0L, MediaExtractor.SEEK_TO_CLOSEST_SYNC)

    val info = MediaCodec.BufferInfo()

    while (true) {
      val size = extractor.sampleSize

      if (size <= 0L) {
        break
      }

      val bytes = readSampleBytes(extractor, size) ?: break

      info.set(0, bytes.size, extractor.sampleTime, extractor.sampleFlags)
      muxer.writeSampleData(muxerTrack, ByteBuffer.wrap(bytes), info)

      if (!extractor.advance()) {
        break
      }
    }
  }

  private fun copyFormatWithFrameRate(format: MediaFormat, fps: Int): MediaFormat {
    val copy = MediaFormat()

    for (key in COPIED_VIDEO_KEYS) {
      copyKey(format, copy, key)
    }

    copy.setInteger(MediaFormat.KEY_FRAME_RATE, fps)

    return copy
  }

  private fun copyKey(source: MediaFormat, destination: MediaFormat, key: String) {
    if (!source.containsKey(key)) {
      return
    }

    try {
      when (key) {
        MediaFormat.KEY_MIME -> destination.setString(key, source.getString(key))
        CSD_0_KEY, CSD_1_KEY, MediaFormat.KEY_HDR_STATIC_INFO ->
            destination.setByteBuffer(key, duplicateBuffer(source.getByteBuffer(key)))
        else -> destination.setInteger(key, source.getInteger(key))
      }
    } catch (exception: RuntimeException) {
      Unit
    }
  }

  private fun duplicateBuffer(buffer: ByteBuffer?): ByteBuffer {
    if (buffer == null) {
      return ByteBuffer.allocate(0)
    }

    val duplicate = buffer.duplicate()
    val bytes = ByteArray(duplicate.remaining())

    duplicate.get(bytes)

    return ByteBuffer.wrap(bytes)
  }

  private fun deleteQuietly(path: String) {
    val file = File(path)

    if (file.exists()) {
      file.delete()
    }
  }

  private val COPIED_VIDEO_KEYS =
      listOf(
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
          CSD_0_KEY,
          CSD_1_KEY,
      )

  private const val MIME_AUDIO_PREFIX = "audio/"
  private const val CSD_0_KEY = "csd-0"
  private const val CSD_1_KEY = "csd-1"
  private const val MAX_SAMPLE_BYTES = 16L * 1024L * 1024L
}
