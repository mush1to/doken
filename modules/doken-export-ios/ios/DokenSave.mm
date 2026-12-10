#import "DokenSave.h"

#if __has_include(<doken-export-ios/DokenExportCoreBridge.h>)
#import <doken-export-ios/DokenExportCoreBridge.h>
#else
#import "DokenExportCoreBridge.h"
#endif

@implementation DokenSave {
  id<DokenSaveCoreBridge> _core;
}

RCT_EXPORT_MODULE()

+ (BOOL)requiresMainQueueSetup
{
  return NO;
}

- (instancetype)init
{
  self = [super init];

  if (self) {
    Class coreClass = NSClassFromString(@"DokenSaveCore");
    NSAssert(coreClass != nil, @"DokenSaveCore is missing from the binary.");
    _core = [[coreClass alloc] init];
  }

  return self;
}

- (void)saveFile:(JS::NativeDokenSave::SaveFileRequest &)request
         resolve:(RCTPromiseResolveBlock)resolve
          reject:(RCTPromiseRejectBlock)reject
{
  NSDictionary *dictionary = @{
    @"sourcePath" : request.sourcePath(),
    @"fileName" : request.fileName(),
    @"mimeType" : request.mimeType(),
  };

  [_core saveFile:dictionary
      resolve:^(NSDictionary<NSString *, id> *value) {
        resolve(value);
      }
      reject:^(NSString *code, NSString *message, NSError *error) {
        reject(code, message, error);
      }];
}

- (std::shared_ptr<facebook::react::TurboModule>)getTurboModule:
    (const facebook::react::ObjCTurboModule::InitParams &)params
{
  return std::make_shared<facebook::react::NativeDokenSaveSpecJSI>(params);
}

@end
