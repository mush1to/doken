package com.doken.export

import android.os.Build
import java.io.File
import java.io.IOException
import java.nio.file.Files
import java.nio.file.StandardCopyOption

internal object ExportNames {
  const val MP4_SUFFIX = ".mp4"

  const val PART_SUFFIX = ".mp4.part"

  const val INTERMEDIATE_SUFFIX = ".encoded.mp4"

  const val MAX_ATTEMPTS = 1000

  fun stemOf(outputPath: String): String {
    val name = File(outputPath).name

    return if (name.endsWith(MP4_SUFFIX, ignoreCase = true)) {
      name.substring(0, name.length - MP4_SUFFIX.length)
    } else {
      name
    }
  }

  fun fileNameFor(stem: String, attempt: Int): String = "$stem-$attempt$MP4_SUFFIX"
}

internal class ExportTarget private constructor(
    val file: File,
    val attempt: Int,
    private val claimed: Boolean,
) {
  val part: File
    get() = File(file.parentFile, file.name + ExportNames.PART_SUFFIX)

  val path: String
    get() = file.absolutePath

  val partPath: String
    get() = part.absolutePath

  fun commit(): Boolean {
    if (!part.exists()) {
      return false
    }

    return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      moveAtomically()
    } else {
      replaceWithPart()
    }
  }

  private fun moveAtomically(): Boolean =
      try {
        Files.move(
            part.toPath(),
            file.toPath(),
            StandardCopyOption.ATOMIC_MOVE,
            StandardCopyOption.REPLACE_EXISTING,
        )

        true
      } catch (error: IOException) {
        replaceWithPart()
      }

  private fun replaceWithPart(): Boolean {
    if (claimed && file.exists() && !file.delete()) {
      return false
    }

    return part.renameTo(file)
  }

  fun release() {
    if (part.exists()) {
      part.delete()
    }

    if (claimed && file.exists()) {
      file.delete()
    }
  }

  companion object {
    fun reserve(requestedPath: String): ExportTarget? {
      val requested = File(requestedPath)
      val dir = requested.parentFile ?: return null

      if (!dir.isDirectory && !dir.mkdirs()) {
        return null
      }

      val stem = ExportNames.stemOf(requestedPath)

      for (attempt in 1..ExportNames.MAX_ATTEMPTS) {
        val candidate = File(dir, ExportNames.fileNameFor(stem, attempt))

        if (claim(candidate)) {
          return ExportTarget(candidate, attempt, true)
        }
      }

      return null
    }

    fun intermediatePathFor(requestedPath: String): String = requestedPath + ExportNames.INTERMEDIATE_SUFFIX

    fun claim(file: File): Boolean =
        try {
          file.createNewFile()
        } catch (error: RuntimeException) {
          false
        }
  }
}
