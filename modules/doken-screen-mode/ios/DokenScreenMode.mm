#import "DokenScreenMode.h"

#import <React/RCTStatusBarAppearance.h>
#import <UIKit/UIKit.h>

static NSString *const DokenScreenModeOrientationLockNotification = @"DokenScreenModeOrientationLockChanged";
static NSString *const DokenScreenModeOrientationLockedKey = @"locked";

@implementation DokenScreenMode

RCT_EXPORT_MODULE(DokenScreenMode)

- (void)applyEnterCameraMode
{
  [self setStatusBarHidden:YES];
  [self setOrientationLocked:YES];
}

- (void)applyExitCameraMode
{
  [self setStatusBarHidden:NO];
  [self setOrientationLocked:NO];
}

#ifdef RCT_NEW_ARCH_ENABLED
- (void)enterCameraMode
{
  [self applyEnterCameraMode];
}

- (void)exitCameraMode
{
  [self applyExitCameraMode];
}

- (void)lockPortraitOrientation
{
  [self setOrientationLocked:NO];
}

- (void)lockLandscapeOrientation
{
  [self setOrientationLocked:YES];
}

- (void)unlockOrientation
{
  [self setOrientationLocked:NO];
}
#else
RCT_EXPORT_METHOD(enterCameraMode)
{
  [self applyEnterCameraMode];
}

RCT_EXPORT_METHOD(exitCameraMode)
{
  [self applyExitCameraMode];
}

RCT_EXPORT_METHOD(lockPortraitOrientation)
{
  [self setOrientationLocked:NO];
}

RCT_EXPORT_METHOD(lockLandscapeOrientation)
{
  [self setOrientationLocked:YES];
}

RCT_EXPORT_METHOD(unlockOrientation)
{
  [self setOrientationLocked:NO];
}
#endif

- (void)setStatusBarHidden:(BOOL)hidden
{
  dispatch_async(dispatch_get_main_queue(), ^{
    [RCTStatusBarAppearance setHidden:hidden withAnimation:UIStatusBarAnimationFade];
  });
}

- (void)setOrientationLocked:(BOOL)locked
{
  dispatch_async(dispatch_get_main_queue(), ^{
    [NSNotificationCenter.defaultCenter postNotificationName:DokenScreenModeOrientationLockNotification
                                                      object:nil
                                                    userInfo:@{DokenScreenModeOrientationLockedKey : @(locked)}];
  });
}

#ifdef RCT_NEW_ARCH_ENABLED
- (std::shared_ptr<facebook::react::TurboModule>)getTurboModule:
    (const facebook::react::ObjCTurboModule::InitParams &)params
{
  return std::make_shared<facebook::react::NativeDokenScreenModeSpecJSI>(params);
}
#endif

@end
