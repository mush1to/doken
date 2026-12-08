import { useFocusEffect } from '@react-navigation/native';
import { useMemo } from 'react';
import DokenScreenMode from 'doken-screen-mode';
import { createCameraScreenModeFocusEffect } from '../camera/screenMode';

export function useCameraScreenMode(): void {
  const focusEffect = useMemo(
    () => createCameraScreenModeFocusEffect(DokenScreenMode),
    [],
  );

  useFocusEffect(focusEffect);
}
