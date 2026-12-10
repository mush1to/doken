package com.doken.export

internal object ExportReasons {
  const val REASON_NO_CLIPS = "no-clips"
  const val REASON_START_FAILED = "start-failed:"
  const val REASON_ENCODE_EMPTY = "encode-output-empty"
  const val REASON_EXPORT_ERROR = "export-error:"
  const val REASON_CANCELLED = "cancelled"
  const val REASON_ENCODE_MISSING = "encode-output-missing"
  const val REASON_NORMALIZE_FAILED = "frame-rate-normalize-failed:"
  const val REASON_CFR_FAILED = "cfr-verification-failed:"
  const val REASON_COMMIT_FAILED = "output-commit-failed"
  const val REASON_FINISH_FAILED = "finish-failed:"
  const val REASON_REQUEST_MISSING = "request-missing"
  const val REASON_NO_ENCODER = "no-encoder"
  const val REASON_TIMEOUT = "foreground-timeout"
  const val REASON_FOREGROUND_DENIED = "foreground-denied"
  const val REASON_OUTPUT_UNAVAILABLE = "output-unavailable"
  const val REASON_FAILED = "export-failed"
}
