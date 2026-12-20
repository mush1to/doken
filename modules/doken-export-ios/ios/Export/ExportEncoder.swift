import AVFoundation
import CoreMedia
import CoreVideo
import Foundation

struct DokenExportEncodeResult {
  let frameCount: Int
}

enum DokenExportEncodeError: Error {
  case start(String)
  case encoding(String)
  case cancelled
}

private final class DokenExportFailureBox {
  private let lock = NSLock()
  private var failure: Error?

  func record(_ error: Error) {
    lock.lock()
    failure = error
    lock.unlock()
  }

  var error: Error? {
    lock.lock()
    defer {
      lock.unlock()
    }

    return failure
  }
}

enum DokenExportEncoder {
  private enum Codec {
    case hevc
    case h264

    var avCodec: AVVideoCodecType {
      switch self {
      case .hevc:
        return .hevc
      case .h264:
        return .h264
      }
    }
  }

  static func encode(
    request: DokenExportRequest,
    plans: [DokenExportClipPlan],
    width: Int,
    height: Int,
    outputURL: URL,
    progress: (Int, Int) -> Void,
    isCancelled: @escaping () -> Bool
  ) throws -> DokenExportEncodeResult {
    var highestReportedPercent = -1
    var lastError: Error = DokenExportEncodeError.start("codec")

    for codec in [Codec.hevc, Codec.h264] {
      if isCancelled() {
        removeOutputFile(at: outputURL)

        throw DokenExportEncodeError.cancelled
      }

      do {
        return try encode(
          codec: codec,
          request: request,
          plans: plans,
          width: width,
          height: height,
          outputURL: outputURL,
          progress: { percent, clipIndex in
            if percent > highestReportedPercent {
              highestReportedPercent = percent
              progress(percent, clipIndex)
            }
          },
          isCancelled: isCancelled
        )
      } catch {
        removeOutputFile(at: outputURL)
        lastError = error

        if isCancelled() {
          throw error
        }
      }
    }

    throw lastError
  }

  private static func encode(
    codec: Codec,
    request: DokenExportRequest,
    plans: [DokenExportClipPlan],
    width: Int,
    height: Int,
    outputURL: URL,
    progress: (Int, Int) -> Void,
    isCancelled: @escaping () -> Bool
  ) throws -> DokenExportEncodeResult {
    removeOutputFile(at: outputURL)

    let writer: AVAssetWriter

    do {
      writer = try AVAssetWriter(outputURL: outputURL, fileType: .mp4)
    } catch {
      throw DokenExportEncodeError.start("writer")
    }

    let videoInput = AVAssetWriterInput(
      mediaType: .video,
      outputSettings: videoSettings(width: width, height: height, fps: request.fps, codec: codec)
    )
    videoInput.expectsMediaDataInRealTime = false

    guard writer.canAdd(videoInput) else {
      throw DokenExportEncodeError.start("video-input")
    }

    writer.add(videoInput)

    let adaptor = AVAssetWriterInputPixelBufferAdaptor(
      assetWriterInput: videoInput,
      sourcePixelBufferAttributes: [
        kCVPixelBufferPixelFormatTypeKey as String: Int(kCVPixelFormatType_32BGRA),
        kCVPixelBufferWidthKey as String: width,
        kCVPixelBufferHeightKey as String: height,
        kCVPixelBufferIOSurfacePropertiesKey as String: [:],
      ]
    )

    let hasAudio = DokenExportAudio.hasAudio(plans: plans)
    var audioInput: AVAssetWriterInput?

    if hasAudio {
      let input = AVAssetWriterInput(
        mediaType: .audio,
        outputSettings: [
          AVFormatIDKey: kAudioFormatMPEG4AAC,
          AVSampleRateKey: 48000,
          AVNumberOfChannelsKey: 2,
          AVEncoderBitRateKey: 128000,
        ]
      )
      input.expectsMediaDataInRealTime = false

      guard writer.canAdd(input) else {
        throw DokenExportEncodeError.start("audio-input")
      }

      writer.add(input)
      audioInput = input
    }

    guard writer.startWriting() else {
      throw DokenExportEncodeError.start("start-writing:\(writer.error?.localizedDescription ?? "")")
    }

    writer.startSession(atSourceTime: .zero)

    let audioGroup = DispatchGroup()
    let audioFailure = DokenExportFailureBox()

    if let audioInput {
      audioGroup.enter()

      DispatchQueue.global(qos: .userInitiated).async {
        defer {
          audioGroup.leave()
        }

        do {
          try DokenExportAudio.write(
            plans: plans,
            input: audioInput,
            fps: request.fps,
            isCancelled: { isCancelled() || writer.status != .writing }
          )

          audioInput.markAsFinished()
        } catch {
          audioFailure.record(error)
        }
      }
    }

    do {
      try writeVideo(
        request: request,
        plans: plans,
        width: width,
        height: height,
        videoInput: videoInput,
        adaptor: adaptor,
        writer: writer,
        progress: progress,
        isCancelled: isCancelled,
        audioFailure: audioFailure
      )
    } catch {
      if writer.status == .writing {
        writer.cancelWriting()
      }

      audioGroup.wait()

      throw error
    }

    audioGroup.wait()

    if let audioError = audioFailure.error {
      if writer.status == .writing {
        writer.cancelWriting()
      }

      throw audioError
    }

    videoInput.markAsFinished()

    let timescale = CMTimeScale(request.fps)
    writer.endSession(atSourceTime: CMTime(value: CMTimeValue(DokenExportTimeline.totalFrames(plans: plans)), timescale: timescale))

    let semaphore = DispatchSemaphore(value: 0)
    writer.finishWriting {
      semaphore.signal()
    }
    semaphore.wait()

    guard writer.status == .completed else {
      throw DokenExportEncodeError.encoding("finish:\(writer.error?.localizedDescription ?? "")")
    }

    return DokenExportEncodeResult(frameCount: DokenExportTimeline.totalFrames(plans: plans))
  }

