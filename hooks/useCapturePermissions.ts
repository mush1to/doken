import type { PermissionStatus } from 'react-native-permissions';
import { useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';
import {
  getCameraPermissionStatus,
  getMicrophonePermissionStatus,
  requestCameraPermission,
  requestMicrophonePermission,
} from '../permissions';

export type CapturePermissionState = {
  camera: PermissionStatus;
  microphone: PermissionStatus;
};

async function readPermissionState(): Promise<CapturePermissionState> {
  const [camera, microphone] = await Promise.all([
    getCameraPermissionStatus(),
    getMicrophonePermissionStatus(),
  ]);

  return { camera, microphone };
}

export function useCapturePermissions() {
  const [permissions, setPermissions] = useState<CapturePermissionState | null>(null);
  const [requesting, setRequesting] = useState(false);

  const refresh = useCallback(async () => {
    try {
      setPermissions(await readPermissionState());
    } catch {
      setPermissions({ camera: 'unavailable', microphone: 'unavailable' });
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        void refresh();
      }
    });

    return () => subscription.remove();
  }, [refresh]);

  const request = useCallback(async () => {
    setRequesting(true);

    try {
      await Promise.allSettled([requestCameraPermission(), requestMicrophonePermission()]);
      await refresh();
    } finally {
      setRequesting(false);
    }
  }, [refresh]);

  return { permissions, requesting, request };
}
