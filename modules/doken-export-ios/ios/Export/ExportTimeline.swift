import AVFoundation
import Foundation

struct DokenExportClipPlan {
  let clip: DokenExportClip
  let asset: AVURLAsset
  let videoTrack: AVAssetTrack
  let durationSeconds: Double
  let frameCount: Int
  let startFrame: Int
  let startSeconds: Double
  let naturalSize: CGSize
  let preferredTransform: CGAffineTransform
  let displaySize: CGSize
  let hasAudio: Bool
}

enum DokenExportTimeline {
  static func build(request: DokenExportRequest) -> [DokenExportClipPlan]? {
    var plans: [DokenExportClipPlan] = []
    var startFrame = 0
    var startSeconds = 0.0

    for clip in request.clips {
      if FileManager.default.fileExists(atPath: clip.path) == false {
        return nil
      }

      let asset = AVURLAsset(url: URL(fileURLWithPath: clip.path))

      guard let track = asset.tracks(withMediaType: .video).first else {
        return nil
      }

      let trackDuration = CMTimeGetSeconds(track.timeRange.duration)
      let assetDuration = CMTimeGetSeconds(asset.duration)
      let duration = trackDuration.isFinite && trackDuration > 0 ? trackDuration : assetDuration

      guard duration.isFinite, duration > 0 else {
        return nil
      }

      let frames = max(1, Int((duration * Double(request.fps)).rounded()))
      let naturalSize = track.naturalSize
      let transformed = CGRect(origin: .zero, size: naturalSize).applying(track.preferredTransform)
      let displaySize = CGSize(width: abs(transformed.width), height: abs(transformed.height))
      let hasAudio = asset.tracks(withMediaType: .audio).isEmpty == false

      plans.append(
        DokenExportClipPlan(
          clip: clip,
          asset: asset,
          videoTrack: track,
          durationSeconds: duration,
          frameCount: frames,
          startFrame: startFrame,
          startSeconds: startSeconds,
          naturalSize: naturalSize,
          preferredTransform: track.preferredTransform,
          displaySize: displaySize,
          hasAudio: hasAudio
        )
      )

      startFrame += frames
      startSeconds += duration
    }

    return plans.isEmpty ? nil : plans
  }

  static func totalFrames(plans: [DokenExportClipPlan]) -> Int {
    guard let last = plans.last else {
      return 0
    }

    return last.startFrame + last.frameCount
  }
}
