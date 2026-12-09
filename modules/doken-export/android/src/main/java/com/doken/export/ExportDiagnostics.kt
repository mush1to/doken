package com.doken.export

import android.util.Log
import java.io.File

internal object ExportDiagnostics {
  const val TAG = "DokenExport"

  const val ENABLED = true

  const val KEEP_INTERMEDIATE = true

  fun bytesOf(path: String): Long {
    val file = File(path)

    return if (file.exists()) file.length() else -1L
  }

  fun modifiedAtOf(path: String): Long {
    val file = File(path)

    return if (file.exists()) file.lastModified() else -1L
  }

  fun warn(message: String) {
    Log.w(TAG, message)
  }
}
