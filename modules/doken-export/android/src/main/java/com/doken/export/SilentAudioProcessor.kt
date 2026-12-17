package com.doken.export

import androidx.media3.common.audio.AudioProcessor
import androidx.media3.common.audio.AudioProcessor.AudioFormat
import androidx.media3.common.audio.BaseAudioProcessor
import androidx.media3.common.util.UnstableApi
import java.nio.ByteBuffer

@UnstableApi
internal class SilentAudioProcessor : BaseAudioProcessor() {

  override fun onConfigure(inputAudioFormat: AudioFormat): AudioFormat = inputAudioFormat

  override fun queueInput(inputBuffer: ByteBuffer) {
    val remaining = inputBuffer.remaining()

    if (remaining <= 0) {
      return
    }

    val output = replaceOutputBuffer(remaining)

    output.put(ByteArray(remaining))
    inputBuffer.position(inputBuffer.limit())
    output.flip()
  }

  companion object {
    fun forClip(isMuted: Boolean): List<AudioProcessor> =
        if (isMuted) listOf(SilentAudioProcessor()) else emptyList()
  }
}