  private static func writeVideo(
    request: DokenExportRequest,
    plans: [DokenExportClipPlan],
    width: Int,
    height: Int,
    videoInput: AVAssetWriterInput,
    adaptor: AVAssetWriterInputPixelBufferAdaptor,
    writer: AVAssetWriter,
    progress: (Int, Int) -> Void,
    isCancelled: () -> Bool,
    audioFailure: DokenExportFailureBox
  ) throws {
    let timescale = CMTimeScale(request.fps)
    let totalFrames = max(1, DokenExportTimeline.totalFrames(plans: plans))
    var writtenFrames = 0
    var lastPercent = -1

    for (clipIndex, plan) in plans.enumerated() {
      if isCancelled() {
        throw DokenExportEncodeError.cancelled
      }

      if let audioError = audioFailure.error {
        writer.cancelWriting()

        throw audioError
      }

      let overlay = autoreleasepool {
        DokenExportTextOverlay.image(
          timeLabel: plan.clip.timeLabel,
          comment: plan.clip.comment,
          overlay: request.overlay,
          canvasWidth: width,
          canvasHeight: height
        )
      }

      let reader: AVAssetReader
      let output: AVAssetReaderTrackOutput

      do {
        reader = try AVAssetReader(asset: plan.asset)
      } catch {
        throw DokenExportEncodeError.encoding("reader")
      }

      output = AVAssetReaderTrackOutput(
        track: plan.videoTrack,
        outputSettings: [
          kCVPixelBufferPixelFormatTypeKey as String: Int(kCVPixelFormatType_32BGRA),
        ]
      )
      output.alwaysCopiesSampleData = false

      guard reader.canAdd(output) else {
        throw DokenExportEncodeError.encoding("video-output")
      }

      reader.add(output)

      guard reader.startReading() else {
        throw DokenExportEncodeError.encoding("video-start:\(reader.error?.localizedDescription ?? "")")
      }

      var currentBuffer: CVPixelBuffer?
      var currentTime = CMTime.invalid

      for index in 0..<plan.frameCount {
        if isCancelled() {
          reader.cancelReading()
          throw DokenExportEncodeError.cancelled
        }

        let target = CMTimeAdd(
          plan.videoTrack.timeRange.start,
          CMTime(value: CMTimeValue(index), timescale: timescale)
        )

        while currentTime.isValid == false || CMTimeCompare(currentTime, target) < 0 {
          guard let sample = output.copyNextSampleBuffer() else {
            if reader.status == .failed {
              reader.cancelReading()
              throw DokenExportEncodeError.encoding(
                "video-read:\(reader.error?.localizedDescription ?? "")"
              )
            }

            break
          }

          if let buffer = CMSampleBufferGetImageBuffer(sample) {
            currentBuffer = buffer
            currentTime = CMSampleBufferGetPresentationTimeStamp(sample)
          }
        }

        guard let source = currentBuffer else {
          reader.cancelReading()
          throw DokenExportEncodeError.encoding("frame-missing")
        }

        guard let pool = adaptor.pixelBufferPool else {
          reader.cancelReading()
          throw DokenExportEncodeError.encoding("pixel-pool")
        }

        var destination: CVPixelBuffer?

        guard CVPixelBufferPoolCreatePixelBuffer(nil, pool, &destination) == kCVReturnSuccess,
              let destination
        else {
          reader.cancelReading()
          throw DokenExportEncodeError.encoding("pixel-buffer")
        }

        let drawn = autoreleasepool {
          DokenExportRenderer.draw(
            source: source,
            plan: plan,
            overlay: overlay,
            into: destination,
            canvasWidth: width,
            canvasHeight: height
          )
        }

        guard drawn else {
          reader.cancelReading()
          throw DokenExportEncodeError.encoding("draw")
        }

        if let audioError = audioFailure.error {
          reader.cancelReading()
          writer.cancelWriting()

          throw audioError
        }

        guard waitUntilReady(videoInput, writer: writer, audioFailure: audioFailure) else {
          reader.cancelReading()

          if let audioError = audioFailure.error {
            writer.cancelWriting()

            throw audioError
          }

          throw DokenExportEncodeError.encoding(
            "input-stall:\(writer.error?.localizedDescription ?? "")"
          )
        }

        let outputTime = CMTime(value: CMTimeValue(plan.startFrame + index), timescale: timescale)

        guard adaptor.append(destination, withPresentationTime: outputTime) else {
          reader.cancelReading()
          throw DokenExportEncodeError.encoding("append:\(writer.error?.localizedDescription ?? "")")
        }

        writtenFrames += 1

        let percent = Int((Double(writtenFrames) / Double(totalFrames)) * 90.0)

        if percent != lastPercent {
          lastPercent = percent
          progress(percent, clipIndex)
        }
      }

      reader.cancelReading()
    }
  }

