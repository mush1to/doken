import AVFoundation
import Foundation

#if os(iOS)
import UIKit
#endif

@objc(DokenExportCore)
public final class DokenExportCore: NSObject, DokenExportCoreBridge {
  private let stateLock = NSLock()
  private let workQueue = DispatchQueue(label: "com.doken.export.core", qos: .userInitiated)

  private var activeJobId: String?
  private var cancelled = false
  private var pendingProgress: (([String: Any]) -> Void)?
  private var pendingCompletion: (([String: Any]) -> Void)?
  private var lastEmittedPercent = -1
  private var lastEmittedAt: UInt64 = 0

  public func startExport(
    _ request: [String: Any],
    progress: @escaping ([String: Any]) -> Void,
    completion: @escaping ([String: Any]) -> Void
  ) -> String? {
    guard let parsed = DokenExportRequest.parse(request) else {
      return DokenExportCodes.invalidRequest
    }

    stateLock.lock()

    if activeJobId != nil {
      stateLock.unlock()
      return DokenExportCodes.busy
    }

    activeJobId = parsed.jobId
    cancelled = false
    pendingProgress = progress
    pendingCompletion = completion
    lastEmittedPercent = -1
    lastEmittedAt = 0
    stateLock.unlock()

    workQueue.async { [weak self] in
      self?.run(parsed)
    }

    return nil
  }

  public func cancelExport(_ jobId: String) {
    stateLock.lock()

    if let active = activeJobId, jobId.isEmpty || jobId == active {
      cancelled = true
    }

    stateLock.unlock()
  }

  public func readClipFormats(_ paths: [String]) -> [[String: Any]] {
    DokenExportClipFormats.readMany(paths: paths)
  }

  private func run(_ request: DokenExportRequest) {
    let outcome = execute(request)
    finish(outcome: outcome)
  }

  private func execute(_ request: DokenExportRequest) -> DokenExportOutcome {
    var keeper: DokenExportKeeper?

#if os(iOS)
    if #available(iOS 26.0, *) {
      keeper = DokenExportBackgroundKeeper.begin(jobId: request.jobId) { [weak self] in
        self?.cancelExport(request.jobId)
      }
    }
#endif

    let observer = observeForegroundDeparture(jobId: request.jobId, keeper: keeper)
    let outcome = perform(request: request, keeper: keeper)

    if let observer {
      NotificationCenter.default.removeObserver(observer)
    }

    keeper?.finish(success: outcome.ok)

