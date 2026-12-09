package com.doken.export

internal object CfrInspector {

  data class Inspection(val ok: Boolean, val reason: String, val frameCount: Int)

  fun inspect(path: String, requestedFps: Int): Inspection {
    if (!java.io.File(path).exists()) {
      return Inspection(ok = false, reason = "missing-output", frameCount = 0)
    }

    val presentationTimesUs = ClipFormatReader.readVideoPresentationTimesUs(path, Int.MAX_VALUE)

    if (presentationTimesUs.isEmpty()) {
      return Inspection(ok = false, reason = "missing-video-track", frameCount = 0)
    }

    val result = CfrVerifier.verify(presentationTimesUs, requestedFps)

    return Inspection(ok = result.ok, reason = result.reason, frameCount = result.frameCount)
  }
}
