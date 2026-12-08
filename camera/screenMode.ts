import type { DokenScreenModeSpec } from 'doken-screen-mode';

export type CameraScreenModeModule = DokenScreenModeSpec | null | undefined;

export function enterCameraScreenMode(module: CameraScreenModeModule): void {
  try {
    module?.enterCameraMode();
  } catch {
    return;
  }
}

export function exitCameraScreenMode(module: CameraScreenModeModule): void {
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
