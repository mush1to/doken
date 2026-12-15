import AVFoundation
import Foundation

#if canImport(AudioToolbox)
import AudioToolbox
#endif

private var failures = 0
private var checks = 0

private func note(_ message: String) {
  print(message)
  fflush(stdout)
}

private func check(_ condition: Bool, _ message: String) {
  checks += 1

  if condition {
    print("PASS \(message)")
  } else {
    failures += 1
    print("FAIL \(message)")
  }
}

private func makeDirectory(_ url: URL) throws {
  try FileManager.default.createDirectory(at: url, withIntermediateDirectories: true)
}

private func waitUntilReady(_ input: AVAssetWriterInput, writer: AVAssetWriter) -> Bool {
  let deadline = Date().addingTimeInterval(20)

  while input.isReadyForMoreMediaData == false {
    if writer.status == .failed || Date() > deadline {
      return false
    }

    usleep(1000)
  }

  return true
}

private func fillPixelBuffer(
  _ buffer: CVPixelBuffer,
  top: (UInt8, UInt8, UInt8),
  bottom: (UInt8, UInt8, UInt8)
) {
  CVPixelBufferLockBaseAddress(buffer, [])

  defer {
    CVPixelBufferUnlockBaseAddress(buffer, [])
  }

  guard let base = CVPixelBufferGetBaseAddress(buffer) else {
    return
  }

  let width = CVPixelBufferGetWidth(buffer)
  let height = CVPixelBufferGetHeight(buffer)
  let bytesPerRow = CVPixelBufferGetBytesPerRow(buffer)
  let pixels = base.assumingMemoryBound(to: UInt8.self)

  for y in 0..<height {
    let color = y < height / 2 ? top : bottom
    let row = pixels + y * bytesPerRow

    for x in 0..<width {
      let offset = x * 4
      row[offset] = color.2
      row[offset + 1] = color.1
      row[offset + 2] = color.0
      row[offset + 3] = 255
    }
  }
}

private func makeAudioSampleBuffer(
  frames: Int,
  startFrame: Int64,
  sampleRate: Int32,
  frequency: Double,
  phase: inout Double
) -> CMSampleBuffer? {
  var asbd = AudioStreamBasicDescription(
    mSampleRate: Float64(sampleRate),
    mFormatID: kAudioFormatLinearPCM,
    mFormatFlags: kAudioFormatFlagIsSignedInteger | kAudioFormatFlagIsPacked,
    mBytesPerPacket: 4,
    mFramesPerPacket: 1,
    mBytesPerFrame: 4,
    mChannelsPerFrame: 2,
    mBitsPerChannel: 16,
    mReserved: 0
  )
  var format: CMAudioFormatDescription?

  guard CMAudioFormatDescriptionCreate(
    allocator: kCFAllocatorDefault,
    asbd: &asbd,
    layoutSize: 0,
    layout: nil,
    magicCookieSize: 0,
    magicCookie: nil,
    extensions: nil,
    formatDescriptionOut: &format
  ) == noErr, let format else {
    return nil
  }

  let byteCount = frames * 4
  var blockBuffer: CMBlockBuffer?

  guard CMBlockBufferCreateWithMemoryBlock(
    allocator: kCFAllocatorDefault,
    memoryBlock: nil,
    blockLength: byteCount,
    blockAllocator: kCFAllocatorDefault,
    customBlockSource: nil,
    offsetToData: 0,
    dataLength: byteCount,
    flags: 0,
    blockBufferOut: &blockBuffer
  ) == kCMBlockBufferNoErr, let blockBuffer else {
    return nil
  }

  var samples = [Int16](repeating: 0, count: frames * 2)

  for index in 0..<frames {
    let value = Int16(sin(phase) * 12_000)
    samples[index * 2] = value
    samples[index * 2 + 1] = value
    phase += 2 * Double.pi * frequency / Double(sampleRate)
  }

  let replaced = samples.withUnsafeBytes { raw -> OSStatus in
    guard let address = raw.baseAddress else {
      return -1
    }

    return CMBlockBufferReplaceDataBytes(
      with: address,
      blockBuffer: blockBuffer,
      offsetIntoDestination: 0,
      dataLength: byteCount
    )
  }

  guard replaced == kCMBlockBufferNoErr else {
    return nil
  }

  var timing = CMSampleTimingInfo(
    duration: CMTime(value: 1, timescale: sampleRate),
    presentationTimeStamp: CMTime(value: CMTimeValue(startFrame), timescale: sampleRate),
    decodeTimeStamp: .invalid
  )
  var sampleBuffer: CMSampleBuffer?

  let status = CMSampleBufferCreate(
    allocator: kCFAllocatorDefault,
    dataBuffer: blockBuffer,
    dataReady: true,
    makeDataReadyCallback: nil,
    refcon: nil,
    formatDescription: format,
    sampleCount: frames,
    sampleTimingEntryCount: 1,
    sampleTimingArray: &timing,
    sampleSizeEntryCount: 0,
    sampleSizeArray: nil,
    sampleBufferOut: &sampleBuffer
  )

  return status == noErr ? sampleBuffer : nil
}

