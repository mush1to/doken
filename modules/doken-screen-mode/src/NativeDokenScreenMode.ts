import type { TurboModule } from 'react-native';
import { TurboModuleRegistry } from 'react-native';

export interface Spec extends TurboModule {
  enterCameraMode(): void;
  exitCameraMode(): void;
  lockPortraitOrientation(): void;
  lockLandscapeOrientation(): void;
  unlockOrientation(): void;
}

export default TurboModuleRegistry.get<Spec>('DokenScreenMode');
