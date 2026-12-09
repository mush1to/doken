package com.doken.export

import android.media.MediaCodecInfo
import android.media.MediaCodecList
import androidx.media3.common.util.UnstableApi
import androidx.media3.transformer.EncoderSelector
import com.google.common.collect.ImmutableList

@UnstableApi
internal class SingleEncoderSelector(private val encoderName: String) : EncoderSelector {

  override fun selectEncoderInfos(mimeType: String): ImmutableList<MediaCodecInfo> {
    val selected =
        MediaCodecList(MediaCodecList.REGULAR_CODECS)
            .codecInfos
            .firstOrNull { info ->
              info.isEncoder && info.name == encoderName && supportsType(info, mimeType)
            }

    return if (selected == null) ImmutableList.of() else ImmutableList.of(selected)
  }

  private fun supportsType(info: MediaCodecInfo, mimeType: String): Boolean =
      info.supportedTypes.any { it.equals(mimeType, ignoreCase = true) }
}
