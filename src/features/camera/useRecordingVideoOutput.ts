import type { CameraVideoOutput } from 'react-native-vision-camera';
import { VisionCamera } from 'react-native-vision-camera';
import { useMemo } from 'react';

type TargetResolution = {
  width: number;
  height: number;
};

export function useRecordingVideoOutput(targetResolution: TargetResolution): CameraVideoOutput {
  const { width, height } = targetResolution;

  return useMemo(
    () =>
      VisionCamera.createVideoOutput({
        targetResolution: { width, height },
        enableAudio: true,
        enableHigherResolutionCodecs: true,
      }),
    [height, width],
  );
}
