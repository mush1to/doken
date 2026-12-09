package com.doken.export

import android.content.Context
import android.graphics.Typeface
import android.net.Uri
import android.os.Handler
import android.os.Looper
import androidx.media3.common.C
import androidx.media3.common.MediaItem
import androidx.media3.common.MimeTypes
import androidx.media3.common.util.UnstableApi
import androidx.media3.effect.OverlayEffect
import androidx.media3.effect.Presentation
import androidx.media3.effect.TextureOverlay
import androidx.media3.transformer.Composition
import androidx.media3.transformer.DefaultEncoderFactory
import androidx.media3.transformer.EditedMediaItem
import androidx.media3.transformer.EditedMediaItemSequence
import androidx.media3.transformer.Effects
import androidx.media3.transformer.ExportException
import androidx.media3.transformer.ExportResult
import androidx.media3.transformer.ProgressHolder
import androidx.media3.transformer.Transformer
import java.io.File
import java.util.concurrent.atomic.AtomicBoolean

@UnstableApi
internal class ExportJob(
    private val context: Context,
    private val plan: Plan,
    private val onProgress: (percent: Int, clipIndex: Int) -> Unit,
    private val onFinished: (Outcome) -> Unit,
) {

  data class Clip(val path: String, val timeLabel: String, val comment: String)

  data class Plan(
      val jobId: String,
      val outputPath: String,
      val partialPath: String,
      val intermediatePath: String,
      val width: Int,
      val height: Int,
      val fps: Int,
      val encoderName: String,
      val clips: List<Clip>,
      val overlay: OverlayGeometry.Settings,
      val timeFont: String,
      val commentFont: String,
      val resolutionFallback: String,
      val encoderFallback: String,
  )

  data class Outcome(val ok: Boolean, val reason: String)

  private val mainHandler = Handler(Looper.getMainLooper())
  private val finished = AtomicBoolean(false)
  private val progressHolder = ProgressHolder()
  private val progressTicker = object : Runnable {
    override fun run() {
      if (finished.get()) {
        return
      }

      publishProgress()
      mainHandler.postDelayed(this, PROGRESS_INTERVAL_MS)
    }
  }

  private var transformer: Transformer? = null
  private var lastPercent = -1

  fun start() {
    if (plan.clips.isEmpty()) {
      finishOnce(Outcome(ok = false, reason = REASON_NO_CLIPS))
      return
    }

    val intermediate = File(plan.intermediatePath)

    intermediate.parentFile?.mkdirs()

    if (intermediate.exists() && !intermediate.delete()) {
      finishOnce(Outcome(ok = false, reason = REASON_INTERMEDIATE_BLOCKED))
      return
    }

    val transformer = buildTransformer()

    this.transformer = transformer

    try {
      transformer.start(buildComposition(), plan.intermediatePath)
    } catch (exception: Exception) {
      finishOnce(Outcome(ok = false, reason = REASON_START_FAILED + (exception.message ?: "")))
      return
    }

    mainHandler.postDelayed(progressTicker, PROGRESS_INTERVAL_MS)
  }

  fun cancel() {
    mainHandler.post {
      transformer?.cancel()
      finishOnce(Outcome(ok = false, reason = REASON_CANCELLED))
    }
  }

  private fun buildTransformer(): Transformer {
    val encoderFactory =
        DefaultEncoderFactory.Builder(context)
            .setVideoEncoderSelector(SingleEncoderSelector(plan.encoderName))
            .setEnableFallback(false)
            .setEnableFormatFallback(false)
            .build()

    return Transformer.Builder(context)
        .setVideoMimeType(MimeTypes.VIDEO_H264)
        .setAudioMimeType(MimeTypes.AUDIO_AAC)
        .setEncoderFactory(encoderFactory)
        .addListener(
            object : Transformer.Listener {
              override fun onCompleted(composition: Composition, exportResult: ExportResult) {
                finishOnce(Outcome(ok = true, reason = ""))
              }

              override fun onError(
                  composition: Composition,
                  exportResult: ExportResult,
                  exportException: ExportException,
              ) {
                finishOnce(
                    Outcome(
                        ok = false,
                        reason = REASON_EXPORT_ERROR + exportException.errorCode + ":" +
                            (exportException.message ?: ""),
                    ),
                )
              }
            },
        )
        .build()
  }

  private fun buildComposition(): Composition {
    val sequence =
        EditedMediaItemSequence.Builder(setOf(C.TRACK_TYPE_AUDIO, C.TRACK_TYPE_VIDEO))
            .addItems(plan.clips.map { buildEditedMediaItem(it) })
            .build()

    return Composition.Builder(sequence).build()
  }

  private fun buildEditedMediaItem(clip: Clip): EditedMediaItem {
    val overlay =
        TextFrameOverlay(
            settings =
                OverlayGeometry.Settings(
                    timeFontSize = plan.overlay.timeFontSize,
                    commentFontSize = plan.overlay.commentFontSize,
                    textGap = plan.overlay.textGap,
                ),
            timeLabel = clip.timeLabel,
            comment = clip.comment,
            outputWidth = plan.width,
            outputHeight = plan.height,
            timeTypeface = resolveTypeface(plan.timeFont),
            commentTypeface = resolveTypeface(plan.commentFont),
        )
    val overlays: List<TextureOverlay> = listOf(overlay)
    val mediaItem = MediaItem.Builder().setUri(Uri.fromFile(File(clip.path))).build()

    return EditedMediaItem.Builder(mediaItem)
        .setEffects(Effects(emptyList(), listOf(buildResolutionEffect(), OverlayEffect(overlays))))
        .build()
  }

  private fun buildResolutionEffect(): Presentation =
      Presentation.createForWidthAndHeight(
          plan.width,
          plan.height,
          Presentation.LAYOUT_SCALE_TO_FIT,
      )

  private fun resolveTypeface(fontKey: String): Typeface =
      Typeface.createFromAsset(context.assets, FONT_ASSET_DIR + fontKey + FONT_ASSET_EXT)

  private fun publishProgress() {
    val transformer = this.transformer ?: return

    if (transformer.getProgress(progressHolder) != Transformer.PROGRESS_STATE_AVAILABLE) {
      return
    }

    val percent = progressHolder.progress.coerceIn(0, 100)

    if (percent == lastPercent) {
      return
    }

    lastPercent = percent
    onProgress(percent, CfrVerifier.clipIndexFor(percent, plan.clips.size))
  }

  private fun finishOnce(outcome: Outcome) {
    if (!finished.compareAndSet(false, true)) {
      return
    }

    mainHandler.removeCallbacks(progressTicker)
    onFinished(outcome)
  }

  companion object {
    const val REASON_NO_CLIPS = "no-clips"
    const val REASON_INTERMEDIATE_BLOCKED = "intermediate-delete-failed"
    const val REASON_START_FAILED = "start-failed:"
    const val REASON_EXPORT_ERROR = "export-error:"
    const val REASON_CANCELLED = "cancelled"

    private const val PROGRESS_INTERVAL_MS = 500L
    private const val FONT_ASSET_DIR = "fonts/"
    private const val FONT_ASSET_EXT = ".ttf"
  }
}
