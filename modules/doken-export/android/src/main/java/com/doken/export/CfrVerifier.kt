package com.doken.export

internal object CfrVerifier {
  const val OK = ""
  const val MISSING_OUTPUT = "missing-output"
  const val MISSING_VIDEO_TRACK = "missing-video-track"
  const val TOO_FEW_FRAMES = "too-few-frames"
  const val NON_UNIFORM_INTERVAL = "non-uniform-interval"
  const val FRAME_COUNT_MISMATCH = "frame-count-mismatch"
  const val FIRST_FRAME_OFFSET = "first-frame-offset"
  const val UNREADABLE_OUTPUT = "unreadable-output"

  data class Result(
      val ok: Boolean,
      val reason: String,
      val frameCount: Int,
      val startUs: Long,
      val endUs: Long,
  )

  fun verify(path: String, expected: CfrContract.Plan): Result {
    if (!java.io.File(path).exists()) {
      return Result(false, MISSING_OUTPUT, 0, 0L, 0L)
    }

    val scan = try {
      TrackScanner.scanOf(path)
    } catch (error: RuntimeException) {
      return Result(false, UNREADABLE_OUTPUT, 0, 0L, 0L)
    }

    return inspect(scan, expected)
  }

  fun inspect(scan: TrackScan.Result, expected: CfrContract.Plan): Result {
    if (scan.videoSampleCount <= 0 || scan.videoTrackIndex < 0) {
      return Result(false, MISSING_VIDEO_TRACK, 0, 0L, 0L)
    }

    val times = scan.videoTimesUs

    if (times.size < MIN_FRAMES) {
      return Result(false, TOO_FEW_FRAMES, times.size, scan.videoFirstUs, scan.videoLastUs)
    }

    if (times.size != expected.frameCount) {
      return Result(false, FRAME_COUNT_MISMATCH, times.size, scan.videoFirstUs, scan.videoLastUs)
    }

    if (times.first() != expected.frameTimeUs(0)) {
      return Result(false, FIRST_FRAME_OFFSET, times.size, scan.videoFirstUs, scan.videoLastUs)
    }

    val tolerance = toleranceUs(expected.intervalUs)
    var previous = times.first()

    for (index in 1 until times.size) {
      val current = times[index]
      val delta = current - previous

      if (Math.abs(delta - expected.intervalUs) >= tolerance) {
        return Result(false, NON_UNIFORM_INTERVAL, times.size, scan.videoFirstUs, scan.videoLastUs)
      }

      previous = current
    }

    return Result(true, OK, times.size, times.first(), times.last() + expected.intervalUs)
  }

  fun toleranceUs(intervalUs: Long): Long =
      Math.max(MIN_TOLERANCE_US, Math.min(MAX_TOLERANCE_US, intervalUs / 50L))

  fun clipIndexFor(percent: Int, clipCount: Int): Int {
    if (clipCount <= 0) {
      return 0
    }

    val scaled = (percent.toLong() * clipCount) / 100L
    val index = scaled.toInt()

    return if (index >= clipCount) clipCount - 1 else if (index < 0) 0 else index
  }

  private const val MIN_FRAMES = 3
  private const val MIN_TOLERANCE_US = 1_000L
  private const val MAX_TOLERANCE_US = 8_000L
}
