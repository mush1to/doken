package com.doken.export

import com.facebook.react.bridge.ReadableArray
import com.facebook.react.bridge.ReadableMap

internal object ExportClipParser {

  fun parse(clips: ReadableArray?): List<ExportJob.Clip>? {
    if (clips == null || clips.size() == 0) {
      return null
    }

    val parsed = ArrayList<ExportJob.Clip>(clips.size())

    for (index in 0 until clips.size()) {
      val clip = clips.getMap(index) ?: return null
      val path = readString(clip, "path") ?: return null
      val timeLabel = readString(clip, "timeLabel") ?: return null
      val comment = readString(clip, "comment") ?: ""

      parsed.add(
          ExportJob.Clip(
              path = path,
              timeLabel = timeLabel,
              comment = comment,
              isMuted = readFlag(clip, "isMuted"),
          ),
      )
    }

    return parsed
  }

  private fun readString(map: ReadableMap, key: String): String? {
    if (!map.hasKey(key) || map.isNull(key)) {
      return null
    }

    return map.getString(key)
  }

  private fun readFlag(map: ReadableMap, key: String): Boolean =
      map.hasKey(key) && !map.isNull(key) && map.getBoolean(key)
}
