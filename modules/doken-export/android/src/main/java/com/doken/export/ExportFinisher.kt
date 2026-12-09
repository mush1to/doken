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
        ExportDiagnostics.warn(
            "finish threw error=${error.javaClass.simpleName} message=${error.message}" +
                " intermediate=${input.intermediatePath}" +
                " bytes=${ExportDiagnostics.bytesOf(input.intermediatePath)}",
        )

        release(input, target)

        failure(input, FINISH_FAILED + error.javaClass.simpleName)
      }

  private fun settle(input: Input, target: ExportTarget, hooks: Hooks): ExportJob.Outcome {
    val intermediate = File(input.intermediatePath)

    ExportDiagnostics.warn(
        "finish start intermediate=${input.intermediatePath} exists=${intermediate.exists()}" +
            " bytes=${ExportDiagnostics.bytesOf(input.intermediatePath)}" +
            " modifiedAt=${ExportDiagnostics.modifiedAtOf(input.intermediatePath)}" +
            " fps=${input.fps} size=${input.width}x${input.height} part=${target.partPath}",
    )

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
      ExportDiagnostics.warn(
          "finish normalize-failed reason=${normalized.reason}" +
              " intermediateBytes=${ExportDiagnostics.bytesOf(input.intermediatePath)}" +
              " partBytes=${ExportDiagnostics.bytesOf(target.partPath)}" +
              " keepIntermediate=${ExportDiagnostics.KEEP_INTERMEDIATE}",
      )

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
      ExportDiagnostics.warn(
          "finish verify-failed reason=${verification.reason} frames=${verification.frameCount}" +
              " partBytes=${ExportDiagnostics.bytesOf(target.partPath)}",
      )

      release(input, target)

      return failure(input, ExportJob.REASON_CFR_FAILED + verification.reason)
    }

    if (!ExportDiagnostics.KEEP_INTERMEDIATE) {
      deleteQuietly(intermediate)
    }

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
    if (!ExportDiagnostics.KEEP_INTERMEDIATE) {
      deleteQuietly(File(input.intermediatePath))
    }

    target.release()
  }

  private fun failure(input: Input, reason: String): ExportJob.Outcome =
      ExportJob.Outcome(
          ok = false,
          reason = reasonWithIntermediate(reason, input),
          outputPath = "",
          frameCount = 0,
          fps = input.fps,
          width = input.width,
          height = input.height,
          resolutionFallback = input.resolutionFallback,
          encoderFallback = input.encoderFallback,
      )

  private fun reasonWithIntermediate(reason: String, input: Input): String =
      if (ExportDiagnostics.ENABLED) {
        reason + ":" + INTERMEDIATE_MARKER + ExportDiagnostics.bytesOf(input.intermediatePath)
      } else {
        reason
      }

  private fun deleteQuietly(file: File) {
    if (file.exists()) {
      file.delete()
    }
  }

  const val INTERMEDIATE_MARKER = "intermediateBytes="
}
