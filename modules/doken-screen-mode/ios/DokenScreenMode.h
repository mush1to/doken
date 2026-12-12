#ifdef RCT_NEW_ARCH_ENABLED
#import <DokenScreenModeSpec/DokenScreenModeSpec.h>
#endif

#import <React/RCTBridgeModule.h>

#ifdef RCT_NEW_ARCH_ENABLED
@interface DokenScreenMode : NSObject <NativeDokenScreenModeSpec>
#else
@interface DokenScreenMode : NSObject <RCTBridgeModule>
#endif

@end
