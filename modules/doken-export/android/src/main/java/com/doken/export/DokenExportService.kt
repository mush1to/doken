package com.doken.export

import android.app.ActivityManager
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
import android.util.Log
import androidx.core.app.NotificationCompat

class DokenExportService : Service() {

  override fun onBind(intent: Intent?): IBinder? = null

  override fun onCreate() {
    super.onCreate()
    ensureChannel()
  }

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    val requestedJobId = intent?.getStringExtra(EXTRA_JOB_ID)

    when (intent?.action) {
      ACTION_EXPORT -> handleStart(requestedJobId)
      ACTION_CANCEL -> handleCancel(requestedJobId)
      else -> stopSelf()
    }

    return START_NOT_STICKY
  }

  override fun onTimeout(startId: Int) {
    failWithoutSurface(ExportReasons.REASON_TIMEOUT)
  }

  override fun onTimeout(startId: Int, fgsType: Int) {
    failWithoutSurface(ExportReasons.REASON_TIMEOUT)
  }

  override fun onDestroy() {
    val job = activeJob

    activeJob = null
    job?.cancel()
    super.onDestroy()
  }

  private fun handleStart(requestedJobId: String?) {
    val surface = ExportBridge.takeRequest(requestedJobId)

    if (surface == null) {
      failWithoutSurface(ExportReasons.REASON_REQUEST_MISSING)
      return
    }

    if (!startForegroundCompat()) {
      finish(surface, null, null, failureReason = ExportReasons.REASON_FOREGROUND_DENIED)
      return
    }

    val resolved = EncoderResolver.resolve(surface.width, surface.height, surface.fps)

    if (resolved == null) {
      finish(surface, null, null, failureReason = ExportReasons.REASON_NO_ENCODER)
      return
    }

    val target = ExportTarget.reserve(surface.outputPath)

    if (target == null) {
      finish(surface, null, null, failureReason = ExportReasons.REASON_OUTPUT_UNAVAILABLE)
      return
    }

    activeTarget = target
    activeSurface = surface

    val plan =
        ExportJob.Plan(
            jobId = surface.jobId,
            intermediatePath = ExportTarget.intermediatePathFor(surface.outputPath),
            width = resolved.width,
            height = resolved.height,
            fps = resolved.fps,
            encoderName = resolved.encoderName,
            videoMimeType = resolved.videoMimeType,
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
            target = target,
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
            onFinished = { outcome -> finish(surface, plan, target, outcome = outcome) },
        )

    activeJob = job
    job.start()
  }

  private fun handleCancel(requestedJobId: String?) {
    val job = activeJob

    if (job != null) {
      if (requestedJobId == null || requestedJobId == job.jobId) {
        job.cancel()
      } else {
        stopIfIdle()
      }

      return
    }

    val surface = ExportBridge.takeRequest(requestedJobId)

    if (surface == null) {
      stopIfIdle()
      return
    }

    finish(surface, null, null, failureReason = ExportReasons.REASON_CANCELLED)
  }

  private fun stopIfIdle() {
    if (activeJob == null) {
      stopForegroundCompat()
      stopSelf()
    }
  }

  private fun finish(
      surface: ExportSurface,
      plan: ExportJob.Plan?,
      target: ExportTarget?,
      outcome: ExportJob.Outcome? = null,
      failureReason: String? = null,
  ) {
    if (plan != null && activeJob?.jobId != surface.jobId) {
      return
    }

    activeJob = null
    activeSurface = null
    activeTarget = null

    if (plan != null) {
      deleteQuietly(plan.intermediatePath)
    }

    val ok = outcome?.ok == true && failureReason == null

    if (!ok) {
      target?.release()

      val reason = failureReason ?: outcome!!.reason

      ExportBridge.complete(failureOutcome(surface, reason))

      if (reason == ExportReasons.REASON_CANCELLED) {
        Log.i(TAG, "service-cancelled job=${surface.jobId}")
      } else {
        Log.w(TAG, "service-failure job=${surface.jobId} reason=$reason")
        notifyFailure()
      }

      stopForegroundCompat()
      stopSelf()

      return
    }

    val success = outcome!!

    ExportBridge.complete(
        ExportOutcome(
            jobId = surface.jobId,
            ok = true,
            reason = "",
            outputPath = success.outputPath,
            width = success.width,
            height = success.height,
            fps = success.fps,
            frameCount = success.frameCount,
            resolutionFallback = success.resolutionFallback,
            encoderFallback = success.encoderFallback,
        ),
    )

    notifyCompletion()
    stopForegroundCompat()
    stopSelf()
  }

  private fun failWithoutSurface(reason: String) {
    val job = activeJob
    val surface = activeSurface
    val target = activeTarget
    val jobId = ExportBridge.activeJob() ?: surface?.jobId.orEmpty()

    activeJob = null
    activeSurface = null
    activeTarget = null
    job?.cancel()
    target?.release()

    Log.w(TAG, "service-failure job=$jobId reason=$reason")

    ExportBridge.complete(
        ExportOutcome(
            jobId = jobId,
            ok = false,
            reason = reason,
            outputPath = "",
            width = surface?.width ?: 0,
            height = surface?.height ?: 0,
            fps = surface?.fps ?: 0,
            frameCount = 0,
            resolutionFallback = "",
            encoderFallback = "",
        ),
    )

    if (reason != ExportReasons.REASON_CANCELLED) {
      notifyFailure()
    }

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
    stopForeground(STOP_FOREGROUND_REMOVE)
  }

  private fun notifyProgress(percent: Int, clipIndex: Int, clipCount: Int) {
    notificationManager()?.notify(
        NOTIFICATION_ID,
        buildProgressNotification(percent, clipIndex, clipCount),
    )
  }

  private fun notifyCompletion() {
    if (isAppInForeground()) {
      return
    }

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

  private fun notifyFailure() {
    if (isAppInForeground()) {
      return
    }

    val notification =
        NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(android.R.drawable.stat_notify_error)
            .setContentTitle(getString(R.string.doken_export_notification_failure_title))
            .setContentText(getString(R.string.doken_export_notification_failure_body))
            .setAutoCancel(true)
            .setOngoing(false)
            .setPriority(NotificationCompat.PRIORITY_DEFAULT)
            .setContentIntent(contentIntent())
            .build()

    notificationManager()?.notify(NOTIFICATION_ID_FAILURE, notification)
  }

  private fun isAppInForeground(): Boolean {
    val state = ActivityManager.RunningAppProcessInfo()

    ActivityManager.getMyMemoryState(state)

    val importance = state.importance

    return importance == ActivityManager.RunningAppProcessInfo.IMPORTANCE_FOREGROUND ||
        importance == ActivityManager.RunningAppProcessInfo.IMPORTANCE_VISIBLE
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

  companion object {
    const val ACTION_EXPORT = "com.doken.export.action.EXPORT"
    const val ACTION_CANCEL = "com.doken.export.action.CANCEL"
    const val EXTRA_JOB_ID = "com.doken.export.extra.JOB_ID"


    private const val TAG = "DokenExport"
    private const val CHANNEL_ID = "doken.export"
    private const val NOTIFICATION_ID = 7101
    private const val NOTIFICATION_ID_COMPLETE = 7102
    private const val NOTIFICATION_ID_FAILURE = 7103
    private const val PROGRESS_MAX = 100

    private var activeJob: ExportJob? = null
    private var activeSurface: ExportSurface? = null
    private var activeTarget: ExportTarget? = null

    fun start(context: Context, jobId: String) {
      val intent =
          Intent(context, DokenExportService::class.java).apply {
            action = ACTION_EXPORT
            putExtra(EXTRA_JOB_ID, jobId)
          }

      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
        context.startForegroundService(intent)
      } else {
        context.startService(intent)
      }
    }

    fun cancel(context: Context, jobId: String) {
      val intent =
          Intent(context, DokenExportService::class.java).apply {
            action = ACTION_CANCEL
            putExtra(EXTRA_JOB_ID, jobId)
          }

      runCatching { context.startService(intent) }
    }
  }
}
