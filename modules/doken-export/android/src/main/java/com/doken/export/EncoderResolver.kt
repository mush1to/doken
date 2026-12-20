package com.doken.export

internal object EncoderResolver {

  data class Resolved(
      val width: Int,
      val height: Int,
      val fps: Int,
      val encoderName: String,
      val videoMimeType: String,
      val resolutionFallback: String,
      val encoderFallback: String,
  )

  fun resolve(width: Int, height: Int, fps: Int): Resolved? {
    val candidates = CodecCatalog.hevcCandidates() + CodecCatalog.h264Candidates()

    if (candidates.isEmpty()) {
      return null
    }

    val plan =
        EncoderPlanner.plan(width, height, fps, candidates) { candidate, w, h, rate ->
          CodecCatalog.supportsSizeAndRate(candidate, w, h, rate)
        } ?: return null

    return Resolved(
        width = plan.width,
        height = plan.height,
        fps = fps,
        encoderName = plan.candidate.name,
        videoMimeType = plan.candidate.codec.mimeType,
        resolutionFallback = plan.resolutionFallback,
        encoderFallback = plan.encoderFallback,
    )
  }
}
