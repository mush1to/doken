package com.doken.export

import android.content.Context
import android.media.MediaExtractor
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
    private val target: ExportTarget,
    private val onProgress: (percent: Int, clipIndex: Int) -> Unit,
    private val onFinished: (Outcome) -> Unit,
) {

  val jobId: String
    get() = plan.jobId

  data class Clip(val path: String, val timeLabel: String, val comment: String)

  data class Plan(
      val jobId: String,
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

  data class Outcome(
      val ok: Boolean,
      val reason: String,
      val outputPath: String,
      val frameCount: Int,
      val fps: Int,
      val width: Int,
      val height: Int,
      val resolutionFallback: String,
      val encoderFallback: String,
  )

  private val mainHandler = Handler(Looper.getMainLooper())
  private val finished = AtomicBoolean(false)
  private val cancelled = AtomicBoolean(false)
  private val progressHolder = ProgressHolder()
  private val fonts = FontCatalog(context.assets)

  private var transformer: Transformer? = null
  private var lastPercent = -1

  private val progressTicker = object : Runnable {
    override fun run() {
      if (finished.get()) {
        return
      }

      publishProgress()
      mainHandler.postDelayed(this, PROGRESS_INTERVAL_MS)
    }
  }

  fun start() {
    if (plan.clips.isEmpty()) {
      finishOnce(failure(REASON_NO_CLIPS))
      return
    }

    val intermediate = File(plan.intermediatePath)

    intermediate.parentFile?.mkdirs()
    deleteQuietly(intermediate)

    try {
      transformer = buildTransformer()
      transformer?.start(buildComposition(), plan.intermediatePath)
    } catch (exception: RuntimeException) {
      finishOnce(failure(REASON_START_FAILED + (exception.message ?: "")))
      return
    }

    mainHandler.postDelayed(progressTicker, PROGRESS_INTERVAL_MS)
  }

  fun cancel() {
    cancelled.set(true)
    mainHandler.post {
      runCatching { transformer?.cancel() }
      finishOnce(failure(REASON_CANCELLED))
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
                onEncoded()
              }

              override fun onError(
                  composition: Composition,
                  exportResult: ExportResult,
                  exportException: ExportException,
              ) {
                if (cancelled.get()) {
                  finishOnce(failure(REASON_CANCELLED))
                  return
                }

                finishOnce(
                    failure(
                        REASON_EXPORT_ERROR + exportException.errorCodeName + ":" +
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
            settings = plan.overlay,
            timeLabel = clip.timeLabel,
            comment = clip.comment,
            outputWidth = plan.width,
            outputHeight = plan.height,
            timeTypeface = fonts.typeface(plan.timeFont),
            commentTypeface = fonts.typeface(plan.commentFont),
        )
    val overlays: List<TextureOverlay> = listOf(overlay)
    val mediaItem = MediaItem.Builder().setUri(Uri.fromFile(File(clip.path))).build()

    return EditedMediaItem.Builder(mediaItem)
        .setEffects(
            Effects(
                emptyList(),
                listOf(buildResolutionEffect(), OverlayEffect(overlays)),
            ),
        )
        .build()
  }

  private fun buildResolutionEffect(): Presentation =
      Presentation.createForWidthAndHeight(
          plan.width,
          plan.height,
          Presentation.LAYOUT_SCALE_TO_FIT,
      )

  private fun onEncoded() {
    if (cancelled.get()) {
      finishOnce(failure(REASON_CANCELLED))
      return
    }

    val intermediate = File(plan.intermediatePath)

    if (!intermediate.exists()) {
      finishOnce(failure(REASON_ENCODE_MISSING))
      return
    }

    onProgress(PROGRESS_ENCODED, plan.clips.size - 1)

    val normalized = FrameRateNormalizer.normalize(plan.intermediatePath, target.partPath, plan.fps)

    if (!normalized.ok) {
      deleteQuietly(intermediate)
      finishOnce(failure(REASON_NORMALIZE_FAILED + normalized.reason))
      return
    }

    val verified = normalized.plan ?: run {
      deleteQuietly(intermediate)
      finishOnce(failure(REASON_NORMALIZE_FAILED + PtsNormalizer.INVALID_PLAN))
      return
    }

    val verification = CfrVerifier.verify(target.partPath, verified)

    if (!verification.ok) {
      deleteQuietly(intermediate)
      finishOnce(failure(REASON_CFR_FAILED + verification.reason))
      return
    }

    deleteQuietly(intermediate)

    if (!target.commit()) {
      finishOnce(failure(REASON_COMMIT_FAILED))
      return
    }

    mainHandler.removeCallbacks(progressTicker)
    onProgress(PROGRESS_COMPLETE, plan.clips.size - 1)
    finishOnce(
        Outcome(
            ok = true,
            reason = "",
            outputPath = target.path,
            frameCount = verification.frameCount,
            fps = plan.fps,
            width = plan.width,
            height = plan.height,
            resolutionFallback = plan.resolutionFallback,
            encoderFallback = plan.encoderFallback,
        ),
    )
  }

  private fun publishProgress() {
    if (finished.get()) {
      return
    }

    val transformer = this.transformer ?: return

    if (transformer.getProgress(progressHolder) != Transformer.PROGRESS_STATE_AVAILABLE) {
      return
    }

    val scaled = (progressHolder.progress.toLong() * PROGRESS_ENCODED / 100L).toInt()
    val percent = scaled.coerceIn(PROGRESS_START, PROGRESS_ENCODED)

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

  private fun failure(reason: String): Outcome =
      Outcome(
          ok = false,
          reason = reason,
          outputPath = "",
          frameCount = 0,
          fps = plan.fps,
          width = plan.width,
          height = plan.height,
          resolutionFallback = plan.resolutionFallback,
          encoderFallback = plan.encoderFallback,
      )

  private fun deleteQuietly(file: File) {
    if (file.exists()) {
      file.delete()
    }
  }

  companion object {
    const val REASON_NO_CLIPS = "no-clips"
    const val REASON_START_FAILED = "start-failed:"
    const val REASON_EXPORT_ERROR = "export-error:"
    const val REASON_CANCELLED = "cancelled"
    const val REASON_ENCODE_MISSING = "encode-output-missing"
    const val REASON_NORMALIZE_FAILED = "frame-rate-normalize-failed:"
    const val REASON_CFR_FAILED = "cfr-verification-failed:"
    const val REASON_COMMIT_FAILED = "output-commit-failed"

    const val PROGRESS_START = 0
    const val PROGRESS_ENCODED = 90
    const val PROGRESS_COMPLETE = 100

    private const val PROGRESS_INTERVAL_MS = 500L
  }
}
