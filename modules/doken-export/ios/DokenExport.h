#ifdef RCT_NEW_ARCH_ENABLED
#import <DokenExportSpec/DokenExportSpec.h>
#endif

#import <React/RCTBridgeModule.h>

#ifdef RCT_NEW_ARCH_ENABLED
@interface DokenExport : NSObject <NativeDokenExportSpec>
#else
@interface DokenExport : NSObject <RCTBridgeModule>
#endif

@end
