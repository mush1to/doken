import React
import React_RCTAppDelegate
import ReactAppDependencyProvider
import UIKit

class SceneDelegate: RCTDefaultReactNativeFactoryDelegate, UIWindowSceneDelegate {
  var window: UIWindow?
  var reactNativeFactory: RCTReactNativeFactory?
  private var orientationLocked = false
  private var orientationLockObserver: NSObjectProtocol?

  func scene(
    _ scene: UIScene,
    willConnectTo session: UISceneSession,
    options connectionOptions: UIScene.ConnectionOptions
  ) {
    guard let windowScene = scene as? UIWindowScene else {
      return
    }

    dependencyProvider = RCTAppDependencyProvider()
    reactNativeFactory = RCTReactNativeFactory(delegate: self)
    window = UIWindow(windowScene: windowScene)

    observeOrientationLock()
    
    #if DEBUG
    let devMenuConfiguration = RCTDevMenuConfiguration(
      devMenuEnabled: true,
      shakeGestureEnabled: true,
      keyboardShortcutsEnabled: true
    )
    reactNativeFactory?.devMenuConfiguration = devMenuConfiguration
    #endif
    
    reactNativeFactory?.startReactNative(
      withModuleName: "doken",
      in: window,
      connectionOptions: connectionOptions
    )

   
  }

  func windowScene(
    _ windowScene: UIWindowScene,
    supportedInterfaceOrientationsFor window: UIWindow?
  ) -> UIInterfaceOrientationMask {
    if orientationLocked {
      return .landscapeLeft
    }

    return UIDevice.current.userInterfaceIdiom == .pad ? .all : .portrait
  }

  func scene(_ scene: UIScene, openURLContexts URLContexts: Set<UIOpenURLContext>) {
    RCTLinkingManager.scene(scene, openURLContexts: URLContexts)
  }

  func scene(_ scene: UIScene, continue userActivity: NSUserActivity) {
    RCTLinkingManager.scene(scene, continue: userActivity)
  }

  private func observeOrientationLock() {
    guard orientationLockObserver == nil else {
      return
    }

    orientationLockObserver = NotificationCenter.default.addObserver(
      forName: Notification.Name("DokenScreenModeOrientationLockChanged"),
      object: nil,
      queue: .main
    ) { [weak self] notification in
      let locked = (notification.userInfo?["locked"] as? NSNumber)?.boolValue ?? false

      self?.setOrientationLocked(locked)
    }
  }

  private func setOrientationLocked(_ locked: Bool) {
    orientationLocked = locked

    if #available(iOS 16.0, *) {
      window?.rootViewController?.setNeedsUpdateOfSupportedInterfaceOrientations()
    } else {
      UIViewController.attemptRotationToDeviceOrientation()
    }
  }

  override func bundleURL() -> URL? {
    #if DEBUG
    RCTBundleURLProvider.sharedSettings().jsBundleURL(forBundleRoot: "index")
    #else
    Bundle.main.url(forResource: "main", withExtension: "jsbundle")
    #endif
  }
}
