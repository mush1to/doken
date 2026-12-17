import AVFoundation
import Foundation

enum DokenExportAudioError: Error {
  case configuration(String)
  case encoding(String)
  case cancelled
}

enum DokenExportAudio {
  static func hasAudio(plans: [DokenExportClipPlan]) -> Bool {
    plans.contains { $0.hasAudio }
  }

  static func write(
    plans: [DokenExportClipPlan],
    input: AVAssetWriterInput,
    fps: Int,
    isCancelled: () -> Bool
  ) throws {
    let composition = AVMutableComposition()

    guard let track = composition.addMutableTrack(
      withMediaType: .audio,
      preferredTrackID: kCMPersistentTrackID_Invalid
    ) else {
      throw DokenExportAudioError.configuration("audio-track")
    }

    var cursor = CMTime.zero
    var volumes: [(Float, CMTime)] = []

    for plan in plans {
      let duration = CMTime(value: CMTimeValue(plan.frameCount), timescale: CMTimeScale(fps))
      let videoStart = plan.videoTrack.timeRange.start
      let videoEnd = CMTimeAdd(videoStart, duration)

      if let source = plan.asset.tracks(withMediaType: .audio).first {
        let audioStart = CMTimeMaximum(videoStart, source.timeRange.start)
        let audioEnd = CMTimeMinimum(
          videoEnd,
          CMTimeAdd(source.timeRange.start, source.timeRange.duration)
        )
        let delay = CMTimeSubtract(audioStart, videoStart)
        let insertDuration = CMTimeSubtract(audioEnd, audioStart)

        if insertDuration > .zero {
          do {
            try track.insertTimeRange(
              CMTimeRange(start: audioStart, duration: insertDuration),
              of: source,
              at: CMTimeAdd(cursor, delay)
            )
          } catch {
            throw DokenExportAudioError.configuration("audio-insert")
          }
        }
      }

      volumes.append((plan.clip.isMuted ? 0 : 1, cursor))
      cursor = cursor + duration
    }

    let mix = AVMutableAudioMix()
    let parameters = AVMutableAudioMixInputParameters(track: track)

    for entry in volumes {
      parameters.setVolume(entry.0, at: entry.1)
    }

    mix.inputParameters = [parameters]

    let reader: AVAssetReader

    do {
      reader = try AVAssetReader(asset: composition)
    } catch {
      throw DokenExportAudioError.configuration("audio-reader")
    }

    let output = AVAssetReaderAudioMixOutput(
      audioTracks: composition.tracks(withMediaType: .audio),
      audioSettings: [
        AVFormatIDKey: kAudioFormatLinearPCM,
        AVSampleRateKey: 48000,
        AVNumberOfChannelsKey: 2,
        AVLinearPCMBitDepthKey: 16,
        AVLinearPCMIsFloatKey: false,
        AVLinearPCMIsBigEndianKey: false,
        AVLinearPCMIsNonInterleaved: false,
      ]
    )
    output.audioMix = mix

    guard reader.canAdd(output) else {
      throw DokenExportAudioError.configuration("audio-output")
    }

    reader.add(output)

    guard reader.startReading() else {
      throw DokenExportAudioError.configuration("audio-start")
    }

    while let sample = output.copyNextSampleBuffer() {
      if isCancelled() {
        reader.cancelReading()
        throw DokenExportAudioError.cancelled
      }

      if waitUntilReady(input, isCancelled: isCancelled) == false {
        reader.cancelReading()

        if isCancelled() {
          throw DokenExportAudioError.cancelled
        }

        throw DokenExportAudioError.encoding("audio-stall")
      }

      if input.append(sample) == false {
        throw DokenExportAudioError.encoding("audio-append")
      }
    }

    if reader.status == .failed {
      throw DokenExportAudioError.encoding("audio-read")
    }
  }

  private static func waitUntilReady(_ input: AVAssetWriterInput, isCancelled: () -> Bool) -> Bool {
    let deadline = Date().addingTimeInterval(30)

    while input.isReadyForMoreMediaData == false {
      if isCancelled() || Date() > deadline {
        return false
      }

      usleep(1000)
    }

    return true
  }
}