private func makeClip(
  url: URL,
  seconds: Double,
  fps: Int,
  width: Int,
  height: Int,
  top: (UInt8, UInt8, UInt8),
  bottom: (UInt8, UInt8, UInt8),
  frequency: Double?
) throws {
  let fileManager = FileManager.default

  if fileManager.fileExists(atPath: url.path) {
    try fileManager.removeItem(at: url)
  }

  let writer = try AVAssetWriter(outputURL: url, fileType: .mp4)
  let frameCount = max(1, Int((seconds * Double(fps)).rounded()))
  let videoInput = AVAssetWriterInput(
    mediaType: .video,
    outputSettings: [
      AVVideoCodecKey: AVVideoCodecType.h264,
      AVVideoWidthKey: width,
      AVVideoHeightKey: height,
      AVVideoCompressionPropertiesKey: [
        AVVideoAverageBitRateKey: width * height * fps,
        AVVideoAllowFrameReorderingKey: false,
        AVVideoProfileLevelKey: AVVideoProfileLevelH264HighAutoLevel,
      ],
    ]
  )
  videoInput.expectsMediaDataInRealTime = false
  let adaptor = AVAssetWriterInputPixelBufferAdaptor(
    assetWriterInput: videoInput,
    sourcePixelBufferAttributes: [
      kCVPixelBufferPixelFormatTypeKey as String: Int(kCVPixelFormatType_32BGRA),
      kCVPixelBufferWidthKey as String: width,
      kCVPixelBufferHeightKey as String: height,
      kCVPixelBufferIOSurfacePropertiesKey as String: [:],
    ]
  )

  writer.add(videoInput)

  var audioInput: AVAssetWriterInput?

  if frequency != nil {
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
    writer.add(input)
    audioInput = input
  }

  guard writer.startWriting() else {
    throw NSError(domain: "smoke", code: 1, userInfo: [NSLocalizedDescriptionKey: "clip startWriting"])
  }

  writer.startSession(atSourceTime: .zero)

  guard let pool = adaptor.pixelBufferPool else {
    throw NSError(domain: "smoke", code: 2, userInfo: [NSLocalizedDescriptionKey: "clip pool"])
  }

  for index in 0..<frameCount {
    var buffer: CVPixelBuffer?

    guard CVPixelBufferPoolCreatePixelBuffer(nil, pool, &buffer) == kCVReturnSuccess, let buffer else {
      throw NSError(domain: "smoke", code: 3, userInfo: [NSLocalizedDescriptionKey: "clip buffer"])
    }

    fillPixelBuffer(buffer, top: top, bottom: bottom)

    guard waitUntilReady(videoInput, writer: writer) else {
      throw NSError(
        domain: "smoke",
        code: 8,
        userInfo: [NSLocalizedDescriptionKey: "clip video stall \(writer.error?.localizedDescription ?? "")"]
      )
    }

    guard adaptor.append(buffer, withPresentationTime: CMTime(value: CMTimeValue(index), timescale: CMTimeScale(fps))) else {
      throw NSError(domain: "smoke", code: 4, userInfo: [NSLocalizedDescriptionKey: "clip append"])
    }
  }

  videoInput.markAsFinished()

  if let audioInput, let frequency {
    let sampleRate: Int32 = 48000
    let chunk = 1024
    let totalFrames = Int((seconds * Double(sampleRate)).rounded())
    var written = 0
    var phase = 0.0

    while written < totalFrames {
      let frames = min(chunk, totalFrames - written)

      guard let sample = makeAudioSampleBuffer(
        frames: frames,
        startFrame: Int64(written),
        sampleRate: sampleRate,
        frequency: frequency,
        phase: &phase
      ) else {
        throw NSError(domain: "smoke", code: 5, userInfo: [NSLocalizedDescriptionKey: "clip audio buffer"])
      }

      guard waitUntilReady(audioInput, writer: writer) else {
        throw NSError(
          domain: "smoke",
          code: 9,
          userInfo: [NSLocalizedDescriptionKey: "clip audio stall \(writer.error?.localizedDescription ?? "")"]
        )
      }

      guard audioInput.append(sample) else {
        throw NSError(domain: "smoke", code: 6, userInfo: [NSLocalizedDescriptionKey: "clip audio append"])
      }

      written += frames
    }

    audioInput.markAsFinished()
  }

  writer.endSession(atSourceTime: CMTime(seconds: seconds, preferredTimescale: 600))

  let semaphore = DispatchSemaphore(value: 0)
  writer.finishWriting {
    semaphore.signal()
  }
  semaphore.wait()

  guard writer.status == .completed else {
    throw NSError(
      domain: "smoke",
      code: 7,
      userInfo: [NSLocalizedDescriptionKey: "clip finish \(writer.error?.localizedDescription ?? "")"]
    )
  }
}

