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
      return failure(PtsNormalizer.INVALID_PLAN, null, null)
    }

    val scan = try {
      TrackScanner.scanOf(sourcePath)
    } catch (error: Exception) {
      return failure(SCAN_FAILED + ":" + error.javaClass.simpleName, null, null)
    }

    if (scan.videoSampleCount <= 0) {
      return failure(PtsNormalizer.NO_VIDEO_SAMPLES, null, scan)
    }

    val plan = CfrContract.plan(scan, fps) ?: return failure(PtsNormalizer.INVALID_PLAN, null, scan)

    val source = try {
      ExtractorSampleSource.open(sourcePath, scan)
    } catch (error: Exception) {
      return failure(SOURCE_OPEN_FAILED + ":" + error.javaClass.simpleName, plan, scan)
    }

    val sink = try {
      MuxerSampleSink(destinationPath)
    } catch (error: Exception) {
      source.release()

      return failure(SINK_OPEN_FAILED + ":" + error.javaClass.simpleName, plan, scan)
    }

    val normalized = try {
      PtsNormalizer.normalize(source, sink, plan)
    } catch (error: Exception) {
      PtsNormalizer.Result(false, NORMALIZE_FAILED + ":" + error.javaClass.simpleName, 0, 0, 0L, 0L, 0L, 0L, 0, 0)
    } finally {
      sink.release()
      source.release()
    }

    if (!normalized.ok) {
      deleteQuietly(destinationPath)

      return failure(normalized.reason, plan, scan)
    }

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
