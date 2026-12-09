package com.doken.export

import java.util.concurrent.ConcurrentHashMap

internal data class ExportSurface(
    val jobId: String,
    val outputPath: String,
    val partialPath: String,
    val intermediatePath: String,
    val width: Int,
    val height: Int,
    val fps: Int,
    val clips: List<ExportJob.Clip>,
    val overlay: OverlayGeometry.Settings,
    val timeFont: String,
    val commentFont: String,
)

data class ExportProgress(
    val jobId: String,
    val percent: Int,
    val clipIndex: Int,
    val clipCount: Int,
)

data class ExportOutcome(
    val jobId: String,
    val ok: Boolean,
    val reason: String,
    val outputPath: String,
    val width: Int,
    val height: Int,
    val fps: Int,
    val frameCount: Int,
    val resolutionFallback: String,
    val encoderFallback: String,
)

internal object ExportBridge {
  interface Listener {
    fun onExportProgress(progress: ExportProgress)

    fun onExportFinished(outcome: ExportOutcome)
  }

  private val pendingRequests = ConcurrentHashMap<String, ExportSurface>()

  @Volatile private var listener: Listener? = null

  @Volatile private var lastOutcome: ExportOutcome? = null

  @Volatile private var activeJobId: String? = null

  fun setListener(value: Listener?) {
    listener = value
  }

  fun putRequest(surface: ExportSurface) {
    pendingRequests[surface.jobId] = surface
  }

  fun takeRequest(jobId: String?): ExportSurface? {
    if (jobId == null) {
      return null
    }

    return pendingRequests.remove(jobId)
  }

  fun dropRequest(jobId: String) {
    pendingRequests.remove(jobId)
  }

  fun markActive(jobId: String?) {
    activeJobId = jobId
  }

  fun activeJob(): String? = activeJobId

  fun publishProgress(progress: ExportProgress) {
    if (activeJobId != progress.jobId) {
      return
    }

    listener?.onExportProgress(progress)
  }

  fun complete(outcome: ExportOutcome) {
    lastOutcome = outcome
    activeJobId = null
    listener?.onExportFinished(outcome)
  }

  fun lastFinished(): ExportOutcome? = lastOutcome
}
