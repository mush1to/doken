package com.doken.export

internal object OverlayGeometry {
  const val BASE_WIDTH = 1920
  const val BASE_HEIGHT = 1080
  const val COMPACT_MAX_FONT_SIZE = 64f
  const val COMPACT_WIDTH = 800
  const val COMPACT_HEIGHT = 400
  const val SHADOW_OFFSET = 2f
  const val SHADOW_RADIUS = 4f
  const val LINE_HEIGHT_RATIO = 1.2f

  data class Settings(
    val timeFontSize: Float,
    val commentFontSize: Float,
    val textGap: Float,
  )

  data class Metrics(
    val frameWidth: Float,
    val frameHeight: Float,
    val timeFontSize: Float,
    val timeLineHeight: Float,
    val commentFontSize: Float,
    val commentLineHeight: Float,
    val commentMarginTop: Float,
    val shadowOffsetY: Float,
    val shadowRadius: Float,
  )

  fun scale(width: Int, height: Int): Float {
    if (width <= 0 || height <= 0) {
      return 0f
    }

    val widthScale = width.toFloat() / BASE_WIDTH.toFloat()
    val heightScale = height.toFloat() / BASE_HEIGHT.toFloat()

    return if (widthScale < heightScale) widthScale else heightScale
  }

  fun usesFullFrame(settings: Settings): Boolean =
      settings.timeFontSize > COMPACT_MAX_FONT_SIZE ||
          settings.commentFontSize > COMPACT_MAX_FONT_SIZE

  fun metrics(settings: Settings, width: Int, height: Int): Metrics {
    val scale = scale(width, height)
    val frameWidth = (if (usesFullFrame(settings)) BASE_WIDTH else COMPACT_WIDTH) * scale
    val frameHeight = (if (usesFullFrame(settings)) BASE_HEIGHT else COMPACT_HEIGHT) * scale
    val timeFontSize = settings.timeFontSize * scale
    val commentFontSize = settings.commentFontSize * scale

    return Metrics(
        frameWidth = frameWidth,
        frameHeight = frameHeight,
        timeFontSize = timeFontSize,
        timeLineHeight = timeFontSize * LINE_HEIGHT_RATIO,
        commentFontSize = commentFontSize,
        commentLineHeight = commentFontSize * LINE_HEIGHT_RATIO,
        commentMarginTop = settings.textGap * scale,
        shadowOffsetY = SHADOW_OFFSET * scale,
        shadowRadius = SHADOW_RADIUS * scale,
    )
  }
}
