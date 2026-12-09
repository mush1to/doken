package com.doken.export

internal object CfrVerifier {
  const val TOLERANCE_RATIO = 0.05
  const val MIN_TOLERANCE_US = 1_000L
  const val MAX_TOLERANCE_US = 8_000L

  data class Result(val ok: Boolean, val reason: String, val frameCount: Int)

  fun targetIntervalUs(fps: Int): Long = Math.round(1_000_000.0 / fps)

  fun toleranceUs(fps: Int): Long {
    val scaled = Math.round(targetIntervalUs(fps) * TOLERANCE_RATIO)

    return scaled.coerceIn(MIN_TOLERANCE_US, MAX_TOLERANCE_US)
  }

  fun clipIndexFor(percent: Int, clipCount: Int): Int {
    if (clipCount <= 0) {
      return 0
    }

    val scaled = (percent.toLong() * clipCount) / 100L
    val index = scaled.toInt()

    return if (index >= clipCount) clipCount - 1 else if (index < 0) 0 else index
  }

  fun verify(presentationTimesUs: List<Long>, fps: Int): Result {
    if (presentationTimesUs.size < 3) {
      return Result(
          ok = false,
          reason = "too-few-frames:" + presentationTimesUs.size,
          frameCount = presentationTimesUs.size)
    }

    val target = targetIntervalUs(fps)
    val tolerance = toleranceUs(fps)

    for (index in 1 until presentationTimesUs.size) {
      val delta = presentationTimesUs[index] - presentationTimesUs[index - 1]

      if (Math.abs(delta - target) >= tolerance) {
        return Result(
            ok = false,
            reason = "interval:" + index + ":" + delta + ":" + target,
            frameCount = presentationTimesUs.size)
      }
    }

    return Result(ok = true, reason = "", frameCount = presentationTimesUs.size)
  }
}