private func decodeFirstFrame(url: URL) -> (CVPixelBuffer, Int, Int)? {
  let asset = AVURLAsset(url: url)

  guard let track = asset.tracks(withMediaType: .video).first,
        let reader = try? AVAssetReader(asset: asset)
  else {
    return nil
  }

  let output = AVAssetReaderTrackOutput(
    track: track,
    outputSettings: [kCVPixelBufferPixelFormatTypeKey as String: Int(kCVPixelFormatType_32BGRA)]
  )

  guard reader.canAdd(output) else {
    return nil
  }

  reader.add(output)

  guard reader.startReading() else {
    return nil
  }

  let sample = output.copyNextSampleBuffer()
  reader.cancelReading()

  guard let sample, let buffer = CMSampleBufferGetImageBuffer(sample) else {
    return nil
  }

  return (buffer, CVPixelBufferGetWidth(buffer), CVPixelBufferGetHeight(buffer))
}

private func pixel(_ buffer: CVPixelBuffer, x: Int, y: Int) -> (Int, Int, Int) {
  CVPixelBufferLockBaseAddress(buffer, .readOnly)

  defer {
    CVPixelBufferUnlockBaseAddress(buffer, .readOnly)
  }

  guard let base = CVPixelBufferGetBaseAddress(buffer) else {
    return (0, 0, 0)
  }

  let bytesPerRow = CVPixelBufferGetBytesPerRow(buffer)
  let row = base.assumingMemoryBound(to: UInt8.self) + y * bytesPerRow + x * 4

  return (Int(row[2]), Int(row[1]), Int(row[0]))
}

private func whitePixels(_ buffer: CVPixelBuffer, xRange: Range<Int>, yRange: Range<Int>) -> Int {
  CVPixelBufferLockBaseAddress(buffer, .readOnly)

  defer {
    CVPixelBufferUnlockBaseAddress(buffer, .readOnly)
  }

  guard let base = CVPixelBufferGetBaseAddress(buffer) else {
    return 0
  }

  let bytesPerRow = CVPixelBufferGetBytesPerRow(buffer)
  let pixels = base.assumingMemoryBound(to: UInt8.self)
  var count = 0

  for y in yRange {
    let row = pixels + y * bytesPerRow

    for x in xRange {
      let offset = x * 4

      if row[offset] > 200, row[offset + 1] > 200, row[offset + 2] > 200 {
        count += 1
      }
    }
  }

  return count
}

private func videoSampleTimes(url: URL) -> [Int64] {
  let asset = AVURLAsset(url: url)

  guard let track = asset.tracks(withMediaType: .video).first,
        let reader = try? AVAssetReader(asset: asset)
  else {
    return []
  }

  let decodeSettings: [String: Any] = [
    kCVPixelBufferPixelFormatTypeKey as String: Int(kCVPixelFormatType_32BGRA),
  ]

  let output = AVAssetReaderTrackOutput(track: track, outputSettings: decodeSettings)
  output.alwaysCopiesSampleData = false

  guard reader.canAdd(output) else {
    return []
  }

  reader.add(output)

  guard reader.startReading() else {
    return []
  }

  var times: [Int64] = []

  while let sample = output.copyNextSampleBuffer() {
    let time = CMSampleBufferGetPresentationTimeStamp(sample)

    if time.isValid {
      times.append(Int64((CMTimeGetSeconds(time) * 1_000_000).rounded()))
    }
  }

  reader.cancelReading()

  return times
}

