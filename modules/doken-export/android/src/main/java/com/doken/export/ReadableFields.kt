package com.doken.export

import com.facebook.react.bridge.ReadableMap

internal object ReadableFields {
  fun string(map: ReadableMap, key: String): String? {
    if (!map.hasKey(key) || map.isNull(key)) {
      return null
    }

    return map.getString(key)
  }

  fun int(map: ReadableMap, key: String): Int {
    if (!map.hasKey(key) || map.isNull(key)) {
      return 0
    }

    return Math.round(map.getDouble(key)).toInt()
  }

  fun double(map: ReadableMap, key: String): Double {
    if (!map.hasKey(key) || map.isNull(key)) {
      return 0.0
    }

    return map.getDouble(key)
  }

  fun flag(map: ReadableMap, key: String): Boolean =
      map.hasKey(key) && !map.isNull(key) && map.getBoolean(key)
}
