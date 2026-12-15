package com.doken.export


internal object FrameRateNormalizer {
  const val OK = ""

  data class Result(
      val ok: Boolean,
      val reason: String,
      val plan: CfrContract.Plan?,
  )

  fun normalize(
      sourcePath: String,
      destinationPath: String,
      fps: Int,
      isCancelled: () -> Boolean,
  ): Result {
    if (isCancelled()) {
      return failure(ExportReasons.REASON_CANCELLED, null)
    }

    if (fps <= 0) {
      return failure(PtsNormalizer.INVALID_PLAN, null)
    }

    val scan = try {
      TrackScanner.scanOf(sourcePath)
    } catch (error: Exception) {
      return failure(SCAN_FAILED + ":" + error.javaClass.simpleName, null)
    }

    if (scan.videoSampleCount <= 0) {
      return failure(PtsNormalizer.NO_VIDEO_SAMPLES, null)
    }

    val plan = CfrContract.plan(scan, fps) ?: return failure(PtsNormalizer.INVALID_PLAN, null)

    val source = try {
      ExtractorSampleSource.open(sourcePath, scan)
    } catch (error: Exception) {
      return failure(SOURCE_OPEN_FAILED + ":" + error.javaClass.simpleName, plan)
    }

    val sink = try {
      MuxerSampleSink(destinationPath)
    } catch (error: Exception) {
      source.release()

      return failure(SINK_OPEN_FAILED + ":" + error.javaClass.simpleName, plan)
    }

    val normalized = try {
      PtsNormalizer.normalize(source, sink, plan, isCancelled)
    } catch (error: Exception) {
      PtsNormalizer.Result(false, NORMALIZE_FAILED + ":" + error.javaClass.simpleName)
    } finally {
      sink.release()
      source.release()
    }

    if (!normalized.ok) {
      deleteQuietly(destinationPath)

      return failure(normalized.reason, plan)
    }

    return Result(ok = true, reason = OK, plan = plan)
  }

  private fun failure(reason: String, plan: CfrContract.Plan?): Result =
      Result(false, reason, plan)

  const val SCAN_FAILED = "scan-failed"
  const val SOURCE_OPEN_FAILED = "source-open-failed"
  const val SINK_OPEN_FAILED = "sink-open-failed"
  const val NORMALIZE_FAILED = "normalize-failed"
}
