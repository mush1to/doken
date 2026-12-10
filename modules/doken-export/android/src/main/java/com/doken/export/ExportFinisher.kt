package com.doken.export

import java.io.File

internal object ExportFinisher {
  const val FINISH_FAILED = "finish-failed:"

  data class Input(
      val intermediatePath: String,
      val fps: Int,
      val width: Int,
      val height: Int,
      val resolutionFallback: String,
      val encoderFallback: String,
  )

  data class Hooks(
      val onEncodedProgress: () -> Unit = {},
      val onCompleteProgress: () -> Unit = {},
      val isCancelled: () -> Boolean = { false },
      val normalize: (String, String, Int) -> FrameRateNormalizer.Result = FrameRateNormalizer::normalize,
      val verify: (String, CfrContract.Plan) -> CfrVerifier.Result = CfrVerifier::verify,
  )

  fun finish(input: Input, target: ExportTarget, hooks: Hooks = Hooks()): ExportJob.Outcome =
      try {
        settle(input, target, hooks)
      } catch (error: Throwable) {
        release(input, target)

        failure(input, FINISH_FAILED + error.javaClass.simpleName)
      }

  private fun settle(input: Input, target: ExportTarget, hooks: Hooks): ExportJob.Outcome {
    val intermediate = File(input.intermediatePath)

    if (!intermediate.exists()) {
      release(input, target)

      return failure(input, ExportJob.REASON_ENCODE_MISSING)
    }

    hooks.onEncodedProgress()

    if (hooks.isCancelled()) {
      release(input, target)

      return failure(input, ExportJob.REASON_CANCELLED)
    }

    val normalized = hooks.normalize(input.intermediatePath, target.partPath, input.fps)

    if (!normalized.ok) {
      release(input, target)

      return failure(input, ExportJob.REASON_NORMALIZE_FAILED + normalized.reason)
    }

    val plan = normalized.plan
        ?: run {
          release(input, target)

          return failure(input, ExportJob.REASON_NORMALIZE_FAILED + PtsNormalizer.INVALID_PLAN)
        }

    val verification = hooks.verify(target.partPath, plan)

    if (!verification.ok) {
      release(input, target)

      return failure(input, ExportJob.REASON_CFR_FAILED + verification.reason)
    }

    deleteQuietly(intermediate)

    if (hooks.isCancelled()) {
      release(input, target)

      return failure(input, ExportJob.REASON_CANCELLED)
    }

    if (!target.commit()) {
      return failure(input, ExportJob.REASON_COMMIT_FAILED)
    }

    hooks.onCompleteProgress()

    return ExportJob.Outcome(
        ok = true,
        reason = "",
        outputPath = target.path,
        frameCount = verification.frameCount,
        fps = input.fps,
        width = input.width,
        height = input.height,
        resolutionFallback = input.resolutionFallback,
        encoderFallback = input.encoderFallback,
    )
  }

  private fun release(input: Input, target: ExportTarget) {
    deleteQuietly(File(input.intermediatePath))

    target.release()
  }

  private fun failure(input: Input, reason: String): ExportJob.Outcome =
      ExportJob.Outcome(
          ok = false,
          reason = reason,
          outputPath = "",
          frameCount = 0,
          fps = input.fps,
          width = input.width,
          height = input.height,
          resolutionFallback = input.resolutionFallback,
          encoderFallback = input.encoderFallback,
      )

  private fun deleteQuietly(file: File) {
    if (file.exists()) {
      file.delete()
    }
  }
}
