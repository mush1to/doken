package com.doken.export

import android.content.res.AssetManager
import android.graphics.Typeface

internal object OverlayGeometry {
  const val TEXT_COLOR = 0xFFFFFFFF.toInt()
  const val SHADOW_COLOR = 0xCC000000.toInt()

  data class Layout(
      val baseWidth: Float,
      val baseHeight: Float,
      val compactMaxFontSize: Float,
      val compactWidth: Float,
      val compactHeight: Float,
      val shadowOffset: Float,
      val shadowRadius: Float,
      val lineHeightRatio: Float,
  )

  data class Settings(
      val timeFontSize: Float,
      val commentFontSize: Float,
      val textGap: Float,
      val layout: Layout,
  )

  data class Metrics(
      val frameWidth: Float,
      val frameHeight: Float,
      val scale: Float,
      val timeFontSize: Float,
      val timeLineHeight: Float,
      val commentFontSize: Float,
      val commentLineHeight: Float,
      val commentMarginTop: Float,
      val shadowOffsetY: Float,
      val shadowRadius: Float,
  )

  fun scale(settings: Settings, width: Int, height: Int): Float {
    if (width <= 0 || height <= 0) {
      return 0f
    }

    val widthScale = width.toFloat() / settings.layout.baseWidth
    val heightScale = height.toFloat() / settings.layout.baseHeight

    return if (widthScale < heightScale) widthScale else heightScale
  }

  fun usesFullFrame(settings: Settings): Boolean {
    val limit = settings.layout.compactMaxFontSize

    return settings.timeFontSize > limit || settings.commentFontSize > limit
  }

  fun metrics(settings: Settings, width: Int, height: Int): Metrics {
    val layout = settings.layout
    val scale = scale(settings, width, height)
    val frameWidth = (if (usesFullFrame(settings)) layout.baseWidth else layout.compactWidth) * scale
    val frameHeight =
        (if (usesFullFrame(settings)) layout.baseHeight else layout.compactHeight) * scale
    val timeFontSize = settings.timeFontSize * scale
    val commentFontSize = settings.commentFontSize * scale

    return Metrics(
        frameWidth = frameWidth,
        frameHeight = frameHeight,
        scale = scale,
        timeFontSize = timeFontSize,
        timeLineHeight = timeFontSize * layout.lineHeightRatio,
        commentFontSize = commentFontSize,
        commentLineHeight = commentFontSize * layout.lineHeightRatio,
        commentMarginTop = settings.textGap * scale,
        shadowOffsetY = layout.shadowOffset * scale,
        shadowRadius = layout.shadowRadius * scale,
    )
  }
}

internal class FontCatalog(private val assets: AssetManager) {
  private val cache = HashMap<String, Typeface>()

  fun typeface(key: String): Typeface {
    val cached = cache[key]

    if (cached != null) {
      return cached
    }

    val loaded = try {
      Typeface.createFromAsset(assets, FONT_DIR + key + FONT_EXT)
    } catch (error: RuntimeException) {
      Typeface.DEFAULT
    }

    cache[key] = loaded

    return loaded
  }

  companion object {
    private const val FONT_DIR = "fonts/"
    private const val FONT_EXT = ".ttf"
  }
}
