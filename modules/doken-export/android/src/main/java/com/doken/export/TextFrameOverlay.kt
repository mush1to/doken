package com.doken.export

import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.PorterDuff
import android.graphics.Typeface
import android.text.Layout
import android.text.StaticLayout
import android.text.TextPaint
import androidx.media3.common.util.UnstableApi
import androidx.media3.effect.CanvasOverlay

@UnstableApi
internal class TextFrameOverlay(
    settings: OverlayGeometry.Settings,
    private val timeLabel: String,
    private val comment: String,
    outputWidth: Int,
    outputHeight: Int,
    timeTypeface: Typeface,
    commentTypeface: Typeface,
) : CanvasOverlay(false) {

  private val metrics = OverlayGeometry.metrics(settings, outputWidth, outputHeight)

  private val timePaint = TextPaint(Paint.ANTI_ALIAS_FLAG).apply {
    color = Color.WHITE
    textAlign = Paint.Align.CENTER
    typeface = timeTypeface
    textSize = metrics.timeFontSize
    setShadowLayer(metrics.shadowRadius, 0f, metrics.shadowOffsetY, SHADOW_COLOR)
  }

  private val commentPaint = TextPaint(Paint.ANTI_ALIAS_FLAG).apply {
    color = Color.WHITE
    textAlign = Paint.Align.CENTER
    typeface = commentTypeface
    textSize = metrics.commentFontSize
    setShadowLayer(metrics.shadowRadius, 0f, metrics.shadowOffsetY, SHADOW_COLOR)
  }

  private val frameWidth = metrics.frameWidth.toInt().coerceAtLeast(1)

  private val timeLayout = buildLayout(timeLabel, timePaint, metrics.timeLineHeight)
  private val commentLayout =
      if (comment.isEmpty()) null else buildLayout(comment, commentPaint, metrics.commentLineHeight)

  init {
    setCanvasSize(outputWidth, outputHeight)
  }

  override fun onDraw(canvas: Canvas, presentationTimeUs: Long) {
    canvas.drawColor(Color.TRANSPARENT, PorterDuff.Mode.CLEAR)

    val blockHeight = timeLayout.height.toFloat() +
        (if (commentLayout == null) 0f else metrics.commentMarginTop + commentLayout.height)
    val top = ((canvas.height - blockHeight) / 2f).coerceAtLeast(0f)

    canvas.save()
    canvas.translate((canvas.width - frameWidth) / 2f, top)
    timeLayout.draw(canvas)
    if (commentLayout != null) {
      canvas.translate(0f, timeLayout.height + metrics.commentMarginTop)
      commentLayout.draw(canvas)
    }
    canvas.restore()
  }

  private fun buildLayout(text: String, paint: TextPaint, lineHeight: Float): StaticLayout {
    val fontMetrics = paint.fontMetrics
    val naturalLineHeight = fontMetrics.descent - fontMetrics.ascent
    val extraLineSpacing = lineHeight - naturalLineHeight

    return StaticLayout.Builder.obtain(text, 0, text.length, paint, frameWidth)
        .setAlignment(Layout.Alignment.ALIGN_CENTER)
        .setIncludePad(false)
        .setLineSpacing(extraLineSpacing, 1f)
        .build()
  }

  companion object {
    private const val SHADOW_COLOR = 0xCC000000.toInt()
  }
}
