import AVFoundation
import Foundation

struct DokenExportClipPlan {
  let clip: DokenExportClip
  let asset: AVURLAsset
  let videoTrack: AVAssetTrack
  let frameCount: Int
  let startFrame: Int
  let naturalSize: CGSize
  let preferredTransform: CGAffineTransform
  let displaySize: CGSize
  let hasAudio: Bool
}

enum DokenExportTimeline {
  static func build(request: DokenExportRequest) -> [DokenExportClipPlan]? {
    var plans: [DokenExportClipPlan] = []
    var startFrame = 0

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
      let displayWidth = abs(transformed.width)
      let displayHeight = abs(transformed.height)

      guard naturalSize.width.isFinite, naturalSize.height.isFinite,
            naturalSize.width > 0, naturalSize.height > 0,
            displayWidth.isFinite, displayHeight.isFinite,
            displayWidth > 0, displayHeight > 0
      else {
        return nil
      }

      let displaySize = CGSize(width: displayWidth, height: displayHeight)
      let hasAudio = asset.tracks(withMediaType: .audio).isEmpty == false

      plans.append(
        DokenExportClipPlan(
          clip: clip,
          asset: asset,
          videoTrack: track,
          frameCount: frames,
          startFrame: startFrame,
          naturalSize: naturalSize,
          preferredTransform: track.preferredTransform,
          displaySize: displaySize,
          hasAudio: hasAudio
        )
      )

      startFrame += frames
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
