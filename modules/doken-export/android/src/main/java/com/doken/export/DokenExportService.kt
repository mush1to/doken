package com.doken.export

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.IBinder
import androidx.core.app.NotificationCompat
import java.io.File

class DokenExportService : Service() {

  override fun onBind(intent: Intent?): IBinder? = null

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    val jobId = intent?.getStringExtra(EXTRA_JOB_ID)

    when (intent?.action) {
      ACTION_EXPORT -> handleStart(jobId)
      ACTION_CANCEL -> handleCancel(jobId)
      else -> stopSelf()
    }

    return START_NOT_STICKY
  }

  override fun onDestroy() {
    activeJob?.cancel()
    activeJob = null
    super.onDestroy()
  }

  override fun onTimeout(startId: Int) {
    failWithoutSurface(REASON_TIMEOUT)
  }

  override fun onTimeout(startId: Int, fgsType: Int) {
    failWithoutSurface(REASON_TIMEOUT)
  }

  private fun handleStart(jobId: String?) {
    val surface = ExportBridge.takeRequest(jobId)

    if (surface == null) {
      failWithoutSurface(REASON_REQUEST_MISSING)
      return
    }

    if (!startForegroundCompat()) {
      ExportBridge.complete(failureOutcome(surface, REASON_FOREGROUND_DENIED))
      stopSelf()
      return
    }

    val resolved = EncoderResolver.resolve(surface.width, surface.height, surface.fps)

    if (resolved == null) {
      failWithSurface(surface, REASON_NO_ENCODER)
      return
    }

    val plan =
        ExportJob.Plan(
            jobId = surface.jobId,
            outputPath = surface.outputPath,
            partialPath = surface.partialPath,
            intermediatePath = surface.intermediatePath,
            width = resolved.width,
            height = resolved.height,
            fps = surface.fps,
            encoderName = resolved.encoderName,
            clips = surface.clips,
            overlay = surface.overlay,
            timeFont = surface.timeFont,
            commentFont = surface.commentFont,
            resolutionFallback = resolved.resolutionFallback,
            encoderFallback = resolved.encoderFallback,
        )

    ExportBridge.markActive(surface.jobId)

    val job =
        ExportJob(
            context = applicationContext,
            plan = plan,
            onProgress = { percent, clipIndex ->
              notifyProgress(percent, clipIndex, plan.clips.size)
              ExportBridge.publishProgress(
                  ExportProgress(
                      jobId = plan.jobId,
                      percent = percent,
                      clipIndex = clipIndex,
                      clipCount = plan.clips.size,
                  ),
              )
            },
            onFinished = { outcome -> finishJob(surface, plan, outcome) },
        )

    activeJob = job
    job.start()
  }

  private fun handleCancel(jobId: String?) {
    val job = activeJob

    if (job != null) {
      job.cancel()
      return
    }

    val surface = ExportBridge.takeRequest(jobId)

    if (surface == null) {
      failWithoutSurface(REASON_REQUEST_MISSING)
    } else {
      ExportBridge.complete(failureOutcome(surface, REASON_CANCELLED))
      stopSelf()
    }
  }

  private fun finishJob(
      surface: ExportSurface,
      plan: ExportJob.Plan,
      outcome: ExportJob.Outcome,
  ) {
    activeJob = null

    if (!outcome.ok) {
      deleteQuietly(plan.intermediatePath)
      failWithSurface(surface, outcome.reason)
      return
    }

    val normalized = FrameRateNormalizer.normalize(plan.intermediatePath, plan.partialPath, plan.fps)

    if (!normalized.ok) {
      deleteQuietly(plan.intermediatePath)
      deleteQuietly(plan.partialPath)
      failWithSurface(surface, REASON_NORMALIZE_FAILED + normalized.reason)
      return
    }

    val inspection = CfrInspector.inspect(plan.partialPath, plan.fps)

    if (!inspection.ok) {
      deleteQuietly(plan.intermediatePath)
      deleteQuietly(plan.partialPath)
      failWithSurface(surface, REASON_CFR_FAILED + inspection.reason)
      return
    }

    val partial = File(plan.partialPath)
    val output = File(plan.outputPath)

    output.parentFile?.mkdirs()
    deleteQuietly(plan.outputPath)

    if (!partial.renameTo(output)) {
      deleteQuietly(plan.intermediatePath)
      deleteQuietly(plan.partialPath)
      failWithSurface(surface, REASON_RENAME_FAILED)
      return
    }

    deleteQuietly(plan.intermediatePath)

    ExportBridge.complete(
        ExportOutcome(
            jobId = surface.jobId,
            ok = true,
            reason = "",
            outputPath = plan.outputPath,
            width = plan.width,
            height = plan.height,
            fps = plan.fps,
            frameCount = inspection.frameCount,
            resolutionFallback = plan.resolutionFallback,
            encoderFallback = plan.encoderFallback,
        ),
    )

    notifyCompletion()
    stopForegroundCompat()
    stopSelf()
  }

  private fun failWithSurface(surface: ExportSurface, reason: String) {
    ExportBridge.complete(failureOutcome(surface, reason))
    notifyFailure(reason)
    stopForegroundCompat()
    stopSelf()
  }

  private fun failWithoutSurface(reason: String) {
    val jobId = ExportBridge.activeJob()

    ExportBridge.complete(
        ExportOutcome(
            jobId = jobId ?: "",
            ok = false,
            reason = reason,
            outputPath = "",
            width = 0,
            height = 0,
            fps = 0,
            frameCount = 0,
            resolutionFallback = "",
            encoderFallback = "",
        ),
    )
    notifyFailure(reason)
    stopForegroundCompat()
    stopSelf()
  }

  private fun failureOutcome(surface: ExportSurface, reason: String): ExportOutcome =
      ExportOutcome(
          jobId = surface.jobId,
          ok = false,
          reason = reason,
          outputPath = "",
          width = surface.width,
          height = surface.height,
          fps = surface.fps,
          frameCount = 0,
          resolutionFallback = "",
          encoderFallback = "",
      )

  private fun startForegroundCompat(): Boolean {
    ensureChannel()
    val type =
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.VANILLA_ICE_CREAM) {
          ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PROCESSING
        } else {
          ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC
        }
    val notification = buildProgressNotification(0, 0, 1)

    return try {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
        startForeground(NOTIFICATION_ID, notification, type)
      } else {
        startForeground(NOTIFICATION_ID, notification)
      }
      true
    } catch (exception: RuntimeException) {
      false
    }
  }

  private fun stopForegroundCompat() {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
      stopForeground(STOP_FOREGROUND_REMOVE)
      return
    }

    @Suppress("DEPRECATION")
    stopForeground(true)
  }

  private fun notifyProgress(percent: Int, clipIndex: Int, clipCount: Int) {
    notificationManager()?.notify(
        NOTIFICATION_ID,
        buildProgressNotification(percent, clipIndex, clipCount),
    )
  }

  private fun notifyCompletion() {
    val notification =
        NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(android.R.drawable.stat_sys_download_done)
            .setContentTitle(getString(R.string.doken_export_notification_complete_title))
            .setContentText(getString(R.string.doken_export_notification_complete_body))
            .setAutoCancel(true)
            .setOngoing(false)
            .setPriority(NotificationCompat.PRIORITY_DEFAULT)
            .setContentIntent(contentIntent())
            .build()

    notificationManager()?.notify(NOTIFICATION_ID_COMPLETE, notification)
  }

  private fun notifyFailure(reason: String) {
    val body = getString(R.string.doken_export_notification_failure_body)
    val notification =
        NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(android.R.drawable.stat_notify_error)
            .setContentTitle(getString(R.string.doken_export_notification_failure_title))
            .setContentText(body)
            .setStyle(
                NotificationCompat.BigTextStyle()
                    .bigText(String.format(REASON_BODY_FORMAT, body, reason)),
            )
            .setAutoCancel(true)
            .setOngoing(false)
            .setPriority(NotificationCompat.PRIORITY_DEFAULT)
            .setContentIntent(contentIntent())
            .build()

    notificationManager()?.notify(NOTIFICATION_ID_FAILURE, notification)
  }

  private fun buildProgressNotification(percent: Int, clipIndex: Int, clipCount: Int): Notification {
    val safeClipCount = if (clipCount <= 0) 1 else clipCount
    val safeClipIndex = (clipIndex + 1).coerceIn(1, safeClipCount)

    return NotificationCompat.Builder(this, CHANNEL_ID)
        .setSmallIcon(android.R.drawable.stat_sys_upload)
        .setContentTitle(getString(R.string.doken_export_notification_progress_title))
        .setContentText(
            getString(
                R.string.doken_export_notification_progress_body,
                percent,
                safeClipIndex,
                safeClipCount,
            ),
        )
        .setProgress(PROGRESS_MAX, percent.coerceIn(0, PROGRESS_MAX), false)
        .setOngoing(true)
        .setOnlyAlertOnce(true)
        .setPriority(NotificationCompat.PRIORITY_LOW)
        .setCategory(NotificationCompat.CATEGORY_PROGRESS)
        .setContentIntent(contentIntent())
        .build()
  }

  private fun contentIntent(): PendingIntent? {
    val launch = packageManager.getLaunchIntentForPackage(packageName) ?: return null

    launch.flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP

    return PendingIntent.getActivity(
        this,
        0,
        launch,
        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
    )
  }

  private fun ensureChannel() {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) {
      return
    }

    val manager = notificationManager() ?: return

    if (manager.getNotificationChannel(CHANNEL_ID) != null) {
      return
    }

    val channel =
        NotificationChannel(
            CHANNEL_ID,
            getString(R.string.doken_export_notification_channel),
            NotificationManager.IMPORTANCE_LOW,
        )

    channel.setShowBadge(false)
    manager.createNotificationChannel(channel)
  }

  private fun notificationManager(): NotificationManager? =
      getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager

  private fun deleteQuietly(path: String) {
    val file = File(path)

    if (file.exists()) {
      file.delete()
    }
  }

  companion object {
    const val ACTION_EXPORT = "com.doken.export.action.EXPORT"
    const val ACTION_CANCEL = "com.doken.export.action.CANCEL"
    const val EXTRA_JOB_ID = "com.doken.export.extra.JOB_ID"

    const val REASON_REQUEST_MISSING = "request-missing"
    const val REASON_NO_ENCODER = "no-encoder"
    const val REASON_CFR_FAILED = "cfr-verification-failed:"
    const val REASON_NORMALIZE_FAILED = "frame-rate-normalize-failed:"
    const val REASON_RENAME_FAILED = "rename-failed"
    const val REASON_CANCELLED = "cancelled"
    const val REASON_TIMEOUT = "foreground-timeout"
    const val REASON_FOREGROUND_DENIED = "foreground-denied"

    private const val CHANNEL_ID = "doken.export"
    private const val NOTIFICATION_ID = 7101
    private const val NOTIFICATION_ID_COMPLETE = 7102
    private const val NOTIFICATION_ID_FAILURE = 7103
    private const val PROGRESS_MAX = 100
    private const val REASON_BODY_FORMAT = "%s（%s）"

    private var activeJob: ExportJob? = null
  }
}
