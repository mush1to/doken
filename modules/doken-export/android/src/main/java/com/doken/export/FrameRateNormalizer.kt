package com.doken.export

import java.io.File

internal object FrameRateNormalizer {
  const val OK = ""

  data class Result(
      val ok: Boolean,
      val reason: String,
      val plan: CfrContract.Plan?,
      val scan: TrackScan.Result?,
      val videoFrameCount: Int,
      val audioSampleCount: Int,
      val videoStartUs: Long,
      val videoEndUs: Long,
      val audioStartUs: Long,
      val audioEndUs: Long,
      val duplicatedFrames: Int,
      val droppedVideoSamples: Int,
  )

  fun normalize(sourcePath: String, destinationPath: String, fps: Int): Result {
    if (fps <= 0) {
      warn("invalid-fps", fps, null, null, sourcePath, destinationPath, null)

      return failure(PtsNormalizer.INVALID_PLAN + ":fps=" + fps, null, null)
    }

    val scan = try {
      TrackScanner.scanOf(sourcePath)
    } catch (error: Exception) {
      warn(SCAN_FAILED, fps, null, null, sourcePath, destinationPath, error)

      return failure(
          SCAN_FAILED + ":" + error.javaClass.simpleName + ":sourceBytes=" +
              ExportDiagnostics.bytesOf(sourcePath),
          null,
          null,
      )
    }

    if (scan.videoSampleCount <= 0) {
      warn(PtsNormalizer.NO_VIDEO_SAMPLES, fps, scan, null, sourcePath, destinationPath, null)

      return failure(
          PtsNormalizer.NO_VIDEO_SAMPLES + ":sourceBytes=" + ExportDiagnostics.bytesOf(sourcePath),
          null,
          scan,
      )
    }

    val plan = CfrContract.plan(scan, fps)

    if (plan == null) {
      warn(PtsNormalizer.INVALID_PLAN, fps, scan, null, sourcePath, destinationPath, null)

      return failure(
          PtsNormalizer.INVALID_PLAN + ":videoSamples=" + scan.videoSampleCount +
              ":firstUs=" + scan.videoFirstUs + ":lastUs=" + scan.videoLastUs,
          null,
          scan,
      )
    }

    val source = try {
      ExtractorSampleSource.open(sourcePath, scan)
    } catch (error: Exception) {
      warn(SOURCE_OPEN_FAILED, fps, scan, plan, sourcePath, destinationPath, error)

      return failure(SOURCE_OPEN_FAILED + ":" + error.javaClass.simpleName, plan, scan)
    }

    val sink = try {
      MuxerSampleSink(destinationPath)
    } catch (error: Exception) {
      source.release()
      warn(SINK_OPEN_FAILED, fps, scan, plan, sourcePath, destinationPath, error)

      return failure(SINK_OPEN_FAILED + ":" + error.javaClass.simpleName, plan, scan)
    }

    val normalized = try {
      PtsNormalizer.normalize(source, sink, plan)
    } catch (error: Exception) {
      warn(NORMALIZE_FAILED, fps, scan, plan, sourcePath, destinationPath, error)

      PtsNormalizer.Result(false, NORMALIZE_FAILED + ":" + error.javaClass.simpleName, 0, 0, 0L, 0L, 0L, 0L, 0, 0)
    } finally {
      sink.release()
      source.release()
    }

    if (!normalized.ok) {
      deleteQuietly(destinationPath)
      warn(normalized.reason, fps, scan, plan, sourcePath, destinationPath, null)

      return failure(normalized.reason, plan, scan)
    }

    warn("ok", fps, scan, plan, sourcePath, destinationPath, null)

    return Result(
        ok = true,
        reason = OK,
        plan = plan,
        scan = scan,
        videoFrameCount = normalized.videoFrameCount,
        audioSampleCount = normalized.audioSampleCount,
        videoStartUs = normalized.videoStartUs,
        videoEndUs = normalized.videoEndUs,
        audioStartUs = normalized.audioStartUs,
        audioEndUs = normalized.audioEndUs,
        duplicatedFrames = normalized.duplicatedFrames,
        droppedVideoSamples = normalized.droppedVideoSamples,
    )
  }

  private fun warn(
      branch: String,
      fps: Int,
      scan: TrackScan.Result?,
      plan: CfrContract.Plan?,
      sourcePath: String,
      destinationPath: String,
      error: Throwable?,
  ) {
    ExportDiagnostics.warn(
        "normalize branch=$branch fps=$fps audioSamples=${scan?.audioSampleCount ?: -1}" +
            " videoSamples=${scan?.videoSampleCount ?: -1}" +
            " firstUs=${scan?.videoFirstUs ?: -1} lastUs=${scan?.videoLastUs ?: -1}" +
            " frames=${plan?.frameCount ?: -1} intervalUs=${plan?.intervalUs ?: -1}" +
            " startUs=${plan?.startUs ?: -1}" +
            " sourceBytes=${ExportDiagnostics.bytesOf(sourcePath)}" +
            " destBytes=${ExportDiagnostics.bytesOf(destinationPath)}" +
            " dest=$destinationPath" +
            " error=${error?.javaClass?.simpleName ?: ""}" +
            " message=${error?.message ?: ""}",
    )
  }

  private fun failure(reason: String, plan: CfrContract.Plan?, scan: TrackScan.Result?): Result =
      Result(false, reason, plan, scan, 0, 0, 0L, 0L, 0L, 0L, 0, 0)

  private fun deleteQuietly(path: String) {
    val file = File(path)

    if (file.exists()) {
      file.delete()
    }
  }

  const val SCAN_FAILED = "scan-failed"
  const val SOURCE_OPEN_FAILED = "source-open-failed"
  const val SINK_OPEN_FAILED = "sink-open-failed"
  const val NORMALIZE_FAILED = "normalize-failed"
}
