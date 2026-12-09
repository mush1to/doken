#import "DokenExport.h"

@implementation DokenExport

RCT_EXPORT_MODULE(DokenExport)

#ifdef RCT_NEW_ARCH_ENABLED
- (std::shared_ptr<facebook::react::TurboModule>)getTurboModule:
    (const facebook::react::ObjCTurboModule::InitParams &)params
{
  return std::make_shared<facebook::react::NativeDokenExportSpecJSI>(params);
}
#endif

@end
