package com.doken.export

import android.media.MediaCodecInfo
import android.media.MediaCodecList
import androidx.media3.common.util.UnstableApi
import androidx.media3.transformer.EncoderSelector
import com.google.common.collect.ImmutableList

@UnstableApi
internal class SingleEncoderSelector(private val encoderName: String) : EncoderSelector {

  override fun selectEncoderInfos(mimeType: String): ImmutableList<MediaCodecInfo> {
    val codecInfos = MediaCodecList(MediaCodecList.REGULAR_CODECS).codecInfos
    val selected =
        codecInfos.firstOrNull { info ->
          info.isEncoder &&
              info.name == encoderName &&
              info.supportedTypes.any { it.equals(mimeType, ignoreCase = true) }
        }

    return if (selected == null) ImmutableList.of() else ImmutableList.of(selected)
  }
}
