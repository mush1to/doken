#import "DokenCameraFormat.h"

#import <AVFoundation/AVFoundation.h>
#import <CoreMedia/CoreMedia.h>

@implementation DokenCameraFormat

RCT_EXPORT_MODULE()

+ (BOOL)requiresMainQueueSetup
{
  return NO;
}

- (void)getSupportedFormats:(NSString *)position
                    resolve:(RCTPromiseResolveBlock)resolve
                     reject:(RCTPromiseRejectBlock)reject
{
  AVCaptureDevicePosition devicePosition;

  if ([position isEqualToString:@"back"]) {
    devicePosition = AVCaptureDevicePositionBack;
  } else if ([position isEqualToString:@"front"]) {
    devicePosition = AVCaptureDevicePositionFront;
  } else {
    reject(@"doken-camera-format-invalid-position", @"Unknown camera position.", nil);
    return;
  }

  AVCaptureDevice *device =
      [AVCaptureDevice defaultDeviceWithDeviceType:AVCaptureDeviceTypeBuiltInWideAngleCamera
                                         mediaType:AVMediaTypeVideo
                                          position:devicePosition];

  if (device == nil) {
    resolve(@[]);
    return;
  }

  NSMutableArray *formats = [NSMutableArray array];

  for (AVCaptureDeviceFormat *format in device.formats) {
    if ([format.unsupportedCaptureOutputClasses containsObject:[AVCaptureMovieFileOutput class]]) {
      continue;
    }

    CMVideoDimensions dimensions = CMVideoFormatDescriptionGetDimensions(format.formatDescription);

    if (dimensions.width <= 0 || dimensions.height <= 0) {
      continue;
    }

    NSMutableArray *fpsRanges = [NSMutableArray array];

    for (AVFrameRateRange *range in format.videoSupportedFrameRateRanges) {
      [fpsRanges addObject:@{
        @"min" : @(range.minFrameRate),
        @"max" : @(range.maxFrameRate),
      }];
    }

    [formats addObject:@{
      @"width" : @(dimensions.width),
      @"height" : @(dimensions.height),
      @"fpsRanges" : fpsRanges,
    }];
  }

  resolve(formats);
}

- (std::shared_ptr<facebook::react::TurboModule>)getTurboModule:
    (const facebook::react::ObjCTurboModule::InitParams &)params
{
  return std::make_shared<facebook::react::NativeDokenCameraFormatSpecJSI>(params);
}

@end
