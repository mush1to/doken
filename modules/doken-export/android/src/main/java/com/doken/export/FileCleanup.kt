package com.doken.export

import java.io.File

internal fun deleteQuietly(file: File) {
  if (file.exists()) {
    file.delete()
  }
}

internal fun deleteQuietly(path: String) {
  deleteQuietly(File(path))
}
