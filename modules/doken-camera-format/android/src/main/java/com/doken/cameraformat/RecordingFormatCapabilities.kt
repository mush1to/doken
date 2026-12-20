package com.doken.cameraformat

import android.annotation.SuppressLint
import androidx.camera.core.CameraInfo
import androidx.camera.core.DynamicRange
import androidx.camera.core.Preview
import androidx.camera.core.SessionConfig
import androidx.camera.video.QualitySelector
import androidx.camera.video.Recorder
import androidx.camera.video.VideoCapture

internal data class CameraFormatFpsRange(val min: Int, val max: Int)

internal data class CameraFormatCapability(
    val width: Int,
    val height: Int,
    val fpsRanges: List<CameraFormatFpsRange>,
)

internal object RecordingFormatCapabilities {
  private const val CAPABILITIES_SOURCE = Recorder.VIDEO_CAPABILITIES_SOURCE_CODEC_CAPABILITIES
  private val DYNAMIC_RANGE = DynamicRange.SDR

  @SuppressLint("RestrictedApi")
  fun read(cameraInfo: CameraInfo): List<CameraFormatCapability> {
    val videoCapabilities = Recorder.getVideoCapabilities(cameraInfo, CAPABILITIES_SOURCE)
    val formats = mutableListOf<CameraFormatCapability>()

    for (quality in videoCapabilities.getSupportedQualities(DYNAMIC_RANGE)) {
      val resolution = videoCapabilities.getResolution(quality, DYNAMIC_RANGE) ?: continue
      val recorder =
          Recorder.Builder()
              .setVideoCapabilitiesSource(CAPABILITIES_SOURCE)
              .setQualitySelector(QualitySelector.from(quality))
              .build()
      val videoCapture = VideoCapture.Builder(recorder).build()
      val preview = Preview.Builder().build()
      val sessionConfig = SessionConfig.Builder(preview, videoCapture).build()

      if (!cameraInfo.isSessionConfigSupported(sessionConfig)) {
        continue
      }

      val fpsRanges =
          cameraInfo
              .getSupportedFrameRateRanges(sessionConfig)
              .map { CameraFormatFpsRange(it.lower, it.upper) }
              .sortedWith(compareBy({ it.min }, { it.max }))

      formats.add(
          CameraFormatCapability(
              width = resolution.width,
              height = resolution.height,
              fpsRanges = fpsRanges,
          ),
      )
    }

    return formats
  }
}
