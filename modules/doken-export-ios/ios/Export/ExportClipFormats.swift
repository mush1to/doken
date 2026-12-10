import AVFoundation
import Foundation

enum DokenExportClipFormats {
  static let fpsSourceCapture = "capture-frame-rate"
  static let fpsSourcePts = "pts"
  static let fpsSourceNone = "unavailable"
  static let ptsSampleLimit = 120

  static func readMany(paths: [String]) -> [[String: Any]] {
    paths.map { path in
      read(path: path)
    }
  }

  static func read(path: String) -> [String: Any] {
    if path.isEmpty {
      return unavailable()
    }

    let asset = AVURLAsset(url: URL(fileURLWithPath: path))

    guard let track = asset.tracks(withMediaType: .video).first else {
      return unavailable()
    }

    let width = Int(track.naturalSize.width.rounded())
    let height = Int(track.naturalSize.height.rounded())
    let captureFrameRate = Double(track.nominalFrameRate)

    if captureFrameRate.isFinite, captureFrameRate > 0 {
      return result(width: width, height: height, fps: captureFrameRate, source: fpsSourceCapture)
    }

    let ptsFrameRate = frameRateFromPresentationTimes(asset: asset, track: track)

    if ptsFrameRate.isFinite, ptsFrameRate > 0 {
      return result(width: width, height: height, fps: ptsFrameRate, source: fpsSourcePts)
    }

    return result(width: width, height: height, fps: 0, source: fpsSourceNone)
  }

  static func frameRateFromPresentationTimes(asset: AVAsset, track: AVAssetTrack) -> Double {
    let times = presentationTimesUs(asset: asset, track: track, limit: ptsSampleLimit)

    guard times.count > 1 else {
      return 0
    }

    var deltaSum: Int64 = 0
    var counted: Int64 = 0

    for index in 1..<times.count {
      let delta = times[index] - times[index - 1]

      if delta > 0 {
        deltaSum += delta
        counted += 1
      }
    }

    if counted == 0 || deltaSum <= 0 {
      return 0
    }

    return Double(counted) * 1_000_000 / Double(deltaSum)
  }

  static func presentationTimesUs(asset: AVAsset, track: AVAssetTrack, limit: Int) -> [Int64] {
    guard let reader = try? AVAssetReader(asset: asset) else {
      return []
    }

    let output = AVAssetReaderTrackOutput(track: track, outputSettings: nil)
    output.alwaysCopiesSampleData = false

    guard reader.canAdd(output) else {
      return []
    }

    reader.add(output)

    guard reader.startReading() else {
      return []
    }

    var times: [Int64] = []

    while times.count < limit, let sample = output.copyNextSampleBuffer() {
      let time = CMSampleBufferGetPresentationTimeStamp(sample)

      if time.isValid {
        times.append(Int64((CMTimeGetSeconds(time) * 1_000_000).rounded()))
      }
    }

    reader.cancelReading()

    return times
  }

  private static func result(width: Int, height: Int, fps: Double, source: String) -> [String: Any] {
    [
      "width": max(0, width),
      "height": max(0, height),
      "fps": fps,
      "fpsSource": source,
    ]
  }

  private static func unavailable() -> [String: Any] {
    result(width: 0, height: 0, fps: 0, source: fpsSourceNone)
  }
}
