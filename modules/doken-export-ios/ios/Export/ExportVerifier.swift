import AVFoundation
import Foundation

struct DokenExportVerifyResult {
  let ok: Bool
  let reason: String
  let frameCount: Int
}

enum DokenExportVerifier {
  static let missingOutput = "missing-output"
  static let missingVideoTrack = "missing-video-track"
  static let frameCountMismatch = "frame-count-mismatch"
  static let firstFrameOffset = "first-frame-offset"
  static let nonUniformInterval = "non-uniform-interval"
  static let unreadableOutput = "unreadable-output"

  static func verify(url: URL, expectedFrames: Int, fps: Int) -> DokenExportVerifyResult {
    guard FileManager.default.fileExists(atPath: url.path) else {
      return DokenExportVerifyResult(ok: false, reason: missingOutput, frameCount: 0)
    }

    let readURL: URL
    let linkURL: URL?

    if url.pathExtension.lowercased() == "mp4" {
      readURL = url
      linkURL = nil
    } else {
      guard let link = mp4ExtensionLink(for: url) else {
        return DokenExportVerifyResult(ok: false, reason: unreadableOutput, frameCount: 0)
      }

      readURL = link
      linkURL = link
    }

    defer {
      if let linkURL {
        try? FileManager.default.removeItem(at: linkURL)
      }
    }

    let asset = AVURLAsset(url: readURL)

    guard let track = asset.tracks(withMediaType: .video).first else {
      return DokenExportVerifyResult(ok: false, reason: missingVideoTrack, frameCount: 0)
    }

    guard let times = presentationTimesUs(asset: asset, track: track) else {
      return DokenExportVerifyResult(ok: false, reason: unreadableOutput, frameCount: 0)
    }

    guard times.isEmpty == false else {
      return DokenExportVerifyResult(ok: false, reason: missingVideoTrack, frameCount: 0)
    }

    guard times.count == expectedFrames else {
      return DokenExportVerifyResult(
        ok: false,
        reason: "\(frameCountMismatch):\(times.count)/\(expectedFrames)",
        frameCount: times.count
      )
    }

    guard abs(times[0]) <= 500 else {
      return DokenExportVerifyResult(
        ok: false,
        reason: "\(firstFrameOffset):\(times[0])",
        frameCount: times.count
      )
    }

    let expectedInterval = 1_000_000.0 / Double(max(1, fps))
    let tolerance = max(1500.0, min(8000.0, expectedInterval / 50.0))

    for index in 1..<times.count {
      let delta = Double(times[index] - times[index - 1])

      if abs(delta - expectedInterval) >= tolerance {
        return DokenExportVerifyResult(
          ok: false,
          reason: "\(nonUniformInterval):\(Int(delta))/\(Int(expectedInterval))",
          frameCount: times.count
        )
      }
    }

    return DokenExportVerifyResult(ok: true, reason: "", frameCount: times.count)
  }

  private static func mp4ExtensionLink(for url: URL) -> URL? {
    let directory = FileManager.default.temporaryDirectory.appendingPathComponent("doken-verify", isDirectory: true)

    do {
      try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
    } catch {
      return nil
    }

    let linkURL = directory.appendingPathComponent("\(UUID().uuidString).mp4")

    do {
      try FileManager.default.linkItem(at: url, to: linkURL)
    } catch {
      return nil
    }

    return linkURL
  }

  private static func presentationTimesUs(asset: AVAsset, track: AVAssetTrack) -> [Int64]? {
    guard let reader = try? AVAssetReader(asset: asset) else {
      return nil
    }

    let decodeSettings: [String: Any] = [
      kCVPixelBufferPixelFormatTypeKey as String: Int(kCVPixelFormatType_32BGRA),
    ]

    let output = AVAssetReaderTrackOutput(track: track, outputSettings: decodeSettings)
    output.alwaysCopiesSampleData = false

    guard reader.canAdd(output) else {
      return nil
    }

    reader.add(output)

    guard reader.startReading() else {
      return nil
    }

    var times: [Int64] = []

    while let sample = output.copyNextSampleBuffer() {
      let time = CMSampleBufferGetPresentationTimeStamp(sample)

      if time.isValid {
        times.append(Int64((CMTimeGetSeconds(time) * 1_000_000).rounded()))
      }
    }

    let status = reader.status

    reader.cancelReading()

    if status == .failed {
      return nil
    }

    return times
  }
}
