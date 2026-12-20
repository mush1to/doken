package com.doken.export

internal object EncoderPlanner {
  const val FALLBACK_NONE = ""

  const val FALLBACK_1080P = "1080p"

  const val FALLBACK_720P = "720p"

  const val ENCODER_HARDWARE = ""

  const val ENCODER_SOFTWARE = "software"

  enum class Codec(val mimeType: String) {
    HEVC("video/hevc"),
    H264("video/avc"),
  }

  data class Candidate(
      val name: String,
      val hardware: Boolean,
      val software: Boolean,
      val codec: Codec,
  )

  data class Size(val width: Int, val height: Int)

  data class Plan(
      val width: Int,
      val height: Int,
      val candidate: Candidate,
      val resolutionFallback: String,
      val encoderFallback: String,
  )

  fun evenDimension(value: Int): Int {
    if (value <= 1) {
      return 2
    }

    return if (value % 2 == 0) value else value - 1
  }

  fun fitWithin(width: Int, height: Int, maxWidth: Int, maxHeight: Int): Size {
    val sourceWidth = width
    val sourceHeight = height

    if (sourceWidth <= maxWidth && sourceHeight <= maxHeight) {
      return Size(evenDimension(sourceWidth), evenDimension(sourceHeight))
    }

    val widthScale = maxWidth.toDouble() / sourceWidth
    val heightScale = maxHeight.toDouble() / sourceHeight
    val scale = if (widthScale < heightScale) widthScale else heightScale

    return Size(
        evenDimension(Math.round(sourceWidth * scale).toInt()),
        evenDimension(Math.round(sourceHeight * scale).toInt()),
    )
  }

  fun plan(
      width: Int,
      height: Int,
      fps: Int,
      candidates: List<Candidate>,
      supports: (Candidate, Int, Int, Int) -> Boolean,
  ): Plan? {
    val requested = Size(evenDimension(width), evenDimension(height))
    val sizes = listOf(
        requested,
        fitWithin(requested.width, requested.height, 1920, 1080),
        fitWithin(requested.width, requested.height, 1280, 720),
    )
    val pools = listOf(
        candidates.filter { it.codec == Codec.HEVC && it.hardware } to ENCODER_HARDWARE,
        candidates.filter { it.codec == Codec.HEVC && it.software } to ENCODER_SOFTWARE,
        candidates.filter { it.codec == Codec.H264 && it.hardware } to ENCODER_HARDWARE,
        candidates.filter { it.codec == Codec.H264 && it.software } to ENCODER_SOFTWARE,
    )

    for (size in sizes) {
      for ((pool, encoderFallback) in pools) {
        val candidate = pool.firstOrNull { supports(it, size.width, size.height, fps) }

        if (candidate != null) {
          return Plan(
              width = size.width,
              height = size.height,
              candidate = candidate,
              resolutionFallback = resolutionFallbackLabel(size, requested),
              encoderFallback = encoderFallback,
          )
        }
      }
    }

    return null
  }

  fun resolutionFallbackLabel(size: Size, requested: Size): String {
    if (size.width == requested.width && size.height == requested.height) {
      return FALLBACK_NONE
    }

    if (size.width <= 1280 && size.height <= 720) {
      return FALLBACK_720P
    }

    return FALLBACK_1080P
  }
}
