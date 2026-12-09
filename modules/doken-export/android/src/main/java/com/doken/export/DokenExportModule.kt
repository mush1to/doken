package com.doken.export

import android.content.Intent
import android.os.Handler
import android.os.HandlerThread
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReadableArray
import com.facebook.react.bridge.ReadableMap
import com.facebook.react.bridge.WritableMap
import com.facebook.react.module.annotations.ReactModule

@ReactModule(name = DokenExportModule.NAME)
class DokenExportModule(reactContext: ReactApplicationContext) :
    NativeDokenExportSpec(reactContext), ExportBridge.Listener {

  private val workerThread = HandlerThread("doken-export-format-reader").apply { start() }
  private val workerHandler = Handler(workerThread.looper)

  private var pendingPromise: Promise? = null
  private var pendingJobId: String? = null

  init {
    ExportBridge.setListener(this)
  }

  override fun getName(): String = NAME

  override fun startExport(request: ReadableMap, promise: Promise) {
    val surface = parseSurface(request)

    if (surface == null) {
      promise.reject(ERROR_INVALID_REQUEST, "The export request is not valid.", null)
      return
    }

    if (ExportBridge.activeJob() != null || pendingPromise != null) {
      promise.reject(ERROR_BUSY, "Another export is already running.", null)
      return
    }

    pendingPromise = promise
    pendingJobId = surface.jobId
    ExportBridge.putRequest(surface)

    val intent =
        Intent(reactApplicationContext, DokenExportService::class.java).apply {
          action = DokenExportService.ACTION_EXPORT
          putExtra(DokenExportService.EXTRA_JOB_ID, surface.jobId)
        }

    try {
      reactApplicationContext.startService(intent)
    } catch (exception: RuntimeException) {
      ExportBridge.dropRequest(surface.jobId)
      pendingPromise = null
      pendingJobId = null
      promise.reject(ERROR_START_FAILED, exception.message, exception)
    }
  }

  override fun cancelExport(jobId: String) {
    val intent =
        Intent(reactApplicationContext, DokenExportService::class.java).apply {
          action = DokenExportService.ACTION_CANCEL
          putExtra(DokenExportService.EXTRA_JOB_ID, jobId)
        }

    runCatching { reactApplicationContext.startService(intent) }
  }

  override fun readClipFormat(path: String, promise: Promise) {
    workerHandler.post {
      try {
        val result = ClipFormatReader.read(path)
        val map =
            Arguments.createMap().apply {
              putInt("width", result.width)
              putInt("height", result.height)
              putDouble("fps", result.fps)
              putString("fpsSource", result.fpsSource)
            }

        promise.resolve(map)
      } catch (exception: Exception) {
        promise.reject(ERROR_FORMAT_READ_FAILED, exception.message, exception)
      }
    }
  }

  override fun onExportProgress(progress: ExportProgress) {
    val map: WritableMap =
        Arguments.createMap().apply {
          putString("jobId", progress.jobId)
          putInt("percent", progress.percent)
          putInt("clipIndex", progress.clipIndex)
          putInt("clipCount", progress.clipCount)
        }

    emitOnExportProgress(map)
  }

  override fun onExportFinished(outcome: ExportOutcome) {
    if (pendingJobId != outcome.jobId) {
      return
    }

    val promise = pendingPromise

    pendingPromise = null
    pendingJobId = null

    if (promise == null) {
      return
    }

    promise.resolve(outcomeToMap(outcome))
  }

  override fun invalidate() {
    ExportBridge.setListener(null)
    workerThread.quitSafely()
    super.invalidate()
  }

  private fun outcomeToMap(outcome: ExportOutcome): WritableMap =
      Arguments.createMap().apply {
        putString("jobId", outcome.jobId)
        putBoolean("ok", outcome.ok)
        putString("reason", outcome.reason)
        putString("outputPath", outcome.outputPath)
        putInt("width", outcome.width)
        putInt("height", outcome.height)
        putInt("fps", outcome.fps)
        putInt("frameCount", outcome.frameCount)
        putString("resolutionFallback", outcome.resolutionFallback)
        putString("encoderFallback", outcome.encoderFallback)
      }

  private fun parseSurface(request: ReadableMap): ExportSurface? {
    val jobId = readString(request, "jobId") ?: return null
    val outputPath = readString(request, "outputPath") ?: return null
    val partialPath = readString(request, "partialPath") ?: return null
    val intermediatePath = readString(request, "intermediatePath") ?: return null
    val width = readInt(request, "width")
    val height = readInt(request, "height")
    val fps = readInt(request, "fps")
    val overlayMap = request.getMap("overlay") ?: return null
    val timeFont = readString(overlayMap, "timeFont") ?: FALLBACK_FONT
    val commentFont = readString(overlayMap, "commentFont") ?: FALLBACK_FONT
    val overlay = parseOverlay(overlayMap) ?: return null
    val clips = parseClips(request.getArray("clips") ?: return null) ?: return null

    if (width <= 0 || height <= 0 || fps <= 0 || clips.isEmpty()) {
      return null
    }

    return ExportSurface(
        jobId = jobId,
        outputPath = outputPath,
        partialPath = partialPath,
        intermediatePath = intermediatePath,
        width = width,
        height = height,
        fps = fps,
        clips = clips,
        overlay = overlay,
        timeFont = timeFont,
        commentFont = commentFont,
    )
  }

  private fun parseOverlay(overlay: ReadableMap): OverlayGeometry.Settings? {
    val timeFontSize = readDouble(overlay, "timeFontSize")
    val commentFontSize = readDouble(overlay, "commentFontSize")
    val textGap = readDouble(overlay, "textGap")

    if (timeFontSize <= 0.0 || commentFontSize <= 0.0 || textGap < 0.0) {
      return null
    }

    return OverlayGeometry.Settings(
        timeFontSize = timeFontSize.toFloat(),
        commentFontSize = commentFontSize.toFloat(),
        textGap = textGap.toFloat(),
    )
  }

  private fun parseClips(clips: ReadableArray?): List<ExportJob.Clip>? {
    if (clips == null) {
      return null
    }

    val parsed = ArrayList<ExportJob.Clip>(clips.size())

    for (index in 0 until clips.size()) {
      val clip = clips.getMap(index) ?: return null
      val path = readString(clip, "path") ?: return null
      val timeLabel = readString(clip, "timeLabel") ?: return null
      val comment = readString(clip, "comment") ?: ""

      parsed.add(ExportJob.Clip(path = path, timeLabel = timeLabel, comment = comment))
    }

    return parsed
  }

  private fun readString(map: ReadableMap, key: String): String? {
    if (!map.hasKey(key) || map.isNull(key)) {
      return null
    }

    return map.getString(key)
  }

  private fun readInt(map: ReadableMap, key: String): Int {
    if (!map.hasKey(key) || map.isNull(key)) {
      return 0
    }

    return Math.round(map.getDouble(key)).toInt()
  }

  private fun readDouble(map: ReadableMap, key: String): Double {
    if (!map.hasKey(key) || map.isNull(key)) {
      return 0.0
    }

    return map.getDouble(key)
  }

  companion object {
    const val NAME = "DokenExport"

    const val ERROR_INVALID_REQUEST = "doken-export-invalid-request"
    const val ERROR_START_FAILED = "doken-export-start-failed"
    const val ERROR_BUSY = "doken-export-busy"
    const val ERROR_FORMAT_READ_FAILED = "doken-export-format-read-failed"

    private const val FALLBACK_FONT = "FORMUDPGothic-Regular"
  }
}
