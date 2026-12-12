package com.doken.export

import android.os.Handler
import android.os.HandlerThread
import android.os.Looper

internal class ExportDispatcher(private val mainHandler: Handler) {
  private val thread = HandlerThread(WORKER_THREAD_NAME).apply { start() }

  private val workerHandler = Handler(thread.looper)

  val looper: Looper
    get() = thread.looper

  fun run(block: () -> Unit) {
    workerHandler.post(block)
  }

  fun runDelayed(runnable: Runnable, delayMillis: Long) {
    workerHandler.postDelayed(runnable, delayMillis)
  }

  fun stop(runnable: Runnable) {
    workerHandler.removeCallbacks(runnable)
  }

  fun postToMain(block: () -> Unit): Boolean = mainHandler.post(block)

  fun shutdown() {
    thread.quitSafely()
  }

  companion object {
    const val WORKER_THREAD_NAME = "doken-export-worker"

    fun onMainThread(): ExportDispatcher = ExportDispatcher(Handler(Looper.getMainLooper()))
  }
}
