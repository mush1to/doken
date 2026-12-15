package com.doken.export

internal object CfrVerifier {
  const val OK = ""
  const val MISSING_OUTPUT = "missing-output"
  const val MISSING_VIDEO_TRACK = "missing-video-track"
  const val NON_UNIFORM_INTERVAL = "non-uniform-interval"
  const val FRAME_COUNT_MISMATCH = "frame-count-mismatch"
  const val FIRST_FRAME_OFFSET = "first-frame-offset"
  const val UNREADABLE_OUTPUT = "unreadable-output"

  data class Result(
      val ok: Boolean,
      val reason: String,
      val frameCount: Int,
  )

  fun verify(path: String, expected: CfrContract.Plan): Result {
    if (!java.io.File(path).exists()) {
      return Result(false, MISSING_OUTPUT, 0)
    }

    val scan = try {
      TrackScanner.scanOf(path)
    } catch (error: Exception) {
      return Result(false, UNREADABLE_OUTPUT, 0)
    }

    return inspect(scan, expected)
  }

  fun inspect(scan: TrackScan.Result, expected: CfrContract.Plan): Result {
    if (scan.videoSampleCount <= 0 || scan.videoTrackIndex < 0) {
      return Result(false, MISSING_VIDEO_TRACK, 0)
    }

    val times = scan.videoTimesUs

    if (times.size != expected.frameCount) {
      return Result(false, FRAME_COUNT_MISMATCH, times.size)
    }

    if (times.first() != expected.frameTimeUs(0)) {
      return Result(false, FIRST_FRAME_OFFSET, times.size)
    }

    val tolerance = toleranceUs(expected.intervalUs)
    var previous = times.first()

    for (index in 1 until times.size) {
      val current = times[index]
      val delta = current - previous

      if (Math.abs(delta - expected.intervalUs) >= tolerance) {
        return Result(false, NON_UNIFORM_INTERVAL, times.size)
      }

      previous = current
    }

    return Result(true, OK, times.size)
  }

  fun toleranceUs(intervalUs: Long): Long =
      Math.max(MIN_TOLERANCE_US, Math.min(MAX_TOLERANCE_US, intervalUs / 50L))

  fun clipIndexFor(percent: Int, clipCount: Int): Int {
    val scaled = (percent.toLong() * clipCount) / 100L
    val index = scaled.toInt()

    return index
  }

  private const val MIN_TOLERANCE_US = 1_000L
  private const val MAX_TOLERANCE_US = 8_000L
}
