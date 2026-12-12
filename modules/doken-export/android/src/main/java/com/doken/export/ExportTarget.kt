package com.doken.export

import android.os.Build
import java.io.File
import java.nio.file.FileAlreadyExistsException
import java.nio.file.Files

internal object ExportNames {
  const val MP4_SUFFIX = ".mp4"

  const val PART_SUFFIX = ".part"

  const val CLAIM_SUFFIX = ".claim"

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

  fun claimNameFor(stem: String, attempt: Int): String = fileNameFor(stem, attempt) + CLAIM_SUFFIX
}

internal class ExportTarget private constructor(
    private val directory: File,
    private val stem: String,
    private val apiLevel: Int,
    initialAttempt: Int,
    val part: File,
    private var claim: File,
) {
  var attempt: Int = initialAttempt
    private set

  var file: File = File(directory, ExportNames.fileNameFor(stem, initialAttempt))
    private set

  val path: String
    get() = file.absolutePath

  val partPath: String
    get() = part.absolutePath

  fun commit(): Boolean {
    if (!part.exists()) {
      return false
    }

    var index = attempt

    while (index <= ExportNames.MAX_ATTEMPTS) {
      val candidate = File(directory, ExportNames.fileNameFor(stem, index))

      if (publish(part, candidate)) {
        file = candidate
        deleteClaim()

        return true
      }

      if (!candidate.exists()) {
        return false
      }

      index = hold(index + 1) ?: return false
      attempt = index
    }

    return false
  }

  fun release() {
    if (part.exists()) {
      part.delete()
    }

    deleteClaim()
  }

  private fun hold(from: Int): Int? {
    deleteClaim()

    for (index in from..ExportNames.MAX_ATTEMPTS) {
      val candidate = File(directory, ExportNames.claimNameFor(stem, index))

      if (candidate.createNewFile()) {
        claim = candidate

        return index
      }
    }

    return null
  }

  private fun deleteClaim() {
    if (claim.exists()) {
      claim.delete()
    }
  }

  private fun publish(source: File, destination: File): Boolean =
      if (apiLevel < Build.VERSION_CODES.O) {
        !destination.exists() && source.renameTo(destination)
      } else {
        LinkPublisher.publish(source, destination)
      }

  companion object {
    fun reserve(requestedPath: String, apiLevel: Int = Build.VERSION.SDK_INT): ExportTarget? {
      val requested = File(requestedPath)
      val directory = requested.parentFile ?: return null

      if (!directory.isDirectory && !directory.mkdirs()) {
        return null
      }

      val stem = ExportNames.stemOf(requestedPath)

      for (attempt in 1..ExportNames.MAX_ATTEMPTS) {
        if (File(directory, ExportNames.fileNameFor(stem, attempt)).exists()) {
          continue
        }

        val claim = File(directory, ExportNames.claimNameFor(stem, attempt))

        if (!claim.createNewFile()) {
          continue
        }

        if (File(directory, ExportNames.fileNameFor(stem, attempt)).exists()) {
          claim.delete()

          continue
        }

        return ExportTarget(
            directory = directory,
            stem = stem,
            apiLevel = apiLevel,
            initialAttempt = attempt,
            part = File(directory, ExportNames.fileNameFor(stem, attempt) + ExportNames.PART_SUFFIX),
            claim = claim,
        )
      }

      return null
    }

    fun intermediatePathFor(requestedPath: String): String {
      val parent = File(requestedPath).parentFile
      val name = ExportNames.stemOf(requestedPath) + ExportNames.INTERMEDIATE_SUFFIX

      return if (parent == null) name else File(parent, name).path
    }
  }
}

private object LinkPublisher {

  fun publish(source: File, destination: File): Boolean =
      try {
        Files.createLink(destination.toPath(), source.toPath())
        source.delete()

        true
      } catch (exists: FileAlreadyExistsException) {
        false
      } catch (error: Exception) {
        moveInto(source, destination)
      }

  private fun moveInto(source: File, destination: File): Boolean =
      if (destination.exists()) {
        false
      } else {
        try {
          Files.move(source.toPath(), destination.toPath())

          true
        } catch (error: Exception) {
          false
        }
      }
}
