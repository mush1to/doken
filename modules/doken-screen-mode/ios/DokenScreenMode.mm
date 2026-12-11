#import "DokenScreenMode.h"

#import <React/RCTStatusBarAppearance.h>
#import <UIKit/UIKit.h>

static NSString *const DokenScreenModeOrientationLockNotification = @"DokenScreenModeOrientationLockChanged";
static NSString *const DokenScreenModeOrientationLockedKey = @"locked";

@implementation DokenScreenMode

RCT_EXPORT_MODULE(DokenScreenMode)

- (void)enterCameraMode
{
  [self setStatusBarHidden:YES];
  [self setOrientationLocked:YES];
}

- (void)exitCameraMode
{
  [self setStatusBarHidden:NO];
  [self setOrientationLocked:NO];
}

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