private func audioPeak(url: URL, startSeconds: Double, endSeconds: Double) -> Int {
  let asset = AVURLAsset(url: url)

  guard let track = asset.tracks(withMediaType: .audio).first,
        let reader = try? AVAssetReader(asset: asset)
  else {
    return -1
  }

  let output = AVAssetReaderTrackOutput(
    track: track,
    outputSettings: [
      AVFormatIDKey: kAudioFormatLinearPCM,
      AVSampleRateKey: 48000,
      AVNumberOfChannelsKey: 2,
      AVLinearPCMBitDepthKey: 16,
      AVLinearPCMIsFloatKey: false,
      AVLinearPCMIsBigEndianKey: false,
      AVLinearPCMIsNonInterleaved: false,
    ]
  )

  guard reader.canAdd(output) else {
    return -1
  }

  reader.add(output)

  guard reader.startReading() else {
    return -1
  }

  var peak = 0

  while let sample = output.copyNextSampleBuffer() {
    let time = CMTimeGetSeconds(CMSampleBufferGetPresentationTimeStamp(sample))

    guard let data = CMSampleBufferGetDataBuffer(sample) else {
      continue
    }

    var length = 0
    var pointer: UnsafeMutablePointer<Int8>?

    guard CMBlockBufferGetDataPointer(
      data,
      atOffset: 0,
      lengthAtOffsetOut: nil,
      totalLengthOut: &length,
      dataPointerOut: &pointer
    ) == kCMBlockBufferNoErr, let pointer else {
      continue
    }

    if time + 0.05 < startSeconds || time > endSeconds {
      continue
    }

    let values = UnsafeRawPointer(pointer).bindMemory(to: Int16.self, capacity: length / 2)

    for index in 0..<(length / 2) {
      let value = abs(Int(values[index]))

      if value > peak {
        peak = value
      }
    }
  }

  reader.cancelReading()

  return peak
}

private func fileNames(in directory: URL) -> [String] {
  let names = (try? FileManager.default.contentsOfDirectory(atPath: directory.path)) ?? []

  return names.sorted()
}

private func leftoverFiles(in directory: URL) -> [String] {
  guard let names = try? FileManager.default.contentsOfDirectory(atPath: directory.path) else {
    return []
  }

  return names.filter { name in
    let lower = name.lowercased()

    return lower.hasSuffix(".part") || lower.hasSuffix(".claim") || lower.hasSuffix(".encoded.mp4")
  }
}

private func makeRequest(
  jobId: String,
  outputPath: String,
  width: Int,
  height: Int,
  fps: Int,
  clips: [[String: Any]]
) -> [String: Any] {
  [
    "jobId": jobId,
    "outputPath": outputPath,
    "width": width,
    "height": height,
    "fps": fps,
    "clips": clips,
    "overlay": [
      "timeFont": "FORMUDPGothic-Regular",
      "timeFontSize": 48,
      "commentFont": "FORMUDPGothic-Regular",
      "commentFontSize": 24,
      "textGap": 12,
      "layout": [
        "baseWidth": 1920,
        "baseHeight": 1080,
        "compactMaxFontSize": 64,
        "compactWidth": 800,
        "compactHeight": 400,
        "shadowOffset": 2,
        "shadowRadius": 4,
        "lineHeightRatio": 1.2,
      ],
    ],
  ]
}

private func runExport(_ request: [String: Any]) -> (outcome: [String: Any], events: [[String: Any]], errorCode: String?) {
  let core = DokenExportCore()
  let semaphore = DispatchSemaphore(value: 0)
  var outcome: [String: Any] = [:]
  var events: [[String: Any]] = []
  var finished = false

  let errorCode = core.startExport(
    request,
    progress: { value in
      events.append(value)
    },
    completion: { value in
      outcome = value
      finished = true
      semaphore.signal()
    }
  )

  if errorCode == nil {
    _ = semaphore.wait(timeout: .now() + 300)
  }

  check(finished, "completion callback fired")

  return (outcome, events, errorCode)
}

