package com.doken.export

import android.os.Handler
import android.os.HandlerThread
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReadableArray
import com.facebook.react.bridge.ReadableMap
import com.facebook.react.bridge.ReadableType
import com.facebook.react.bridge.WritableArray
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

    try {
      DokenExportService.start(reactApplicationContext, surface.jobId)
    } catch (exception: RuntimeException) {
      ExportBridge.dropRequest(surface.jobId)
      pendingPromise = null
      pendingJobId = null
      promise.reject(ERROR_START_FAILED, exception.message, exception)
    }
  }

  override fun cancelExport(jobId: String) {
    DokenExportService.cancel(reactApplicationContext, jobId)
  }

  override fun readClipFormats(paths: ReadableArray, promise: Promise) {
    val requested = ArrayList<String>(paths.size())

    for (index in 0 until paths.size()) {
      if (paths.getType(index) != ReadableType.String) {
        requested.add("")
        continue
      }

      requested.add(paths.getString(index) ?: "")
    }

    workerHandler.post {
      try {
        val readings = ClipFormatReader.readMany(requested)
        val result: WritableArray = Arguments.createArray()

        for (reading in readings) {
          val map: WritableMap = Arguments.createMap()

          map.putInt("width", reading.width)
          map.putInt("height", reading.height)
          map.putDouble("fps", reading.fps)
          map.putString("fpsSource", reading.fpsSource)
          result.pushMap(map)
        }

        promise.resolve(result)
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
    val width = readInt(request, "width")
    val height = readInt(request, "height")
    val fps = readInt(request, "fps")
    val overlayMap = request.getMap("overlay") ?: return null
    val timeFont = readString(overlayMap, "timeFont") ?: FALLBACK_FONT
    val commentFont = readString(overlayMap, "commentFont") ?: FALLBACK_FONT
    val overlay = parseOverlay(overlayMap) ?: return null
    val clips = parseClips(request.getArray("clips")) ?: return null

    if (width <= 0 || height <= 0 || fps <= 0 || clips.isEmpty()) {
      return null
    }

    if (outputPath.isEmpty()) {
      return null
    }

    return ExportSurface(
        jobId = jobId,
        outputPath = outputPath,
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
    val layout = parseLayout(overlay.getMap("layout")) ?: return null

    if (timeFontSize <= 0.0 || commentFontSize <= 0.0 || textGap < 0.0) {
      return null
    }

    return OverlayGeometry.Settings(
        timeFontSize = timeFontSize.toFloat(),
        commentFontSize = commentFontSize.toFloat(),
        textGap = textGap.toFloat(),
        layout = layout,
    )
  }

  private fun parseLayout(layout: ReadableMap?): OverlayGeometry.Layout? {
    if (layout == null) {
      return null
    }

    val baseWidth = readDouble(layout, "baseWidth")
    val baseHeight = readDouble(layout, "baseHeight")
    val compactMaxFontSize = readDouble(layout, "compactMaxFontSize")
    val compactWidth = readDouble(layout, "compactWidth")
    val compactHeight = readDouble(layout, "compactHeight")
    val shadowOffset = readDouble(layout, "shadowOffset")
    val shadowRadius = readDouble(layout, "shadowRadius")
    val lineHeightRatio = readDouble(layout, "lineHeightRatio")

    if (baseWidth <= 0.0 || baseHeight <= 0.0 || compactMaxFontSize <= 0.0) {
      return null
    }

    if (compactWidth <= 0.0 || compactHeight <= 0.0) {
      return null
    }

    if (shadowOffset < 0.0 || shadowRadius < 0.0 || lineHeightRatio <= 0.0) {
      return null
    }

    return OverlayGeometry.Layout(
        baseWidth = baseWidth.toFloat(),
        baseHeight = baseHeight.toFloat(),
        compactMaxFontSize = compactMaxFontSize.toFloat(),
        compactWidth = compactWidth.toFloat(),
        compactHeight = compactHeight.toFloat(),
        shadowOffset = shadowOffset.toFloat(),
        shadowRadius = shadowRadius.toFloat(),
        lineHeightRatio = lineHeightRatio.toFloat(),
    )
  }

  private fun parseClips(clips: ReadableArray?): List<ExportJob.Clip>? {
    if (clips == null || clips.size() == 0) {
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
