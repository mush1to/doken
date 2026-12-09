package com.doken.save

import android.app.Activity
import android.content.Intent
import android.net.Uri
import android.provider.DocumentsContract
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.BaseActivityEventListener
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReadableMap
import com.facebook.react.bridge.WritableMap
import com.facebook.react.module.annotations.ReactModule
import java.io.File
import java.io.FileInputStream
import java.io.OutputStream
import java.util.concurrent.Executors
import java.util.concurrent.RejectedExecutionException

@ReactModule(name = DokenSaveModule.NAME)
class DokenSaveModule(reactContext: ReactApplicationContext) :
    NativeDokenSaveSpec(reactContext) {

  private val copyExecutor = Executors.newSingleThreadExecutor()

  private var pendingPromise: Promise? = null

  private var pendingSource: File? = null

  private val activityListener: BaseActivityEventListener =
      object : BaseActivityEventListener() {
        override fun onActivityResult(
            activity: Activity,
            requestCode: Int,
            resultCode: Int,
            data: Intent?,
        ) {
          if (requestCode != REQUEST_CODE) {
            return
          }

          handleActivityResult(resultCode, data)
        }
      }

  init {
    reactApplicationContext.addActivityEventListener(activityListener)
  }

  override fun getName(): String = NAME

  override fun saveFile(request: ReadableMap, promise: Promise) {
    if (pendingPromise != null) {
      promise.reject(ERROR_BUSY, "Another save is already running.", null)
      return
    }

    val sourcePath = readString(request, "sourcePath")
    val fileName = readString(request, "fileName")
    val mimeType = readString(request, "mimeType")

    if (sourcePath.isNullOrEmpty() || fileName.isNullOrEmpty()) {
      promise.reject(ERROR_INVALID_REQUEST, "The save request is not valid.", null)
      return
    }

    val source = File(sourcePath)

    if (!source.isFile || source.length() <= 0L) {
      promise.reject(ERROR_SOURCE_MISSING, "The exported file is not readable.", null)
      return
    }

    val activity = reactApplicationContext.currentActivity

    if (activity == null) {
      promise.reject(ERROR_NO_ACTIVITY, "The host activity is not available.", null)
      return
    }

    val intent =
        Intent(Intent.ACTION_CREATE_DOCUMENT).apply {
          addCategory(Intent.CATEGORY_OPENABLE)
          type = if (mimeType.isNullOrEmpty()) DEFAULT_MIME_TYPE else mimeType
          putExtra(Intent.EXTRA_TITLE, fileName)
        }

    pendingPromise = promise
    pendingSource = source

    val started =
        try {
          activity.startActivityForResult(intent, REQUEST_CODE)
          true
        } catch (exception: RuntimeException) {
          false
        }

    if (!started) {
      clearPending()
      promise.reject(ERROR_PICKER_FAILED, "The document picker could not be opened.", null)
    }
  }

  override fun invalidate() {
    reactApplicationContext.removeActivityEventListener(activityListener)

    val promise = pendingPromise

    clearPending()
    promise?.resolve(outcome(STATUS_FAILED, "", REASON_DETACHED))
    copyExecutor.shutdown()
    super.invalidate()
  }

  private fun handleActivityResult(resultCode: Int, data: Intent?) {
    val promise = pendingPromise
    val source = pendingSource

    clearPending()

    if (promise == null || source == null) {
      return
    }

    if (resultCode != Activity.RESULT_OK) {
      promise.resolve(outcome(STATUS_CANCELLED, "", ""))
      return
    }

    val target = data?.data

    if (target == null) {
      promise.resolve(outcome(STATUS_FAILED, "", REASON_NO_TARGET))
      return
    }

    try {
      copyExecutor.execute { copyToTarget(source, target, promise) }
    } catch (exception: RejectedExecutionException) {
      promise.resolve(outcome(STATUS_FAILED, "", REASON_DETACHED))
    }
  }

  private fun copyToTarget(source: File, target: Uri, promise: Promise) {
    var output: OutputStream? = null
    var written = 0L

    try {
      val resolver = reactApplicationContext.contentResolver

      output = resolver.openOutputStream(target, OUTPUT_MODE)
      val input = FileInputStream(source)

      input.use { stream ->
        val sink = output

        if (sink == null) {
          throw IllegalStateException(REASON_OPEN_FAILED)
        }

        val buffer = ByteArray(BUFFER_SIZE)
        var read = stream.read(buffer)

        while (read > 0) {
          sink.write(buffer, 0, read)
          written += read.toLong()
          read = stream.read(buffer)
        }

        sink.flush()
      }
    } catch (exception: Exception) {
      closeQuietly(output)
      deleteQuietly(target)
      promise.resolve(outcome(STATUS_FAILED, "", REASON_COPY_FAILED))
      return
    }

    closeQuietly(output)

    if (written != source.length()) {
      deleteQuietly(target)
      promise.resolve(outcome(STATUS_FAILED, "", REASON_SIZE_MISMATCH))
      return
    }

    promise.resolve(outcome(STATUS_SAVED, target.toString(), ""))
  }

  private fun deleteQuietly(target: Uri) {
    runCatching {
      if (DocumentsContract.isDocumentUri(reactApplicationContext, target)) {
        DocumentsContract.deleteDocument(reactApplicationContext.contentResolver, target)
      } else {
        reactApplicationContext.contentResolver.delete(target, null, null)
      }
    }
  }

  private fun closeQuietly(output: OutputStream?) {
    runCatching { output?.close() }
  }

  private fun clearPending() {
    pendingPromise = null
    pendingSource = null
  }

  private fun outcome(status: String, uri: String, reason: String): WritableMap =
      Arguments.createMap().apply {
        putString("status", status)
        putString("uri", uri)
        putString("reason", reason)
      }

  private fun readString(map: ReadableMap, key: String): String? {
    if (!map.hasKey(key) || map.isNull(key)) {
      return null
    }

    return map.getString(key)
  }

  companion object {
    const val NAME = "DokenSave"

    const val ERROR_BUSY = "doken-save-busy"
    const val ERROR_INVALID_REQUEST = "doken-save-invalid-request"
    const val ERROR_SOURCE_MISSING = "doken-save-source-missing"
    const val ERROR_NO_ACTIVITY = "doken-save-no-activity"
    const val ERROR_PICKER_FAILED = "doken-save-picker-failed"

    const val STATUS_SAVED = "saved"
    const val STATUS_CANCELLED = "cancelled"
    const val STATUS_FAILED = "failed"

    const val REASON_NO_TARGET = "no-target"
    const val REASON_OPEN_FAILED = "open-failed"
    const val REASON_COPY_FAILED = "copy-failed"
    const val REASON_SIZE_MISMATCH = "size-mismatch"
    const val REASON_DETACHED = "module-detached"

    private const val REQUEST_CODE = 0x64D1
    private const val DEFAULT_MIME_TYPE = "video/mp4"
    private const val OUTPUT_MODE = "w"
    private const val BUFFER_SIZE = 64 * 1024
  }
}
