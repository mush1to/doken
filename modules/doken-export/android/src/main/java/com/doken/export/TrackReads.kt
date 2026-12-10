package com.doken.export

import java.nio.ByteBuffer

internal interface TrackReader {
  val trackIndex: Int

  fun peek(scratch: ByteBuffer): SampleRead

  fun take(buffer: ByteBuffer): SampleRead

  fun release()
}

internal class MergedReads(private val readers: List<TrackReader>) {
  private val scratch = ByteBuffer.allocate(PtsNormalizer.BUFFER_BYTES)

  fun read(buffer: ByteBuffer): SampleRead {
    var chosen = -1
    var chosenTimeUs = Long.MAX_VALUE
    var failure: SampleRead.Failed? = null

    for (index in readers.indices) {
      when (val read = readers[index].peek(scratch)) {
        is SampleRead.Data -> {
          if (read.sample.presentationTimeUs < chosenTimeUs) {
            chosenTimeUs = read.sample.presentationTimeUs
            chosen = index
          }
        }
        is SampleRead.Failed -> if (failure == null) failure = read
        SampleRead.End -> Unit
      }
    }

    if (chosen < 0) {
      return failure ?: SampleRead.End
    }

    return readers[chosen].take(buffer)
  }

  fun release() {
    for (reader in readers) {
      reader.release()
    }
  }
}
