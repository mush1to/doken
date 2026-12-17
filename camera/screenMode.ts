import type { CameraOrientation } from 'react-native-vision-camera';
import type { DokenScreenModeSpec } from 'doken-screen-mode';

type CameraScreenModeModule = DokenScreenModeSpec | null | undefined;

type CameraOrientationTarget = {
  outputOrientation: CameraOrientation;
};

const CAMERA_OUTPUT_ORIENTATION: CameraOrientation = 'right';
export const CAMERA_OUTPUT_ORIENTATION_SOURCE = 'custom';

export function pinCameraOutputOrientation<T extends CameraOrientationTarget>(outputs: T[]): T[] {
  for (const output of outputs) {
    output.outputOrientation = CAMERA_OUTPUT_ORIENTATION;
  }

  return outputs;
}

function enterCameraScreenMode(module: CameraScreenModeModule): void {
  try {
    module?.enterCameraMode();
  } catch {
    return;
  }
}

function exitCameraScreenMode(module: CameraScreenModeModule): void {
  try {
    module?.exitCameraMode();
  } catch {
    return;
  }
}

export function createCameraScreenModeFocusEffect(
  module: CameraScreenModeModule,
): () => () => void {
  return () => {
    enterCameraScreenMode(module);

    return () => exitCameraScreenMode(module);
  };
}
