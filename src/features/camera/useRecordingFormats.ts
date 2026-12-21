import type { CameraFormatCapability } from 'doken-camera-format';
import { getSupportedCameraFormats } from 'doken-camera-format';
import { useEffect, useState } from 'react';

type RecordingCameraPosition = 'back' | 'front';

type RecordingFormatsState = {
  position: RecordingCameraPosition;
  formats: readonly CameraFormatCapability[];
};

export function useRecordingFormats(
  position: RecordingCameraPosition,
): readonly CameraFormatCapability[] | undefined {
  const [state, setState] = useState<RecordingFormatsState | undefined>(undefined);

  useEffect(() => {
    let cancelled = false;

    getSupportedCameraFormats(position).then(
      (formats) => {
        if (!cancelled) {
          setState({ position, formats });
        }
      },
      () => {
        if (!cancelled) {
          setState({ position, formats: [] });
        }
      },
    );

    return () => {
      cancelled = true;
    };
  }, [position]);

  if (state === undefined || state.position !== position) {
    return undefined;
  }

  return state.formats;
}
