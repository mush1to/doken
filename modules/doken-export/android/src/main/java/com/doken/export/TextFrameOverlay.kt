package com.doken.export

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

  private val timePaint = createPaint(timeTypeface, metrics.timeFontSize, metrics)

  private val commentPaint = createPaint(commentTypeface, metrics.commentFontSize, metrics)

  private val wrapWidth = metrics.frameWidth.toInt().coerceAtLeast(1)

  private val timeLayout = buildLayout(timeLabel, timePaint, metrics.timeLineHeight)

  private val commentLayout =
      if (comment.isEmpty()) null else buildLayout(comment, commentPaint, metrics.commentLineHeight)

  init {
    setCanvasSize(outputWidth, outputHeight)
  }

  override fun onDraw(canvas: Canvas, presentationTimeUs: Long) {
    canvas.drawColor(Color.TRANSPARENT, PorterDuff.Mode.CLEAR)

    val frameLeft = (canvas.width - metrics.frameWidth) / 2f
    val frameTop = (canvas.height - metrics.frameHeight) / 2f
    val blockHeight = timeLayout.height.toFloat() +
        (if (commentLayout == null) 0f else metrics.commentMarginTop + commentLayout.height)
    val top = frameTop + Math.max(0f, (metrics.frameHeight - blockHeight) / 2f)

    canvas.save()
    canvas.clipRect(frameLeft, frameTop, frameLeft + metrics.frameWidth, frameTop + metrics.frameHeight)
    canvas.translate(frameLeft, top)
    timeLayout.draw(canvas)

    if (commentLayout != null) {
      canvas.translate(0f, timeLayout.height + metrics.commentMarginTop)
      commentLayout.draw(canvas)
    }

    canvas.restore()
  }

  private fun createPaint(typeface: Typeface, fontSize: Float, metrics: OverlayGeometry.Metrics) =
      TextPaint(Paint.ANTI_ALIAS_FLAG).apply {
        color = OverlayGeometry.TEXT_COLOR
        this.typeface = typeface
        textSize = fontSize
        setShadowLayer(metrics.shadowRadius, 0f, metrics.shadowOffsetY, OverlayGeometry.SHADOW_COLOR)
      }

  private fun buildLayout(text: String, paint: TextPaint, lineHeight: Float): StaticLayout {
    val fontMetrics = paint.fontMetrics
    val naturalLineHeight = fontMetrics.descent - fontMetrics.ascent
    val lineSpacingMultiplier =
        if (naturalLineHeight > 0f) lineHeight / naturalLineHeight else 1f

    return StaticLayout.Builder.obtain(text, 0, text.length, paint, wrapWidth)
        .setAlignment(Layout.Alignment.ALIGN_CENTER)
        .setIncludePad(false)
        .setLineSpacing(0f, lineSpacingMultiplier)
        .build()
  }
}
