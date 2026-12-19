import type { TurboModule } from 'react-native';
import { TurboModuleRegistry } from 'react-native';

export type CameraFormatFpsRange = {
  min: number;
  max: number;
};

export type CameraFormatCapability = {
  width: number;
  height: number;
  fpsRanges: ReadonlyArray<CameraFormatFpsRange>;
};

export interface Spec extends TurboModule {
  getSupportedFormats(position: string): Promise<ReadonlyArray<CameraFormatCapability>>;
}

export default TurboModuleRegistry.get<Spec>('DokenCameraFormat');
