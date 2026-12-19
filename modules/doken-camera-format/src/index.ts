import type { CameraFormatCapability } from './NativeDokenCameraFormat';
import NativeDokenCameraFormat from './NativeDokenCameraFormat';

export type { CameraFormatCapability, CameraFormatFpsRange } from './NativeDokenCameraFormat';

export function getSupportedCameraFormats(
  position: string,
): Promise<readonly CameraFormatCapability[]> {
  if (NativeDokenCameraFormat == null) {
    return Promise.reject(new Error('doken-camera-format is not linked.'));
  }

  return NativeDokenCameraFormat.getSupportedFormats(position);
}
