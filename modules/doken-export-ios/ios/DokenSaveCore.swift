#if os(iOS)
import Foundation
import UIKit

@objc(DokenSaveCore)
public final class DokenSaveCore: NSObject, DokenSaveCoreBridge {
  private let lock = NSLock()
  private var busy = false
  private var presenter: UIViewController?

  public func saveFile(
    _ request: [String: Any],
    resolve: @escaping ([String: Any]?) -> Void,
    reject: @escaping (String, String, Error?) -> Void
  ) {
    DispatchQueue.main.async { [weak self] in
      self?.begin(request: request, resolve: resolve, reject: reject)
    }
  }

  private func begin(
    request: [String: Any],
    resolve: @escaping ([String: Any]?) -> Void,
    reject: @escaping (String, String, Error?) -> Void
  ) {
    guard let sourcePath = readString(request, "sourcePath"), sourcePath.isEmpty == false else {
      reject("doken-save-invalid-request", "The save request is not valid.", nil)
      return
    }

    guard let fileName = readString(request, "fileName"), fileName.isEmpty == false else {
      reject("doken-save-invalid-request", "The save request is not valid.", nil)
      return
    }

    lock.lock()
    let alreadyBusy = busy
    busy = alreadyBusy == false
    lock.unlock()

    if alreadyBusy {
      reject("doken-save-busy", "Another save is already running.", nil)
      return
    }

    let sourceURL = URL(fileURLWithPath: sourcePath)
    let attributes = try? FileManager.default.attributesOfItem(atPath: sourceURL.path)
    let sourceSize = (attributes?[.size] as? NSNumber)?.intValue ?? 0

    guard sourceSize > 0 else {
      setBusy(false)
      reject("doken-save-source-missing", "The exported file is not readable.", nil)
      return
    }

    let controller = topViewController()

    guard let presenting = controller else {
      setBusy(false)
      reject("doken-save-no-activity", "There is no screen to present the share sheet.", nil)
      return
    }

    DispatchQueue.global(qos: .userInitiated).async { [weak self] in
      let prepared = Result {
        try DokenSaveCore.prepareShareFile(sourceURL: sourceURL, fileName: fileName)
      }

      DispatchQueue.main.async {
        self?.finishPrepare(prepared, presenting: presenting, resolve: resolve)
      }
    }
  }

  private func finishPrepare(
    _ prepared: Result<URL, Error>,
    presenting: UIViewController,
    resolve: @escaping ([String: Any]?) -> Void
  ) {
    switch prepared {
    case .failure:
      setBusy(false)
      resolve(failure(reason: "copy-failed"))
    case .success(let shareURL):
      present(shareURL: shareURL, presenting: presenting, resolve: resolve)
    }
  }

  private func present(
    shareURL: URL,
    presenting: UIViewController,
    resolve: @escaping ([String: Any]?) -> Void
  ) {
    let activity = UIActivityViewController(activityItems: [shareURL], applicationActivities: nil)
    activity.popoverPresentationController?.sourceView = presenting.view
    activity.popoverPresentationController?.sourceRect = CGRect(
      x: presenting.view.bounds.midX,
      y: presenting.view.bounds.midY,
      width: 0,
      height: 0
    )
    activity.popoverPresentationController?.permittedArrowDirections = []

    lock.lock()
    presenter = presenting
    lock.unlock()

    var settled = false

    activity.completionWithItemsHandler = { [weak self] _, completed, _, error in
      DispatchQueue.main.async {
        guard let self, settled == false else {
          return
        }

        settled = true
        self.lock.lock()
        self.busy = false
        self.presenter = nil
        self.lock.unlock()

        if let error {
          resolve(self.failure(reason: "share-failed:\(error.localizedDescription)"))
          return
        }

        resolve(
          completed
            ? ["status": "saved", "uri": shareURL.absoluteString, "reason": ""]
            : ["status": "cancelled", "uri": shareURL.absoluteString, "reason": ""]
        )
      }
    }

    presenting.present(activity, animated: true, completion: nil)
  }

  private static func prepareShareFile(sourceURL: URL, fileName: String) throws -> URL {
    let fileManager = FileManager.default
    let directory = fileManager.temporaryDirectory.appendingPathComponent("doken-save", isDirectory: true)

    if fileManager.fileExists(atPath: directory.path) == false {
      try fileManager.createDirectory(at: directory, withIntermediateDirectories: true)
    }

    let safeName = (fileName as NSString).lastPathComponent
    let destination = directory.appendingPathComponent(safeName.isEmpty ? "doken.mp4" : safeName)

    if fileManager.fileExists(atPath: destination.path) {
      try fileManager.removeItem(at: destination)
    }

    try fileManager.copyItem(at: sourceURL, to: destination)

    return destination
  }

  private func setBusy(_ value: Bool) {
    lock.lock()
    busy = value
    lock.unlock()
  }

  private func failure(reason: String) -> [String: Any] {
    ["status": "failed", "uri": "", "reason": reason]
  }

  private func topViewController() -> UIViewController? {
    for scene in UIApplication.shared.connectedScenes {
      guard let windowScene = scene as? UIWindowScene,
            scene.activationState == .foregroundActive
      else {
        continue
      }

      for window in windowScene.windows where window.isKeyWindow {
        var controller = window.rootViewController

        while let presented = controller?.presentedViewController {
          controller = presented
        }

        return controller
      }
    }

    return nil
  }
}
#endif
