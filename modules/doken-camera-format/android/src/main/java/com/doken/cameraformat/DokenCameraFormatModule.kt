package com.doken.cameraformat

import androidx.camera.core.CameraSelector
import androidx.camera.lifecycle.ProcessCameraProvider
import androidx.core.content.ContextCompat
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.WritableArray
import com.facebook.react.bridge.WritableMap
import com.facebook.react.module.annotations.ReactModule

@ReactModule(name = DokenCameraFormatModule.NAME)
class DokenCameraFormatModule(reactContext: ReactApplicationContext) :
    NativeDokenCameraFormatSpec(reactContext) {

  override fun getName(): String = NAME

  override fun getSupportedFormats(position: String, promise: Promise) {
    val selector =
        when (position) {
          "back" -> CameraSelector.DEFAULT_BACK_CAMERA
          "front" -> CameraSelector.DEFAULT_FRONT_CAMERA
          else -> {
            promise.reject(
                ERROR_INVALID_POSITION,
                "Unknown camera position: $position",
                null,
            )
            return
          }
        }

    val future = ProcessCameraProvider.getInstance(reactApplicationContext)

    future.addListener(
        {
          try {
            val provider = future.get()
            val cameraInfo = provider.getCameraInfo(selector)
            val formats = RecordingFormatCapabilities.read(cameraInfo)
            val result: WritableArray = Arguments.createArray()

            for (format in formats) {
              val map: WritableMap = Arguments.createMap()

              map.putInt("width", format.width)
              map.putInt("height", format.height)

              val ranges: WritableArray = Arguments.createArray()

              for (range in format.fpsRanges) {
                val rangeMap: WritableMap = Arguments.createMap()

                rangeMap.putInt("min", range.min)
                rangeMap.putInt("max", range.max)
                ranges.pushMap(rangeMap)
              }

              map.putArray("fpsRanges", ranges)
              result.pushMap(map)
            }

            promise.resolve(result)
          } catch (error: Throwable) {
            promise.reject(
                ERROR_QUERY_FAILED,
                error.message ?: "Unable to read camera formats",
                error,
            )
          }
        },
        ContextCompat.getMainExecutor(reactApplicationContext),
    )
  }

  companion object {
    const val NAME = "DokenCameraFormat"

    private const val ERROR_INVALID_POSITION = "doken-camera-format-invalid-position"
    private const val ERROR_QUERY_FAILED = "doken-camera-format-query-failed"
  }
}
