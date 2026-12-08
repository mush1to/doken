import { useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';
import {
  getCapturePermissionStatuses,
  requestCapturePermissionStatuses,
  type CapturePermissionStatuses,
} from '../permissions';

export type CapturePermissionState = CapturePermissionStatuses;

async function readPermissionState(): Promise<CapturePermissionState> {
  return getCapturePermissionStatuses();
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
      setPermissions(await requestCapturePermissionStatuses());
    } catch {
      setPermissions({ camera: 'unavailable', microphone: 'unavailable' });
    } finally {
      setRequesting(false);
    }
  }, []);

  return { permissions, requesting, request };
}
