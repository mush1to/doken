package com.doken.export

import com.facebook.react.bridge.ReadableArray

internal object ExportClipParser {

  fun parse(clips: ReadableArray?): List<ExportJob.Clip>? {
    if (clips == null || clips.size() == 0) {
      return null
    }

    val parsed = ArrayList<ExportJob.Clip>(clips.size())

    for (index in 0 until clips.size()) {
      val clip = clips.getMap(index) ?: return null
      val path = ReadableFields.string(clip, "path") ?: return null
      val timeLabel = ReadableFields.string(clip, "timeLabel") ?: return null
      val comment = ReadableFields.string(clip, "comment") ?: ""

      parsed.add(
          ExportJob.Clip(
              path = path,
              timeLabel = timeLabel,
              comment = comment,
              isMuted = ReadableFields.flag(clip, "isMuted"),
          ),
      )
    }

    return parsed
  }
}