  private static func videoSettings(width: Int, height: Int, fps: Int, codec: Codec) -> [String: Any] {
    var compression: [String: Any] = [
      AVVideoAverageBitRateKey: bitRate(width: width, height: height, fps: fps),
      AVVideoExpectedSourceFrameRateKey: fps,
      AVVideoMaxKeyFrameIntervalKey: fps * 2,
      AVVideoAllowFrameReorderingKey: false,
    ]

    if codec == .h264 {
      compression[AVVideoProfileLevelKey] = AVVideoProfileLevelH264HighAutoLevel
    }

    return [
      AVVideoCodecKey: codec.avCodec,
      AVVideoWidthKey: width,
      AVVideoHeightKey: height,
      AVVideoCompressionPropertiesKey: compression,
    ]
  }

  private static func removeOutputFile(at outputURL: URL) {
    let fileManager = FileManager.default

    if fileManager.fileExists(atPath: outputURL.path) {
      try? fileManager.removeItem(at: outputURL)
    }
  }

  private static func bitRate(width: Int, height: Int, fps: Int) -> Int {
    let pixels = Double(max(1, width * height * fps))
    let requested = Int(pixels * 0.1)

    return min(40_000_000, max(1_000_000, requested))
  }

  private static func waitUntilReady(
    _ input: AVAssetWriterInput,
    writer: AVAssetWriter,
    audioFailure: DokenExportFailureBox
  ) -> Bool {
    let deadline = Date().addingTimeInterval(30)

    while input.isReadyForMoreMediaData == false {
      if writer.status == .failed || audioFailure.error != nil || Date() > deadline {
        return false
      }

      usleep(1000)
    }

    return true
  }
}
