import Foundation

enum DokenExportNames {
  static let mp4Suffix = ".mp4"
  static let partSuffix = ".part"
  static let claimSuffix = ".claim"
  static let maxAttempts = 1000

  static func stem(of path: String) -> String {
    let name = (path as NSString).lastPathComponent

    if name.lowercased().hasSuffix(mp4Suffix) {
      return String(name.dropLast(mp4Suffix.count))
    }

    return name
  }

  static func fileName(stem: String, attempt: Int) -> String {
    "\(stem)-\(attempt)\(mp4Suffix)"
  }

  static func claimName(stem: String, attempt: Int) -> String {
    fileName(stem: stem, attempt: attempt) + claimSuffix
  }

  static func partName(stem: String, attempt: Int) -> String {
    fileName(stem: stem, attempt: attempt) + partSuffix
  }
}
