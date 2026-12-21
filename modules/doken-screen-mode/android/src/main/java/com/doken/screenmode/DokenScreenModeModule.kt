package com.doken.screenmode

import android.app.Activity
import android.content.pm.ActivityInfo
import android.os.Build
import android.view.View
import android.view.WindowInsets
import android.view.WindowInsetsController
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.UiThreadUtil
import com.facebook.react.module.annotations.ReactModule

@ReactModule(name = DokenScreenModeModule.NAME)
class DokenScreenModeModule(reactContext: ReactApplicationContext) :
    NativeDokenScreenModeSpec(reactContext) {

  override fun getName(): String = NAME

  override fun enterCameraMode() {
    onUiThread {
      val activity = reactApplicationContext.currentActivity ?: return@onUiThread
      activity.requestedOrientation = ActivityInfo.SCREEN_ORIENTATION_LANDSCAPE
      hideStatusBar(activity)
    }
  }

  override fun exitCameraMode() {
    onUiThread {
      val activity = reactApplicationContext.currentActivity ?: return@onUiThread
      activity.requestedOrientation = ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED
      showStatusBar(activity)
    }
  }

  override fun lockPortraitOrientation() {
    setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_PORTRAIT)
  }

  override fun lockLandscapeOrientation() {
    setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_LANDSCAPE)
  }

  override fun unlockOrientation() {
    setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED)
  }

  private fun setRequestedOrientation(orientation: Int) {
    onUiThread {
      val activity = reactApplicationContext.currentActivity ?: return@onUiThread
      activity.requestedOrientation = orientation
    }
  }

  @Suppress("DEPRECATION")
  private fun hideStatusBar(activity: Activity) {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
      activity.window.insetsController?.apply {
        hide(WindowInsets.Type.statusBars())
        systemBarsBehavior = WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
      }
      return
    }

    activity.window.decorView.systemUiVisibility =
        activity.window.decorView.systemUiVisibility or View.SYSTEM_UI_FLAG_FULLSCREEN
  }

  @Suppress("DEPRECATION")
  private fun showStatusBar(activity: Activity) {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
      activity.window.insetsController?.show(WindowInsets.Type.statusBars())
      return
    }

    activity.window.decorView.systemUiVisibility =
        activity.window.decorView.systemUiVisibility and View.SYSTEM_UI_FLAG_FULLSCREEN.inv()
  }

  private fun onUiThread(block: () -> Unit) {
    if (UiThreadUtil.isOnUiThread()) {
      block()
      return
    }

    UiThreadUtil.runOnUiThread(block)
  }

  companion object {
    const val NAME = "DokenScreenMode"
  }
}
