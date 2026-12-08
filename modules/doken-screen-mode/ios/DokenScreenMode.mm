#import "DokenScreenMode.h"

#import <React/RCTStatusBarAppearance.h>
#import <UIKit/UIKit.h>

@implementation DokenScreenMode

RCT_EXPORT_MODULE(DokenScreenMode)

- (void)enterCameraMode
{
  [self setStatusBarHidden:YES];
}

- (void)exitCameraMode
{
  [self setStatusBarHidden:NO];
}

- (void)setStatusBarHidden:(BOOL)hidden
{
  dispatch_async(dispatch_get_main_queue(), ^{
    [RCTStatusBarAppearance setHidden:hidden withAnimation:UIStatusBarAnimationFade];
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
