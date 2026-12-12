#import <Foundation/Foundation.h>

NS_ASSUME_NONNULL_BEGIN

@protocol DokenExportCoreBridge <NSObject>

- (nullable NSString *)startExport:(NSDictionary<NSString *, id> *)request
                          progress:(void (^)(NSDictionary<NSString *, id> *value))progress
                        completion:(void (^)(NSDictionary<NSString *, id> *value))completion;

- (void)cancelExport:(NSString *)jobId;

- (NSArray<NSDictionary<NSString *, id> *> *)readClipFormats:(NSArray<NSString *> *)paths;

@end

@protocol DokenSaveCoreBridge <NSObject>

- (void)saveFile:(NSDictionary<NSString *, id> *)request
         resolve:(void (^)(NSDictionary<NSString *, id> * _Nullable value))resolve
          reject:(void (^)(NSString *code, NSString *message, NSError * _Nullable error))reject;

@end

NS_ASSUME_NONNULL_END
