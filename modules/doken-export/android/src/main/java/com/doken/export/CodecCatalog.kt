package com.doken.export

import android.media.MediaCodecInfo
import android.media.MediaCodecList
import android.os.Build

internal object CodecCatalog {
  const val H264_MIME = "video/avc"

  fun h264Candidates(): List<EncoderPlanner.Candidate> =
      MediaCodecList(MediaCodecList.REGULAR_CODECS)
          .codecInfos
          .filter { it.isEncoder && it.supportsType(H264_MIME) }
          .map { info ->
            EncoderPlanner.Candidate(
                name = info.name,
                hardware = isHardware(info),
                software = isSoftware(info),
            )
          }

  fun supportsSizeAndRate(
      candidate: EncoderPlanner.Candidate,
      width: Int,
      height: Int,
      fps: Int,
  ): Boolean {
    val info = findCodecInfo(candidate.name) ?: return false
    val capabilities = info.getCapabilitiesForType(H264_MIME)
    val videoCapabilities = capabilities.videoCapabilities ?: return false

    if (!videoCapabilities.isSizeSupported(width, height)) {
      return false
    }

    val frameRateRange = videoCapabilities.getSupportedFrameRatesFor(width, height)

    return frameRateRange == null || frameRateRange.contains(fps.toDouble())
  }

  fun findCodecInfo(name: String): MediaCodecInfo? =
      MediaCodecList(MediaCodecList.REGULAR_CODECS).codecInfos.firstOrNull { it.name == name }

  private fun MediaCodecInfo.supportsType(mimeType: String): Boolean =
      supportedTypes.any { it.equals(mimeType, ignoreCase = true) }

  private fun isHardware(info: MediaCodecInfo): Boolean {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
      return info.isHardwareAccelerated
    }

    return isVendorName(info.name)
  }

  private fun isSoftware(info: MediaCodecInfo): Boolean {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
      return info.isSoftwareOnly
    }

    return !isVendorName(info.name)
  }

  private fun isVendorName(name: String): Boolean {
    val lower = name.lowercase()

    return lower.startsWith("omx.") &&
        !lower.startsWith("omx.google.") &&
        !lower.startsWith("omx.android.")
  }
}