@main
enum ExportSmoke {
  static func main() {
  let fileManager = FileManager.default
  let root = fileManager.temporaryDirectory.appendingPathComponent("doken-export-smoke-\(UUID().uuidString)")
  let exports = root.appendingPathComponent("exports", isDirectory: true)

  do {
    try makeDirectory(root)
    try makeDirectory(exports)
  } catch {
    print("FAIL prepare directories: \(error)")
    exit(1)
  }

  defer {
    try? fileManager.removeItem(at: root)
  }

  note("stage: clips")
  let clipA = root.appendingPathComponent("a.mp4")
  let clipB = root.appendingPathComponent("b.mp4")
  let clipC = root.appendingPathComponent("c.mp4")

  do {
    try makeClip(
      url: clipA,
      seconds: 1.0,
      fps: 30,
      width: 640,
      height: 360,
      top: (220, 30, 30),
      bottom: (30, 30, 220),
      frequency: 440
    )
    try makeClip(
      url: clipB,
      seconds: 0.5,
      fps: 30,
      width: 320,
      height: 240,
      top: (30, 200, 30),
      bottom: (30, 200, 30),
      frequency: 880
    )
    try makeClip(
      url: clipC,
      seconds: 15.0,
      fps: 30,
      width: 640,
      height: 360,
      top: (120, 120, 120),
      bottom: (60, 60, 60),
      frequency: nil
    )
  } catch {
    print("FAIL generate clips: \(error)")
    exit(1)
  }

  note("stage: formats")
  let formats = DokenExportCore().readClipFormats([clipA.path, clipB.path, clipC.path, "/missing/file.mp4"])
  check(formats.count == 4, "readClipFormats returns one entry per path")
  check((formats[0]["width"] as? NSNumber)?.intValue == 640, "clip A width")
  check((formats[0]["height"] as? NSNumber)?.intValue == 360, "clip A height")
  check(((formats[0]["fps"] as? NSNumber)?.doubleValue ?? 0) > 29, "clip A fps")
  check((formats[3]["width"] as? NSNumber)?.intValue == 0, "missing clip format is unavailable")

  let clips: [[String: Any]] = [
    [
      "path": clipA.path,
      "timeLabel": "12:34",
      "comment": "テスト\n二行目",
      "isMuted": false,
    ],
    [
      "path": clipB.path,
      "timeLabel": "12:35",
      "comment": "",
      "isMuted": true,
    ],
  ]

  let outputPath = exports.appendingPathComponent("2026-12-11-1.mp4").path
  let request = makeRequest(
    jobId: "smoke-job",
    outputPath: outputPath,
    width: 480,
    height: 270,
    fps: 30,
    clips: clips
  )
  note("stage: export")
  let result = runExport(request)
  let outcome = result.outcome

  check(result.errorCode == nil, "startExport accepted the request")
  check((outcome["ok"] as? NSNumber)?.boolValue == true, "export outcome ok")
  check((outcome["reason"] as? String) == "", "export reason empty")
  check((outcome["frameCount"] as? NSNumber)?.intValue == 45, "export frame count is 45")

  let producedPath = outcome["outputPath"] as? String ?? ""
  check(producedPath.isEmpty == false, "export output path is set")
  check(producedPath.hasSuffix("-1.mp4"), "export output keeps the attempt suffix")
  check(fileManager.fileExists(atPath: producedPath), "export output file exists")
  check(leftoverFiles(in: exports).isEmpty, "no leftover part or claim files")

  let times = videoSampleTimes(url: URL(fileURLWithPath: producedPath))
  check(times.count == 45, "output sample count matches")
  check(times.first == 0, "output first timestamp is zero")

  if times.count == 45 {
    var uniform = true

    for index in 1..<times.count where abs(Double(times[index] - times[index - 1]) - 33_333.33) >= 1500 {
      uniform = false
    }

    check(uniform, "output frame intervals are uniform")
  }

  note("stage: export outcome \(outcome["ok"] ?? "missing") reason=\(outcome["reason"] ?? "missing")")

  let events = result.events
  check(events.count >= 2, "progress events were emitted")
  check((events.last?["percent"] as? NSNumber)?.intValue == 100, "last progress reaches 100")

  var monotonic = true
  var previous = -1

  for event in events {
    let percent = (event["percent"] as? NSNumber)?.intValue ?? -1

    if percent < previous {
      monotonic = false
    }

    previous = percent
  }

  check(monotonic, "progress never decreases")

  var clipIndexesValid = true

  for event in events {
    let index = (event["clipIndex"] as? NSNumber)?.intValue ?? -1
    let count = (event["clipCount"] as? NSNumber)?.intValue ?? -1

    if count != clips.count || index < 0 || index >= count {
      clipIndexesValid = false
    }
  }

  check(clipIndexesValid, "progress clip index stays inside the clip list")
  check(
    (events.last?["clipIndex"] as? NSNumber)?.intValue == clips.count - 1,
    "last progress points at the last clip"
  )

  if let frame = decodeFirstFrame(url: URL(fileURLWithPath: producedPath)) {
    let (buffer, width, height) = frame
    let topPixel = pixel(buffer, x: width / 2, y: height / 8)
    let bottomPixel = pixel(buffer, x: width / 2, y: height * 7 / 8)
    check(topPixel.0 > 150 && topPixel.2 < 100, "first clip top row keeps its colour")
    check(bottomPixel.2 > 150 && bottomPixel.0 < 100, "first clip bottom row keeps its colour")

    let white = whitePixels(
      buffer,
      xRange: (width * 2 / 5)..<(width * 3 / 5),
      yRange: (height * 2 / 5)..<(height * 3 / 5)
    )
    check(white > 0, "text overlay pixels are burned in")
  } else {
    check(false, "first frame decodes")
  }

  let loud = audioPeak(url: URL(fileURLWithPath: producedPath), startSeconds: 0.1, endSeconds: 0.6)
  let silent = audioPeak(url: URL(fileURLWithPath: producedPath), startSeconds: 1.05, endSeconds: 1.4)
  check(loud > 1000, "unmuted clip keeps audio")
  check(silent >= 0 && silent < 500, "muted clip is silenced")

  note("stage: sequence")
  let sequenceDirectory = root.appendingPathComponent("sequence", isDirectory: true)

  do {
    try makeDirectory(sequenceDirectory)
    try Data("existing-export".utf8).write(
      to: sequenceDirectory.appendingPathComponent("2026-12-11-1.mp4")
    )
  } catch {
    print("FAIL prepare sequence directory: \(error)")
    exit(1)
  }

  let existingSequenceURL = sequenceDirectory.appendingPathComponent("2026-12-11-1.mp4")
  let existingSequenceData = (try? Data(contentsOf: existingSequenceURL)) ?? Data()
  let sequenceBefore = fileNames(in: sequenceDirectory)
  let sequenceRequest = makeRequest(
    jobId: "sequence-job",
    outputPath: sequenceDirectory.appendingPathComponent("2026-12-11.mp4").path,
    width: 480,
    height: 270,
    fps: 30,
    clips: [clips[0]]
  )
  let sequenceResult = runExport(sequenceRequest)
  let sequenceOutcome = sequenceResult.outcome
  let sequencePath = sequenceOutcome["outputPath"] as? String ?? ""
  let sequenceAfter = fileNames(in: sequenceDirectory)
  let sequenceAdded = sequenceAfter.filter { sequenceBefore.contains($0) == false }
  let sequenceKept = sequenceBefore.allSatisfy { sequenceAfter.contains($0) }
  let sequenceExisting = (try? Data(contentsOf: existingSequenceURL)) ?? Data()

  check((sequenceOutcome["ok"] as? NSNumber)?.boolValue == true, "sequence export succeeds")
  check(
    (sequenceOutcome["frameCount"] as? NSNumber)?.intValue == 30,
    "sequence export frame count is 30"
  )
  check(sequencePath.hasSuffix("2026-12-11-2.mp4"), "sequence export keeps the next attempt number")
  check(sequenceAdded == ["2026-12-11-2.mp4"], "sequence export adds exactly one file")
  check(sequenceKept, "sequence export keeps the existing listing")
  check(sequenceExisting == existingSequenceData, "sequence export leaves the existing file unchanged")
  check(leftoverFiles(in: sequenceDirectory).isEmpty, "sequence export leaves no part or claim files")

  note("stage: cancel")
  let cancelClip: [[String: Any]] = [
    [
      "path": clipC.path,
      "timeLabel": "12:36",
      "comment": "cancel",
      "isMuted": false,
    ],
  ]
  let cancelBefore = fileNames(in: exports)
  let cancelOutput = exports.appendingPathComponent("2026-12-11-2.mp4").path
  let cancelRequest = makeRequest(
    jobId: "cancel-job",
    outputPath: cancelOutput,
    width: 480,
    height: 270,
    fps: 30,
    clips: cancelClip
  )
  let core = DokenExportCore()
  let semaphore = DispatchSemaphore(value: 0)
  let cancelLock = NSLock()
  var cancelOutcome: [String: Any] = [:]
  var cancelFinished = false
  var cancelIssuedAt = -1

  let cancelError = core.startExport(
    cancelRequest,
    progress: { value in
      let percent = (value["percent"] as? NSNumber)?.intValue ?? -1

      cancelLock.lock()
      let issue = cancelIssuedAt < 0 && percent >= 10 && percent < 90

      if issue {
        cancelIssuedAt = percent
      }

      cancelLock.unlock()

      if issue {
        core.cancelExport("cancel-job")
      }
    },
    completion: { value in
      cancelOutcome = value
      cancelFinished = true
      semaphore.signal()
    }
  )

  check(cancelError == nil, "cancel export accepted")

  _ = semaphore.wait(timeout: .now() + 120)
  cancelLock.lock()
  let cancelPercent = cancelIssuedAt
  cancelLock.unlock()

  check(cancelPercent >= 10, "cancel is issued from an in-flight progress event")
  check(cancelPercent < 90, "cancel is issued before the encode finishes")
  check(cancelFinished, "cancelled export completes")
  check(fileNames(in: exports) == cancelBefore, "cancelled export keeps the listing unchanged")
  note("stage: cancel outcome \(cancelOutcome["ok"] ?? "missing") reason=\(cancelOutcome["reason"] ?? "missing")")
  check((cancelOutcome["ok"] as? NSNumber)?.boolValue == false, "cancelled export is not ok")
  check((cancelOutcome["reason"] as? String) == "cancelled", "cancelled export reason")
  check(fileManager.fileExists(atPath: cancelOutput) == false, "cancelled export leaves no output")
  check(leftoverFiles(in: exports).isEmpty, "cancelled export leaves no part or claim files")

  note("stage: busy")
  let busyRequest = makeRequest(
    jobId: "busy-job",
    outputPath: exports.appendingPathComponent("2026-12-11-3.mp4").path,
    width: 480,
    height: 270,
    fps: 30,
    clips: clips
  )
  let busySemaphore = DispatchSemaphore(value: 0)
  let busyCore = DokenExportCore()
  var busyOutcome: [String: Any] = [:]

  let firstStart = busyCore.startExport(busyRequest, progress: { _ in }, completion: { value in
    busyOutcome = value
    busySemaphore.signal()
  })
  let secondStart = busyCore.startExport(busyRequest, progress: { _ in }, completion: { _ in })

  check(firstStart == nil, "first export starts")
  check(secondStart == "doken-export-busy", "second export is rejected as busy")

  _ = busySemaphore.wait(timeout: .now() + 300)
  check((busyOutcome["ok"] as? NSNumber)?.boolValue == true, "busy test export finishes")

  note("stage: request")
  let originalFpsRequest = makeRequest(
    jobId: "original-fps-job",
    outputPath: exports.appendingPathComponent("2026-12-11-4.mp4").path,
    width: 480,
    height: 270,
    fps: 24,
    clips: clips
  )
  check(
    DokenExportRequest.parse(originalFpsRequest)?.fps == 24,
    "original fps other than 30 and 60 is accepted"
  )

  var invalidFpsRequest = originalFpsRequest
  invalidFpsRequest["fps"] = 2_147_483_648
  check(DokenExportRequest.parse(invalidFpsRequest) == nil, "out-of-range fps is rejected")

  let invalidFpsCode = DokenExportCore().startExport(
    invalidFpsRequest,
    progress: { _ in },
    completion: { _ in }
  )
  check(
    invalidFpsCode == "doken-export-invalid-request",
    "out-of-range fps returns invalid request"
  )

    note("stage: done")
  print("CHECKS \(checks) FAILURES \(failures)")
    exit(failures == 0 ? 0 : 1)
  }
}
