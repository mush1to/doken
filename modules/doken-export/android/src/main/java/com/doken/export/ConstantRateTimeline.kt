package com.doken.export

internal object ConstantRateTimeline {

  class Builder(private val fps: Int) {
    private val pending = ArrayList<Long>()
    private var targetIndex = 0L
    private var lastSampleTimeUs = 0L
    private var lastIntervalUs = 0L
    private var hasSample = false

    fun push(sampleTimeUs: Long) {
      if (hasSample && sampleTimeUs > lastSampleTimeUs) {
        lastIntervalUs = sampleTimeUs - lastSampleTimeUs
      }

      lastSampleTimeUs = sampleTimeUs
      hasSample = true

      while (targetTimeUs(targetIndex) <= sampleTimeUs) {
        pending.add(targetTimeUs(targetIndex))
        targetIndex += 1
      }
    }

    fun finish() {
      if (!hasSample) {
        return
      }

      val intervalUs = if (lastIntervalUs > 0L) lastIntervalUs else 1_000_000L / fps
      val endTimeUs = lastSampleTimeUs + intervalUs

      while (targetTimeUs(targetIndex) < endTimeUs) {
        pending.add(targetTimeUs(targetIndex))
        targetIndex += 1
      }
    }

    fun drainPending(): List<Long> {
      if (pending.isEmpty()) {
        return emptyList()
      }

      val drained = ArrayList<Long>(pending)

      pending.clear()

      return drained
    }

    fun targetTimeUs(index: Long): Long = index * 1_000_000L / fps
  }

  fun build(sampleTimesUs: List<Long>, fps: Int): List<Long> {
    val builder = Builder(fps)
    val result = ArrayList<Long>()

    for (sampleTimeUs in sampleTimesUs) {
      builder.push(sampleTimeUs)
      result.addAll(builder.drainPending())
    }

    builder.finish()
    result.addAll(builder.drainPending())

    return result
  }
}
