import Foundation

struct DokenExportClip {
  let path: String
  let timeLabel: String
  let comment: String
  let isMuted: Bool
}

struct DokenExportLayout {
  let baseWidth: Double
  let baseHeight: Double
  let compactMaxFontSize: Double
  let compactWidth: Double
  let compactHeight: Double
  let shadowOffset: Double
  let shadowRadius: Double
  let lineHeightRatio: Double
}

struct DokenExportOverlay {
  let timeFont: String
  let timeFontSize: Double
  let commentFont: String
  let commentFontSize: Double
  let textGap: Double
  let layout: DokenExportLayout
}

struct DokenExportRequest {
  let jobId: String
  let outputPath: String
  let width: Int
  let height: Int
  let fps: Int
  let clips: [DokenExportClip]
  let overlay: DokenExportOverlay

  static let fallbackFont = "FORMUDPGothic-Regular"

  static func parse(_ value: [String: Any]) -> DokenExportRequest? {
    guard let jobId = readString(value, "jobId"), jobId.isEmpty == false else {
      return nil
    }

    guard let outputPath = readString(value, "outputPath"), outputPath.isEmpty == false else {
      return nil
    }

    guard let width = readInt(value, "width"), width > 0 else {
      return nil
    }

    guard let height = readInt(value, "height"), height > 0 else {
      return nil
    }

    guard let fps = readPositiveInt32(value, "fps") else {
      return nil
    }

    guard let clips = parseClips(value["clips"]), clips.isEmpty == false else {
      return nil
    }

    guard let overlay = parseOverlay(value["overlay"]) else {
      return nil
    }

    return DokenExportRequest(
      jobId: jobId,
      outputPath: outputPath,
      width: width,
      height: height,
      fps: fps,
      clips: clips,
      overlay: overlay
    )
  }

  private static func parseClips(_ value: Any?) -> [DokenExportClip]? {
    guard let entries = value as? [Any] else {
      return nil
    }

    var clips: [DokenExportClip] = []

    for entry in entries {
      guard let clip = entry as? [String: Any] else {
        return nil
      }

      guard let path = readString(clip, "path"), path.isEmpty == false else {
        return nil
      }

      guard let timeLabel = readString(clip, "timeLabel") else {
        return nil
      }

      clips.append(
        DokenExportClip(
          path: path,
          timeLabel: timeLabel,
          comment: readString(clip, "comment") ?? "",
          isMuted: readBool(clip, "isMuted")
        )
      )
    }

    return clips
  }

  private static func parseOverlay(_ value: Any?) -> DokenExportOverlay? {
    guard let overlay = value as? [String: Any] else {
      return nil
    }

    guard let timeFontSize = readDouble(overlay, "timeFontSize"), timeFontSize > 0 else {
      return nil
    }

    guard let commentFontSize = readDouble(overlay, "commentFontSize"), commentFontSize > 0 else {
      return nil
    }

    guard let textGap = readDouble(overlay, "textGap"), textGap >= 0 else {
      return nil
    }

    guard let layout = parseLayout(overlay["layout"]) else {
      return nil
    }

    return DokenExportOverlay(
      timeFont: readString(overlay, "timeFont") ?? fallbackFont,
      timeFontSize: timeFontSize,
      commentFont: readString(overlay, "commentFont") ?? fallbackFont,
      commentFontSize: commentFontSize,
      textGap: textGap,
      layout: layout
    )
  }

  private static func parseLayout(_ value: Any?) -> DokenExportLayout? {
    guard let layout = value as? [String: Any] else {
      return nil
    }

    guard let baseWidth = readDouble(layout, "baseWidth"), baseWidth > 0 else {
      return nil
    }

    guard let baseHeight = readDouble(layout, "baseHeight"), baseHeight > 0 else {
      return nil
    }

    guard let compactMaxFontSize = readDouble(layout, "compactMaxFontSize"), compactMaxFontSize > 0 else {
      return nil
    }

    guard let compactWidth = readDouble(layout, "compactWidth"), compactWidth > 0 else {
      return nil
    }

    guard let compactHeight = readDouble(layout, "compactHeight"), compactHeight > 0 else {
      return nil
    }

    guard let shadowOffset = readDouble(layout, "shadowOffset"), shadowOffset >= 0 else {
      return nil
    }

    guard let shadowRadius = readDouble(layout, "shadowRadius"), shadowRadius >= 0 else {
      return nil
    }

    guard let lineHeightRatio = readDouble(layout, "lineHeightRatio"), lineHeightRatio > 0 else {
      return nil
    }

    return DokenExportLayout(
      baseWidth: baseWidth,
      baseHeight: baseHeight,
      compactMaxFontSize: compactMaxFontSize,
      compactWidth: compactWidth,
      compactHeight: compactHeight,
      shadowOffset: shadowOffset,
      shadowRadius: shadowRadius,
      lineHeightRatio: lineHeightRatio
    )
  }
}

struct DokenExportOutcome {
  let jobId: String
  let ok: Bool
  let reason: String
  let outputPath: String
  let width: Int
  let height: Int
  let fps: Int
  let frameCount: Int
  let resolutionFallback: String
  let encoderFallback: String

  var dictionary: [String: Any] {
    [
      "jobId": jobId,
      "ok": ok,
      "reason": reason,
      "outputPath": outputPath,
      "width": width,
      "height": height,
      "fps": fps,
      "frameCount": frameCount,
      "resolutionFallback": resolutionFallback,
      "encoderFallback": encoderFallback,
    ]
  }

  static func failure(jobId: String, reason: String, request: DokenExportRequest?) -> DokenExportOutcome {
    DokenExportOutcome(
      jobId: jobId,
      ok: false,
      reason: reason,
      outputPath: "",
      width: request?.width ?? 0,
      height: request?.height ?? 0,
      fps: request?.fps ?? 0,
      frameCount: 0,
      resolutionFallback: "",
      encoderFallback: ""
    )
  }
}

enum DokenExportCodes {
  static let invalidRequest = "doken-export-invalid-request"
  static let busy = "doken-export-busy"
}

enum DokenExportReasons {
  static let clipUnavailable = "clip-unavailable"
  static let invalidFormat = "invalid-format"
  static let cancelled = "cancelled"
  static let outputUnavailable = "output-unavailable"
  static let outputCommitFailed = "output-commit-failed"
  static let startFailed = "start-failed:"
  static let exportError = "export-error:"
  static let encodeEmpty = "encode-output-empty"
  static let cfrFailed = "cfr-verification-failed:"
}

protocol DokenExportKeeper: AnyObject {
  var hasActiveTask: Bool { get }
  func update(percent: Int)
  func finish(success: Bool)
}

func readString(_ value: [String: Any], _ key: String) -> String? {
  value[key] as? String
}

func readDouble(_ value: [String: Any], _ key: String) -> Double? {
  guard let number = value[key] as? NSNumber else {
    return nil
  }

  let double = number.doubleValue

  return double.isFinite ? double : nil
}

func readInt(_ value: [String: Any], _ key: String) -> Int? {
  guard let double = readDouble(value, key) else {
    return nil
  }

  return Int(double.rounded())
}

func readPositiveInt32(_ value: [String: Any], _ key: String) -> Int? {
  guard let double = readDouble(value, key) else {
    return nil
  }

  let rounded = double.rounded()

  guard rounded >= 1, rounded <= Double(Int32.max) else {
    return nil
  }

  return Int(rounded)
}

func readBool(_ value: [String: Any], _ key: String) -> Bool {
  guard let number = value[key] as? NSNumber else {
    return false
  }

  return number.boolValue
}
