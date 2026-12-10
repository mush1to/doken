#import "DokenExport.h"

#import <RCTTypeSafety/RCTConvertHelpers.h>

#if __has_include(<doken-export-ios/DokenExportCoreBridge.h>)
#import <doken-export-ios/DokenExportCoreBridge.h>
#else
#import "DokenExportCoreBridge.h"
#endif

using namespace facebook::react;

static NSString *DokenExportErrorMessage(NSString *code)
{
  if ([code isEqualToString:@"doken-export-busy"]) {
    return @"Another export is already running.";
  }

  if ([code isEqualToString:@"doken-export-invalid-request"]) {
    return @"The export request is not valid.";
  }

  return @"The export could not start.";
}

static NSDictionary *DokenExportRequestDictionary(JS::NativeDokenExport::ExportRequestInput &request)
{
  NSArray *clips = RCTConvertVecToArray(request.clips(), ^id(JS::NativeDokenExport::ExportClipInput element) {
    return @{
      @"path" : element.path(),
      @"timeLabel" : element.timeLabel(),
      @"comment" : element.comment(),
      @"isMuted" : @(element.isMuted()),
    };
  });

  auto overlay = request.overlay();
  auto layout = overlay.layout();

  return @{
    @"jobId" : request.jobId(),
    @"outputPath" : request.outputPath(),
    @"width" : @(request.width()),
    @"height" : @(request.height()),
    @"fps" : @(request.fps()),
    @"clips" : clips,
    @"overlay" : @{
      @"timeFont" : overlay.timeFont(),
      @"timeFontSize" : @(overlay.timeFontSize()),
      @"commentFont" : overlay.commentFont(),
      @"commentFontSize" : @(overlay.commentFontSize()),
      @"textGap" : @(overlay.textGap()),
      @"layout" : @{
        @"baseWidth" : @(layout.baseWidth()),
        @"baseHeight" : @(layout.baseHeight()),
        @"compactMaxFontSize" : @(layout.compactMaxFontSize()),
        @"compactWidth" : @(layout.compactWidth()),
        @"compactHeight" : @(layout.compactHeight()),
        @"shadowOffset" : @(layout.shadowOffset()),
        @"shadowRadius" : @(layout.shadowRadius()),
        @"lineHeightRatio" : @(layout.lineHeightRatio()),
      },
    },
  };
}

@implementation DokenExport {
  id<DokenExportCoreBridge> _core;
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
    Class coreClass = NSClassFromString(@"DokenExportCore");
    NSAssert(coreClass != nil, @"DokenExportCore is missing from the binary.");
    _core = [[coreClass alloc] init];
  }

  return self;
}

- (void)startExport:(JS::NativeDokenExport::ExportRequestInput &)request
            resolve:(RCTPromiseResolveBlock)resolve
             reject:(RCTPromiseRejectBlock)reject
{
  NSDictionary *dictionary = DokenExportRequestDictionary(request);
  __weak DokenExport *weakSelf = self;

  NSString *failure = [_core startExport:dictionary
      progress:^(NSDictionary<NSString *, id> *value) {
        dispatch_async(dispatch_get_main_queue(), ^{
          [weakSelf emitOnExportProgress:value];
        });
      }
      completion:^(NSDictionary<NSString *, id> *value) {
        dispatch_async(dispatch_get_main_queue(), ^{
          resolve(value);
        });
      }];

  if (failure != nil) {
    reject(failure, DokenExportErrorMessage(failure), nil);
  }
}

- (void)cancelExport:(NSString *)jobId
{
  [_core cancelExport:jobId];
}

- (void)readClipFormats:(NSArray *)paths
                resolve:(RCTPromiseResolveBlock)resolve
                 reject:(RCTPromiseRejectBlock)reject
{
  NSMutableArray<NSString *> *requested = [NSMutableArray arrayWithCapacity:paths.count];

  for (id entry in paths) {
    [requested addObject:[entry isKindOfClass:[NSString class]] ? entry : @""];
  }

  dispatch_async(dispatch_get_global_queue(QOS_CLASS_USER_INITIATED, 0), ^{
    resolve([self->_core readClipFormats:requested]);
  });
}

- (std::shared_ptr<facebook::react::TurboModule>)getTurboModule:
    (const facebook::react::ObjCTurboModule::InitParams &)params
{
  return std::make_shared<facebook::react::NativeDokenExportSpecJSI>(params);
}

- (void)invalidate
{
  [_core cancelExport:@""];
}

@end
