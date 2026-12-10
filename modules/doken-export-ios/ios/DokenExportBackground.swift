#if os(iOS)
import BackgroundTasks
import Foundation

@available(iOS 26.0, *)
final class DokenExportBackgroundKeeper: NSObject, DokenExportKeeper {
  private let identifier: String
  private let lock = NSLock()
  private var task: BGContinuedProcessingTask?
  private var finished = false
  private var attached = false
  private var onExpire: (() -> Void)?

  static func begin(jobId: String, onExpire: @escaping () -> Void) -> DokenExportKeeper? {
    let bundleIdentifier = Bundle.main.bundleIdentifier ?? "com.doken"
    let identifier = "\(bundleIdentifier).export.\(UUID().uuidString)"

    guard isPermitted(identifier) else {
      return nil
    }

    let keeper = DokenExportBackgroundKeeper(identifier: identifier, onExpire: onExpire)

    return keeper.submit() ? keeper : nil
  }

  private static func isPermitted(_ identifier: String) -> Bool {
    guard let entries = Bundle.main.object(forInfoDictionaryKey: "BGTaskSchedulerPermittedIdentifiers") as? [String] else {
      return false
    }

    return entries.contains { entry in
      if entry == identifier {
        return true
      }

      guard entry.hasSuffix("*") else {
        return false
      }

      return identifier.hasPrefix(String(entry.dropLast()))
    }
  }

  var hasActiveTask: Bool {
    lock.lock()
    let value = attached
    lock.unlock()

    return value
  }

  private init(identifier: String, onExpire: @escaping () -> Void) {
    self.identifier = identifier
    self.onExpire = onExpire
    super.init()
  }

  private func submit() -> Bool {
    let registered = BGTaskScheduler.shared.register(forTaskWithIdentifier: identifier, using: nil) { [weak self] task in
      guard let self else {
        task.setTaskCompleted(success: false)
        return
      }

      self.attach(task)
    }

    guard registered else {
      return false
    }

    let request = BGContinuedProcessingTaskRequest(
      identifier: identifier,
      title: "書き出し",
      subtitle: "動画を結合しています"
    )
    request.strategy = .queue

    do {
      try BGTaskScheduler.shared.submit(request)
    } catch {
      return false
    }

    return true
  }

  private func attach(_ task: BGTask) {
    guard let continued = task as? BGContinuedProcessingTask else {
      task.setTaskCompleted(success: false)
      return
    }

    lock.lock()
    self.task = continued
    let alreadyFinished = finished
    attached = alreadyFinished == false
    lock.unlock()

    if alreadyFinished {
      continued.setTaskCompleted(success: false)
      return
    }

    continued.progress.totalUnitCount = 100
    continued.expirationHandler = { [weak self] in
      self?.expire()
    }
  }

  func update(percent: Int) {
    lock.lock()
    let current = task
    lock.unlock()

    current?.progress.completedUnitCount = Int64(min(100, max(0, percent)))
  }

  func finish(success: Bool) {
    lock.lock()
    finished = true
    attached = false
    let current = task
    task = nil
    onExpire = nil
    lock.unlock()

    guard let current else {
      return
    }

    if success {
      current.progress.completedUnitCount = 100
    }

    current.setTaskCompleted(success: success)
  }

  private func expire() {
    lock.lock()
    let handler = onExpire
    onExpire = nil
    lock.unlock()

    handler?()
  }
}
#endif