    return outcome
  }

  private func observeForegroundDeparture(jobId: String, keeper: DokenExportKeeper?) -> NSObjectProtocol? {
#if os(iOS)
    return NotificationCenter.default.addObserver(
      forName: UIApplication.didEnterBackgroundNotification,
      object: nil,
      queue: nil
    ) { [weak self, keeper] _ in
      if keeper?.hasActiveTask == true {
        return
      }

      self?.cancelExport(jobId)
    }
#else
    return nil
#endif
  }

  private func perform(request: DokenExportRequest, keeper: DokenExportKeeper?) -> DokenExportOutcome {
    guard let plans = DokenExportTimeline.build(request: request) else {
      return DokenExportOutcome.failure(
        jobId: request.jobId,
        reason: DokenExportReasons.clipUnavailable,
        request: request
      )
    }

    let width = evenDimension(request.width)
    let height = evenDimension(request.height)

    guard width >= 2, height >= 2 else {
      return DokenExportOutcome.failure(
        jobId: request.jobId,
        reason: DokenExportReasons.invalidFormat,
        request: request
      )
    }

    guard let target = DokenExportTarget.reserve(outputPath: request.outputPath) else {
      return DokenExportOutcome.failure(
        jobId: request.jobId,
        reason: DokenExportReasons.outputUnavailable,
        request: request
      )
    }

    let intermediateURL = target.partURL

    emitProgress(request: request, percent: 0, clipIndex: 0, keeper: keeper)

    let result: DokenExportEncodeResult

    do {
      result = try DokenExportEncoder.encode(
        request: request,
        plans: plans,
        width: width,
        height: height,
        outputURL: intermediateURL,
        progress: { percent, clipIndex in
          self.emitProgress(
            request: request,
            percent: percent,
            clipIndex: clipIndex,
            keeper: keeper
          )
        },
        isCancelled: { self.isCancelled() }
      )
    } catch let error as DokenExportEncodeError {
      deleteQuietly(intermediateURL)
      target.release()

      switch error {
      case .cancelled:
        return DokenExportOutcome.failure(
          jobId: request.jobId,
          reason: DokenExportReasons.cancelled,
          request: request
        )
      case .start(let detail):
        return DokenExportOutcome.failure(
          jobId: request.jobId,
          reason: DokenExportReasons.startFailed + detail,
          request: request
        )
      case .encoding(let detail):
        return DokenExportOutcome.failure(
          jobId: request.jobId,
          reason: DokenExportReasons.exportError + detail,
          request: request
        )
      }
    } catch let error as DokenExportAudioError {
      deleteQuietly(intermediateURL)
      target.release()

      switch error {
      case .cancelled:
        return DokenExportOutcome.failure(
          jobId: request.jobId,
          reason: DokenExportReasons.cancelled,
          request: request
        )
      case .configuration(let detail):
        return DokenExportOutcome.failure(
          jobId: request.jobId,
          reason: DokenExportReasons.exportError + "audio-" + detail,
          request: request
        )
      case .encoding(let detail):
        return DokenExportOutcome.failure(
          jobId: request.jobId,
          reason: DokenExportReasons.exportError + detail,
          request: request
        )
      }
    } catch {
      deleteQuietly(intermediateURL)
      target.release()

      return DokenExportOutcome.failure(
        jobId: request.jobId,
        reason: DokenExportReasons.exportError + String(describing: error),
        request: request
      )
    }

    if isCancelled() {
      deleteQuietly(intermediateURL)
      target.release()

      return DokenExportOutcome.failure(
        jobId: request.jobId,
        reason: DokenExportReasons.cancelled,
        request: request
      )
    }

    var partSize = 0

    if let attributes = try? FileManager.default.attributesOfItem(atPath: intermediateURL.path),
       let size = attributes[.size] as? NSNumber
    {
      partSize = size.intValue
    }

    guard partSize > 0 else {
      deleteQuietly(intermediateURL)
      target.release()

      return DokenExportOutcome.failure(
        jobId: request.jobId,
        reason: DokenExportReasons.encodeEmpty,
        request: request
      )
    }

    emitProgress(request: request, percent: 90, clipIndex: plans.count - 1, keeper: keeper)

    let verification = DokenExportVerifier.verify(url: intermediateURL, expectedFrames: result.frameCount, fps: request.fps)

    guard verification.ok else {
      deleteQuietly(intermediateURL)
      target.release()

      return DokenExportOutcome.failure(
        jobId: request.jobId,
        reason: DokenExportReasons.cfrFailed + verification.reason,
        request: request
      )
    }

    if isCancelled() {
      deleteQuietly(intermediateURL)
      target.release()

      return DokenExportOutcome.failure(
        jobId: request.jobId,
        reason: DokenExportReasons.cancelled,
        request: request
      )
    }

    guard target.commit(from: intermediateURL) else {
      deleteQuietly(intermediateURL)
      target.release()

      return DokenExportOutcome.failure(
        jobId: request.jobId,
        reason: DokenExportReasons.outputCommitFailed,
        request: request
      )
    }

    emitProgress(request: request, percent: 100, clipIndex: plans.count - 1, keeper: keeper)

    return DokenExportOutcome(
      jobId: request.jobId,
      ok: true,
      reason: "",
      outputPath: target.path,
      width: width,
      height: height,
      fps: request.fps,
      frameCount: verification.frameCount,
      resolutionFallback: width == request.width && height == request.height ? "" : "even-dimensions",
      encoderFallback: ""
    )
  }

  private func finish(outcome: DokenExportOutcome) {
    stateLock.lock()
    let completion = pendingCompletion

    pendingCompletion = nil
    pendingProgress = nil
    activeJobId = nil
    cancelled = false
    lastEmittedPercent = -1
    stateLock.unlock()

    completion?(outcome.dictionary)
  }

  private func isCancelled() -> Bool {
    stateLock.lock()
    let value = cancelled
    stateLock.unlock()

    return value
  }

  private func emitProgress(
    request: DokenExportRequest,
    percent: Int,
    clipIndex: Int,
    keeper: DokenExportKeeper?
  ) {
    let clamped = min(100, max(0, percent))
    let now = DispatchTime.now().uptimeNanoseconds

    stateLock.lock()

    guard let progress = pendingProgress else {
      stateLock.unlock()
      return
    }

    let throttleMs: UInt64 = 400
    let elapsedMs = (now &- lastEmittedAt) / 1_000_000
    let force = clamped == 0 || clamped >= 90

    if clamped == lastEmittedPercent || (force == false && lastEmittedAt != 0 && elapsedMs < throttleMs) {
      stateLock.unlock()
      keeper?.update(percent: clamped)
      return
    }

    lastEmittedPercent = clamped
    lastEmittedAt = now
    stateLock.unlock()

    keeper?.update(percent: clamped)
    progress([
      "jobId": request.jobId,
      "percent": clamped,
      "clipIndex": clipIndex,
      "clipCount": request.clips.count,
    ])
  }

  private func deleteQuietly(_ url: URL) {
    if FileManager.default.fileExists(atPath: url.path) {
      try? FileManager.default.removeItem(at: url)
    }
  }

  private func evenDimension(_ value: Int) -> Int {
    if value % 2 == 0 {
      return value
    }

    return value - 1
  }
}
