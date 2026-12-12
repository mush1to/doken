import Foundation

final class DokenExportTarget {
  let directoryURL: URL
  let stem: String
  private(set) var attempt: Int
  private(set) var fileURL: URL
  private var claimURL: URL

  private init(directoryURL: URL, stem: String, attempt: Int, claimURL: URL) {
    self.directoryURL = directoryURL
    self.stem = stem
    self.attempt = attempt
    self.claimURL = claimURL
    self.fileURL = directoryURL.appendingPathComponent(
      DokenExportNames.fileName(stem: stem, attempt: attempt)
    )
  }

  var path: String {
    fileURL.path
  }

  var partURL: URL {
    directoryURL.appendingPathComponent(
      DokenExportNames.partName(stem: stem, attempt: attempt)
    )
  }

  static func reserve(outputPath: String, fileManager: FileManager = .default) -> DokenExportTarget? {
    let requestedURL = URL(fileURLWithPath: outputPath)
    let directoryURL = requestedURL.deletingLastPathComponent()

    if fileManager.fileExists(atPath: directoryURL.path) == false {
      do {
        try fileManager.createDirectory(at: directoryURL, withIntermediateDirectories: true)
      } catch {
        return nil
      }
    }

    var isDirectory: ObjCBool = false

    guard fileManager.fileExists(atPath: directoryURL.path, isDirectory: &isDirectory), isDirectory.boolValue else {
      return nil
    }

    let stem = DokenExportNames.stem(of: outputPath)

    for attempt in 1...DokenExportNames.maxAttempts {
      let fileName = DokenExportNames.fileName(stem: stem, attempt: attempt)
      let fileURL = directoryURL.appendingPathComponent(fileName)

      if fileManager.fileExists(atPath: fileURL.path) {
        continue
      }

      let claimURL = directoryURL.appendingPathComponent(
        DokenExportNames.claimName(stem: stem, attempt: attempt)
      )

      guard claimURL.withUnsafeFileSystemRepresentation({ path in
        guard let path else {
          return false
        }

        let descriptor = open(path, O_CREAT | O_EXCL | O_WRONLY, 0o644)

        if descriptor < 0 {
          return false
        }

        close(descriptor)

        return true
      }) else {
        continue
      }

      if fileManager.fileExists(atPath: fileURL.path) {
        try? fileManager.removeItem(at: claimURL)
        continue
      }

      return DokenExportTarget(
        directoryURL: directoryURL,
        stem: stem,
        attempt: attempt,
        claimURL: claimURL
      )
    }

    return nil
  }

  func commit(from sourceURL: URL, fileManager: FileManager = .default) -> Bool {
    guard fileManager.fileExists(atPath: sourceURL.path) else {
      return false
    }

    var index = attempt

    while index <= DokenExportNames.maxAttempts {
      let candidateURL = directoryURL.appendingPathComponent(
        DokenExportNames.fileName(stem: stem, attempt: index)
      )

      if publish(sourceURL: sourceURL, to: candidateURL) {
        fileURL = candidateURL
        deleteClaim(fileManager: fileManager)
        return true
      }

      if fileManager.fileExists(atPath: candidateURL.path) == false {
        return false
      }

      guard let next = hold(from: index + 1, fileManager: fileManager) else {
        return false
      }

      index = next
      attempt = next
    }

    return false
  }

  func release(fileManager: FileManager = .default) {
    deleteClaim(fileManager: fileManager)
  }

  private func hold(from: Int, fileManager: FileManager) -> Int? {
    deleteClaim(fileManager: fileManager)

    for index in from...DokenExportNames.maxAttempts {
      let claimURL = directoryURL.appendingPathComponent(
        DokenExportNames.claimName(stem: stem, attempt: index)
      )

      let created = claimURL.withUnsafeFileSystemRepresentation { path -> Bool in
        guard let path else {
          return false
        }

        let descriptor = open(path, O_CREAT | O_EXCL | O_WRONLY, 0o644)

        if descriptor < 0 {
          return false
        }

        close(descriptor)

        return true
      }

      if created {
        self.claimURL = claimURL
        return index
      }
    }

    return nil
  }

  private func deleteClaim(fileManager: FileManager) {
    if fileManager.fileExists(atPath: claimURL.path) {
      try? fileManager.removeItem(at: claimURL)
    }
  }

  private func publish(sourceURL: URL, to candidateURL: URL) -> Bool {
    let linked = sourceURL.withUnsafeFileSystemRepresentation { sourcePath -> Bool in
      guard let sourcePath else {
        return false
      }

      return candidateURL.withUnsafeFileSystemRepresentation { destinationPath -> Bool in
        guard let destinationPath else {
          return false
        }

        return link(sourcePath, destinationPath) == 0
      }
    }

    if linked {
      try? FileManager.default.removeItem(at: sourceURL)
      return true
    }

    if errno == EEXIST {
      return false
    }

    if FileManager.default.fileExists(atPath: candidateURL.path) {
      return false
    }

    do {
      try FileManager.default.moveItem(at: sourceURL, to: candidateURL)
      return true
    } catch {
      return false
    }
  }
}
