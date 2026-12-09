package com.doken.export

import android.media.MediaExtractor
import android.media.MediaFormat
import android.media.MediaMetadataRetriever

internal object ClipFormatReader {
  const val FPS_SOURCE_CAPTURE = "capture-frame-rate"
  const val FPS_SOURCE_PTS = "pts"
  const val FPS_SOURCE_NONE = "unavailable"

  const val PTS_SAMPLE_LIMIT = 120

  data class Result(val width: Int, val height: Int, val fps: Double, val fpsSource: String) {
    val usable: Boolean
      get() = width > 0 && height > 0 && fps > 0.0
  }

  fun readMany(paths: List<String>): List<Result> =
      paths.map { path ->
        try {
          read(path)
        } catch (error: Exception) {
          Result(0, 0, 0.0, FPS_SOURCE_NONE)
        }
      }

  fun read(path: String): Result {
    if (path.isEmpty()) {
      return Result(0, 0, 0.0, FPS_SOURCE_NONE)
    }

    var width = 0
    var height = 0
    var captureFps = 0.0
    val retriever = MediaMetadataRetriever()

    try {
      retriever.setDataSource(path)
      width = readIntMetadata(retriever, MediaMetadataRetriever.METADATA_KEY_VIDEO_WIDTH)
      height = readIntMetadata(retriever, MediaMetadataRetriever.METADATA_KEY_VIDEO_HEIGHT)
      captureFps = readDoubleMetadata(retriever, MediaMetadataRetriever.METADATA_KEY_CAPTURE_FRAMERATE)
    } catch (error: RuntimeException) {
      return Result(0, 0, 0.0, FPS_SOURCE_NONE)
    } finally {
      runCatching { retriever.release() }
    }

    if (captureFps > 0.0) {
      return Result(width, height, captureFps, FPS_SOURCE_CAPTURE)
    }

    val ptsFps = readFrameRateFromPts(path)

    if (ptsFps > 0.0) {
      return Result(width, height, ptsFps, FPS_SOURCE_PTS)
    }

    return Result(width, height, 0.0, FPS_SOURCE_NONE)
  }

  fun readFrameRateFromPts(path: String): Double {
    val times = readVideoPresentationTimesUs(path, PTS_SAMPLE_LIMIT)

    if (times.size < 2) {
      return 0.0
    }

    var deltaSum = 0L
    var counted = 0

    for (index in 1 until times.size) {
      val delta = times[index] - times[index - 1]

      if (delta > 0L) {
        deltaSum += delta
        counted += 1
      }
    }

    if (counted == 0 || deltaSum <= 0L) {
      return 0.0
    }

    return counted.toDouble() * 1_000_000.0 / deltaSum.toDouble()
  }

  fun readVideoPresentationTimesUs(path: String, limit: Int): List<Long> {
    val extractor = MediaExtractor()

    try {
      extractor.setDataSource(path)
      val trackIndex = TrackLocator.videoTrack(extractor)

      if (trackIndex < 0) {
        return emptyList()
      }

      extractor.selectTrack(trackIndex)
      val times = ArrayList<Long>()

      while (times.size < limit) {
        val sampleTime = extractor.sampleTime

        if (sampleTime < 0L) {
          break
        }

        times.add(sampleTime)

        if (!extractor.advance()) {
          break
        }
      }

      return times
    } catch (error: RuntimeException) {
      return emptyList()
    } finally {
      runCatching { extractor.release() }
    }
  }

  fun readDimensions(path: String): Pair<Int, Int> {
    val result = read(path)

    return result.width to result.height
  }

  private fun readIntMetadata(retriever: MediaMetadataRetriever, key: Int): Int {
    val raw = retriever.extractMetadata(key) ?: return 0
    val parsed = raw.trim().toDoubleOrNull() ?: return 0

    if (!parsed.isFinite() || parsed <= 0.0) {
      return 0
    }

    return Math.round(parsed).toInt()
  }

  private fun readDoubleMetadata(retriever: MediaMetadataRetriever, key: Int): Double {
    val raw = retriever.extractMetadata(key) ?: return 0.0
    val parsed = raw.trim().toDoubleOrNull() ?: return 0.0

    return if (parsed.isFinite() && parsed > 0.0) parsed else 0.0
  }

  fun mimeOf(format: MediaFormat): String = format.getString(MediaFormat.KEY_MIME) ?: ""
}
